import { ISLAND_POIS } from '../shared/catalog.ts';

export const ISLAND_RADIUS = 198;
export const WORLD_MESH_SIZE = 560;
export const WATER_LEVEL = 0;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic PRNG for consistent world layout across renders */
export function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Returns distance from the looping dirt road ring around the island */
export function distanceToRoad(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  const roadRadius = 96 + Math.sin(angle * 3 + 0.4) * 18 + Math.cos(angle * 2 - 0.3) * 10;
  const distFromRing = Math.abs(Math.hypot(x, z) - roadRadius);
  // Cross road running near center
  const distCrossX = Math.abs(z + Math.sin(x * 0.025) * 10);
  const withinCross = Math.abs(x) < 116 ? distCrossX : 999;
  const distCrossZ = Math.abs(x - Math.cos(z * 0.022) * 12);
  const withinCrossZ = Math.abs(z) < 120 ? distCrossZ : 999;
  return Math.min(distFromRing, withinCross, withinCrossZ);
}

/** Single source of truth for island terrain elevation */
export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  // Smooth coastal falloff into ocean
  const coastEdge = 1 - smoothstep(ISLAND_RADIUS - 42, ISLAND_RADIUS + 26, dist);

  // Rolling organic hills using deterministic multi-frequency trig
  const h1 = Math.sin(x * 0.021 + 0.5) * Math.cos(z * 0.019 - 0.3) * 7.2;
  const h2 = Math.sin(x * 0.043 - z * 0.031) * 3.1;
  const h3 = Math.cos(x * 0.08 + z * 0.07) * 0.85;

  // Pine Ridge elevation bump (NW)
  const ridgeDist = Math.hypot(x + 78, z + 96);
  const ridgeBump = (1 - smoothstep(14, 74, ridgeDist)) * 11.5;

  // Central Radar Base slight plateau rise
  const centerDist = Math.hypot(x, z);
  const centerRise = (1 - smoothstep(22, 65, centerDist)) * 4.5;

  let base = 4.2 + h1 + h2 + h3 + ridgeBump + centerRise;

  // Flatten POI areas so buildings sit cleanly flush
  for (const poi of ISLAND_POIS) {
    const d = Math.hypot(x - poi.x, z - poi.z);
    if (d < poi.radius + 14) {
      const targetY =
        poi.id === 'radar'
          ? 7.8
          : poi.id === 'harbor'
            ? 2.2
            : poi.id === 'village'
              ? 4.6
              : poi.id === 'ridge'
                ? 13.0
                : poi.id === 'quarry'
                  ? 3.8
                  : 5.5;
      const blend = 1 - smoothstep(poi.radius - 4, poi.radius + 14, d);
      base = base * (1 - blend) + targetY * blend;
    }
  }

  // Apply coastal slope to ocean floor (-6m)
  const height = -6.0 * (1 - coastEdge) + Math.max(0.2, base) * coastEdge;
  return height;
}

export function getNearestPoiName(x: number, z: number): string {
  let closestName = 'Tropical Shore';
  let best = Infinity;
  for (const poi of ISLAND_POIS) {
    const d = Math.hypot(x - poi.x, z - poi.z);
    if (d < poi.radius + 24 && d < best) {
      best = d;
      closestName = poi.name;
    }
  }
  return closestName;
}

export function getSurfaceNormal(x: number, z: number): { nx: number; ny: number; nz: number } {
  const e = 0.8;
  const hL = groundHeightAt(x - e, z);
  const hR = groundHeightAt(x + e, z);
  const hD = groundHeightAt(x, z - e);
  const hU = groundHeightAt(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}
