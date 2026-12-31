import { useState } from 'react';
import {
  Coins,
  LogOut,
  Play,
  Shield,
  Trophy,
  User as UserIcon,
} from 'lucide-react';
import {
  SKIN_MAP,
  SKINS,
  WEAPON_ORDER,
  WEAPONS,
  type SkinId,
  type WeaponId,
} from '../shared/catalog.ts';
import type {
  LeaderboardRow,
  MatchHistoryRow,
  PlayerProfileDto,
} from '../game/types.ts';

type LobbyTab = 'play' | 'locker' | 'leaderboard' | 'history';

interface LobbyOverlayProps {
  signedIn: boolean;
  authBusy: boolean;
  profile: PlayerProfileDto | null;
  leaderboard: LeaderboardRow[];
  matches: MatchHistoryRow[];
  selectedSkin: SkinId;
  selectedWeapon: WeaponId;
  sensitivity: number;
  callsignDraft: string;
  errorBanner: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onPlay: () => void;
  onPreviewSkin: (skinId: SkinId) => void;
  onPreviewWeapon: (weaponId: WeaponId) => void;
  onSaveLoadout: (updates: {
    callsign?: string;
    equippedSkin?: SkinId;
    equippedWeapon?: WeaponId;
    sensitivity?: number;
  }) => Promise<void>;
  onUnlockSkin: (skinId: SkinId) => Promise<void>;
  onSensitivityChange: (val: number) => void;
  onCallsignDraftChange: (val: string) => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

export function LobbyOverlay({
  signedIn,
  authBusy,
  profile,
  leaderboard,
  matches,
  selectedSkin,
  selectedWeapon,
  sensitivity,
  callsignDraft,
  errorBanner,
  onSignIn,
  onSignOut,
  onPlay,
  onPreviewSkin,
  onPreviewWeapon,
  onSaveLoadout,
  onUnlockSkin,
  onSensitivityChange,
  onCallsignDraftChange,
}: LobbyOverlayProps) {
  const [tab, setTab] = useState<LobbyTab>('play');
  const [saving, setSaving] = useState(false);

  const unlockedSet = new Set<string>(profile?.unlockedSkins ?? ['solar_ranger']);
  const coins = profile?.coins ?? 0;

  const handleEquipOrUnlock = async (skinId: SkinId) => {
    onPreviewSkin(skinId);
    if (!signedIn) return;
    setSaving(true);
    try {
      if (unlockedSet.has(skinId) || SKIN_MAP[skinId].cost === 0) {
        await onSaveLoadout({ equippedSkin: skinId });
      } else {
        await onUnlockSkin(skinId);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSelectWeapon = async (w: WeaponId) => {
    onPreviewWeapon(w);
    if (!signedIn) return;
    setSaving(true);
    try {
      await onSaveLoadout({ equippedWeapon: w });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Top Bar Contract: Brand — Nav Links — Primary Action */}
      <header
        className="pointer-events-auto flex items-center justify-between gap-8 px-6 py-4 border-b border-white/15"
        style={{ backgroundColor: 'rgba(11, 19, 25, 0.86)' }}
      >
        <div className="font-display text-xl font-bold tracking-wide text-white whitespace-nowrap shrink-0">
          Solaris Drop
        </div>

        <nav className="flex items-center gap-6 text-sm font-medium">
          {(
            [
              ['play', 'Deploy'],
              ['locker', 'Locker'],
              ['leaderboard', 'Leaderboard'],
              ['history', 'History'],
            ] as Array<[LobbyTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b-2 ${
                tab === id
                  ? 'text-amber-400 border-amber-400'
                  : 'text-slate-300 border-transparent hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-4 shrink-0">
          {signedIn && profile ? (
            <>
              <div className="hidden sm:flex items-center gap-3 text-xs text-slate-300 whitespace-nowrap">
                <span className="font-semibold text-white">{profile.callsign}</span>
                <span className="text-slate-500">·</span>
                <span className="inline-flex items-center gap-1 font-mono text-amber-400 tabular-nums">
                  <Coins className="w-3.5 h-3.5" />
                  {profile.coins}
                </span>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-slate-900 text-xs font-semibold hover:bg-slate-200 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <UserIcon className="w-3.5 h-3.5" />
              {authBusy ? 'Signing In...' : 'Sign In'}
            </button>
          )}
        </div>
      </header>

      {/* Error banner if API fails */}
      {errorBanner && (
        <div className="pointer-events-auto mx-auto mt-3 px-4 py-2 rounded-lg bg-red-950/90 border border-red-500/50 text-xs text-red-100">
          {errorBanner}
        </div>
      )}

      {/* Center / Main Area (transparent on Deploy tab so the 3D island & operative shine!) */}
      <div className="flex-1 flex items-center justify-center px-6 py-4 overflow-hidden">
        {tab === 'play' && (
          <div className="w-full max-w-[1200px] h-full flex items-end justify-between pb-6">
            <div className="pointer-events-auto max-w-md">
              <h1
                className="font-display text-5xl sm:text-6xl font-bold text-white leading-[1.02] tracking-tight"
                style={{
                  textShadow: '0 4px 24px rgba(0,0,0,0.65)',
                  textWrap: 'balance',
                }}
              >
                Last Operative Standing
              </h1>
              <p
                className="mt-3 text-sm sm:text-base text-slate-100/95 leading-relaxed"
                style={{ textShadow: '0 2px 10px rgba(0,0,0,0.8)' }}
              >
                Drop onto a 16-player tropical island. Loot weapons, drive 4x4 jeeps, deploy Gloo Wall cover, and outlast the shrinking Safe Zone.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onPlay}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-base font-bold tracking-wide transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Play Match
                </button>
                <div
                  className="flex items-center gap-3 text-xs text-slate-100"
                  style={{ textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}
                >
                  <span>{WEAPONS[selectedWeapon].name}</span>
                  <span>·</span>
                  <span>{SKIN_MAP[selectedSkin].name}</span>
                  <span>·</span>
                  <span>16 Players</span>
                </div>
              </div>
            </div>

            {/* Compact career stats summary when signed in */}
            {signedIn && profile && (
              <div
                className="pointer-events-auto hidden md:grid grid-cols-3 gap-5 px-5 py-4 rounded-lg border border-white/15"
                style={{ backgroundColor: 'rgba(11, 19, 25, 0.84)' }}
              >
                <div>
                  <div className="text-[11px] text-slate-400">Wins</div>
                  <div className="font-display text-2xl font-bold text-amber-400 tabular-nums">
                    {profile.totalWins}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Eliminations</div>
                  <div className="font-display text-2xl font-bold text-white tabular-nums">
                    {profile.totalKills}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Matches</div>
                  <div className="font-display text-2xl font-bold text-white tabular-nums">
                    {profile.totalMatches}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'locker' && (
          <div
            className="pointer-events-auto w-full max-w-[980px] max-h-[76vh] overflow-y-auto rounded-lg border border-white/15 p-6"
            style={{ backgroundColor: 'rgba(11, 19, 25, 0.92)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Locker & Loadout</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {signedIn
                    ? 'Changes save directly to your account.'
                    : 'Preview outfits now. Sign in to unlock skins and persist your loadout.'}
                </p>
              </div>
              {signedIn && (
                <div className="flex items-center gap-2 text-sm font-mono text-amber-400 tabular-nums">
                  <Coins className="w-4 h-4" />
                  <span>{coins} Coins</span>
                </div>
              )}
            </div>

            {/* Callsign & Aim Sensitivity */}
            <div className="grid sm:grid-cols-2 gap-6 py-5 border-b border-white/10">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Callsign
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={20}
                    value={callsignDraft}
                    onChange={(e) => onCallsignDraftChange(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400"
                    placeholder="Enter callsign"
                  />
                  <button
                    type="button"
                    disabled={!signedIn || saving}
                    onClick={() => onSaveLoadout({ callsign: callsignDraft })}
                    className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-40 whitespace-nowrap"
                  >
                    Save
                  </button>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-300">Mouse Sensitivity</span>
                  <span className="font-mono text-amber-400 tabular-nums">{sensitivity.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={2.4}
                  step={0.05}
                  value={sensitivity}
                  onChange={(e) => onSensitivityChange(Number(e.target.value))}
                  onMouseUp={() => signedIn && onSaveLoadout({ sensitivity })}
                  onTouchEnd={() => signedIn && onSaveLoadout({ sensitivity })}
                  className="w-full accent-amber-500"
                />
              </div>
            </div>

            {/* Starting Primary Weapon */}
            <div className="py-5 border-b border-white/10">
              <h3 className="font-display text-sm font-semibold text-white mb-3">
                Drop Weapon
              </h3>
              <div className="grid sm:grid-cols-4 gap-3">
                {WEAPON_ORDER.map((id) => {
                  const w = WEAPONS[id];
                  const active = selectedWeapon === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectWeapon(id)}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-white/10 bg-slate-900/70 hover:border-white/30'
                      }`}
                    >
                      <div className="font-display text-base font-bold text-white">{w.name}</div>
                      <div className="text-[11px] text-slate-400">{w.role}</div>
                      <div className="mt-2 flex items-center gap-2 text-[11px] font-mono text-slate-300 tabular-nums">
                        <span>DMG {w.damage}</span>
                        <span>·</span>
                        <span>MAG {w.magSize}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Operative Outfits */}
            <div className="pt-5">
              <h3 className="font-display text-sm font-semibold text-white mb-3">
                Operative Outfits
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {SKINS.map((skin) => {
                  const owned = skin.cost === 0 || unlockedSet.has(skin.id);
                  const equipped = selectedSkin === skin.id;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      disabled={saving}
                      onClick={() => handleEquipOrUnlock(skin.id)}
                      className={`p-4 rounded-lg border text-left transition-colors ${
                        equipped
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-white/10 bg-slate-900/70 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-white/20 shrink-0"
                            style={{ backgroundColor: skin.accentHex }}
                          />
                          <span className="font-display text-base font-bold text-white">
                            {skin.name}
                          </span>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-amber-400">
                          {equipped
                            ? 'Equipped'
                            : owned
                              ? 'Owned'
                              : `${skin.cost} coins`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5 leading-snug">
                        {skin.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'leaderboard' && (
          <div
            className="pointer-events-auto w-full max-w-[920px] max-h-[76vh] overflow-y-auto rounded-lg border border-white/15 p-6"
            style={{ backgroundColor: 'rgba(11, 19, 25, 0.92)' }}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-4">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-2xl font-bold text-white">Global Leaderboard</h2>
              </div>
              <span className="text-xs text-slate-400">Ranked by wins, then eliminations</span>
            </div>

            {leaderboard.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                No completed matches recorded yet. Sign in and finish your first match to claim #1.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-400 border-b border-white/10">
                      <th className="py-2.5 pr-4">Rank</th>
                      <th className="py-2.5 pr-4">Callsign</th>
                      <th className="py-2.5 pr-4">Outfit</th>
                      <th className="py-2.5 pr-4 text-right">Wins</th>
                      <th className="py-2.5 pr-4 text-right">Elims</th>
                      <th className="py-2.5 pr-4 text-right">Matches</th>
                      <th className="py-2.5 text-right">Best</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboard.map((row, idx) => (
                      <tr key={row.id} className="border-b border-white/5 hover:bg-white/5">
                        <td className="py-3 pr-4 font-mono font-bold text-amber-400 tabular-nums">
                          #{idx + 1}
                        </td>
                        <td className="py-3 pr-4 font-semibold text-white">{row.callsign}</td>
                        <td className="py-3 pr-4 text-xs text-slate-300">
                          {SKIN_MAP[row.equippedSkin as SkinId]?.name ?? row.equippedSkin}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-white tabular-nums">
                          {row.totalWins}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-slate-200 tabular-nums">
                          {row.totalKills}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-slate-300 tabular-nums">
                          {row.totalMatches}
                        </td>
                        <td className="py-3 text-right font-mono text-slate-300 tabular-nums">
                          #{row.bestPlacement}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'history' && (
          <div
            className="pointer-events-auto w-full max-w-[920px] max-h-[76vh] overflow-y-auto rounded-lg border border-white/15 p-6"
            style={{ backgroundColor: 'rgba(11, 19, 25, 0.92)' }}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-4">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-2xl font-bold text-white">Match History</h2>
              </div>
              {profile && (
                <span className="text-xs text-slate-400 tabular-nums">
                  {profile.totalMatches} matches played
                </span>
              )}
            </div>

            {!signedIn ? (
              <div className="py-12 text-center">
                <p className="text-sm text-slate-300 mb-4">
                  Sign in with Google to save your match results, eliminations, and coins.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400"
                >
                  Sign In
                </button>
              </div>
            ) : matches.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Your match history is empty. Hit Deploy to record your first drop.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-400 border-b border-white/10">
                      <th className="py-2.5 pr-4">Placement</th>
                      <th className="py-2.5 pr-4 text-right">Elims</th>
                      <th className="py-2.5 pr-4 text-right">Headshots</th>
                      <th className="py-2.5 pr-4 text-right">Damage</th>
                      <th className="py-2.5 pr-4">Weapon</th>
                      <th className="py-2.5 pr-4">Survived</th>
                      <th className="py-2.5 text-right">Coins</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matches.map((m) => (
                      <tr key={m.id} className="border-b border-white/5 hover:bg-white/5">
                        <td
                          className={`py-3 pr-4 font-display font-bold tabular-nums ${
                            m.placement === 1 ? 'text-amber-400' : 'text-white'
                          }`}
                        >
                          #{m.placement} / {m.totalPlayers}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-white tabular-nums">
                          {m.kills}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-slate-300 tabular-nums">
                          {m.headshots}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-slate-300 tabular-nums">
                          {m.damage}
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-300">
                          {WEAPONS[m.favoriteWeapon as WeaponId]?.name ?? m.favoriteWeapon}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-300 tabular-nums">
                          {formatDuration(m.survivalSeconds)}
                        </td>
                        <td className="py-3 text-right font-mono text-amber-400 tabular-nums">
                          +{m.coinsEarned}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
