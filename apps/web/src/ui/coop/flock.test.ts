// PBI-36: free wandering chickens (the placement decided for up to 50 chickens).
import { describe, expect, it } from 'vitest';
import {
  COOP_MARGIN,
  COOP_SIZE,
  REST_MS,
  WALK_SPEED,
  emptyFlock,
  isWalking,
  stepFlock,
  syncFlock,
  type Flock,
} from './flock';

/** A repeating sequence of rolls */
const rolls = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};
const counts = (byLevel: Record<number, number>) =>
  Array.from({ length: 10 }, (_, i) => byLevel[i + 1] ?? 0);
const inside = (v: number) => v >= COOP_MARGIN && v <= COOP_SIZE - COOP_MARGIN;

describe('the flock follows the chickens of the save', () => {
  it('places up to 50 chickens inside the fence, resting', () => {
    const flock = syncFlock(emptyFlock(), counts({ 1: 30, 4: 15, 10: 5 }), Math.random);
    expect(flock.chickens).toHaveLength(50);
    expect(new Set(flock.chickens.map((c) => c.id)).size).toBe(50);
    for (const c of flock.chickens) {
      expect(inside(c.x) && inside(c.y)).toBe(true);
      expect(c.restMs).toBeGreaterThanOrEqual(REST_MS.min);
      expect(isWalking(c)).toBe(false);
    }
    expect(flock.chickens.filter((c) => c.level === 4)).toHaveLength(15);
  });

  it('keeps the chickens that still exist and removes the newest of a merged level', () => {
    const first = syncFlock(emptyFlock(), counts({ 1: 3 }), rolls(0.5));
    // Three Level 1 chickens merged into one Level 2
    const merged = syncFlock(first, counts({ 2: 1 }), rolls(0.2));
    expect(merged.chickens.map((c) => c.level)).toEqual([2]);
    expect(merged.chickens[0]!.id).toBe(4);
    const bought = syncFlock(merged, counts({ 1: 1, 2: 1 }), rolls(0.7));
    expect(bought.chickens.find((c) => c.level === 2)).toBe(merged.chickens[0]);
    const fewer = syncFlock(first, counts({ 1: 2 }), rolls(0.1));
    expect(fewer.chickens.map((c) => c.id)).toEqual([1, 2]);
  });

  it('returns the same flock when nothing changed', () => {
    const flock = syncFlock(emptyFlock(), counts({ 1: 2 }), rolls(0.3));
    expect(syncFlock(flock, counts({ 1: 2 }), rolls(0.9))).toBe(flock);
    // A shorter list that drops a level with chickens is a change
    expect(syncFlock(flock, [], rolls(0.9)).chickens).toHaveLength(0);
  });
});

describe('a chicken wanders', () => {
  const one = (change = {}): Flock => ({
    nextId: 2,
    chickens: [
      {
        id: 1,
        level: 1,
        x: 100,
        y: 100,
        targetX: 100,
        targetY: 100,
        restMs: 500,
        facingLeft: false,
        ...change,
      },
    ],
  });

  it('rests, then picks a spot inside the fence and faces it', () => {
    const resting = stepFlock(one(), 200, rolls(0));
    expect(resting.chickens[0]).toMatchObject({ restMs: 300, x: 100 });
    // Rolls of 0 pick the top-left spot: to the left, so it faces left
    const off = stepFlock(one(), 600, rolls(0));
    expect(off.chickens[0]).toMatchObject({
      restMs: 0,
      targetX: COOP_MARGIN,
      targetY: COOP_MARGIN,
      facingLeft: true,
    });
    expect(isWalking(off.chickens[0]!)).toBe(true);
  });

  it('walks at its speed and rests when it arrives', () => {
    const walking = one({ restMs: 0, targetX: 160, targetY: 100 });
    const later = stepFlock(walking, 1000, rolls(0.5));
    expect(later.chickens[0]!.x).toBeCloseTo(100 + WALK_SPEED, 9);
    expect(later.chickens[0]!.y).toBe(100);
    const arrived = stepFlock(walking, 10_000, rolls(0.5));
    expect(arrived.chickens[0]).toMatchObject({
      x: 160,
      y: 100,
      restMs: (REST_MS.min + REST_MS.max) / 2,
    });
  });

  it('does nothing without time and never changes the flock passed in', () => {
    const flock = one({ restMs: 0, targetX: 160 });
    expect(stepFlock(flock, 0, Math.random)).toBe(flock);
    const copy = structuredClone(flock);
    stepFlock(flock, 500, Math.random);
    expect(flock).toEqual(copy);
  });
});
