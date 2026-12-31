// src/db/repository.ts
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { matches, unlockedSkins, users } from './schema.ts';
import {
  isSkinId,
  isWeaponId,
  SKIN_MAP,
  type SkinId,
  type WeaponId,
} from '../shared/catalog.ts';

const DEFAULT_SKIN: SkinId = 'solar_ranger';

function sanitizeCallsign(input: string | undefined, email: string): string {
  const raw = (input && input.trim()) || email.split('@')[0] || 'Survivor';
  return raw.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 20) || 'Survivor';
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const defaultCallsign = sanitizeCallsign(displayName, email);
    const [user] = await db
      .insert(users)
      .values({
        uid,
        email,
        callsign: defaultCallsign,
        equippedSkin: DEFAULT_SKIN,
        equippedWeapon: 'm4a1',
        sensitivity: 1.0,
        coins: 300,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db
      .insert(unlockedSkins)
      .values({ userId: user.id, skinId: DEFAULT_SKIN })
      .onConflictDoNothing();

    const skinRows = await db
      .select({ skinId: unlockedSkins.skinId })
      .from(unlockedSkins)
      .where(eq(unlockedSkins.userId, user.id));

    return {
      ...user,
      unlockedSkins: skinRows.map((r) => r.skinId),
    };
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Could not load player profile.', { cause: error });
  }
}

export async function updateLoadout(
  uid: string,
  payload: {
    callsign?: string;
    equippedSkin?: string;
    equippedWeapon?: string;
    sensitivity?: number;
  },
) {
  try {
    const [user] = await db.select().from(users).where(eq(users.uid, uid));
    if (!user) {
      throw new Error('Profile not found.');
    }

    const updates: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (typeof payload.callsign === 'string') {
      const cleaned = sanitizeCallsign(payload.callsign, user.email);
      if (cleaned.length < 2) {
        throw new Error('Callsign must be at least 2 characters.');
      }
      updates.callsign = cleaned;
    }

    if (payload.equippedWeapon !== undefined) {
      if (!isWeaponId(payload.equippedWeapon)) {
        throw new Error('Invalid weapon selection.');
      }
      updates.equippedWeapon = payload.equippedWeapon;
    }

    if (payload.equippedSkin !== undefined) {
      if (!isSkinId(payload.equippedSkin)) {
        throw new Error('Invalid skin selection.');
      }
      const owned = await db
        .select({ id: unlockedSkins.id })
        .from(unlockedSkins)
        .where(
          and(eq(unlockedSkins.userId, user.id), eq(unlockedSkins.skinId, payload.equippedSkin)),
        );
      if (owned.length === 0 && SKIN_MAP[payload.equippedSkin].cost > 0) {
        throw new Error('Unlock this outfit in the Locker before equipping.');
      }
      updates.equippedSkin = payload.equippedSkin;
    }

    if (typeof payload.sensitivity === 'number' && Number.isFinite(payload.sensitivity)) {
      updates.sensitivity = Math.min(2.5, Math.max(0.3, Number(payload.sensitivity.toFixed(2))));
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, user.id))
      .returning();

    const skinRows = await db
      .select({ skinId: unlockedSkins.skinId })
      .from(unlockedSkins)
      .where(eq(unlockedSkins.userId, user.id));

    return {
      ...updated,
      unlockedSkins: skinRows.map((r) => r.skinId),
    };
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes('Callsign') ||
      error.message.includes('Invalid') ||
      error.message.includes('Unlock') ||
      error.message.includes('Profile not found')
    )) {
      throw error;
    }
    console.error('Database loadout update failed:', error);
    throw new Error('Could not save loadout settings.', { cause: error });
  }
}

export async function unlockSkinForUser(uid: string, skinId: SkinId) {
  const skinDef = SKIN_MAP[skinId];
  try {
    return await db.transaction(async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.uid, uid));
      if (!user) throw new Error('Profile not found.');

      const existing = await tx
        .select({ id: unlockedSkins.id })
        .from(unlockedSkins)
        .where(and(eq(unlockedSkins.userId, user.id), eq(unlockedSkins.skinId, skinId)));

      if (existing.length > 0) {
        const allSkins = await tx
          .select({ skinId: unlockedSkins.skinId })
          .from(unlockedSkins)
          .where(eq(unlockedSkins.userId, user.id));
        return { ...user, unlockedSkins: allSkins.map((s) => s.skinId) };
      }

      if (user.coins < skinDef.cost) {
        throw new Error('Not enough coins to unlock this outfit.');
      }

      const [updatedUser] = await tx
        .update(users)
        .set({
          coins: sql`${users.coins} - ${skinDef.cost}`,
          equippedSkin: skinId,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id))
        .returning();

      await tx.insert(unlockedSkins).values({
        userId: user.id,
        skinId,
      });

      const allSkins = await tx
        .select({ skinId: unlockedSkins.skinId })
        .from(unlockedSkins)
        .where(eq(unlockedSkins.userId, user.id));

      return {
        ...updatedUser,
        unlockedSkins: allSkins.map((s) => s.skinId),
      };
    });
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes('Not enough coins') ||
      error.message.includes('Profile not found')
    )) {
      throw error;
    }
    console.error('Database skin unlock failed:', error);
    throw new Error('Could not unlock outfit right now.', { cause: error });
  }
}

