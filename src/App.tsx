import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Coins, RotateCcw, Trophy } from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { SolarisEngine } from './game/engine.ts';
import type {
  HudSnapshot,
  LeaderboardRow,
  MatchHistoryRow,
  MatchResultSummary,
  PlayerProfileDto,
} from './game/types.ts';
import {
  isSkinId,
  isWeaponId,
  WEAPONS,
  type SkinId,
  type WeaponId,
} from './shared/catalog.ts';
import { GameHud } from './components/GameHud.tsx';
import { LobbyOverlay } from './components/LobbyOverlay.tsx';

function formatSurvival(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolarisEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [profile, setProfile] = useState<PlayerProfileDto | null>(null);
  const [matches, setMatches] = useState<MatchHistoryRow[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [selectedSkin, setSelectedSkin] = useState<SkinId>('solar_ranger');
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('m4a1');
  const [sensitivity, setSensitivity] = useState(1.0);
  const [callsignDraft, setCallsignDraft] = useState('Survivor');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lastEarnedCoins, setLastEarnedCoins] = useState<number | null>(null);
  const [savingMatch, setSavingMatch] = useState(false);

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await fetch('/api/leaderboard');
      if (!res.ok) return;
      const data = (await res.json()) as { entries?: LeaderboardRow[] };
      if (Array.isArray(data.entries)) {
        setLeaderboard(data.entries);
      }
    } catch {
      // ignore initial offline blip
    }
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      setErrorBanner(null);
      const res = await authFetch('/api/profile');
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorBanner(err.error ?? 'Could not load your saved profile.');
        return;
      }
      const data = (await res.json()) as {
        profile: PlayerProfileDto;
        matches: MatchHistoryRow[];
      };
      setProfile(data.profile);
      setMatches(data.matches ?? []);
      setCallsignDraft(data.profile.callsign);
      if (isSkinId(data.profile.equippedSkin)) {
        setSelectedSkin(data.profile.equippedSkin);
      }
      if (isWeaponId(data.profile.equippedWeapon)) {
        setSelectedWeapon(data.profile.equippedWeapon);
      }
      setSensitivity(data.profile.sensitivity);
      engineRef.current?.setLobbyPreview(
        isSkinId(data.profile.equippedSkin) ? data.profile.equippedSkin : 'solar_ranger',
        isWeaponId(data.profile.equippedWeapon) ? data.profile.equippedWeapon : 'm4a1',
      );
      engineRef.current?.setSensitivity(data.profile.sensitivity);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not load profile.');
    }
  }, []);

  const handleMatchEnd = useCallback(
    async (summary: MatchResultSummary) => {
      setLastEarnedCoins(null);
      if (!auth.currentUser) return;
      setSavingMatch(true);
      try {
        const res = await authFetch('/api/matches', {
          method: 'POST',
          body: JSON.stringify({
            placement: summary.placement,
            totalPlayers: summary.totalPlayers,
            kills: summary.kills,
            headshots: summary.headshots,
            damage: summary.damage,
            survivalSeconds: summary.survivalSeconds,
            favoriteWeapon: summary.favoriteWeapon,
          }),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          setErrorBanner(err.error ?? 'Could not save match result.');
          return;
        }
        const data = (await res.json()) as {
          coinsEarned: number;
          profile: PlayerProfileDto;
          matches: MatchHistoryRow[];
        };
        setLastEarnedCoins(data.coinsEarned);
        setProfile(data.profile);
        setMatches(data.matches ?? []);
        loadLeaderboard();
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Failed to save match.');
      } finally {
        setSavingMatch(false);
      }
    },
    [loadLeaderboard],
  );

  const matchEndRef = useRef(handleMatchEnd);
  matchEndRef.current = handleMatchEnd;

  // Mount Three.js engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new SolarisEngine(
      mountRef.current,
      (snapshot) => setHud(snapshot),
      (summary) => {
        void matchEndRef.current(summary);
      },
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Auth state & initial leaderboard
  useEffect(() => {
    void loadLeaderboard();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        void loadProfile();
      } else {
        setProfile(null);
        setMatches([]);
      }
    });
    return unsub;
  }, [loadLeaderboard, loadProfile]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setErrorBanner(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed')) {
        setErrorBanner(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setProfile(null);
    setMatches([]);
  };

  const handlePlay = () => {
    setErrorBanner(null);
    setLastEarnedCoins(null);
    engineRef.current?.startMatch({
      skinId: selectedSkin,
      startingWeapon: selectedWeapon,
      sensitivity,
      callsign: profile?.callsign ?? callsignDraft ?? 'Survivor',
    });
  };

  const handleSaveLoadout = async (updates: {
    callsign?: string;
    equippedSkin?: SkinId;
    equippedWeapon?: WeaponId;
    sensitivity?: number;
  }) => {
    setErrorBanner(null);
    try {
      const res = await authFetch('/api/loadout', {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      const data = (await res.json()) as { profile?: PlayerProfileDto; error?: string };
      if (!res.ok || !data.profile) {
        setErrorBanner(data.error ?? 'Could not save loadout.');
        return;
      }
      setProfile(data.profile);
      setCallsignDraft(data.profile.callsign);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not save loadout.');
    }
  };

  const handleUnlockSkin = async (skinId: SkinId) => {
    setErrorBanner(null);
    try {
      const res = await authFetch('/api/locker/unlock', {
        method: 'POST',
        body: JSON.stringify({ skinId }),
      });
      const data = (await res.json()) as { profile?: PlayerProfileDto; error?: string };
      if (!res.ok || !data.profile) {
        setErrorBanner(data.error ?? 'Could not unlock outfit.');
        return;
      }
      setProfile(data.profile);
      setSelectedSkin(skinId);
      engineRef.current?.setLobbyPreview(skinId, selectedWeapon);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not unlock outfit.');
    }
  };

  const phase = hud?.phase ?? 'lobby';
  const lastMatch = hud?.lastMatch ?? null;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b1319]">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Lobby View */}
      {phase === 'lobby' && (
        <LobbyOverlay
          signedIn={Boolean(user)}
          authBusy={authBusy}
          profile={profile}
          leaderboard={leaderboard}
          matches={matches}
          selectedSkin={selectedSkin}
          selectedWeapon={selectedWeapon}
          sensitivity={sensitivity}
          callsignDraft={callsignDraft}
          errorBanner={errorBanner}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onPlay={handlePlay}
          onPreviewSkin={(skin) => {
            setSelectedSkin(skin);
            engineRef.current?.setLobbyPreview(skin, selectedWeapon);
          }}
          onPreviewWeapon={(w) => {
            setSelectedWeapon(w);
            engineRef.current?.setLobbyPreview(selectedSkin, w);
          }}
          onSaveLoadout={handleSaveLoadout}
          onUnlockSkin={handleUnlockSkin}
          onSensitivityChange={(val) => {
            setSensitivity(val);
            engineRef.current?.setSensitivity(val);
          }}
          onCallsignDraftChange={setCallsignDraft}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud && (phase === 'dropping' || phase === 'playing') && (
        <GameHud
          hud={hud}
          onSelectWeapon={(w) => engineRef.current?.selectWeapon(w)}
          onAction={(a) => engineRef.current?.triggerAction(a)}
          onToggleMute={() => engineRef.current?.setMuted(!hud.muted)}
          onReturnLobby={() => engineRef.current?.returnToLobby()}
        />
      )}

      {/* Match End / Victory Summary */}
      {(phase === 'victory' || phase === 'eliminated') && lastMatch && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(6, 11, 16, 0.78)' }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-white/15 p-6 text-center"
            style={{ backgroundColor: 'rgba(13, 22, 30, 0.96)' }}
          >
            <div className="flex justify-center mb-2">
              {lastMatch.isVictory ? (
                <Trophy className="w-10 h-10 text-amber-400" />
              ) : (
                <span className="font-display text-3xl font-bold text-red-400 tabular-nums">
                  #{lastMatch.placement}
                </span>
              )}
            </div>
            <h2 className="font-display text-3xl font-bold text-white tracking-wide">
              {lastMatch.isVictory ? 'Victory Royale' : 'Eliminated'}
            </h2>
            <p className="text-xs text-slate-400 mt-1 tabular-nums">
              Placed #{lastMatch.placement} of {lastMatch.totalPlayers} · Survived{' '}
              {formatSurvival(lastMatch.survivalSeconds)}
            </p>

            <div className="grid grid-cols-3 gap-3 my-6 py-4 border-y border-white/10">
              <div>
                <div className="text-[11px] text-slate-400">Elims</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">
                  {lastMatch.kills}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Headshots</div>
                <div className="font-display text-2xl font-bold text-amber-400 tabular-nums">
                  {lastMatch.headshots}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Damage</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">
                  {lastMatch.damage}
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-300 mb-5">
              Top Weapon: <span className="font-semibold text-white">{WEAPONS[lastMatch.favoriteWeapon].name}</span>
              {savingMatch && <span className="ml-2 text-slate-400">Saving result...</span>}
              {!savingMatch && lastEarnedCoins !== null && (
                <span className="ml-2 inline-flex items-center gap-1 font-mono text-amber-400 tabular-nums">
                  <Coins className="w-3.5 h-3.5" />+{lastEarnedCoins} coins saved
                </span>
              )}
              {!user && (
                <span className="block mt-1 text-slate-400">
                  Sign in from the lobby to save matches and rank on the leaderboard.
                </span>
              )}
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handlePlay}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-sm font-bold"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToLobby()}
                className="px-5 py-2.5 rounded-lg border border-white/15 text-sm font-medium text-slate-200 hover:bg-white/10"
              >
                Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
