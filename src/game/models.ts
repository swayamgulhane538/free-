import * as THREE from 'three';
import type { SkinDef, WeaponId } from '../shared/catalog.ts';
import type { ProceduralTexturePack } from './textures.ts';

export interface OperativeRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponMount: THREE.Group;
  parachute: THREE.Group;
  muzzlePoint: THREE.Object3D;
  healthBarFill?: THREE.Mesh;
  healthBarGroup?: THREE.Group;
  setWeapon: (weapon: WeaponId) => void;
}

export function buildWeaponMesh(weapon: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.35,
    metalness: 0.85,
  });
  const polymer = new THREE.MeshStandardMaterial({
    color: 0x2c3038,
    roughness: 0.72,
    metalness: 0.12,
  });
  const wood = new THREE.MeshStandardMaterial({
    color: 0x7c4a26,
    roughness: 0.78,
    metalness: 0.05,
  });

  if (weapon === 'awm') {
    const olive = new THREE.MeshStandardMaterial({
      color: 0x3b4d36,
      roughness: 0.62,
      metalness: 0.25,
    });
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.56), olive);
    stock.position.set(0, 0, 0.12);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.85, 8), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.025, -0.45);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.09, 8), darkSteel);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.025, -0.88);
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.28, 10), darkSteel);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.095, -0.05);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.02, 10),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.45,
        roughness: 0.1,
        metalness: 0.9,
      }),
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.095, -0.19);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.12), polymer);
    mag.position.set(0, -0.09, -0.02);
    g.add(stock, barrel, muzzle, scopeTube, lens, mag);
  } else if (weapon === 'm1014') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.1, 0.42), darkSteel);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.56, 8), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.025, -0.35);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.34), wood);
    stock.position.set(0, -0.025, 0.28);
    stock.rotation.x = -0.14;
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.075, 0.2), polymer);
    pump.position.set(0, -0.03, -0.3);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 8), darkSteel);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.025, -0.34);
    g.add(body, barrel, stock, pump, tube);
  } else if (weapon === 'mp40') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.38), darkSteel);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.26, 8), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.01, -0.28);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.055), polymer);
    mag.position.set(0, -0.13, -0.1);
    mag.rotation.x = 0.08;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.06), polymer);
    grip.position.set(0, -0.08, 0.09);
    grip.rotation.x = -0.22;
    const accent = new THREE.Mesh(
      new THREE.BoxGeometry(0.076, 0.022, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4, metalness: 0.6 }),
    );
    accent.position.set(0, 0.035, -0.04);
    g.add(receiver, barrel, mag, grip, accent);
  } else {
    // M4A1 Tactical Rifle
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.105, 0.42), darkSteel);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.085, 0.28), polymer);
    handguard.position.set(0, 0.005, -0.29);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.26, 8), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.012, -0.5);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.11, 0.26), polymer);
    stock.position.set(0, -0.01, 0.28);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.075), polymer);
    mag.position.set(0, -0.11, -0.08);
    mag.rotation.x = 0.18;
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.03, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.55 }),
    );
    rail.position.set(0, 0.065, -0.05);
    g.add(receiver, handguard, barrel, stock, mag, rail);
  }

  g.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
    }
  });
  return g;
}

