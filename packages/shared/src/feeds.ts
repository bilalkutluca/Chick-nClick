// Feeds (GDD §3.8): timed boosts bought with eggs, with a chance of nothing or of a death. Everything is pure: the
// result comes from the seed stored in the save at purchase, so reloading cannot change it, and the server can
// recompute it. The draw order is fixed: draw 1 decides the outcome, draw 2 picks the chicken that dies.

import {
  FEED_COOLDOWN_SECONDS,
  FEED_DURATION_SECONDS,
  FEEDS,
  type FeedOutcomeSpec,
} from './data/feeds.js';
import type { Rng } from './production.js';
import type { FeedId, SaveGame } from './save.js';
import type { LevelCounts } from './units.js';

export type FeedState = SaveGame['feed'];
export type ActiveFeed = NonNullable<FeedState['active']>;

/** A deterministic generator (mulberry32) for a seed saved as a non-negative integer. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type FeedOutcome =
  | { kind: 'boost'; multiplier: number }
  | { kind: 'nothing' }
  /** `draw` in [0, 1) is the second draw: it picks which chicken dies (see `killChicken`) */
  | { kind: 'death'; draw: number };

/** The result of a feed for a seed. It depends on the feed and the seed alone. */
export function rollFeed(id: FeedId, seed: number): FeedOutcome {
  const rng = seededRng(seed);
  const roll = rng();
  let upTo = 0;
  const specs: readonly FeedOutcomeSpec[] = FEEDS[id].outcomes;
  for (const spec of specs) {
    upTo += spec.chance;
    if (roll < upTo) {
      if (spec.kind === 'boost') return { kind: 'boost', multiplier: spec.multiplier };
      return spec.kind === 'death' ? { kind: 'death', draw: rng() } : { kind: 'nothing' };
    }
  }
  // The chances add up to 1; the sum can be a hair below it in floating point
  return { kind: 'nothing' };
}

/** What a feed multiplies every click by: its boost, or 1 when it did nothing or killed a chicken. */
export function feedMultiplier(id: FeedId, seed: number): number {
  const outcome = rollFeed(id, seed);
  return outcome.kind === 'boost' ? outcome.multiplier : 1;
}

/**
 * One chicken dies: picked uniformly over the individual chickens, not over the levels. The last chicken never dies
 * (null). Returns the new counts and the level of the chicken that died.
 */
export function killChicken(
  counts: LevelCounts,
  draw: number,
): { counts: LevelCounts; level: number } | null {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total <= 1) return null;
  let index = Math.min(Math.floor(draw * total), total - 1);
  const level = counts.findIndex((count) => (index -= count) < 0);
  return { counts: counts.map((count, i) => (i === level ? count - 1 : count)), level: level + 1 };
}

/** The feed that is working at `now` (epoch ms), or null once it has ended. */
export function activeFeed(feed: FeedState, now: number): ActiveFeed | null {
  return feed.active !== null && now < feed.active.endsAt ? feed.active : null;
}

/** One feed at a time, then a cooldown: a feed can be bought when the cooldown is over (§3.8). */
export function canBuyFeed(feed: FeedState, now: number): boolean {
  return feed.cooldownEndsAt === null || now >= feed.cooldownEndsAt;
}

/** The feed state after buying a feed at `now`: it works for a minute, and the cooldown starts when it ends. */
export function startFeed(id: FeedId, seed: number, now: number): FeedState {
  const endsAt = now + FEED_DURATION_SECONDS * 1000;
  return { active: { id, seed, endsAt }, cooldownEndsAt: endsAt + FEED_COOLDOWN_SECONDS * 1000 };
}
