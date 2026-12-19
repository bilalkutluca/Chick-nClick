// Where the chickens are in the coop (GDD §1, §3.4; PBI-36). The team chose free wandering (Design list, decision
// 5): each chicken walks to a random spot, rests, and walks again. Pure: time and randomness are passed in, and
// every function returns a new flock. Distances are in art pixels of the 240×240 coop sprite.
import type { LevelCounts } from '@chicken-farm/shared';

/** The coop sprite is 240×240 art pixels with a fence of about 8 */
export const COOP_SIZE = 240;
/** Chicken centres stay this far from the edge, so a 24 px chicken never stands on the fence */
export const COOP_MARGIN = 8 + 12;
/** Walking speed in art pixels a second */
export const WALK_SPEED = 14;
/** A rest lasts between these, in milliseconds */
export const REST_MS = { min: 1_000, max: 4_000 } as const;

export interface Chicken {
  /** Stable while the chicken lives, so its sprite follows it */
  id: number;
  level: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  /** Milliseconds of rest left; walking when 0 */
  restMs: number;
  facingLeft: boolean;
}

export interface Flock {
  chickens: readonly Chicken[];
  nextId: number;
}

export const emptyFlock = (): Flock => ({ chickens: [], nextId: 1 });

const spot = (rng: () => number) => COOP_MARGIN + rng() * (COOP_SIZE - 2 * COOP_MARGIN);
const rest = (rng: () => number) => REST_MS.min + rng() * (REST_MS.max - REST_MS.min);

export const isWalking = (chicken: Chicken) => chicken.restMs <= 0;

/**
 * Matches the flock to the chickens of the save: keeps the chickens of each level that still exist, removes the
 * newest of a level that has fewer, and places new ones at random spots, resting. Same object when nothing changed.
 */
export function syncFlock(flock: Flock, counts: LevelCounts, rng: () => number): Flock {
  let nextId = flock.nextId;
  const chickens: Chicken[] = [];
  let changed = false;
  counts.forEach((count, i) => {
    const level = i + 1;
    const kept = flock.chickens.filter((c) => c.level === level);
    if (kept.length !== count) changed = true;
    chickens.push(...kept.slice(0, count));
    for (let n = kept.length; n < count; n++) {
      const x = spot(rng);
      const y = spot(rng);
      chickens.push({
        id: nextId++,
        level,
        x,
        y,
        targetX: x,
        targetY: y,
        restMs: rest(rng),
        facingLeft: rng() < 0.5,
      });
    }
  });
  if (flock.chickens.some((c) => c.level > counts.length)) changed = true;
  return changed ? { chickens, nextId } : flock;
}

/** Moves every chicken `ms` milliseconds on: a resting chicken waits, then picks a spot; a walking one walks there. */
export function stepFlock(flock: Flock, ms: number, rng: () => number): Flock {
  if (ms <= 0) return flock;
  return {
    ...flock,
    chickens: flock.chickens.map((chicken) => {
      if (!isWalking(chicken)) {
        const restMs = chicken.restMs - ms;
        if (restMs > 0) return { ...chicken, restMs };
        const targetX = spot(rng);
        const targetY = spot(rng);
        return { ...chicken, restMs: 0, targetX, targetY, facingLeft: targetX < chicken.x };
      }
      const dx = chicken.targetX - chicken.x;
      const dy = chicken.targetY - chicken.y;
      const distance = Math.hypot(dx, dy);
      const step = (WALK_SPEED * ms) / 1000;
      if (step >= distance) {
        return { ...chicken, x: chicken.targetX, y: chicken.targetY, restMs: rest(rng) };
      }
      return {
        ...chicken,
        x: chicken.x + (dx / distance) * step,
        y: chicken.y + (dy / distance) * step,
      };
    }),
  };
}
