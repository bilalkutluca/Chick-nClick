import { describe, expect, it } from 'vitest';
import {
  FEED_COOLDOWN_SECONDS,
  FEED_DURATION_SECONDS,
  FEED_PRICE_SECONDS,
  FEEDS,
  activeFeed,
  canBuyFeed,
  feedMultiplier,
  killChicken,
  rollFeed,
  seededRng,
  startFeed,
  type FeedId,
} from '../src/index.js';

const IDS = Object.keys(FEEDS) as FeedId[];
const SEEDS = Array.from({ length: 20_000 }, (_, i) => i * 211 + 7);
const share = (id: FeedId, kind: string) =>
  SEEDS.filter((seed) => rollFeed(id, seed).kind === kind).length / SEEDS.length;

describe('feed data (§3.8)', () => {
  it('has the three feeds of the design doc with chances that add up to 1', () => {
    expect(IDS).toEqual(['corn', 'worm', 'mystery']);
    expect(FEED_PRICE_SECONDS).toEqual({ corn: 20, worm: 80, mystery: 210 });
    for (const id of IDS) {
      expect(FEEDS[id].outcomes.reduce((sum, o) => sum + o.chance, 0)).toBeCloseTo(1, 12);
    }
    expect(FEEDS.corn.outcomes).toEqual([{ kind: 'boost', multiplier: 2, chance: 1 }]);
    expect(FEEDS.worm.outcomes).toEqual([
      { kind: 'boost', multiplier: 4, chance: 0.7 },
      { kind: 'nothing', chance: 0.3 },
    ]);
    expect(FEEDS.mystery.outcomes).toEqual([
      { kind: 'boost', multiplier: 10, chance: 0.5 },
      { kind: 'nothing', chance: 0.35 },
      { kind: 'death', chance: 0.15 },
    ]);
    expect([FEED_DURATION_SECONDS, FEED_COOLDOWN_SECONDS]).toEqual([60, 180]);
  });
});

describe('seededRng', () => {
  it('gives the same numbers for the same seed, in [0, 1)', () => {
    const a = seededRng(12345);
    const b = seededRng(12345);
    const first = Array.from({ length: 50 }, () => a());
    expect(first).toEqual(Array.from({ length: 50 }, () => b()));
    expect(first.every((n) => n >= 0 && n < 1)).toBe(true);
    expect(seededRng(12346)()).not.toBe(first[0]);
  });

  it('is spread evenly enough for the chances: a tenth of the seeds in each tenth', () => {
    const buckets = new Array<number>(10).fill(0);
    for (const seed of SEEDS) buckets[Math.floor(seededRng(seed)() * 10)] += 1;
    for (const count of buckets) expect(count / SEEDS.length).toBeCloseTo(0.1, 1);
  });
});

describe('rollFeed', () => {
  it('depends on the feed and the seed alone: the same result every time', () => {
    for (const id of IDS) {
      for (const seed of [0, 1, 42, 4_000_000_000]) {
        expect(rollFeed(id, seed)).toEqual(rollFeed(id, seed));
      }
    }
  });

  it('corn always gives ×2', () => {
    expect(SEEDS.every((seed) => rollFeed('corn', seed).kind === 'boost')).toBe(true);
    expect(feedMultiplier('corn', 99)).toBe(2);
  });

  it('worm gives ×4 in 70% of the seeds and nothing in 30%', () => {
    expect(share('worm', 'boost')).toBeCloseTo(0.7, 1);
    expect(share('worm', 'nothing')).toBeCloseTo(0.3, 1);
    expect(share('worm', 'death')).toBe(0);
  });

  it('mystery feed gives ×10 in 50%, nothing in 35% and a death in 15%', () => {
    expect(share('mystery', 'boost')).toBeCloseTo(0.5, 1);
    expect(share('mystery', 'nothing')).toBeCloseTo(0.35, 1);
    expect(share('mystery', 'death')).toBeCloseTo(0.15, 1);
    const boost = SEEDS.map((seed) => rollFeed('mystery', seed)).find((o) => o.kind === 'boost');
    expect(boost).toEqual({ kind: 'boost', multiplier: 10 });
  });

  it('the death carries the second draw, in [0, 1)', () => {
    const deaths = SEEDS.map((seed) => rollFeed('mystery', seed)).flatMap((o) =>
      o.kind === 'death' ? [o.draw] : [],
    );
    expect(deaths.length).toBeGreaterThan(1000);
    expect(deaths.every((draw) => draw >= 0 && draw < 1)).toBe(true);
  });

  it('feedMultiplier is the boost, or 1 when nothing happened or a chicken died', () => {
    for (const seed of SEEDS.slice(0, 200)) {
      const outcome = rollFeed('mystery', seed);
      expect(feedMultiplier('mystery', seed)).toBe(outcome.kind === 'boost' ? 10 : 1);
    }
  });
});

