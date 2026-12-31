import { ISLAND_POIS } from '../shared/catalog.ts';
import { ISLAND_RADIUS } from '../game/terrain.ts';
import type { HudSnapshot } from '../game/types.ts';

interface MinimapProps {
  hud: HudSnapshot;
}

const SIZE = 152;
const CENTER = SIZE / 2;
const MAP_SCALE = (SIZE * 0.46) / ISLAND_RADIUS;

export function Minimap({ hud }: MinimapProps) {
  const px = CENTER + hud.playerX * MAP_SCALE;
  const pz = CENTER + hud.playerZ * MAP_SCALE;
  const zcx = CENTER + hud.zoneCenterX * MAP_SCALE;
  const zcz = CENTER + hud.zoneCenterZ * MAP_SCALE;
  const zr = Math.max(2, hud.zoneRadius * MAP_SCALE);
  const tcx = CENTER + hud.zoneTargetX * MAP_SCALE;
  const tcz = CENTER + hud.zoneTargetZ * MAP_SCALE;
  const tr = Math.max(2, hud.zoneTargetRadius * MAP_SCALE);

  const arrowDeg = (-hud.playerYaw * 180) / Math.PI;
  const distToTargetCenter = Math.hypot(hud.playerX - hud.zoneTargetX, hud.playerZ - hud.zoneTargetZ);
  const showLineToSafe = distToTargetCenter > hud.zoneTargetRadius;

  return (
    <div
      className="relative rounded-full overflow-hidden border border-white/25"
      style={{ width: SIZE, height: SIZE, backgroundColor: '#0c4a6e' }}
      aria-label="Tactical Minimap"
    >
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="block">
        {/* Island silhouette */}
        <circle cx={CENTER} cy={CENTER} r={ISLAND_RADIUS * MAP_SCALE} fill="#3f6835" stroke="#dcc58c" strokeWidth="3.5" />
        {/* Approximate looping road */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={96 * MAP_SCALE}
          fill="none"
          stroke="#8c7758"
          strokeWidth="2.4"
          strokeOpacity="0.85"
        />
        <line
          x1={CENTER - 110 * MAP_SCALE}
          y1={CENTER}
          x2={CENTER + 110 * MAP_SCALE}
          y2={CENTER}
          stroke="#8c7758"
          strokeWidth="2"
          strokeOpacity="0.7"
        />
        <line
          x1={CENTER}
          y1={CENTER - 115 * MAP_SCALE}
          x2={CENTER}
          y2={CENTER + 115 * MAP_SCALE}
          stroke="#8c7758"
          strokeWidth="2"
          strokeOpacity="0.7"
        />

        {/* POI dots */}
        {ISLAND_POIS.map((poi) => (
          <g key={poi.id}>
            <circle
              cx={CENTER + poi.x * MAP_SCALE}
              cy={CENTER + poi.z * MAP_SCALE}
              r={2.2}
              fill="#f8fafc"
              fillOpacity="0.75"
            />
          </g>
        ))}

        {/* Current safe zone boundary */}
        <circle
          cx={zcx}
          cy={zcz}
          r={zr}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2"
        />
        {/* Next target safe zone */}
        <circle
          cx={tcx}
          cy={tcz}
          r={tr}
          fill="none"
          stroke="#f8fafc"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />

        {/* Guide line to next safe zone when outside */}
        {showLineToSafe && (
          <line
            x1={px}
            y1={pz}
            x2={tcx}
            y2={tcz}
            stroke="#fbbf24"
            strokeWidth="1.3"
            strokeDasharray="2 2"
          />
        )}

        {/* World blips */}
        {hud.minimapBlips.map((b, i) => {
          const bx = CENTER + b.x * MAP_SCALE;
          const bz = CENTER + b.z * MAP_SCALE;
          if (b.kind === 'vehicle') {
            return <rect key={i} x={bx - 2.2} y={bz - 2.2} width={4.4} height={4.4} fill="#f59e0b" />;
          }
          if (b.kind === 'gunshot') {
            return <circle key={i} cx={bx} cy={bz} r={4.2} fill="none" stroke="#ef4444" strokeWidth="1.5" />;
          }
          if (b.kind === 'loot') {
            return <circle key={i} cx={bx} cy={bz} r={1.8} fill="#10b981" />;
          }
          return null;
        })}

        {/* Player directional chevron */}
        <g transform={`translate(${px}, ${pz}) rotate(${arrowDeg})`}>
          <polygon points="0,-6 4.2,4.5 0,2 -4.2,4.5" fill="#fbbf24" stroke="#0b1319" strokeWidth="1" />
        </g>
      </svg>
      <div
        className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 text-[9px] font-bold tracking-wider text-white/80"
        style={{ textShadow: '0 1px 2px rgba(0,0,0,0.85)' }}
      >
        N
      </div>
    </div>
  );
}