export function buildOperativeMesh(
  skin: SkinDef,
  weapon: WeaponId,
  isEnemy: boolean,
): OperativeRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const suitMat = new THREE.MeshStandardMaterial({
    color: skin.suitColor,
    roughness: 0.82,
    metalness: 0.08,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: skin.vestColor,
    roughness: 0.48,
    metalness: 0.35,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: skin.helmetColor,
    roughness: 0.32,
    metalness: 0.55,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: skin.visorColor,
    emissive: skin.visorColor,
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.88,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x171717,
    roughness: 0.65,
    metalness: 0.22,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd4a373,
    roughness: 0.75,
    metalness: 0.0,
  });

  // Legs (pivot at hip)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.82, 0);
  const lThigh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.22), suitMat);
  lThigh.position.y = -0.34;
  const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.18, 0.3), bootMat);
  lBoot.position.set(0, -0.73, -0.04);
  leftLeg.add(lThigh, lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.82, 0);
  const rThigh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.22), suitMat);
  rThigh.position.y = -0.34;
  const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.18, 0.3), bootMat);
  rBoot.position.set(0, -0.73, -0.04);
  rightLeg.add(rThigh, rBoot);

  // Torso + Armored Tactical Vest + Backpack + Belt
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.3), suitMat);
  torso.position.y = 1.14;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.32), bootMat);
  belt.position.y = 0.86;
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.34), vestMat);
  vest.position.y = 1.2;
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.365), helmetMat);
  chestPlate.position.y = 1.24;
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.18), bootMat);
  backpack.position.set(0, 1.18, 0.22);
  const packAccent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.2), vestMat);
  packAccent.position.set(0, 1.32, 0.22);

  // Head + Tactical Helmet + Glowing Visor
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.31, 0.31), skinMat);
  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.36), helmetMat);
  helmet.position.set(0, 0.09, 0.01);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.095, 0.08), visorMat);
  visor.position.set(0, 0.03, -0.155);
  const jawMask = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.14), bootMat);
  jawMask.position.set(0, -0.09, -0.1);
  head.add(skull, helmet, visor, jawMask);

  // Arms (pivot at shoulder)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 1.38, 0);
  const lShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.18, 0.22), vestMat);
  const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.17), suitMat);
  lArmMesh.position.y = -0.26;
  leftArm.add(lShoulder, lArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 1.38, 0);
  const rShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.18, 0.22), vestMat);
  const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.17), suitMat);
  rArmMesh.position.y = -0.26;
  rightArm.add(rShoulder, rArmMesh);

  // Weapon mount attached to right arm aiming forward (-Z)
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.02, -0.34, -0.36);
  rightArm.rotation.x = Math.PI * 0.42;
  rightArm.add(weaponMount);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.02, -0.62);
  weaponMount.add(muzzlePoint);

  let currentWeaponMesh: THREE.Group | null = null;
  const setWeapon = (w: WeaponId) => {
    if (currentWeaponMesh) {
      weaponMount.remove(currentWeaponMesh);
    }
    currentWeaponMesh = buildWeaponMesh(w);
    weaponMount.add(currentWeaponMesh);
    muzzlePoint.position.set(0, 0.02, w === 'awm' ? -0.92 : -0.62);
  };
  setWeapon(weapon);

  // Parachute canopy (shown only during sky drop phase)
  const parachute = new THREE.Group();
  parachute.position.set(0, 2.6, 0);
  parachute.visible = false;
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.7,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const canopyCenter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 1.7), canopyMat);
  canopyCenter.position.y = 1.9;
  const canopyStripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.26, 1.72),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }),
  );
  canopyStripe.position.y = 1.91;
  const cordMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const cordGeo = new THREE.CylinderGeometry(0.015, 0.015, 2.5, 4);
  [
    [-1.4, -0.5],
    [1.4, -0.5],
    [-1.4, 0.5],
    [1.4, 0.5],
  ].forEach(([cx, cz]) => {
    const cord = new THREE.Mesh(cordGeo, cordMat);
    cord.position.set(cx * 0.55, 0.85, cz * 0.55);
    cord.rotation.z = cx > 0 ? -0.45 : 0.45;
    cord.rotation.x = cz > 0 ? 0.2 : -0.2;
    parachute.add(cord);
  });
  parachute.add(canopyCenter, canopyStripe);

  body.add(leftLeg, rightLeg, torso, belt, vest, chestPlate, backpack, packAccent, head, leftArm, rightArm);
  root.add(parachute);

  // Subtle enemy floating health bar (only visible when damaged)
  let healthBarGroup: THREE.Group | undefined;
  let healthBarFill: THREE.Mesh | undefined;
  if (isEnemy) {
    healthBarGroup = new THREE.Group();
    healthBarGroup.position.set(0, 2.18, 0);
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.11),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }),
    );
    healthBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.89, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }),
    );
    healthBarFill.position.z = 0.005;
    healthBarGroup.add(bg, healthBarFill);
    healthBarGroup.visible = false;
    root.add(healthBarGroup);
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj !== healthBarFill) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  // Ground contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 16),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  return {
    root,
    body,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponMount,
    parachute,
    muzzlePoint,
    healthBarFill,
    healthBarGroup,
    setWeapon,
  };
}

export interface JeepRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
}

