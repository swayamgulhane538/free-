import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  getLeaderboard,
  getMatchHistoryForUser,
  getOrCreateUser,
  recordMatchResult,
  unlockSkinForUser,
  updateLoadout,
} from './src/db/repository.ts';
import { isSkinId, isWeaponId } from './src/shared/catalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

app.use(express.json({ limit: '64kb' }));

// Public health check (no DB probe on startup)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Public leaderboard read
app.get('/api/leaderboard', async (_req: Request, res: Response) => {
  try {
    const entries = await getLeaderboard();
    res.json({ entries });
  } catch (error: unknown) {
    console.error('Failed to fetch leaderboard:', error);
    const message = error instanceof Error ? error.message : 'Failed to fetch leaderboard';
    res.status(500).json({ error: message });
  }
});

// Authenticated player profile (atomic upsert)
app.get('/api/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const profile = await getOrCreateUser(uid, email, displayName);
    const history = await getMatchHistoryForUser(uid);
    res.json({ profile, matches: history });
  } catch (error: unknown) {
    console.error('Failed to fetch profile:', error);
    const message = error instanceof Error ? error.message : 'Failed to fetch profile';
    res.status(500).json({ error: message });
  }
});

// Update callsign / weapon / skin / sensitivity
app.put('/api/loadout', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    await getOrCreateUser(uid, email);

    const body = req.body as Record<string, unknown>;
    const profile = await updateLoadout(uid, {
      callsign: typeof body.callsign === 'string' ? body.callsign : undefined,
      equippedSkin: typeof body.equippedSkin === 'string' ? body.equippedSkin : undefined,
      equippedWeapon: typeof body.equippedWeapon === 'string' ? body.equippedWeapon : undefined,
      sensitivity: typeof body.sensitivity === 'number' ? body.sensitivity : undefined,
    });
    res.json({ profile });
  } catch (error: unknown) {
    console.error('Failed to update loadout:', error);
    const message = error instanceof Error ? error.message : 'Failed to update loadout';
    const isClientError =
      message.includes('Invalid') ||
      message.includes('Callsign') ||
      message.includes('Unlock');
    res.status(isClientError ? 400 : 500).json({ error: message });
  }
});

// Unlock cosmetic skin using earned coins
app.post('/api/locker/unlock', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    await getOrCreateUser(uid, email);

    const skinId = (req.body as Record<string, unknown>).skinId;
    if (!isSkinId(skinId)) {
      res.status(400).json({ error: 'Invalid skin selection.' });
      return;
    }

    const profile = await unlockSkinForUser(uid, skinId);
    res.json({ profile });
  } catch (error: unknown) {
    console.error('Failed to unlock skin:', error);
    const message = error instanceof Error ? error.message : 'Failed to unlock outfit';
    res.status(message.includes('Not enough coins') ? 400 : 500).json({ error: message });
  }
});

// Record completed battle royale match
app.post('/api/matches', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    await getOrCreateUser(uid, email);

    const body = req.body as Record<string, unknown>;
    const totalPlayers = clampInt(body.totalPlayers, 2, 64, 16);
    const placement = clampInt(body.placement, 1, totalPlayers, totalPlayers);
    const kills = clampInt(body.kills, 0, totalPlayers - 1, 0);
    const headshots = clampInt(body.headshots, 0, kills * 5 + 20, 0);
    const damage = clampInt(body.damage, 0, 10000, 0);
    const survivalSeconds = clampInt(body.survivalSeconds, 0, 3600, 0);
    const favoriteWeapon = isWeaponId(body.favoriteWeapon) ? body.favoriteWeapon : 'm4a1';

    const result = await recordMatchResult(uid, {
      placement,
      totalPlayers,
      kills,
      headshots,
      damage,
      survivalSeconds,
      favoriteWeapon,
    });
    const history = await getMatchHistoryForUser(uid);
    res.status(201).json({ ...result, matches: history });
  } catch (error: unknown) {
    console.error('Failed to save match:', error);
    const message = error instanceof Error ? error.message : 'Failed to save match';
    res.status(500).json({ error: message });
  }
});

// List player's match history
app.get('/api/matches', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const rows = await getMatchHistoryForUser(uid);
    res.json({ matches: rows });
  } catch (error: unknown) {
    console.error('Failed to fetch matches:', error);
    const message = error instanceof Error ? error.message : 'Failed to fetch matches';
    res.status(500).json({ error: message });
  }
});

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Solaris Drop server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
