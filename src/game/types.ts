import type { SkinId, WeaponId } from '../shared/catalog.ts';

export type GamePhase = 'lobby' | 'dropping' | 'playing' | 'victory' | 'eliminated';

export interface KillFeedItem {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  isPlayerInvolved: boolean;
  timestamp: number;
}

export interface DamagePopup {
  id: number;
  x: number; // screen % 0-100
  y: number; // screen % 0-100
  amount: number;
  headshot: boolean;
  age: number;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind: 'enemy' | 'loot' | 'vehicle' | 'gunshot';
}

export interface WeaponSlotHud {
  id: WeaponId;
  mag: number;
  magSize: number;
  reserve: number;
  owned: boolean;
}

export interface MatchResultSummary {
  placement: number;
  totalPlayers: number;
  kills: number;
  headshots: number;
  damage: number;
  survivalSeconds: number;
  favoriteWeapon: WeaponId;
  isVictory: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  alive: number;
  totalPlayers: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  medkits: number;
  glooWalls: number;
  kills: number;
  headshots: number;
  damage: number;
  survivalSeconds: number;
  activeWeapon: WeaponId;
  slots: WeaponSlotHud[];
  isReloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  isSniperScope: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  inVehicle: boolean;
  vehicleSpeedKmh: number;
  canEnterVehicle: boolean;
  altitudeMeters: number;
  zonePhase: number;
  zoneRadius: number;
  zoneTargetRadius: number;
  zoneCenterX: number;
  zoneCenterZ: number;
  zoneTargetX: number;
  zoneTargetZ: number;
  zoneTimer: number;
  outsideZone: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  compassHeading: number;
  currentPoi: string;
  hitMarkerTimer: number;
  hitMarkerHeadshot: boolean;
  damageFlash: number;
  healProgress: number;
  pointerLocked: boolean;
  killFeed: KillFeedItem[];
  damagePopups: DamagePopup[];
  minimapBlips: MinimapBlip[];
  pickupToast: string | null;
  lastMatch: MatchResultSummary | null;
  muted: boolean;
}

export interface EngineStartOptions {
  skinId: SkinId;
  startingWeapon: WeaponId;
  sensitivity: number;
  callsign: string;
}

export interface PlayerProfileDto {
  id: number;
  uid: string;
  email: string;
  callsign: string;
  equippedSkin: string;
  equippedWeapon: string;
  sensitivity: number;
  coins: number;
  totalMatches: number;
  totalWins: number;
  totalKills: number;
  totalDamage: number;
  bestPlacement: number;
  unlockedSkins: string[];
}

export interface MatchHistoryRow {
  id: number;
  placement: number;
  totalPlayers: number;
  kills: number;
  headshots: number;
  damage: number;
  survivalSeconds: number;
  favoriteWeapon: string;
  coinsEarned: number;
  createdAt: string;
}

export interface LeaderboardRow {
  id: number;
  callsign: string;
  equippedSkin: string;
  totalWins: number;
  totalKills: number;
  totalMatches: number;
  totalDamage: number;
  bestPlacement: number;
}