export function buildJeepMesh(paintColor = 0xd97706): JeepRig {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: paintColor,
    roughness: 0.42,
    metalness: 0.45,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.6,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x171717,
    roughness: 0.92,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.48,
  });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.85,
    roughness: 0.15,
  });

  // Lower chassis
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.55, 4.3), chassisMat);
  base.position.y = 0.72;
  // Main painted body & hood
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.75, 4.05), bodyMat);
  mainBody.position.y = 1.15;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.25, 1.3), bodyMat);
  hood.position.set(0, 1.56, -1.25);
  // Open tactical cabin with roll cage pillars
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.14, 2.2), chassisMat);
  roof.position.set(0, 2.38, 0.35);
  const pillarGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.95, 6);
  [
    [-0.9, -0.68],
    [0.9, -0.68],
    [-0.9, 1.35],
    [0.9, 1.35],
  ].forEach(([px, pz]) => {
    const p = new THREE.Mesh(pillarGeo, chassisMat);
    p.position.set(px, 1.92, pz);
    root.add(p);
  });
  // Windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.72, 0.08), glassMat);
  windshield.position.set(0, 1.92, -0.66);
  windshield.rotation.x = 0.18;
  // Bull bar bumper & headlights
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 0.32), chassisMat);
  bumper.position.set(0, 0.88, -2.18);
  const hlLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10), lightMat);
  hlLeft.rotation.x = Math.PI / 2;
  hlLeft.position.set(-0.68, 1.24, -2.05);
  const hlRight = hlLeft.clone();
  hlRight.position.x = 0.68;
  // Spare tire on rear
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 14), tireMat);
  spare.rotation.x = Math.PI / 2;
  spare.position.set(0, 1.32, 2.15);

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.38, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.41, 10);
  hubGeo.rotateZ(Math.PI / 2);
  [
    [-1.12, 0.56, -1.35],
    [1.12, 0.56, -1.35],
    [-1.12, 0.56, 1.35],
    [1.12, 0.56, 1.35],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, wy, wz);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    w.add(hub);
    w.castShadow = true;
    root.add(w);
    wheels.push(w);
  });

  root.add(base, mainBody, hood, roof, windshield, bumper, hlLeft, hlRight, spare);
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { root, wheels };
}

export function buildGlooWallMesh(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const wallGeo = new THREE.CylinderGeometry(3.2, 3.3, 2.65, 16, 1, true, -0.78, 1.56);
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.glooHex,
    color: 0xe0f2fe,
    emissive: 0x0284c7,
    emissiveIntensity: 0.32,
    roughness: 0.18,
    metalness: 0.3,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.set(0, 1.32, 3.0);
  wall.rotation.y = Math.PI;
  wall.castShadow = true;
  wall.receiveShadow = true;

  const capGeo = new THREE.CylinderGeometry(3.25, 3.25, 0.14, 16, 1, true, -0.78, 1.56);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.5,
    roughness: 0.25,
    metalness: 0.65,
    side: THREE.DoubleSide,
  });
  const topCap = new THREE.Mesh(capGeo, capMat);
  topCap.position.set(0, 2.62, 3.0);
  topCap.rotation.y = Math.PI;

  const baseBar = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.24, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6, metalness: 0.5 }),
  );
  baseBar.position.set(0, 0.12, 0.12);

  g.add(wall, topCap, baseBar);
  return g;
}

export function buildLootCrateMesh(
  kind: 'weapon' | 'medkit' | 'shield' | 'gloo' | 'ammo',
): THREE.Group {
  const g = new THREE.Group();
  const colorMap = {
    weapon: 0xf59e0b,
    medkit: 0x10b981,
    shield: 0x38bdf8,
    gloo: 0x0ea5e9,
    ammo: 0xeab308,
  };
  const accent = colorMap[kind];

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.78, 20),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.06;
  g.add(glowRing);

  const item = new THREE.Group();
  item.name = 'bob';
  item.position.y = 0.55;

  if (kind === 'medkit') {
    const caseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.48, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
    );
    const crossV = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.34, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.35 }),
    );
    const crossH = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.14, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.35 }),
    );
    item.add(caseMesh, crossV, crossH);
  } else if (kind === 'shield') {
    const vest = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.75,
      }),
    );
    item.add(vest);
  } else if (kind === 'gloo') {
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.62, 6),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 0.5,
        roughness: 0.18,
        metalness: 0.45,
      }),
    );
    item.add(core);
  } else {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.44, 0.55),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.45,
        metalness: 0.55,
      }),
    );
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.99, 0.12, 0.59),
      new THREE.MeshStandardMaterial({
        color: accent,
        emissive: accent,
        emissiveIntensity: 0.35,
        roughness: 0.35,
      }),
    );
    trim.position.y = 0.08;
    item.add(crate, trim);
  }

  g.add(item);
  return g;
}

