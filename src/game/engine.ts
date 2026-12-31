import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ISLAND_POIS,
  SKIN_MAP,
  SKINS,
  WEAPON_ORDER,
  WEAPONS,
  type SkinId,
  type WeaponId,
} from '../shared/catalog.ts';
import { soundEngine } from './audio.ts';
import {
  buildBungalow,
  buildContainer,
  buildGlooWallMesh,
  buildJeepMesh,
  buildLootCrateMesh,
  buildOperativeMesh,
  buildRadarTower,
  buildSandbagWall,
  buildWatchtower,
  type JeepRig,
  type OperativeRig,
} from './models.ts';
import {
  createSeededRandom,
  distanceToRoad,
  getNearestPoiName,
  groundHeightAt,
  ISLAND_RADIUS,
  WATER_LEVEL,
  WORLD_MESH_SIZE,
} from './terrain.ts';
import { createProceduralTextures, type ProceduralTexturePack } from './textures.ts';
import type {
  DamagePopup,
  EngineStartOptions,
  GamePhase,
  HudSnapshot,
  KillFeedItem,
  MatchResultSummary,
  MinimapBlip,
} from './types.ts';

interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  isGloo?: boolean;
  hp?: number;
  mesh?: THREE.Object3D;
}

interface LootEntity {
  id: number;
  kind: 'weapon' | 'medkit' | 'shield' | 'gloo' | 'ammo';
  weaponId?: WeaponId;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
}

interface VehicleEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  rig: JeepRig;
}

interface BotEntity {
  id: number;
  name: string;
  alive: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  weapon: WeaponId;
  rig: OperativeRig;
  walkPhase: number;
  aiStateTimer: number;
  strafeDir: number;
  waypointX: number;
  waypointZ: number;
  fireCooldown: number;
  hitFlash: number;
  targetBotId: number | null; // -1 = player
}

interface TracerEffect {
  line: THREE.Line;
  age: number;
  duration: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  duration: number;
}

interface ZonePhaseConfig {
  waitSeconds: number;
  shrinkSeconds: number;
  targetRadius: number;
  dps: number;
}

const ZONE_PHASES: ZonePhaseConfig[] = [
  { waitSeconds: 20, shrinkSeconds: 26, targetRadius: 122, dps: 2.5 },
  { waitSeconds: 18, shrinkSeconds: 24, targetRadius: 68, dps: 5.0 },
  { waitSeconds: 14, shrinkSeconds: 22, targetRadius: 30, dps: 9.0 },
  { waitSeconds: 10, shrinkSeconds: 20, targetRadius: 7, dps: 14.0 },
];

const BOT_CALLSIGNS = [
  'Kestrel', 'Viper', 'Nomad', 'Rook', 'Ashfall',
  'Sable', 'Cobra', 'Talon', 'Drift', 'Lynx',
  'Jager', 'Bram', 'Kora', 'Rift', 'Pulse',
];

// Reusable math scratchpad (zero GC inside tick loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);

const TOTAL_BOTS = 15;
const TOTAL_PLAYERS = TOTAL_BOTS + 1;