export interface RecordMatchInput {
  placement: number;
  totalPlayers: number;
  kills: number;
  headshots: number;
  damage: number;
  survivalSeconds: number;
  favoriteWeapon: WeaponId;
}

export async function recordMatchResult(uid: string, input: RecordMatchInput) {
  const isWin = input.placement === 1;
  const coinsEarned = Math.min(
    450,
    Math.max(
      15,
      (isWin ? 120 : Math.max(10, (input.totalPlayers - input.placement) * 5)) +
        input.kills * 22 +
        input.headshots * 10 +
        Math.floor(input.survivalSeconds / 20),
    ),
  );

  try {
    return await db.transaction(async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.uid, uid));
      if (!user) throw new Error('Profile not found.');

      const [matchRow] = await tx
        .insert(matches)
        .values({
          userId: user.id,
          placement: input.placement,
          totalPlayers: input.totalPlayers,
          kills: input.kills,
          headshots: input.headshots,
          damage: input.damage,
          survivalSeconds: input.survivalSeconds,
          favoriteWeapon: input.favoriteWeapon,
          coinsEarned,
        })
        .returning();

      const nextBestPlacement =
        user.bestPlacement === 0
          ? input.placement
          : Math.min(user.bestPlacement, input.placement);

      const [updatedUser] = await tx
        .update(users)
        .set({
          coins: sql`${users.coins} + ${coinsEarned}`,
          totalMatches: sql`${users.totalMatches} + 1`,
          totalWins: isWin ? sql`${users.totalWins} + 1` : user.totalWins,
          totalKills: sql`${users.totalKills} + ${input.kills}`,
          totalDamage: sql`${users.totalDamage} + ${input.damage}`,
          bestPlacement: nextBestPlacement,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id))
        .returning();

      const skinRows = await tx
        .select({ skinId: unlockedSkins.skinId })
        .from(unlockedSkins)
        .where(eq(unlockedSkins.userId, user.id));

      return {
        match: matchRow,
        coinsEarned,
        profile: {
          ...updatedUser,
          unlockedSkins: skinRows.map((s) => s.skinId),
        },
      };
    });
  } catch (error) {
    console.error('Database match save failed:', error);
    throw new Error('Could not save match result.', { cause: error });
  }
}

export async function getMatchHistoryForUser(uid: string) {
  try {
    return await db
      .select({
        id: matches.id,
        placement: matches.placement,
        totalPlayers: matches.totalPlayers,
        kills: matches.kills,
        headshots: matches.headshots,
        damage: matches.damage,
        survivalSeconds: matches.survivalSeconds,
        favoriteWeapon: matches.favoriteWeapon,
        coinsEarned: matches.coinsEarned,
        createdAt: matches.createdAt,
      })
      .from(matches)
      .innerJoin(users, eq(matches.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(matches.createdAt))
      .limit(20);
  } catch (error) {
    console.error('Database match history query failed:', error);
    throw new Error('Could not load match history.', { cause: error });
  }
}

export async function getLeaderboard() {
  try {
    return await db
      .select({
        id: users.id,
        callsign: users.callsign,
        equippedSkin: users.equippedSkin,
        totalWins: users.totalWins,
        totalKills: users.totalKills,
        totalMatches: users.totalMatches,
        totalDamage: users.totalDamage,
        bestPlacement: users.bestPlacement,
      })
      .from(users)
      .where(gt(users.totalMatches, 0))
      .orderBy(desc(users.totalWins), desc(users.totalKills), desc(users.totalDamage))
      .limit(25);
  } catch (error) {
    console.error('Database leaderboard query failed:', error);
    throw new Error('Could not load leaderboard.', { cause: error });
  }
}
