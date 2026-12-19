// The save document: what the client sends and the server stores as `saves.data` (GDD §6.2, §7.3; agreed in
// #145). The zod schema is the only definition; the type is derived from it and the server validates with it.
// Only the shape is checked here. Values that break the game rules (more chickens than places, too many eggs)
// still parse: the server accepts such a save and flags the account instead (§6.2).

import { z } from 'zod';
import { BALANCE, type UnitKind } from './data/balance.js';
import { FEED_PRICE_SECONDS } from './progression.js';
import { emptyCounts } from './units.js';

/** Format of the document. Bump it and add a migration when a field is added, removed or changes meaning. */
export const SAVE_SCHEMA_VERSION = 1;

/** Cloud autosave cadence (GDD §6.2); also save on tab close and visibilitychange. */
export const AUTOSAVE_INTERVAL_MS = 15_000;

export type FeedId = keyof typeof FEED_PRICE_SECONDS;

const FEED_IDS = Object.keys(FEED_PRICE_SECONDS) as [FeedId, ...FeedId[]];

/** Eggs, XP and golden eggs: finite, never negative, may grow past 10^18 (§7.1) */
const amount = z.number().nonnegative();
const count = z.int().nonnegative();
/** Milliseconds since the Unix epoch */
const timestamp = z.int().nonnegative();
/** Upgrades, achievements and hints are string ids from their data files */
const id = z.string().min(1).max(64);
/** Room for the achievements of newer versions of the game on top of the 24 of §6.3 */
export const MAX_ACHIEVEMENT_IDS = 100;

const levelCounts = (kind: UnitKind) => z.array(count).length(BALANCE[kind].maxLevel).readonly();
const level = (kind: UnitKind, min: number) => z.int().min(min).max(BALANCE[kind].maxLevel);

export const saveGameSchema = z.object({
  schemaVersion: z.literal(SAVE_SCHEMA_VERSION),

  // This round; reset by prestige (§4.3)
  eggs: amount,
  /** Units owned per level, index 0 is Level 1 */
  units: z.object({ chicken: levelCounts('chicken'), clicker: levelCounts('clicker') }),
  /** Level 1 units bought this round: n in the price formula (§3.6) */
  bought: z.object({ chicken: count, clicker: count }),
  /** Highest level reached this round; a Level 6 chicken makes prestige possible even if it died (§4.2) */
  runMaxLevel: z.object({ chicken: level('chicken', 1), clicker: level('clicker', 0) }),

  feed: z.object({
    /** The seed is saved at purchase, before the result is shown, so reloading cannot change it (§3.8) */
    active: z.object({ id: z.enum(FEED_IDS), seed: count, endsAt: timestamp }).nullable(),
    /** The cooldown runs on real time, offline too (§3.8) */
    cooldownEndsAt: timestamp.nullable(),
  }),

  // Kept by prestige
  xp: amount,
  goldenEggs: amount,
  /** Bought tier per upgrade id; upgrades not bought yet are left out (§4.1) */
  upgrades: z.record(id, z.int().min(1)),
  prestigePointsTaken: count,
  prestigeCount: count,

  // All-time counters (§6.3)
  manualClicks: count,
  merges: count,
  maxChickenLevel: level('chicken', 1),

  /** At most a few times the list of the game (§6.3), so a save cannot carry an endless list */
  achievements: z.array(id).max(MAX_ACHIEVEMENT_IDS),
  hintsShown: z.array(id),

  settings: z.object({ sound: z.boolean(), music: z.boolean(), hints: z.boolean() }),
});

export type SaveGame = z.infer<typeof saveGameSchema>;

/**
 * The save of a new account: one Level 1 chicken and nothing else (§1). The server creates it together with the
 * account at version 0, so loading always returns a save (#145).
 */
export function newSave(): SaveGame {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    eggs: 0,
    units: { chicken: emptyCounts('chicken').with(0, 1), clicker: emptyCounts('clicker') },
    bought: { chicken: 0, clicker: 0 },
    runMaxLevel: { chicken: 1, clicker: 0 },
    feed: { active: null, cooldownEndsAt: null },
    xp: 0,
    goldenEggs: 0,
    upgrades: {},
    prestigePointsTaken: 0,
    prestigeCount: 0,
    manualClicks: 0,
    merges: 0,
    maxChickenLevel: 1,
    achievements: [],
    hintsShown: [],
    settings: { sound: true, music: true, hints: true },
  };
}
