import {
  Car,
  Crosshair,
  Heart,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { WEAPONS, type WeaponId } from '../shared/catalog.ts';
import type { HudSnapshot } from '../game/types.ts';
import { Minimap } from './Minimap.tsx';

interface GameHudProps {
  hud: HudSnapshot;
  onSelectWeapon: (id: WeaponId) => void;
  onAction: (action: 'reload' | 'gloo' | 'medkit' | 'vehicle' | 'jump' | 'fireStart' | 'fireEnd' | 'adsToggle') => void;
  onToggleMute: () => void;
  onReturnLobby: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function GameHud({
  hud,
  onSelectWeapon,
  onAction,
  onToggleMute,
  onReturnLobby,
}: GameHudProps) {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const shieldPct = Math.max(0, Math.min(100, (hud.shield / hud.maxShield) * 100));
  const activeSlot = hud.slots.find((s) => s.id === hud.activeWeapon) ?? hud.slots[0];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Damage / outside safe-zone vignette */}
      {(hud.damageFlash > 0.01 || hud.outsideZone) && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background: hud.outsideZone
              ? 'radial-gradient(circle, rgba(14,165,233,0) 52%, rgba(14,165,233,0.42) 100%)'
              : undefined,
            boxShadow:
              hud.damageFlash > 0.01
                ? `inset 0 0 110px rgba(239,68,68,${Math.min(0.75, hud.damageFlash)})`
                : undefined,
          }}
        />
      )}

      {/* AWM Full Sniper Scope Overlay */}
      {hud.isSniperScope && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle at center, transparent 22%, rgba(6,10,14,0.96) 24%, rgba(6,10,14,0.99) 100%)',
            }}
          />
          <div className="absolute w-[46vw] h-[1px] bg-white/65" />
          <div className="absolute h-[46vh] w-[1px] bg-white/65" />
          <div className="absolute w-3 h-3 rounded-full border border-amber-400" />
        </div>
      )}

      {/* Standard Center Crosshair & Hitmarker */}
      {hud.phase === 'playing' && !hud.isSniperScope && !hud.inVehicle && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div className="relative w-8 h-8 flex items-center justify-center">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[2px] h-2 bg-white/90 shadow-sm" />
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[2px] h-2 bg-white/90 shadow-sm" />
            <div className="absolute left-0 top-1/2 -translate-y-1/2 h-[2px] w-2 bg-white/90 shadow-sm" />
            <div className="absolute right-0 top-1/2 -translate-y-1/2 h-[2px] w-2 bg-white/90 shadow-sm" />
            <div className="w-1 h-1 rounded-full bg-amber-400" />
            {hud.hitMarkerTimer > 0 && (
              <div
                className="absolute inset-0 flex items-center justify-center"
                style={{
                  color: hud.hitMarkerHeadshot ? '#fbbf24' : '#ffffff',
                }}
              >
                <div className="w-5 h-[2px] rotate-45 absolute bg-current" />
                <div className="w-5 h-[2px] -rotate-45 absolute bg-current" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* World-projected damage popups */}
      {hud.damagePopups.map((p) => (
        <div
          key={p.id}
          className="fixed font-display font-bold pointer-events-none tabular-nums"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            transform: 'translate(-50%, -50%)',
            fontSize: p.headshot ? '20px' : '15px',
            color: p.headshot ? '#fbbf24' : '#f8fafc',
            opacity: Math.max(0, 1 - p.age / 0.72),
            textShadow: '0 2px 4px rgba(0,0,0,0.85)',
          }}
        >
          {p.amount}
          {p.headshot ? '!' : ''}
        </div>
      ))}

      {/* Top-Left Alive / Kills / Leave */}
      <div className="fixed top-4 left-4 flex items-center gap-3">
        <div
          className="flex items-center gap-4 px-4 py-2 rounded-lg border border-white/15"
          style={{ backgroundColor: 'rgba(11, 19, 25, 0.84)' }}
        >
          <div className="flex flex-col leading-none">
            <span className="text-[10px] font-medium text-slate-400 tracking-wide">Alive</span>
            <span className="font-display text-xl font-bold text-white tabular-nums">{hud.alive}</span>
          </div>
          <div className="w-[1px] h-7 bg-white/15" />
          <div className="flex flex-col leading-none">
            <span className="text-[10px] font-medium text-slate-400 tracking-wide">Elims</span>
            <span className="font-display text-xl font-bold text-amber-400 tabular-nums">{hud.kills}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          className="pointer-events-auto h-10 w-10 rounded-lg border border-white/15 flex items-center justify-center text-slate-200 hover:bg-white/10 transition-colors"
          style={{ backgroundColor: 'rgba(11, 19, 25, 0.84)' }}
          aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
        >
          {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onReturnLobby}
          className="pointer-events-auto h-10 px-3 rounded-lg border border-white/15 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap"
          style={{ backgroundColor: 'rgba(11, 19, 25, 0.84)' }}
        >
          Exit
        </button>
      </div>

      {/* Top-Center POI & Safe Zone Timer */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div
          className="flex items-center gap-3 px-4 py-1.5 rounded-lg border border-white/15 text-xs"
          style={{ backgroundColor: 'rgba(11, 19, 25, 0.84)' }}
        >
          <span className="font-display font-semibold text-white tracking-wide whitespace-nowrap">
            {hud.currentPoi}
          </span>
          <span className="text-slate-500">·</span>
          <span className="font-mono text-slate-300 tabular-nums">{hud.compassHeading}°</span>
          <span className="text-slate-500">·</span>
          <span
            className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
              hud.outsideZone ? 'text-sky-400' : 'text-amber-400'
            }`}
          >
            Zone {hud.zonePhase} {formatTime(hud.zoneTimer)}
          </span>
        </div>
        {hud.phase === 'dropping' && (
          <div
            className="px-3.5 py-1 rounded border border-amber-400/50 text-xs font-medium text-amber-300 tabular-nums"
            style={{ backgroundColor: 'rgba(11, 19, 25, 0.86)' }}
          >
            Altitude {hud.altitudeMeters}m · WASD to steer · Space to dive
          </div>
        )}
        {hud.outsideZone && (
          <div className="px-3 py-1 rounded bg-sky-600/90 text-xs font-semibold text-white">
            Outside Safe Zone — Move Toward White Circle
          </div>
        )}
        {hud.pickupToast && (
          <div
            className="px-3.5 py-1 rounded border border-white/20 text-xs font-medium text-white"
            style={{ backgroundColor: 'rgba(11, 19, 25, 0.88)' }}
          >
            {hud.pickupToast}
          </div>
        )}
      </div>

      {/* Top-Right Minimap & Live Kill Feed */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2.5">
        <Minimap hud={hud} />
        <div className="flex flex-col items-end gap-1 max-w-[260px]">
          {hud.killFeed.map((item) => (
            <div
              key={item.id}
              className="px-2.5 py-1 rounded text-[11px] flex items-center gap-1.5 border border-white/10"
              style={{
                backgroundColor: item.isPlayerInvolved
                  ? 'rgba(180, 83, 9, 0.86)'
                  : 'rgba(11, 19, 25, 0.78)',
              }}
            >
              <span className="font-semibold text-white truncate max-w-[82px]">{item.killer}</span>
              <span className="text-slate-300">{item.weapon}</span>
              <span className="font-semibold text-amber-300 truncate max-w-[82px]">{item.victim}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Vehicle Speedometer / Prompt */}
      {hud.canEnterVehicle && !hud.inVehicle && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2">
          <button
            type="button"
            onClick={() => onAction('vehicle')}
            className="pointer-events-auto flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-400/60 text-sm font-semibold text-amber-300"
            style={{ backgroundColor: 'rgba(11, 19, 25, 0.9)' }}
          >
            <Car className="w-4 h-4" />
            <span>Press E to Drive Jeep</span>
          </button>
        </div>
      )}

      {/* Heal / Reload Channel Progress */}
      {(hud.isReloading || hud.healProgress > 0) && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2 w-48">
          <div className="text-center text-xs font-semibold text-white mb-1">
            {hud.healProgress > 0 ? 'Applying Medkit...' : `Reloading ${WEAPONS[hud.activeWeapon].name}...`}
          </div>
          <div className="h-1.5 rounded-full overflow-hidden bg-slate-900/90 border border-white/15">
            <div
              className="h-full"
              style={{
                width: `${Math.round((hud.healProgress > 0 ? hud.healProgress : hud.reloadProgress) * 100)}%`,
                backgroundColor: hud.healProgress > 0 ? '#10b981' : '#f59e0b',
              }}
            />
          </div>
        </div>
      )}

      {/* Bottom Unified Combat HUD */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 w-[min(780px,95vw)]">
        <div className="w-full flex flex-wrap md:flex-nowrap items-end justify-between gap-3">
          {/* Quick Utility Buttons (Medkit & Gloo Wall) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAction('medkit')}
              className="pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-lg border border-white/15 hover:bg-white/10 transition-colors"
              style={{ backgroundColor: 'rgba(11, 19, 25, 0.86)' }}
            >
              <Heart className="w-4 h-4 text-emerald-400" />
              <div className="flex flex-col items-start leading-none">
                <span className="text-[10px] text-slate-400">Medkit (F)</span>
                <span className="font-mono text-sm font-bold text-white tabular-nums">{hud.medkits}</span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onAction('gloo')}
              className="pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-lg border border-sky-400/40 hover:bg-sky-500/20 transition-colors"
              style={{ backgroundColor: 'rgba(11, 19, 25, 0.86)' }}
            >
              <Shield className="w-4 h-4 text-sky-400" />
              <div className="flex flex-col items-start leading-none">
                <span className="text-[10px] text-slate-400">Gloo (Q)</span>
                <span className="font-mono text-sm font-bold text-sky-300 tabular-nums">{hud.glooWalls}</span>
              </div>
            </button>
          </div>

          {/* Center Health + Shield + Vehicle Speed */}
          <div
            className="flex-1 min-w-[220px] max-w-[320px] px-4 py-2.5 rounded-lg border border-white/15"
            style={{ backgroundColor: 'rgba(11, 19, 25, 0.86)' }}
          >
            {hud.inVehicle ? (
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-amber-300">4x4 Tactical Jeep</span>
                <span className="font-display text-lg font-bold text-white tabular-nums">
                  {hud.vehicleSpeedKmh} km/h
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-sky-300 w-7 tabular-nums">{hud.shield}</span>
                  <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-sky-400"
                      style={{ width: `${shieldPct}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-white w-7 tabular-nums">{hud.hp}</span>
                  <div className="flex-1 h-2.5 bg-slate-800 rounded-sm overflow-hidden">
                    <div
                      className="h-full"
                      style={{
                        width: `${hpPct}%`,
                        backgroundColor: hpPct > 40 ? '#10b981' : '#ef4444',
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Weapon Slots */}
          <div className="flex items-center gap-1.5">
            {hud.slots.map((slot, idx) => {
              const def = WEAPONS[slot.id];
              const isActive = slot.id === hud.activeWeapon;
              return (
                <button
                  key={slot.id}
                  type="button"
                  disabled={!slot.owned}
                  onClick={() => onSelectWeapon(slot.id)}
                  className={`pointer-events-auto px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                    !slot.owned
                      ? 'opacity-35 border-white/10'
                      : isActive
                        ? 'border-amber-400 text-white'
                        : 'border-white/15 text-slate-300 hover:border-white/35'
                  }`}
                  style={{
                    backgroundColor: isActive
                      ? 'rgba(180, 83, 9, 0.42)'
                      : 'rgba(11, 19, 25, 0.86)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-mono text-slate-400">{idx + 1}</span>
                    <span className="font-display font-semibold">{def.name}</span>
                  </div>
                  <div className="font-mono text-xs tabular-nums mt-0.5">
                    {slot.owned ? `${slot.mag}/${slot.reserve}` : 'Locked'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Subtle single-line controls legend */}
        <div className="hidden sm:flex items-center gap-3 text-[11px] text-white/80" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}>
          <span>WASD Move</span>
          <span>·</span>
          <span>Mouse Aim & Fire</span>
          <span>·</span>
          <span>Right-Click / Z Scope</span>
          <span>·</span>
          <span>R Reload ({activeSlot.mag}/{activeSlot.reserve})</span>
          <span>·</span>
          <span>Q Gloo</span>
          <span>·</span>
          <span>F Medkit</span>
          <span>·</span>
          <span>E Jeep</span>
          <span>·</span>
          <span>Shift Sprint</span>
        </div>
      </div>

      {/* Pointer Lock hint chip when not locked during play */}
      {hud.phase === 'playing' && !hud.pointerLocked && (
        <div className="fixed bottom-24 right-4 hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded border border-white/15 text-[11px] text-slate-200" style={{ backgroundColor: 'rgba(11, 19, 25, 0.84)' }}>
          <Crosshair className="w-3.5 h-3.5 text-amber-400" />
          <span>Click viewport to lock aim</span>
        </div>
      )}
    </div>
  );
}