export function buildBungalow(
  textures: ProceduralTexturePack,
  wallTint = 0xefe6d5,
  roofColor = 0xb45309,
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.concreteWall,
    color: wallTint,
    roughness: 0.85,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.corrugatedMetal,
    color: roofColor,
    roughness: 0.48,
    metalness: 0.45,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    roughness: 0.82,
  });

  // Raised concrete foundation slab
  const slab = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.5, 7.6), wallMat);
  slab.position.y = 0.25;
  g.add(slab);

  // Walls (simple closed block with recessed window frames and doorway frame for fast, solid cover)
  const core = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.8, 6.8), wallMat);
  core.position.y = 2.4;
  g.add(core);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.35, 0.2), woodMat);
  door.position.set(0, 1.68, 3.42);
  g.add(door);

  const winMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.6 });
  [-2.6, 2.6].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 0.16), winMat);
    win.position.set(wx, 2.45, 3.42);
    g.add(win);
    const winBack = win.clone();
    winBack.position.z = -3.42;
    g.add(winBack);
  });

  // Pitched roof slopes
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.24, 4.6), roofMat);
  roofL.position.set(0, 4.95, 1.9);
  roofL.rotation.x = 0.34;
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.24, 4.6), roofMat);
  roofR.position.set(0, 4.95, -1.9);
  roofR.rotation.x = -0.34;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(10.3, 0.26, 0.42), roofMat);
  ridge.position.y = 5.72;
  g.add(roofL, roofR, ridge);

  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function buildContainer(textures: ProceduralTexturePack, color: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: textures.containerRib,
    color,
    roughness: 0.52,
    metalness: 0.58,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.9, 2.7), mat);
  body.position.y = 1.45;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.7 });
  const rimTop = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.16, 2.85), frameMat);
  rimTop.position.y = 2.9;
  const rimBot = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.16, 2.85), frameMat);
  rimBot.position.y = 0.08;
  g.add(body, rimTop, rimBot);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function buildWatchtower(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    roughness: 0.85,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.corrugatedMetal,
    color: 0x475569,
    roughness: 0.5,
    metalness: 0.5,
  });

  const legGeo = new THREE.BoxGeometry(0.38, 6.2, 0.38);
  [
    [-1.7, -1.7],
    [1.7, -1.7],
    [-1.7, 1.7],
    [1.7, 1.7],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, 3.1, lz);
    g.add(leg);
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 4.4), woodMat);
  deck.position.y = 5.6;
  const railGeo = new THREE.BoxGeometry(4.4, 0.95, 0.18);
  const r1 = new THREE.Mesh(railGeo, woodMat);
  r1.position.set(0, 6.2, 2.1);
  const r2 = r1.clone();
  r2.position.z = -2.1;
  const r3 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 4.4), woodMat);
  r3.position.set(2.1, 6.2, 0);
  const r4 = r3.clone();
  r4.position.x = -2.1;

  const postGeo = new THREE.BoxGeometry(0.22, 2.8, 0.22);
  [
    [-1.85, -1.85],
    [1.85, -1.85],
    [-1.85, 1.85],
    [1.85, 1.85],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.set(px, 7.1, pz);
    g.add(post);
  });

  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.65, 1.8, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 9.2;

  g.add(deck, r1, r2, r3, r4, roof);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function buildRadarTower(textures: ProceduralTexturePack): { group: THREE.Group; dish: THREE.Group } {
  const group = new THREE.Group();
  const concrete = new THREE.MeshStandardMaterial({
    map: textures.concreteWall,
    color: 0xd6d3d1,
    roughness: 0.78,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.78,
  });
  const orange = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.42,
    metalness: 0.25,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.2, 10.5), concrete);
  base.position.y = 2.1;
  const collar = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.6, 11.2), orange);
  collar.position.y = 4.3;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.6, 12.5, 8), steel);
  mast.position.y = 10.4;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.1, 0.8, 10), orange);
  cap.position.y = 16.9;

  const dish = new THREE.Group();
  dish.position.y = 17.6;
  const dishBowl = new THREE.Mesh(
    new THREE.SphereGeometry(3.8, 16, 8, 0, Math.PI * 2, 0, 0.9),
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.35,
      metalness: 0.4,
      side: THREE.DoubleSide,
    }),
  );
  dishBowl.rotation.x = -Math.PI * 0.38;
  const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 3.2, 6), steel);
  spike.rotation.x = Math.PI * 0.62;
  spike.position.set(0, 1.0, 1.8);
  dish.add(dishBowl, spike);

  group.add(base, collar, mast, cap, dish);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, dish };
}

export function buildSandbagWall(): THREE.Group {
  const g = new THREE.Group();
  const bagMat = new THREE.MeshStandardMaterial({
    color: 0xa8926d,
    roughness: 0.95,
    metalness: 0.0,
  });
  const bagGeo = new THREE.BoxGeometry(1.1, 0.4, 0.62);
  for (let row = 0; row < 3; row++) {
    const count = row === 2 ? 3 : 4;
    for (let col = 0; col < count; col++) {
      const b = new THREE.Mesh(bagGeo, bagMat);
      b.position.set((col - (count - 1) / 2) * 1.08, 0.2 + row * 0.38, 0);
      b.castShadow = true;
      b.receiveShadow = true;
      g.add(b);
    }
  }
  return g;
}