export class SolarisEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onMatchEnd: (summary: MatchResultSummary) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private textures: ProceduralTexturePack;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;

  // World
  private waterMesh!: THREE.Mesh;
  private radarDish: THREE.Group | null = null;
  private zoneWallMesh!: THREE.Mesh;
  private colliders: ColliderBox[] = [];
  private dynamicGlooColliders: ColliderBox[] = [];
  private lootItems: LootEntity[] = [];
  private vehicles: VehicleEntity[] = [];
  private bots: BotEntity[] = [];
  private tracers: TracerEffect[] = [];
  private particles: ParticleBurst[] = [];
  private nextEntityId = 1;

  // Player state
  private playerRig!: OperativeRig;
  private playerSkin: SkinId = 'solar_ranger';
  private playerCallsign = 'Survivor';
  private sensitivity = 1.0;
  private phase: GamePhase = 'lobby';
  private playerX = 0;
  private playerY = 8;
  private playerZ = 22;
  private playerVy = 0;
  private playerGrounded = true;
  private playerYaw = 0;
  private cameraYaw = 0;
  private cameraPitch = 0.14;
  private hp = 100;
  private maxHp = 100;
  private shield = 50;
  private maxShield = 100;
  private medkits = 2;
  private glooWalls = 3;
  private activeWeapon: WeaponId = 'm4a1';
  private ownedWeapons: Set<WeaponId> = new Set(['m4a1', 'mp40']);
  private magAmmo: Record<WeaponId, number> = { m4a1: 30, mp40: 28, awm: 6, m1014: 6 };
  private reserveAmmo: Record<WeaponId, number> = { m4a1: 120, mp40: 112, awm: 24, m1014: 24 };
  private weaponKills: Record<WeaponId, number> = { m4a1: 0, mp40: 0, awm: 0, m1014: 0 };
  private fireCooldown = 0;
  private reloadTimer = 0;
  private healTimer = 0;
  private walkPhase = 0;
  private muzzleLight!: THREE.PointLight;
  private muzzleFlashTimer = 0;
  private activeVehicle: VehicleEntity | null = null;
  private recoilKick = 0;
  private kills = 0;
  private headshots = 0;
  private damageDealt = 0;
  private survivalSeconds = 0;
  private hitMarkerTimer = 0;
  private hitMarkerHeadshot = false;
  private damageFlash = 0;
  private pickupToast: string | null = null;
  private pickupToastTimer = 0;
  private killFeed: KillFeedItem[] = [];
  private damagePopups: DamagePopup[] = [];
  private minimapBlips: MinimapBlip[] = [];
  private gunshotBlips: Array<{ x: number; z: number; ttl: number }> = [];
  private lastMatch: MatchResultSummary | null = null;

  // Safe Zone state
  private zonePhase = 0;
  private zoneSubState: 'wait' | 'shrink' = 'wait';
  private zoneTimer = ZONE_PHASES[0].waitSeconds;
  private zoneCenterX = 0;
  private zoneCenterZ = 0;
  private zoneRadius = 215;
  private zoneStartCenterX = 0;
  private zoneStartCenterZ = 0;
  private zoneStartRadius = 215;
  private zoneTargetX = 0;
  private zoneTargetZ = 0;
  private zoneTargetRadius = ZONE_PHASES[0].targetRadius;
  private zoneTickAccum = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;

  // Loop timing
  private lastTimeMs = 0;
  private elapsedSeconds = 0;
  private hudEmitAccum = 0;
  private lobbyAngle = 0;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onMatchEnd: (summary: MatchResultSummary) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x9bd2f5);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xaad5f2, 0.00285);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 620);

    // Warm golden sunlight + cool tropical hemisphere fill
    const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x4b5c3e, 0.92);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.15);
    this.sunLight.position.set(85, 130, 62);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 310;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.45);
    rimLight.position.set(-70, 50, -85);
    this.scene.add(rimLight);

    this.muzzleLight = new THREE.PointLight(0xfbbf24, 0, 12);
    this.scene.add(this.muzzleLight);

    this.textures = createProceduralTextures(this.renderer);

    this.buildSkyAndOcean();
    this.buildTerrain();
    this.buildWorldStructures();
    this.buildInstancedNature();
    this.buildZoneWall();
    this.spawnVehicles();
    this.spawnLoot(46);
    this.createPlayerRig();
    this.spawnBots();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTimeMs = performance.now();
    this.emitHud();
    this.startLoop();
  }

  private buildSkyAndOcean() {
    // Gradient sky dome
    const skyGeo = new THREE.SphereGeometry(520, 24, 14);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x1f6fa8) },
        midColor: { value: new THREE.Color(0x7fc4ec) },
        horizonColor: { value: new THREE.Color(0xdfeff9) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(horizonColor, midColor, smoothstep(-0.04, 0.25, h));
          col = mix(col, topColor, smoothstep(0.22, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);

    // Tropical ocean surrounding the island
    const waterGeo = new THREE.PlaneGeometry(1100, 1100, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      map: this.textures.waterRipple,
      color: 0x0f8ea3,
      roughness: 0.16,
      metalness: 0.25,
      transparent: true,
      opacity: 0.9,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = WATER_LEVEL;
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);

    // Distant floating cloud puffs
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.95,
      metalness: 0,
    });
    const rng = createSeededRandom(12345);
    for (let i = 0; i < 18; i++) {
      const cg = new THREE.Group();
      const angle = (i / 18) * Math.PI * 2 + rng() * 0.2;
      const dist = 160 + rng() * 165;
      cg.position.set(Math.cos(angle) * dist, 78 + rng() * 32, Math.sin(angle) * dist);
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(
          new THREE.BoxGeometry(18 + rng() * 16, 4.5 + rng() * 3, 12 + rng() * 10),
          cloudMat,
        );
        puff.position.set((p - 1) * 11, (rng() - 0.5) * 2.5, (rng() - 0.5) * 5);
        cg.add(puff);
      }
      this.scene.add(cg);
    }
  }

  private buildTerrain() {
    const segs = 128;
    const geo = new THREE.PlaneGeometry(WORLD_MESH_SIZE, WORLD_MESH_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const cDeepSand = new THREE.Color(0x9b8a60);
    const cBeach = new THREE.Color(0xdcc58c);
    const cRoad = new THREE.Color(0x8c7758);
    const cGrassLow = new THREE.Color(0x4f7c3c);
    const cGrassHigh = new THREE.Color(0x3f6835);
    const cRock = new THREE.Color(0x706c62);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = groundHeightAt(x, z);
      pos.setY(i, h);

      const roadDist = distanceToRoad(x, z);
      if (h < -0.5) {
        _color.copy(cDeepSand);
      } else if (h < 2.2) {
        _color.copy(cBeach);
      } else if (roadDist < 4.4 && h > 1.8) {
        const t = Math.max(0, Math.min(1, (roadDist - 2.6) / 1.8));
        _color.copy(cRoad).lerp(cGrassLow, t);
      } else if (h > 11.2) {
        const t = Math.max(0, Math.min(1, (h - 11.2) / 5.0));
        _color.copy(cGrassHigh).lerp(cRock, t * 0.72);
      } else {
        const t = Math.max(0, Math.min(1, (h - 2.2) / 9.0));
        _color.copy(cGrassLow).lerp(cGrassHigh, t);
      }
      // Subtle POI concrete pads
      for (const poi of ISLAND_POIS) {
        const d = Math.hypot(x - poi.x, z - poi.z);
        if (d < 12 && (poi.id === 'radar' || poi.id === 'harbor')) {
          _color.lerp(new THREE.Color(0x9a968e), 0.7);
        }
      }

      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.textures.groundDetail,
      roughness: 0.94,
      metalness: 0.0,
    });

    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  private addStructure(
    mesh: THREE.Object3D,
    x: number,
    z: number,
    rotY: number,
    halfW: number,
    halfD: number,
    height: number,
  ) {
    const y = groundHeightAt(x, z);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    this.scene.add(mesh);

    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    const extX = halfW * cos + halfD * sin;
    const extZ = halfW * sin + halfD * cos;

    this.colliders.push({
      minX: x - extX,
      maxX: x + extX,
      minZ: z - extZ,
      maxZ: z + extZ,
      maxY: y + height,
    });
  }

  private buildWorldStructures() {
    // Central Radar Base landmark
    const radar = buildRadarTower(this.textures);
    this.radarDish = radar.dish;
    this.addStructure(radar.group, 0, 0, 0.25, 5.4, 5.4, 17);

    // Radar flanking bunkers & containers
    this.addStructure(buildContainer(this.textures, 0xb45309), -18, 10, 0.15, 3.6, 1.35, 3.0);
    this.addStructure(buildContainer(this.textures, 0x334155), 18, -12, -0.4, 3.6, 1.35, 3.0);
    this.addStructure(buildSandbagWall(), 0, 17, 0, 2.2, 0.45, 1.25);
    this.addStructure(buildSandbagWall(), -15, -17, 0.7, 2.2, 0.45, 1.25);
    this.addStructure(buildSandbagWall(), 15, 16, -0.65, 2.2, 0.45, 1.25);

    // Sunset Village (East bungalows)
    this.addStructure(buildBungalow(this.textures, 0xf2e8d5, 0xb45309), 92, -46, 0.2, 4.7, 3.7, 5.2);
    this.addStructure(buildBungalow(this.textures, 0xe8d9be, 0x0f766e), 112, -32, -1.2, 4.7, 3.7, 5.2);
    this.addStructure(buildBungalow(this.textures, 0xf1f5f9, 0x991b1b), 84, -64, 1.5, 4.7, 3.7, 5.2);
    this.addStructure(buildSandbagWall(), 102, -55, 0.8, 2.2, 0.45, 1.25);

    // Harbor Docks (SW Shipping Container Yard)
    const harborPalette = [0xb91c1c, 0x0369a1, 0xd97706, 0x0f766e, 0x475569];
    const containerSpots: Array<[number, number, number]> = [
      [-114, 60, 0.1],
      [-102, 70, 0.1],
      [-122, 76, 1.6],
      [-94, 56, 1.6],
      [-110, 84, -0.2],
      [-96, 82, 0.5],
    ];
    containerSpots.forEach(([cx, cz, ry], idx) => {
      this.addStructure(
        buildContainer(this.textures, harborPalette[idx % harborPalette.length]),
        cx,
        cz,
        ry,
        3.6,
        1.35,
        3.0,
      );
    });
    this.addStructure(buildWatchtower(this.textures), -128, 56, 0.3, 2.0, 2.0, 9.0);

    // Pine Ridge (NW Watchtower & Outpost)
    this.addStructure(buildWatchtower(this.textures), -78, -96, 0.5, 2.0, 2.0, 9.0);
    this.addStructure(buildBungalow(this.textures, 0xd6d3d1, 0x475569), -64, -84, -0.6, 4.7, 3.7, 5.2);
    this.addStructure(buildSandbagWall(), -86, -84, 0.3, 2.2, 0.45, 1.25);

    // Quarry Outpost (SE)
    this.addStructure(buildContainer(this.textures, 0xca8a04), 90, 86, 0.35, 3.6, 1.35, 3.0);
    this.addStructure(buildContainer(this.textures, 0x475569), 104, 78, -0.8, 3.6, 1.35, 3.0);
    this.addStructure(buildBungalow(this.textures, 0xe7e5e4, 0x7c2d12), 98, 98, 0.9, 4.7, 3.7, 5.2);

    // North Compound
    this.addStructure(buildBungalow(this.textures, 0xf1f5f9, 0x1e3a8a), 10, -124, 0.0, 4.7, 3.7, 5.2);
    this.addStructure(buildWatchtower(this.textures), 28, -120, 0.0, 2.0, 2.0, 9.0);
    this.addStructure(buildSandbagWall(), 10, -110, 0.0, 2.2, 0.45, 1.25);
    this.addStructure(buildContainer(this.textures, 0x0f766e), -8, -122, 1.45, 3.6, 1.35, 3.0);
  }

  private buildInstancedNature() {
    const rng = createSeededRandom(2026);
    const treePositions: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    const rockPositions: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];

    const isClearSpot = (x: number, z: number, pad: number): boolean => {
      const h = groundHeightAt(x, z);
      if (h < 1.8) return false;
      if (Math.hypot(x, z) > ISLAND_RADIUS - 14) return false;
      if (distanceToRoad(x, z) < 7.2) return false;
      for (const poi of ISLAND_POIS) {
        if (Math.hypot(x - poi.x, z - poi.z) < poi.radius * 0.72 + pad) return false;
      }
      return true;
    };

    for (let i = 0; i < 650 && treePositions.length < 185; i++) {
      const a = rng() * Math.PI * 2;
      const r = 24 + Math.sqrt(rng()) * (ISLAND_RADIUS - 42);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!isClearSpot(x, z, 2)) continue;
      if (treePositions.some((t) => Math.hypot(t.x - x, t.z - z) < 6.5)) continue;
      treePositions.push({
        x,
        y: groundHeightAt(x, z),
        z,
        scale: 0.85 + rng() * 0.42,
        rot: rng() * Math.PI * 2,
      });
    }

    for (let i = 0; i < 300 && rockPositions.length < 72; i++) {
      const a = rng() * Math.PI * 2;
      const r = 26 + Math.sqrt(rng()) * (ISLAND_RADIUS - 38);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!isClearSpot(x, z, 0)) continue;
      rockPositions.push({
        x,
        y: groundHeightAt(x, z),
        z,
        scale: 0.75 + rng() * 1.15,
        rot: rng() * Math.PI * 2,
      });
    }

    // Instanced tree trunks + two layered foliage cones (composite silhouette!)
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 4.8, 7);
    trunkGeo.translate(0, 2.4, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.92 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    trunks.castShadow = !this.isSoftwareGl;
    trunks.receiveShadow = true;

    const canopyLowGeo = new THREE.ConeGeometry(2.6, 4.2, 7);
    canopyLowGeo.translate(0, 5.4, 0);
    const canopyHighGeo = new THREE.ConeGeometry(1.9, 3.6, 7);
    canopyHighGeo.translate(0, 7.6, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });
    const canopyLow = new THREE.InstancedMesh(canopyLowGeo, canopyMat, treePositions.length);
    const canopyHigh = new THREE.InstancedMesh(canopyHighGeo, canopyMat, treePositions.length);
    canopyLow.castShadow = !this.isSoftwareGl;
    canopyHigh.castShadow = !this.isSoftwareGl;

    const greenPalette = [0x2d6a3e, 0x3b7a40, 0x4c8541, 0x265c36];

    treePositions.forEach((t, idx) => {
      _quat.setFromEuler(new THREE.Euler(0, t.rot, 0));
      _v1.set(t.x, t.y - 0.15, t.z);
      _v2.set(t.scale, t.scale, t.scale);
      _mat4.compose(_v1, _quat, _v2);
      trunks.setMatrixAt(idx, _mat4);
      canopyLow.setMatrixAt(idx, _mat4);
      canopyHigh.setMatrixAt(idx, _mat4);

      _color.setHex(greenPalette[idx % greenPalette.length]);
      canopyLow.setColorAt(idx, _color);
      _color.offsetHSL(0, 0.02, 0.05);
      canopyHigh.setColorAt(idx, _color);

      // Register slim trunk collider for solid feel
      this.colliders.push({
        minX: t.x - 0.55 * t.scale,
        maxX: t.x + 0.55 * t.scale,
        minZ: t.z - 0.55 * t.scale,
        maxZ: t.z + 0.55 * t.scale,
        maxY: t.y + 5 * t.scale,
      });
    });

    trunks.instanceMatrix.needsUpdate = true;
    canopyLow.instanceMatrix.needsUpdate = true;
    canopyHigh.instanceMatrix.needsUpdate = true;
    if (canopyLow.instanceColor) canopyLow.instanceColor.needsUpdate = true;
    if (canopyHigh.instanceColor) canopyHigh.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopyLow.computeBoundingSphere();
    canopyHigh.computeBoundingSphere();
    this.scene.add(trunks, canopyLow, canopyHigh);

    // Instanced boulders
    const rockGeo = new THREE.DodecahedronGeometry(1.5, 0);
    rockGeo.translate(0, 0.7, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.05 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
    rocks.castShadow = !this.isSoftwareGl;
    rocks.receiveShadow = true;

    rockPositions.forEach((rk, idx) => {
      _quat.setFromEuler(new THREE.Euler(rng() * 0.25, rk.rot, rng() * 0.2));
      _v1.set(rk.x, rk.y - 0.25, rk.z);
      _v2.set(rk.scale * 1.15, rk.scale * 0.78, rk.scale);
      _mat4.compose(_v1, _quat, _v2);
      rocks.setMatrixAt(idx, _mat4);
      const shade = 0.48 + rng() * 0.14;
      _color.setRGB(shade, shade * 0.98, shade * 0.94);
      rocks.setColorAt(idx, _color);
    });
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    rocks.computeBoundingSphere();
    this.scene.add(rocks);
  }

  private buildZoneWall() {
    const geo = new THREE.CylinderGeometry(1, 1, 120, 64, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.zoneWallMesh = new THREE.Mesh(geo, mat);
    this.zoneWallMesh.position.y = 48;
    this.zoneWallMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);
    this.scene.add(this.zoneWallMesh);
  }

  private spawnVehicles() {
    const spots: Array<[number, number, number, number]> = [
      [34, 24, 0.4, 0xd97706],
      [-58, 36, -1.2, 0x0f766e],
      [64, -68, 2.2, 0xb91c1c],
      [-36, -78, 0.85, 0x334155],
    ];
    spots.forEach(([x, z, yaw, color]) => {
      const y = groundHeightAt(x, z);
      const rig = buildJeepMesh(color);
      rig.root.position.set(x, y, z);
      rig.root.rotation.y = yaw;
      this.scene.add(rig.root);
      this.vehicles.push({
        id: this.nextEntityId++,
        x,
        y,
        z,
        yaw,
        speed: 0,
        rig,
      });
    });
  }

  private clearLoot() {
    for (const item of this.lootItems) {
      this.scene.remove(item.mesh);
    }
    this.lootItems = [];
  }

  private spawnLoot(count: number) {
    this.clearLoot();
    const rng = createSeededRandom(Date.now() & 0xffffff);
    const kinds: Array<LootEntity['kind']> = ['weapon', 'medkit', 'shield', 'gloo', 'ammo'];

    for (let i = 0; i < count; i++) {
      let x = 0;
      let z = 0;
      if (i < ISLAND_POIS.length * 4) {
        const poi = ISLAND_POIS[i % ISLAND_POIS.length];
        const a = rng() * Math.PI * 2;
        const r = 8 + rng() * (poi.radius - 4);
        x = poi.x + Math.cos(a) * r;
        z = poi.z + Math.sin(a) * r;
      } else {
        const a = rng() * Math.PI * 2;
        const r = 18 + Math.sqrt(rng()) * (ISLAND_RADIUS - 36);
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
      }
      if (groundHeightAt(x, z) < 1.5) continue;

      const kind = kinds[i % kinds.length];
      const weaponId =
        kind === 'weapon' ? WEAPON_ORDER[i % WEAPON_ORDER.length] : undefined;
      this.addLootItem(x, z, kind, weaponId);
    }
  }

  private addLootItem(
    x: number,
    z: number,
    kind: LootEntity['kind'],
    weaponId?: WeaponId,
  ) {
    const y = groundHeightAt(x, z);
    const mesh = buildLootCrateMesh(kind);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.lootItems.push({
      id: this.nextEntityId++,
      kind,
      weaponId,
      x,
      y,
      z,
      mesh,
      collected: false,
    });
  }

  private createPlayerRig() {
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    const skin = SKIN_MAP[this.playerSkin] ?? SKINS[0];
    this.playerRig = buildOperativeMesh(skin, this.activeWeapon, false);
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.scene.add(this.playerRig.root);
  }

  private clearBots() {
    for (const bot of this.bots) {
      this.scene.remove(bot.rig.root);
    }
    this.bots = [];
  }

  private spawnBots() {
    this.clearBots();
    const enemySkins = SKINS.filter((s) => s.id !== this.playerSkin);

    for (let i = 0; i < TOTAL_BOTS; i++) {
      const a = (i / TOTAL_BOTS) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 54 + Math.random() * 102;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const y = groundHeightAt(x, z);
      const weapon = WEAPON_ORDER[i % WEAPON_ORDER.length];
      const skin = enemySkins[i % enemySkins.length] ?? SKINS[1];
      const rig = buildOperativeMesh(skin, weapon, true);
      rig.root.position.set(x, y, z);
      this.scene.add(rig.root);

      this.bots.push({
        id: i + 1,
        name: BOT_CALLSIGNS[i % BOT_CALLSIGNS.length],
        alive: true,
        x,
        y,
        z,
        yaw: Math.random() * Math.PI * 2,
        hp: 100,
        maxHp: 100,
        weapon,
        rig,
        walkPhase: Math.random() * 10,
        aiStateTimer: 2 + Math.random() * 4,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        waypointX: (Math.random() - 0.5) * 140,
        waypointZ: (Math.random() - 0.5) * 140,
        fireCooldown: 0.8 + Math.random() * 1.4,
        hitFlash: 0,
        targetBotId: null,
      });
    }
  }

  public setLobbyPreview(skinId: SkinId, weaponId: WeaponId) {
    this.playerSkin = skinId;
    this.activeWeapon = weaponId;
    if (this.phase === 'lobby') {
      this.createPlayerRig();
    }
  }

  public setSensitivity(val: number) {
    this.sensitivity = Math.min(2.5, Math.max(0.3, val));
  }

  public setMuted(muted: boolean) {
    soundEngine.setMuted(muted);
    this.emitHud();
  }

  public startMatch(options: EngineStartOptions) {
    soundEngine.unlock();
    this.playerSkin = options.skinId;
    this.playerCallsign = options.callsign || 'Survivor';
    this.sensitivity = Math.min(2.5, Math.max(0.3, options.sensitivity));
    this.activeWeapon = options.startingWeapon;

    // Reset weapons & loadout
    this.ownedWeapons = new Set(['m4a1', 'mp40', options.startingWeapon]);
    this.magAmmo = { m4a1: 30, mp40: 28, awm: 6, m1014: 6 };
    this.reserveAmmo = { m4a1: 120, mp40: 112, awm: 18, m1014: 24 };
    this.weaponKills = { m4a1: 0, mp40: 0, awm: 0, m1014: 0 };

    // Remove deployed gloo walls
    for (const c of this.dynamicGlooColliders) {
      if (c.mesh) this.scene.remove(c.mesh);
    }
    this.dynamicGlooColliders = [];
    this.killFeed = [];
    this.damagePopups = [];
    this.gunshotBlips = [];
    this.lastMatch = null;
    this.pickupToast = null;

    // Reset player stats & spawn sky drop above island
    this.hp = 100;
    this.maxHp = 100;
    this.shield = 50;
    this.maxShield = 100;
    this.medkits = 2;
    this.glooWalls = 3;
    this.kills = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.survivalSeconds = 0;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.healTimer = 0;
    this.damageFlash = 0;
    this.hitMarkerTimer = 0;
    this.activeVehicle = null;
    this.playerGrounded = false;
    this.playerVy = -14;

    const dropAngle = Math.random() * Math.PI * 2;
    const dropRadius = 26 + Math.random() * 28;
    this.playerX = Math.cos(dropAngle) * dropRadius;
    this.playerZ = Math.sin(dropAngle) * dropRadius;
    this.playerY = groundHeightAt(this.playerX, this.playerZ) + 46;
    this.cameraYaw = Math.atan2(-this.playerX, -this.playerZ);
    this.playerYaw = this.cameraYaw;
    this.cameraPitch = 0.28;

    this.createPlayerRig();
    this.playerRig.parachute.visible = true;

    // Reset safe zone randomized slightly off-center
    this.zonePhase = 0;
    this.zoneSubState = 'wait';
    this.zoneTimer = ZONE_PHASES[0].waitSeconds;
    this.zoneCenterX = 0;
    this.zoneCenterZ = 0;
    this.zoneRadius = 215;
    this.zoneStartCenterX = 0;
    this.zoneStartCenterZ = 0;
    this.zoneStartRadius = 215;
    const zAngle = Math.random() * Math.PI * 2;
    const zDist = 18 + Math.random() * 44;
    this.zoneTargetX = Math.cos(zAngle) * zDist;
    this.zoneTargetZ = Math.sin(zAngle) * zDist;
    this.zoneTargetRadius = ZONE_PHASES[0].targetRadius;
    this.zoneWallMesh.position.set(0, 48, 0);
    this.zoneWallMesh.scale.set(this.zoneRadius, 1, this.zoneRadius);

    this.spawnLoot(48);
    this.spawnBots();
    this.phase = 'dropping';
    this.showToast('Steer your drop with WASD · Space dives faster');
    this.requestPointerLock();
    this.emitHud();
  }

  public returnToLobby() {
    this.exitPointerLock();
    this.phase = 'lobby';
    this.activeVehicle = null;
    this.playerX = 0;
    this.playerZ = 22;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.createPlayerRig();
    this.playerRig.parachute.visible = false;
    this.emitHud();
  }

  public requestPointerLock() {
    try {
      const el = this.renderer.domElement;
      if (el && typeof el.requestPointerLock === 'function' && document.pointerLockElement !== el) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Fallback drag-look remains active seamlessly
    }
  }

  private exitPointerLock() {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  // External action hooks for mobile/on-screen buttons
  public triggerAction(action: 'reload' | 'gloo' | 'medkit' | 'vehicle' | 'jump' | 'fireStart' | 'fireEnd' | 'adsToggle') {
    if (this.phase !== 'playing') return;
    if (action === 'reload') this.startReload();
    if (action === 'gloo') this.deployGlooWall();
    if (action === 'medkit') this.useMedkit();
    if (action === 'vehicle') this.toggleVehicle();
    if (action === 'jump') this.tryJump();
    if (action === 'fireStart') this.mouseDownLeft = true;
    if (action === 'fireEnd') this.mouseDownLeft = false;
    if (action === 'adsToggle') this.mouseDownRight = !this.mouseDownRight;
  }

  public selectWeapon(weapon: WeaponId) {
    if (!this.ownedWeapons.has(weapon)) return;
    if (this.activeWeapon === weapon) return;
    this.activeWeapon = weapon;
    this.reloadTimer = 0;
    this.playerRig.setWeapon(weapon);
    this.emitHud();
  }

  public setTouchMove(mx: number, my: number) {
    this.touchMoveX = mx;
    this.touchMoveY = my;
  }

  private showToast(msg: string) {
    this.pickupToast = msg;
    this.pickupToastTimer = 2.6;
  }

  private pushKillFeed(killer: string, victim: string, weapon: string, headshot: boolean, isPlayerInvolved: boolean) {
    this.killFeed.unshift({
      id: this.nextEntityId++,
      killer,
      victim,
      weapon,
      headshot,
      isPlayerInvolved,
      timestamp: this.elapsedSeconds,
    });
    if (this.killFeed.length > 5) {
      this.killFeed.length = 5;
    }
  }

  private addDamagePopup(worldPos: THREE.Vector3, amount: number, headshot: boolean) {
    _v3.copy(worldPos).project(this.camera);
    if (_v3.z > 1) return;
    const x = (_v3.x * 0.5 + 0.5) * 100;
    const y = (-_v3.y * 0.5 + 0.5) * 100;
    this.damagePopups.push({
      id: this.nextEntityId++,
      x: Math.max(8, Math.min(92, x + (Math.random() - 0.5) * 3)),
      y: Math.max(8, Math.min(92, y - 2)),
      amount: Math.round(amount),
      headshot,
      age: 0,
    });
    if (this.damagePopups.length > 8) this.damagePopups.shift();
  }

  private startReload() {
    if (this.phase !== 'playing' || this.activeVehicle) return;
    const def = WEAPONS[this.activeWeapon];
    if (this.reloadTimer > 0) return;
    if (this.magAmmo[this.activeWeapon] >= def.magSize) return;
    if (this.reserveAmmo[this.activeWeapon] <= 0) return;
    this.reloadTimer = def.reloadTime;
    soundEngine.playReload();
  }

  private useMedkit() {
    if (this.phase !== 'playing' || this.activeVehicle) return;
    if (this.medkits <= 0 || this.hp >= this.maxHp || this.healTimer > 0) return;
    this.healTimer = 1.65;
    soundEngine.playHeal();
  }

  private deployGlooWall() {
    if (this.phase !== 'playing' || this.activeVehicle) return;
    if (this.glooWalls <= 0) {
      this.showToast('No Gloo Walls left');
      return;
    }
    this.glooWalls -= 1;
    const forwardX = -Math.sin(this.cameraYaw);
    const forwardZ = -Math.cos(this.cameraYaw);
    const gx = this.playerX + forwardX * 4.1;
    const gz = this.playerZ + forwardZ * 4.1;
    const gy = groundHeightAt(gx, gz);

    const mesh = buildGlooWallMesh(this.textures);
    mesh.position.set(gx, gy, gz);
    mesh.rotation.y = this.cameraYaw + Math.PI;
    this.scene.add(mesh);

    const extX = Math.abs(Math.cos(this.cameraYaw)) * 2.4 + Math.abs(Math.sin(this.cameraYaw)) * 0.8;
    const extZ = Math.abs(Math.sin(this.cameraYaw)) * 2.4 + Math.abs(Math.cos(this.cameraYaw)) * 0.8;

    this.dynamicGlooColliders.push({
      minX: gx - extX,
      maxX: gx + extX,
      minZ: gz - extZ,
      maxZ: gz + extZ,
      maxY: gy + 2.8,
      isGloo: true,
      hp: 180,
      mesh,
    });
    soundEngine.playGlooDeploy();
    this.showToast('Gloo Wall Deployed');
  }

  private findNearestVehicle(): VehicleEntity | null {
    let best: VehicleEntity | null = null;
    let bestDist = 5.4;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  private toggleVehicle() {
    if (this.phase !== 'playing') return;
    if (this.activeVehicle) {
      // Exit vehicle to left side
      const v = this.activeVehicle;
      this.playerX = v.x - Math.cos(v.yaw) * 2.6;
      this.playerZ = v.z + Math.sin(v.yaw) * 2.6;
      this.playerY = groundHeightAt(this.playerX, this.playerZ);
      this.playerRig.root.visible = true;
      this.activeVehicle = null;
      this.showToast('Exited Jeep');
      return;
    }
    const near = this.findNearestVehicle();
    if (near) {
      this.activeVehicle = near;
      this.playerRig.root.visible = false;
      this.mouseDownRight = false;
      this.reloadTimer = 0;
      this.healTimer = 0;
      this.showToast('Driving 4x4 Jeep · E to Exit');
    }
  }

  private tryJump() {
    if (this.phase !== 'playing' || this.activeVehicle) return;
    if (this.playerGrounded) {
      this.playerVy = 8.8;
      this.playerGrounded = false;
    }
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('pointerdown', this.onCanvasPointerDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.onCanvasPointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing' || this.phase === 'dropping') {
      e.preventDefault();
    }
  };

  private onCanvasPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing' && this.phase !== 'dropping') return;
    soundEngine.unlock();
    if (e.button === 0) {
      this.mouseDownLeft = true;
      if (!this.pointerLocked && this.phase === 'playing') {
        this.requestPointerLock();
      }
      if (!this.pointerLocked) {
        this.isDraggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    } else if (e.button === 2) {
      this.mouseDownRight = true;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.isDraggingLook = false;
    } else if (e.button === 2) {
      this.mouseDownRight = false;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.phase !== 'playing' && this.phase !== 'dropping') return;
    const sens = 0.0024 * this.sensitivity;
    if (this.pointerLocked) {
      this.cameraYaw -= e.movementX * sens;
      this.cameraPitch = Math.max(-0.48, Math.min(0.68, this.cameraPitch + e.movementY * sens));
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.cameraYaw -= dx * sens * 1.35;
      this.cameraPitch = Math.max(-0.48, Math.min(0.68, this.cameraPitch + dy * sens * 1.35));
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    const list = WEAPON_ORDER.filter((w) => this.ownedWeapons.has(w));
    if (list.length <= 1) return;
    const idx = list.indexOf(this.activeWeapon);
    const next = (idx + (e.deltaY > 0 ? 1 : -1) + list.length) % list.length;
    this.selectWeapon(list[next]);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    this.keys[e.code] = true;
    if (this.phase !== 'playing') return;

    if (e.code === 'Space') {
      e.preventDefault();
      this.tryJump();
    } else if (e.code === 'KeyR') {
      this.startReload();
    } else if (e.code === 'KeyQ') {
      this.deployGlooWall();
    } else if (e.code === 'KeyF') {
      this.useMedkit();
    } else if (e.code === 'KeyE') {
      this.toggleVehicle();
    } else if (e.code === 'KeyZ') {
      this.mouseDownRight = !this.mouseDownRight;
    } else if (e.code === 'Digit1') {
      this.selectWeapon('m4a1');
    } else if (e.code === 'Digit2') {
      this.selectWeapon('mp40');
    } else if (e.code === 'Digit3') {
      this.selectWeapon('awm');
    } else if (e.code === 'Digit4') {
      this.selectWeapon('m1014');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private resolveCollisions(nx: number, nz: number, radius: number, feetY: number): [number, number] {
    let x = nx;
    let z = nz;

    // Keep inside island shoreline bounds
    const dist = Math.hypot(x, z);
    const maxLand = ISLAND_RADIUS - 6;
    if (dist > maxLand) {
      const s = maxLand / dist;
      x *= s;
      z *= s;
    }

    const allBoxes = [this.colliders, this.dynamicGlooColliders];
    for (const group of allBoxes) {
      for (let i = 0; i < group.length; i++) {
        const b = group[i];
        if (feetY > b.maxY) continue;
        const closestX = Math.max(b.minX, Math.min(x, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(z, b.maxZ));
        const dx = x - closestX;
        const dz = z - closestZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < radius * radius) {
          const d = Math.sqrt(dSq);
          if (d > 0.0001) {
            const push = radius - d;
            x += (dx / d) * push;
            z += (dz / d) * push;
          } else {
            x += radius;
          }
        }
      }
    }
    return [x, z];
  }

  private rayHitsObstacle(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { dist: number; glooBox?: ColliderBox } {
    let closest = maxDist;
    let hitGloo: ColliderBox | undefined;

    const checkList = (list: ColliderBox[]) => {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        // Simple 2D slab + Y check
        const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
        const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;
        const t1 = (b.minX - origin.x) * invX;
        const t2 = (b.maxX - origin.x) * invX;
        const t3 = (b.minZ - origin.z) * invZ;
        const t4 = (b.maxZ - origin.z) * invZ;
        const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
        const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
        if (tmax >= Math.max(0, tmin) && tmin < closest && tmin > 0.2) {
          const hitY = origin.y + dir.y * tmin;
          if (hitY <= b.maxY && hitY >= -2) {
            closest = tmin;
            hitGloo = b.isGloo ? b : undefined;
          }
        }
      }
    };

    checkList(this.colliders);
    checkList(this.dynamicGlooColliders);
    return { dist: closest, glooBox: hitGloo };
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number) {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, age: 0, duration: 0.085 });
  }

  private spawnSparks(pos: THREE.Vector3, colorHex: number, count = 4) {
    const geo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 7,
        vy: 1.5 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 7,
        age: 0,
        duration: 0.28 + Math.random() * 0.22,
      });
    }
  }

  private firePlayerWeapon() {
    const def = WEAPONS[this.activeWeapon];
    if (this.fireCooldown > 0 || this.reloadTimer > 0 || this.activeVehicle) return;
    if (this.magAmmo[this.activeWeapon] <= 0) {
      this.startReload();
      return;
    }

    this.magAmmo[this.activeWeapon] -= 1;
    this.fireCooldown = 1 / def.fireRate;
    this.healTimer = 0; // cancel heal if firing
    this.recoilKick = Math.min(0.09, this.recoilKick + def.recoil);
    this.cameraPitch = Math.min(0.68, this.cameraPitch - def.recoil * 0.28);

    soundEngine.playGunshot(this.activeWeapon, 0.95);
    this.gunshotBlips.push({ x: this.playerX, z: this.playerZ, ttl: 1.2 });

    // Muzzle flash position
    this.playerRig.muzzlePoint.getWorldPosition(_v1);
    this.muzzleLight.position.copy(_v1);
    this.muzzleLight.intensity = 6.5;
    this.muzzleFlashTimer = 0.045;

    // Determine exact world aim point from center of screen
    _raycaster.setFromCamera(_ndcCenter, this.camera);
    const camOrigin = _raycaster.ray.origin;
    const camDir = _raycaster.ray.direction;

    const spreadMult = this.mouseDownRight ? 0.25 : this.keys['KeyC'] ? 0.65 : 1.0;

    for (let p = 0; p < def.pellets; p++) {
      const s = def.spread * spreadMult;
      const rayDir = _v2
        .copy(camDir)
        .addScaledVector(new THREE.Vector3(1, 0, 0), (Math.random() - 0.5) * s)
        .addScaledVector(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * s)
        .addScaledVector(new THREE.Vector3(0, 0, 1), (Math.random() - 0.5) * s)
        .normalize();

      const obstacle = this.rayHitsObstacle(camOrigin, rayDir, def.range);
      let hitBot: BotEntity | null = null;
      let hitDist = obstacle.dist;
      let isHeadshot = false;

      for (const bot of this.bots) {
        if (!bot.alive) continue;
        // Sphere-ray distance checks for body & head
        const centerY = bot.y + 1.0;
        const headY = bot.y + 1.66;
        const dxB = bot.x - camOrigin.x;
        const dyB = centerY - camOrigin.y;
        const dzB = bot.z - camOrigin.z;
        const proj = dxB * rayDir.x + dyB * rayDir.y + dzB * rayDir.z;
        if (proj < 2.0 || proj > hitDist) continue;

        const px = camOrigin.x + rayDir.x * proj;
        const py = camOrigin.y + rayDir.y * proj;
        const pz = camOrigin.z + rayDir.z * proj;

        const horizDist = Math.hypot(px - bot.x, pz - bot.z);
        if (horizDist < 0.36 && Math.abs(py - headY) < 0.34) {
          hitDist = proj;
          hitBot = bot;
          isHeadshot = true;
        } else if (horizDist < 0.62 && py >= bot.y && py <= bot.y + 1.72) {
          hitDist = proj;
          hitBot = bot;
          isHeadshot = false;
        }
      }

      const endPos = _v3.copy(camOrigin).addScaledVector(rayDir, hitDist);
      this.spawnTracer(_v1, endPos, def.tracerColor);

      if (hitBot) {
        const dmg = Math.round(def.damage * (isHeadshot ? def.headshotMultiplier : 1));
        this.damageBot(hitBot, dmg, isHeadshot, this.activeWeapon, true);
        this.spawnSparks(endPos, isHeadshot ? 0xfbbf24 : 0xef4444, isHeadshot ? 7 : 4);
      } else if (obstacle.glooBox && typeof obstacle.glooBox.hp === 'number') {
        obstacle.glooBox.hp -= def.damage;
        this.spawnSparks(endPos, 0x38bdf8, 4);
        if (obstacle.glooBox.hp <= 0) {
          if (obstacle.glooBox.mesh) this.scene.remove(obstacle.glooBox.mesh);
          this.dynamicGlooColliders = this.dynamicGlooColliders.filter((b) => b !== obstacle.glooBox);
        }
      } else if (obstacle.dist < def.range) {
        this.spawnSparks(endPos, 0xfef08a, 3);
      }
    }

    if (this.magAmmo[this.activeWeapon] === 0 && this.reserveAmmo[this.activeWeapon] > 0) {
      this.startReload();
    }
    if (!def.auto) {
      this.mouseDownLeft = false;
    }
  }

  private damageBot(
    bot: BotEntity,
    amount: number,
    headshot: boolean,
    weapon: WeaponId,
    byPlayer: boolean,
  ) {
    if (!bot.alive) return;
    bot.hp -= amount;
    bot.hitFlash = 0.14;
    if (byPlayer) {
      this.damageDealt += amount;
      this.hitMarkerTimer = 0.16;
      this.hitMarkerHeadshot = headshot;
      soundEngine.playHitmarker(headshot);
      this.addDamagePopup(new THREE.Vector3(bot.x, bot.y + 2.05, bot.z), amount, headshot);
      bot.targetBotId = -1;
    }

    if (bot.rig.healthBarGroup && bot.rig.healthBarFill) {
      bot.rig.healthBarGroup.visible = true;
      const ratio = Math.max(0.02, bot.hp / bot.maxHp);
      bot.rig.healthBarFill.scale.x = ratio;
      bot.rig.healthBarFill.position.x = -(1 - ratio) * 0.445;
    }

    if (bot.hp <= 0) {
      bot.alive = false;
      bot.rig.root.visible = false;
      // Drop loot crate!
      this.addLootItem(bot.x, bot.z, Math.random() > 0.45 ? 'medkit' : 'shield');
      this.addLootItem(bot.x + 1.2, bot.z + 0.8, 'ammo');

      if (byPlayer) {
        this.kills += 1;
        if (headshot) this.headshots += 1;
        this.weaponKills[weapon] += 1;
        soundEngine.playKillConfirm();
        this.pushKillFeed(this.playerCallsign, bot.name, WEAPONS[weapon].name, headshot, true);
        this.showToast(`Eliminated ${bot.name}${headshot ? ' (Headshot)' : ''}`);
      }
      this.checkMatchVictory();
    }
  }

  private damagePlayer(amount: number, attackerName: string, weaponLabel: string, ignoreShield = false) {
    if (this.phase !== 'playing') return;
    let remaining = amount;
    if (!ignoreShield && this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining * 0.65);
      this.shield = Math.max(0, this.shield - absorbed);
      remaining -= absorbed;
    }
    this.hp = Math.max(0, this.hp - remaining);
    this.damageFlash = Math.min(0.85, this.damageFlash + 0.42);

    if (this.hp <= 0) {
      this.finishMatch(false, attackerName, weaponLabel);
    }
  }

  private countAlive(): number {
    let n = this.phase === 'eliminated' ? 0 : 1;
    for (const b of this.bots) {
      if (b.alive) n++;
    }
    return n;
  }

  private checkMatchVictory() {
    if (this.phase !== 'playing') return;
    if (this.bots.every((b) => !b.alive)) {
      this.finishMatch(true);
    }
  }

  private getFavoriteWeapon(): WeaponId {
    let best: WeaponId = this.activeWeapon;
    let bestCount = -1;
    for (const w of WEAPON_ORDER) {
      if (this.weaponKills[w] > bestCount) {
        bestCount = this.weaponKills[w];
        best = w;
      }
    }
    return best;
  }

  private finishMatch(victory: boolean, killer?: string, weaponLabel?: string) {
    this.exitPointerLock();
    const aliveNow = this.countAlive();
    const placement = victory ? 1 : Math.min(TOTAL_PLAYERS, aliveNow + 1);
    const summary: MatchResultSummary = {
      placement,
      totalPlayers: TOTAL_PLAYERS,
      kills: this.kills,
      headshots: this.headshots,
      damage: Math.round(this.damageDealt),
      survivalSeconds: Math.round(this.survivalSeconds),
      favoriteWeapon: this.getFavoriteWeapon(),
      isVictory: victory,
    };
    this.lastMatch = summary;
    this.phase = victory ? 'victory' : 'eliminated';
    if (!victory && killer) {
      this.pushKillFeed(killer, this.playerCallsign, weaponLabel || 'Storm', false, true);
    }
    if (victory) {
      soundEngine.playVictory();
    } else {
      soundEngine.playEliminated();
    }
    this.onMatchEnd(summary);
    this.emitHud();
  }

  private updateSafeZone(dt: number) {
    const cfg = ZONE_PHASES[Math.min(this.zonePhase, ZONE_PHASES.length - 1)];
    this.zoneTimer -= dt;

    if (this.zoneSubState === 'wait') {
      if (this.zoneTimer <= 0) {
        this.zoneSubState = 'shrink';
        this.zoneTimer = cfg.shrinkSeconds;
        this.zoneStartCenterX = this.zoneCenterX;
        this.zoneStartCenterZ = this.zoneCenterZ;
        this.zoneStartRadius = this.zoneRadius;
        this.showToast('Safe Zone is shrinking! Move inward.');
      }
    } else {
      const progress = Math.max(0, Math.min(1, 1 - this.zoneTimer / cfg.shrinkSeconds));
      this.zoneRadius = THREE.MathUtils.lerp(this.zoneStartRadius, this.zoneTargetRadius, progress);
      this.zoneCenterX = THREE.MathUtils.lerp(this.zoneStartCenterX, this.zoneTargetX, progress);
      this.zoneCenterZ = THREE.MathUtils.lerp(this.zoneStartCenterZ, this.zoneTargetZ, progress);

      if (this.zoneTimer <= 0) {
        if (this.zonePhase < ZONE_PHASES.length - 1) {
          this.zonePhase += 1;
          const next = ZONE_PHASES[this.zonePhase];
          this.zoneSubState = 'wait';
          this.zoneTimer = next.waitSeconds;
          this.zoneTargetRadius = next.targetRadius;
          const shiftAngle = Math.random() * Math.PI * 2;
          const shiftDist = Math.random() * Math.max(2, (this.zoneRadius - next.targetRadius) * 0.45);
          this.zoneTargetX = THREE.MathUtils.clamp(this.zoneCenterX + Math.cos(shiftAngle) * shiftDist, -120, 120);
          this.zoneTargetZ = THREE.MathUtils.clamp(this.zoneCenterZ + Math.sin(shiftAngle) * shiftDist, -120, 120);
        } else {
          this.zoneTimer = 0;
        }
      }
    }

    this.zoneWallMesh.position.set(this.zoneCenterX, 48, this.zoneCenterZ);
    this.zoneWallMesh.scale.set(Math.max(1, this.zoneRadius), 1, Math.max(1, this.zoneRadius));

    // Apply zone damage ticks once per second
    this.zoneTickAccum += dt;
    if (this.zoneTickAccum >= 1.0) {
      this.zoneTickAccum = 0;
      const pDist = Math.hypot(this.playerX - this.zoneCenterX, this.playerZ - this.zoneCenterZ);
      if (pDist > this.zoneRadius) {
        this.damagePlayer(cfg.dps, 'The Storm', 'Zone', true);
      }
      for (const b of this.bots) {
        if (!b.alive) continue;
        const bDist = Math.hypot(b.x - this.zoneCenterX, b.z - this.zoneCenterZ);
        if (bDist > this.zoneRadius) {
          b.hp -= cfg.dps;
          if (b.hp <= 0) {
            b.alive = false;
            b.rig.root.visible = false;
            this.pushKillFeed('The Storm', b.name, 'Zone', false, false);
            this.checkMatchVictory();
          }
        }
      }
    }
  }

  private updatePlayer(dt: number) {
    if (this.phase === 'dropping') {
      // Gliding parachute drop
      const inputZ = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) - this.touchMoveY;
      const inputX = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) + this.touchMoveX;
      const fx = -Math.sin(this.cameraYaw);
      const fz = -Math.cos(this.cameraYaw);
      const rx = Math.cos(this.cameraYaw);
      const rz = -Math.sin(this.cameraYaw);
      const glideSpeed = 24;
      this.playerX += (fx * inputZ + rx * inputX) * glideSpeed * dt;
      this.playerZ += (fz * inputZ + rz * inputX) * glideSpeed * dt;
      const dist = Math.hypot(this.playerX, this.playerZ);
      if (dist > ISLAND_RADIUS - 18) {
        const s = (ISLAND_RADIUS - 18) / dist;
        this.playerX *= s;
        this.playerZ *= s;
      }

      const diveFast = this.keys['Space'] || this.keys['ShiftLeft'];
      this.playerY -= (diveFast ? 21 : 10.5) * dt;
      const groundY = groundHeightAt(this.playerX, this.playerZ);
      this.playerYaw = this.cameraYaw;

      if (this.playerY <= groundY) {
        this.playerY = groundY;
        this.playerVy = 0;
        this.playerGrounded = true;
        this.playerRig.parachute.visible = false;
        this.phase = 'playing';
        this.showToast('Landed! Grab loot and stay inside the Safe Zone.');
      }

      this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.root.rotation.y = this.playerYaw;
      return;
    }

    if (this.phase !== 'playing') return;

    this.survivalSeconds += dt;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 14, dt);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.4);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleLight.intensity = 0;
    }

    if (this.pickupToastTimer > 0) {
      this.pickupToastTimer -= dt;
      if (this.pickupToastTimer <= 0) this.pickupToast = null;
    }

    // Reload timer
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const def = WEAPONS[this.activeWeapon];
        const needed = def.magSize - this.magAmmo[this.activeWeapon];
        const loaded = Math.min(needed, this.reserveAmmo[this.activeWeapon]);
        this.magAmmo[this.activeWeapon] += loaded;
        this.reserveAmmo[this.activeWeapon] -= loaded;
      }
    }

    // Medkit channel
    if (this.healTimer > 0) {
      this.healTimer -= dt;
      if (this.healTimer <= 0 && this.medkits > 0) {
        this.medkits -= 1;
        this.hp = Math.min(this.maxHp, this.hp + 55);
        this.showToast('+55 HP restored');
      }
    }

    // Input axes
    const forwardIn =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) -
      this.touchMoveY;
    const rightIn =
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) +
      this.touchMoveX;

    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const accel = forwardIn * (this.keys['ShiftLeft'] ? 32 : 24);
      v.speed += accel * dt;
      v.speed *= Math.pow(0.28, dt);
      v.speed = THREE.MathUtils.clamp(v.speed, -14, 30);

      if (Math.abs(v.speed) > 0.6) {
        const steerSign = v.speed >= 0 ? 1 : -1;
        v.yaw -= rightIn * 2.0 * dt * steerSign;
      }

      const nextX = v.x - Math.sin(v.yaw) * v.speed * dt;
      const nextZ = v.z - Math.cos(v.yaw) * v.speed * dt;
      const [rx, rz] = this.resolveCollisions(nextX, nextZ, 2.2, v.y);
      v.x = rx;
      v.z = rz;
      v.y = groundHeightAt(v.x, v.z);
      v.rig.root.position.set(v.x, v.y, v.z);
      v.rig.root.rotation.y = v.yaw;
      v.rig.wheels.forEach((w) => {
        w.rotation.x -= v.speed * dt * 1.4;
      });

      this.playerX = v.x;
      this.playerY = v.y;
      this.playerZ = v.z;
      this.cameraYaw = THREE.MathUtils.damp(this.cameraYaw, v.yaw, 2.2, dt);

      // Roadkill impact
      if (Math.abs(v.speed) > 9) {
        for (const bot of this.bots) {
          if (!bot.alive) continue;
          if (Math.hypot(bot.x - v.x, bot.z - v.z) < 2.9) {
            this.damageBot(bot, 120, false, 'm1014', true);
            this.showToast(`Roadkill! ${bot.name}`);
          }
        }
      }
      return;
    }

    // On-foot movement
    const isCrouching = Boolean(this.keys['KeyC']);
    const isSprinting = Boolean(this.keys['ShiftLeft']) && forwardIn > 0.1 && !isCrouching && !this.mouseDownRight;
    const speed = isCrouching ? 5.2 : isSprinting ? 12.6 : 8.6;

    const fx = -Math.sin(this.cameraYaw);
    const fz = -Math.cos(this.cameraYaw);
    const rx = Math.cos(this.cameraYaw);
    const rz = -Math.sin(this.cameraYaw);

    let moveX = fx * forwardIn + rx * rightIn;
    let moveZ = fz * forwardIn + rz * rightIn;
    const moveLen = Math.hypot(moveX, moveZ);
    if (moveLen > 1) {
      moveX /= moveLen;
      moveZ /= moveLen;
    }

    const nextX = this.playerX + moveX * speed * dt;
    const nextZ = this.playerZ + moveZ * speed * dt;
    const [colX, colZ] = this.resolveCollisions(nextX, nextZ, 0.55, this.playerY);
    this.playerX = colX;
    this.playerZ = colZ;

    // Gravity & ground clamp
    const gY = groundHeightAt(this.playerX, this.playerZ);
    this.playerVy -= 24 * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY <= gY) {
      this.playerY = gY;
      this.playerVy = 0;
      this.playerGrounded = true;
    }

    this.playerYaw = THREE.MathUtils.damp(this.playerYaw, this.cameraYaw, 18, dt);
    this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.playerRig.body.position.y = isCrouching ? -0.32 : 0;

    // Limb animation
    if (moveLen > 0.1 && this.playerGrounded) {
      this.walkPhase += dt * (isSprinting ? 13 : 9);
      const swing = Math.sin(this.walkPhase) * (isSprinting ? 0.65 : 0.45);
      this.playerRig.leftLeg.rotation.x = swing;
      this.playerRig.rightLeg.rotation.x = -swing;
      this.playerRig.leftArm.rotation.x = -swing * 0.45;
      soundEngine.playFootstep(isSprinting);
    } else {
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 0, 12, dt);
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0, 12, dt);
      this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, 0, 12, dt);
    }

    // Gun fire check
    if (this.mouseDownLeft) {
      this.firePlayerWeapon();
    }

    // Auto-loot pickups on walk-over
    for (const item of this.lootItems) {
      if (item.collected) continue;
      if (Math.hypot(item.x - this.playerX, item.z - this.playerZ) < 2.2) {
        item.collected = true;
        item.mesh.visible = false;
        soundEngine.playPickup();
        if (item.kind === 'medkit') {
          this.medkits += 1;
          this.showToast('+1 Medkit');
        } else if (item.kind === 'shield') {
          this.shield = Math.min(this.maxShield, this.shield + 45);
          this.showToast('+45 Armor Shield');
        } else if (item.kind === 'gloo') {
          this.glooWalls += 2;
          this.showToast('+2 Gloo Walls');
        } else if (item.kind === 'ammo') {
          WEAPON_ORDER.forEach((w) => {
            this.reserveAmmo[w] += w === 'awm' || w === 'm1014' ? 12 : 45;
          });
          this.showToast('Picked up Ammo Pack');
        } else if (item.kind === 'weapon' && item.weaponId) {
          this.ownedWeapons.add(item.weaponId);
          this.reserveAmmo[item.weaponId] += WEAPONS[item.weaponId].magSize * 2;
          this.showToast(`Unlocked ${WEAPONS[item.weaponId].name}`);
        }
      }
    }
  }

  private updateBots(dt: number) {
    if (this.phase !== 'playing' && this.phase !== 'dropping') return;

    for (const bot of this.bots) {
      if (!bot.alive) continue;
      bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);
      bot.aiStateTimer -= dt;
      if (bot.hitFlash > 0) bot.hitFlash -= dt;

      if (bot.rig.healthBarGroup && bot.rig.healthBarGroup.visible) {
        bot.rig.healthBarGroup.lookAt(this.camera.position);
      }

      // Check distance to zone center
      const dZone = Math.hypot(bot.x - this.zoneCenterX, bot.z - this.zoneCenterZ);
      const outsideSafe = dZone > this.zoneRadius * 0.86;

      // Acquire nearest visible enemy (player or another bot)
      let targetX = 0;
      let targetY = 0;
      let targetZ = 0;
      let bestTargetDist = 78;
      let targetIsPlayer = false;
      let targetBot: BotEntity | null = null;

      if (this.phase === 'playing') {
        const dp = Math.hypot(this.playerX - bot.x, this.playerZ - bot.z);
        if (dp < bestTargetDist) {
          bestTargetDist = dp;
          targetX = this.playerX;
          targetY = this.playerY + 1.1;
          targetZ = this.playerZ;
          targetIsPlayer = true;
        }
      }

      for (const other of this.bots) {
        if (!other.alive || other.id === bot.id) continue;
        const db = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (db < bestTargetDist * 0.92) {
          bestTargetDist = db;
          targetX = other.x;
          targetY = other.y + 1.1;
          targetZ = other.z;
          targetIsPlayer = false;
          targetBot = other;
        }
      }

      const hasTarget = targetIsPlayer || targetBot !== null;
      let moveX = 0;
      let moveZ = 0;

      if (outsideSafe) {
        const dx = this.zoneCenterX - bot.x;
        const dz = this.zoneCenterZ - bot.z;
        const len = Math.hypot(dx, dz) || 1;
        moveX = dx / len;
        moveZ = dz / len;
        bot.yaw = Math.atan2(-moveX, -moveZ);
      } else if (hasTarget) {
        const dx = targetX - bot.x;
        const dz = targetZ - bot.z;
        const len = Math.hypot(dx, dz) || 1;
        bot.yaw = Math.atan2(-dx, -dz);

        if (bot.aiStateTimer <= 0) {
          bot.strafeDir *= -1;
          bot.aiStateTimer = 1.4 + Math.random() * 1.8;
        }

        // Strafe & keep engagement distance
        const perpX = -dz / len;
        const perpZ = dx / len;
        if (bestTargetDist > 26) {
          moveX = (dx / len) * 0.65 + perpX * bot.strafeDir * 0.45;
          moveZ = (dz / len) * 0.65 + perpZ * bot.strafeDir * 0.45;
        } else if (bestTargetDist < 12) {
          moveX = -(dx / len) * 0.45 + perpX * bot.strafeDir * 0.6;
          moveZ = -(dz / len) * 0.45 + perpZ * bot.strafeDir * 0.6;
        } else {
          moveX = perpX * bot.strafeDir * 0.7;
          moveZ = perpZ * bot.strafeDir * 0.7;
        }

        // Attempt line-of-sight shot
        if (bot.fireCooldown <= 0) {
          const origin = _v1.set(bot.x, bot.y + 1.35, bot.z);
          const dir = _v2.set(targetX - origin.x, targetY - origin.y, targetZ - origin.z);
          const dist = dir.length();
          dir.normalize();
          const obs = this.rayHitsObstacle(origin, dir, dist);
          if (obs.dist >= dist - 0.8) {
            const wDef = WEAPONS[bot.weapon];
            bot.fireCooldown = Math.max(0.45, 1.35 / Math.sqrt(wDef.fireRate)) + Math.random() * 0.45;
            const spread = 0.095;
            const shotDir = _v3
              .copy(dir)
              .add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread))
              .normalize();
            const endP = origin.clone().addScaledVector(shotDir, dist);
            this.spawnTracer(origin, endP, wDef.tracerColor);

            if (dist < 105) {
              const vol = Math.max(0.08, 0.55 * (1 - dist / 105));
              soundEngine.playGunshot(bot.weapon, vol);
              this.gunshotBlips.push({ x: bot.x, z: bot.z, ttl: 1.0 });
            }

            const hitChance = Math.max(0.18, 0.56 - dist / 160);
            if (Math.random() < hitChance) {
              const dmg = Math.round(wDef.damage * 0.34);
              if (targetIsPlayer) {
                this.damagePlayer(dmg, bot.name, wDef.name);
              } else if (targetBot) {
                targetBot.hp -= dmg * 1.4;
                if (targetBot.hp <= 0 && targetBot.alive) {
                  targetBot.alive = false;
                  targetBot.rig.root.visible = false;
                  this.addLootItem(targetBot.x, targetBot.z, 'medkit');
                  this.pushKillFeed(bot.name, targetBot.name, wDef.name, false, false);
                  this.checkMatchVictory();
                }
              }
            }
          } else {
            bot.fireCooldown = 0.55;
          }
        }
      } else {
        if (bot.aiStateTimer <= 0 || Math.hypot(bot.waypointX - bot.x, bot.waypointZ - bot.z) < 6) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * Math.min(this.zoneRadius * 0.8, 130);
          bot.waypointX = this.zoneCenterX + Math.cos(a) * r;
          bot.waypointZ = this.zoneCenterZ + Math.sin(a) * r;
          bot.aiStateTimer = 4 + Math.random() * 5;
        }
        const dx = bot.waypointX - bot.x;
        const dz = bot.waypointZ - bot.z;
        const len = Math.hypot(dx, dz) || 1;
        moveX = dx / len;
        moveZ = dz / len;
        bot.yaw = Math.atan2(-moveX, -moveZ);
      }

      const speed = outsideSafe ? 7.6 : hasTarget ? 5.6 : 5.0;
      const [bx, bz] = this.resolveCollisions(bot.x + moveX * speed * dt, bot.z + moveZ * speed * dt, 0.55, bot.y);
      bot.x = bx;
      bot.z = bz;
      bot.y = groundHeightAt(bot.x, bot.z);
      bot.rig.root.position.set(bot.x, bot.y, bot.z);
      bot.rig.root.rotation.y = bot.yaw;

      const moving = Math.hypot(moveX, moveZ) > 0.1;
      if (moving) {
        bot.walkPhase += dt * 8.5;
        const swing = Math.sin(bot.walkPhase) * 0.42;
        bot.rig.leftLeg.rotation.x = swing;
        bot.rig.rightLeg.rotation.x = -swing;
      }
    }
  }

  private updateEffects(dt: number) {
    // Rotate radar dish landmark
    if (this.radarDish) {
      this.radarDish.rotation.y += dt * 0.55;
    }

    // Subtle water texture drift
    this.textures.waterRipple.offset.x += dt * 0.018;
    this.textures.waterRipple.offset.y += dt * 0.012;

    // Bobbing loot crates
    for (const item of this.lootItems) {
      if (item.collected) continue;
      const bob = item.mesh.getObjectByName('bob');
      if (bob) {
        bob.rotation.y += dt * 1.4;
        bob.position.y = 0.6 + Math.sin(this.elapsedSeconds * 2.8 + item.id) * 0.14;
      }
    }

    // Tracers fade
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.age += dt;
      if (t.age >= t.duration) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.line.material as THREE.LineBasicMaterial).opacity = 1 - t.age / t.duration;
      }
    }

    // Sparks physics
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.duration) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        p.vy -= 14 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - p.age / p.duration;
      }
    }

    // Damage popups drift
    for (let i = this.damagePopups.length - 1; i >= 0; i--) {
      this.damagePopups[i].age += dt;
      this.damagePopups[i].y -= dt * 11;
      if (this.damagePopups[i].age > 0.72) {
        this.damagePopups.splice(i, 1);
      }
    }

    // Gunshot minimap blips decay
    for (let i = this.gunshotBlips.length - 1; i >= 0; i--) {
      this.gunshotBlips[i].ttl -= dt;
      if (this.gunshotBlips[i].ttl <= 0) this.gunshotBlips.splice(i, 1);
    }
  }

  private updateCamera(dt: number) {
    if (this.phase === 'lobby') {
      this.lobbyAngle += dt * 0.22;
      const focusX = this.playerX;
      const focusY = this.playerY + 1.3;
      const focusZ = this.playerZ;
      this.camera.position.set(
        focusX + Math.sin(this.lobbyAngle) * 5.2,
        focusY + 1.45,
        focusZ + Math.cos(this.lobbyAngle) * 5.2,
      );
      this.camera.lookAt(focusX, focusY + 0.05, focusZ);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 46, 5, dt);
      this.camera.updateProjectionMatrix();
      this.playerRig.root.rotation.y = this.lobbyAngle + 0.35;
      return;
    }

    if (this.phase === 'dropping') {
      const dist = 9.5;
      const camX = this.playerX + Math.sin(this.cameraYaw) * dist;
      const camZ = this.playerZ + Math.cos(this.cameraYaw) * dist;
      const camY = this.playerY + 6.2;
      this.camera.position.lerp(_v1.set(camX, camY, camZ), Math.min(1, dt * 8));
      this.camera.lookAt(this.playerX, this.playerY + 0.5, this.playerZ);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68, 6, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.activeVehicle) {
      const dist = 8.8;
      const camX = this.playerX + Math.sin(this.cameraYaw) * dist;
      const camZ = this.playerZ + Math.cos(this.cameraYaw) * dist;
      const desiredY = Math.max(groundHeightAt(camX, camZ) + 1.5, this.playerY + 3.8);
      this.camera.position.lerp(_v1.set(camX, desiredY, camZ), Math.min(1, dt * 9));
      this.camera.lookAt(this.playerX, this.playerY + 1.5, this.playerZ);
      const speedRatio = Math.min(1, Math.abs(this.activeVehicle.speed) / 28);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 62 + speedRatio * 10, 6, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Over-the-shoulder TPS camera (snaps tightly to right shoulder when ADS)
    const isAds = this.mouseDownRight && this.phase === 'playing';
    const wDef = WEAPONS[this.activeWeapon];
    const targetFov = isAds ? wDef.adsFov : 62;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
    this.camera.updateProjectionMatrix();

    const dist = isAds ? (this.activeWeapon === 'awm' ? 0.45 : 2.1) : 5.4;
    const shoulderOffset = isAds ? (this.activeWeapon === 'awm' ? 0.0 : 0.72) : 0.92;
    const pivotY = this.playerY + (this.keys['KeyC'] ? 1.25 : 1.62);

    const cosP = Math.cos(this.cameraPitch);
    const sinP = Math.sin(this.cameraPitch);
    const forwardX = -Math.sin(this.cameraYaw) * cosP;
    const forwardY = -sinP;
    const forwardZ = -Math.cos(this.cameraYaw) * cosP;
    const rightX = Math.cos(this.cameraYaw);
    const rightZ = -Math.sin(this.cameraYaw);

    const desiredX = this.playerX + rightX * shoulderOffset - forwardX * dist;
    const desiredZ = this.playerZ + rightZ * shoulderOffset - forwardZ * dist;
    const minGroundY = groundHeightAt(desiredX, desiredZ) + 0.7;
    const desiredY = Math.max(minGroundY, pivotY - forwardY * dist);

    this.camera.position.set(desiredX, desiredY, desiredZ);
    this.camera.lookAt(
      desiredX + forwardX * 40,
      desiredY + (forwardY + this.recoilKick * 0.25) * 40,
      desiredZ + forwardZ * 40,
    );

    // Keep shadow frustum centered on player for crisp nearby shadows
    this.sunLight.position.set(this.playerX + 85, this.playerY + 130, this.playerZ + 62);
    this.sunLight.target.position.set(this.playerX, this.playerY, this.playerZ);

    // Hide own operative mesh during full sniper scope ADS so head never blocks scope
    this.playerRig.root.visible = !(isAds && this.activeWeapon === 'awm');
  }

  private emitHud() {
    this.minimapBlips = [];
    for (const v of this.vehicles) {
      this.minimapBlips.push({ x: v.x, z: v.z, kind: 'vehicle' });
    }
    for (const g of this.gunshotBlips) {
      this.minimapBlips.push({ x: g.x, z: g.z, kind: 'gunshot' });
    }
    for (const l of this.lootItems) {
      if (!l.collected && Math.hypot(l.x - this.playerX, l.z - this.playerZ) < 52) {
        this.minimapBlips.push({ x: l.x, z: l.z, kind: 'loot' });
      }
    }

    const wDef = WEAPONS[this.activeWeapon];
    const pDistZone = Math.hypot(this.playerX - this.zoneCenterX, this.playerZ - this.zoneCenterZ);
    const heading = (((-this.cameraYaw * 180) / Math.PI) % 360 + 360) % 360;

    this.onHudUpdate({
      phase: this.phase,
      alive: this.countAlive(),
      totalPlayers: TOTAL_PLAYERS,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      medkits: this.medkits,
      glooWalls: this.glooWalls,
      kills: this.kills,
      headshots: this.headshots,
      damage: Math.round(this.damageDealt),
      survivalSeconds: Math.floor(this.survivalSeconds),
      activeWeapon: this.activeWeapon,
      slots: WEAPON_ORDER.map((id) => ({
        id,
        mag: this.magAmmo[id],
        magSize: WEAPONS[id].magSize,
        reserve: this.reserveAmmo[id],
        owned: this.ownedWeapons.has(id),
      })),
      isReloading: this.reloadTimer > 0,
      reloadProgress: this.reloadTimer > 0 ? 1 - this.reloadTimer / wDef.reloadTime : 0,
      isAds: this.mouseDownRight && this.phase === 'playing',
      isSniperScope: this.mouseDownRight && this.activeWeapon === 'awm' && this.phase === 'playing',
      isCrouching: Boolean(this.keys['KeyC']) && !this.activeVehicle,
      isSprinting: Boolean(this.keys['ShiftLeft']) && !this.keys['KeyC'] && !this.activeVehicle,
      inVehicle: this.activeVehicle !== null,
      vehicleSpeedKmh: this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 3.6) : 0,
      canEnterVehicle: !this.activeVehicle && this.findNearestVehicle() !== null,
      altitudeMeters: Math.max(0, Math.round(this.playerY - groundHeightAt(this.playerX, this.playerZ))),
      zonePhase: this.zonePhase + 1,
      zoneRadius: this.zoneRadius,
      zoneTargetRadius: this.zoneTargetRadius,
      zoneCenterX: this.zoneCenterX,
      zoneCenterZ: this.zoneCenterZ,
      zoneTargetX: this.zoneTargetX,
      zoneTargetZ: this.zoneTargetZ,
      zoneTimer: Math.max(0, Math.ceil(this.zoneTimer)),
      outsideZone: pDistZone > this.zoneRadius && this.phase === 'playing',
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.cameraYaw,
      compassHeading: Math.round(heading),
      currentPoi: getNearestPoiName(this.playerX, this.playerZ),
      hitMarkerTimer: this.hitMarkerTimer,
      hitMarkerHeadshot: this.hitMarkerHeadshot,
      damageFlash: this.damageFlash,
      healProgress: this.healTimer > 0 ? 1 - this.healTimer / 1.65 : 0,
      pointerLocked: this.pointerLocked,
      killFeed: [...this.killFeed],
      damagePopups: this.damagePopups.map((d) => ({ ...d })),
      minimapBlips: this.minimapBlips,
      pickupToast: this.pickupToast,
      lastMatch: this.lastMatch,
      muted: soundEngine.muted,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(0.06, Math.max(0.001, rawDt));
      this.elapsedSeconds += dt;

      if (this.phase === 'playing') {
        this.updateSafeZone(dt);
      }
      this.updatePlayer(dt);
      this.updateBots(dt);
      this.updateEffects(dt);
      this.updateCamera(dt);

      this.renderer.render(this.scene, this.camera);

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.065) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();
    this.textures.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
