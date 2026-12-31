export type WeaponId = 'm4a1' | 'mp40' | 'awm' | 'm1014';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  role: string;
  damage: number;
  headshotMultiplier: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  range: number;
  spread: number; // radians
  pellets: number;
  auto: boolean;
  adsFov: number;
  recoil: number;
  tracerColor: number;
  accentHex: string;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  m4a1: {
    id: 'm4a1',
    name: 'M4A1',
    role: 'Assault Rifle',
    damage: 24,
    headshotMultiplier: 2.1,
    fireRate: 7.5,
    magSize: 30,
    reloadTime: 1.7,
    range: 190,
    spread: 0.018,
    pellets: 1,
    auto: true,
    adsFov: 44,
    recoil: 0.014,
    tracerColor: 0xfde68a,
    accentHex: '#f59e0b',
  },
  mp40: {
    id: 'mp40',
    name: 'MP40',
    role: 'Submachine Gun',
    damage: 17,
    headshotMultiplier: 1.9,
    fireRate: 13.0,
    magSize: 28,
    reloadTime: 1.35,
    range: 95,
    spread: 0.036,
    pellets: 1,
    auto: true,
    adsFov: 52,
    recoil: 0.011,
    tracerColor: 0xbae6fd,
    accentHex: '#38bdf8',
  },
  awm: {
    id: 'awm',
    name: 'AWM',
    role: 'Sniper Rifle',
    damage: 98,
    headshotMultiplier: 2.5,
    fireRate: 0.9,
    magSize: 6,
    reloadTime: 2.2,
    range: 340,
    spread: 0.002,
    pellets: 1,
    auto: false,
    adsFov: 20,
    recoil: 0.055,
    tracerColor: 0xffffff,
    accentHex: '#e2e8f0',
  },
  m1014: {
    id: 'm1014',
    name: 'M1014',
    role: 'Shotgun',
    damage: 18,
    headshotMultiplier: 1.65,
    fireRate: 1.5,
    magSize: 6,
    reloadTime: 1.9,
    range: 42,
    spread: 0.075,
    pellets: 6,
    auto: false,
    adsFov: 56,
    recoil: 0.042,
    tracerColor: 0xfdba74,
    accentHex: '#f97316',
  },
};

export const WEAPON_ORDER: WeaponId[] = ['m4a1', 'mp40', 'awm', 'm1014'];

export type SkinId =
  | 'solar_ranger'
  | 'coastal_ghost'
  | 'crimson_vanguard'
  | 'jungle_recon'
  | 'midnight_apex';

export interface SkinDef {
  id: SkinId;
  name: string;
  cost: number;
  suitColor: number;
  vestColor: number;
  helmetColor: number;
  visorColor: number;
  accentHex: string;
  description: string;
}

export const SKINS: SkinDef[] = [
  {
    id: 'solar_ranger',
    name: 'Solar Ranger',
    cost: 0,
    suitColor: 0x2f4858,
    vestColor: 0xd97706,
    helmetColor: 0x1e293b,
    visorColor: 0x38bdf8,
    accentHex: '#f59e0b',
    description: 'Standard island deployment kit with amber tactical rig.',
  },
  {
    id: 'coastal_ghost',
    name: 'Coastal Ghost',
    cost: 250,
    suitColor: 0xcbd5e1,
    vestColor: 0x334155,
    helmetColor: 0xe2e8f0,
    visorColor: 0x0ea5e9,
    accentHex: '#94a3b8',
    description: 'Low-contrast maritime recon plating for coastal fights.',
  },
  {
    id: 'jungle_recon',
    name: 'Jungle Recon',
    cost: 350,
    suitColor: 0x2d4a36,
    vestColor: 0x525236,
    helmetColor: 0x1f3627,
    visorColor: 0xfbbf24,
    accentHex: '#22c55e',
    description: 'Olive foliage camouflage suited for Pine Ridge flanks.',
  },
  {
    id: 'crimson_vanguard',
    name: 'Crimson Vanguard',
    cost: 500,
    suitColor: 0x27272a,
    vestColor: 0xb91c1c,
    helmetColor: 0x18181b,
    visorColor: 0xf87171,
    accentHex: '#ef4444',
    description: 'High-impact red assault armor for aggressive drop zones.',
  },
  {
    id: 'midnight_apex',
    name: 'Midnight Apex',
    cost: 800,
    suitColor: 0x0f172a,
    vestColor: 0xf59e0b,
    helmetColor: 0x090d16,
    visorColor: 0xfde047,
    accentHex: '#fbbf24',
    description: 'Obsidian ballistic frame trimmed in brushed gold.',
  },
];

export const SKIN_MAP: Record<SkinId, SkinDef> = Object.fromEntries(
  SKINS.map((s) => [s.id, s]),
) as Record<SkinId, SkinDef>;

export function isWeaponId(val: unknown): val is WeaponId {
  return typeof val === 'string' && val in WEAPONS;
}

export function isSkinId(val: unknown): val is SkinId {
  return typeof val === 'string' && val in SKIN_MAP;
}

export interface PoiDef {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
}

export const ISLAND_POIS: PoiDef[] = [
  { id: 'radar', name: 'Radar Base', x: 0, z: 0, radius: 34 },
  { id: 'harbor', name: 'Harbor Docks', x: -108, z: 68, radius: 32 },
  { id: 'village', name: 'Sunset Village', x: 96, z: -48, radius: 30 },
  { id: 'ridge', name: 'Pine Ridge', x: -78, z: -96, radius: 28 },
  { id: 'quarry', name: 'Quarry Outpost', x: 94, z: 86, radius: 26 },
  { id: 'compound', name: 'North Compound', x: 12, z: -124, radius: 24 },
];
