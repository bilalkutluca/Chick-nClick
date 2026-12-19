// The three feeds (GDD §3.8): what they can do and for how long. The prices are in progression.ts
// (FEED_PRICE_SECONDS, in seconds of reference income R). The chances and multipliers are the starting point of the
// balance simulation; the odds are shown to the player before buying.

import type { FeedId } from '../save.js';

/** One possible result of a feed. The chances of a feed add up to 1, in the order of the list. */
export type FeedOutcomeSpec =
  | { kind: 'boost'; multiplier: number; chance: number }
  | { kind: 'nothing'; chance: number }
  /** A random chicken dies (§3.8); the last chicken never does */
  | { kind: 'death'; chance: number };

/** A feed's effect lasts this long after buying it, whether or not it did anything (§3.8). */
export const FEED_DURATION_SECONDS = 60;
/** No new feed for this long after a feed ends; it runs on real time, offline too (§3.8). */
export const FEED_COOLDOWN_SECONDS = 180;

export const FEEDS: Readonly<Record<FeedId, { outcomes: readonly FeedOutcomeSpec[] }>> = {
  corn: { outcomes: [{ kind: 'boost', multiplier: 2, chance: 1 }] },
  worm: {
    outcomes: [
      { kind: 'boost', multiplier: 4, chance: 0.7 },
      { kind: 'nothing', chance: 0.3 },
    ],
  },
  mystery: {
    outcomes: [
      { kind: 'boost', multiplier: 10, chance: 0.5 },
      { kind: 'nothing', chance: 0.35 },
      { kind: 'death', chance: 0.15 },
    ],
  },
};