describe('killChicken', () => {
  const counts = [3, 0, 1, 0, 0, 0, 0, 0, 0, 0];

  it('picks uniformly over the individual chickens, not over the levels', () => {
    // 4 chickens: three of Level 1 and one of Level 3; the draw falls into a quarter each
    expect(killChicken(counts, 0)?.level).toBe(1);
    expect(killChicken(counts, 0.74)?.level).toBe(1);
    expect(killChicken(counts, 0.75)?.level).toBe(3);
    expect(killChicken(counts, 0.9999)?.level).toBe(3);
  });

  it('removes exactly one chicken of that level and keeps the length of the counts', () => {
    expect(killChicken(counts, 0.1)?.counts).toEqual([2, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
    expect(killChicken(counts, 0.9)?.counts).toEqual([3, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(counts).toEqual([3, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('never kills the last chicken', () => {
    expect(killChicken([1, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0.5)).toBeNull();
    expect(killChicken([0, 0, 0, 0, 0, 0, 0, 0, 0, 1], 0)).toBeNull();
    expect(killChicken([0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0)).toBeNull();
    expect(killChicken([2, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0.5)?.counts[0]).toBe(1);
  });

  it('survives a draw of exactly 1', () => {
    expect(killChicken(counts, 1)?.level).toBe(3);
  });
});

describe('the feed timeline', () => {
  const none = { active: null, cooldownEndsAt: null };

  it('starts a feed that works for 60 s and a cooldown of 3 minutes after it ends', () => {
    const feed = startFeed('worm', 77, 1_000_000);
    expect(feed.active).toEqual({ id: 'worm', seed: 77, endsAt: 1_060_000 });
    expect(feed.cooldownEndsAt).toBe(1_240_000);
  });

  it('is active until endsAt, in real time', () => {
    const feed = startFeed('corn', 1, 5_000);
    expect(activeFeed(feed, 5_000)?.id).toBe('corn');
    expect(activeFeed(feed, 64_999)?.id).toBe('corn');
    expect(activeFeed(feed, 65_000)).toBeNull();
    expect(activeFeed(none, 0)).toBeNull();
    // Closed for hours (offline): nothing is active when the page opens again
    expect(activeFeed(feed, 5_000 + 3_600_000)).toBeNull();
  });

  it('allows a new feed only after the cooldown, which also covers the working feed', () => {
    const feed = startFeed('corn', 1, 0);
    expect(canBuyFeed(none, 0)).toBe(true);
    expect(canBuyFeed(feed, 0)).toBe(false);
    expect(canBuyFeed(feed, 60_000)).toBe(false);
    expect(canBuyFeed(feed, 239_999)).toBe(false);
    expect(canBuyFeed(feed, 240_000)).toBe(true);
    // The cooldown keeps running while the page is closed
    expect(canBuyFeed(feed, 3_600_000)).toBe(true);
  });
});
