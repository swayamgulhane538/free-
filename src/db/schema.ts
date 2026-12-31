// src/db/schema.ts
import { relations } from 'drizzle-orm';
import {
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  callsign: text('callsign').notNull(),
  equippedSkin: text('equipped_skin').notNull().default('solar_ranger'),
  equippedWeapon: text('equipped_weapon').notNull().default('m4a1'),
  sensitivity: real('sensitivity').notNull().default(1.0),
  coins: integer('coins').notNull().default(300),
  totalMatches: integer('total_matches').notNull().default(0),
  totalWins: integer('total_wins').notNull().default(0),
  totalKills: integer('total_kills').notNull().default(0),
  totalDamage: integer('total_damage').notNull().default(0),
  bestPlacement: integer('best_placement').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const matches = pgTable('matches', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  placement: integer('placement').notNull(),
  totalPlayers: integer('total_players').notNull().default(16),
  kills: integer('kills').notNull().default(0),
  headshots: integer('headshots').notNull().default(0),
  damage: integer('damage').notNull().default(0),
  survivalSeconds: integer('survival_seconds').notNull().default(0),
  favoriteWeapon: text('favorite_weapon').notNull().default('m4a1'),
  coinsEarned: integer('coins_earned').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const unlockedSkins = pgTable(
  'unlocked_skins',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    skinId: text('skin_id').notNull(),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('unlocked_skins_user_skin_idx').on(table.userId, table.skinId)],
);

export const usersRelations = relations(users, ({ many }) => ({
  matches: many(matches),
  unlockedSkins: many(unlockedSkins),
}));

export const matchesRelations = relations(matches, ({ one }) => ({
  player: one(users, {
    fields: [matches.userId],
    references: [users.id],
  }),
}));

export const unlockedSkinsRelations = relations(unlockedSkins, ({ one }) => ({
  player: one(users, {
    fields: [unlockedSkins.userId],
    references: [users.id],
  }),
}));
