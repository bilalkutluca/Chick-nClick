// The auto-clicker ring around the coop (GDD §1, PBI-38): 25 slots evenly spaced on a circle, each hand turned
// towards the coop, the left half mirrored. Pure: positions in art pixels of the scene, time passed in.
import { slotCount, type LevelCounts } from '@chicken-farm/shared';
import { COOP_SIZE } from './flock';

/** The scene: the 240 px coop in the middle and room for the ring around it */
export const WORLD_SIZE = 420;
export const CENTER = WORLD_SIZE / 2;
/** Where the wrists sit; the hands reach in towards the fence from there */
export const RING_RADIUS = 182;
/** Where the coop's own 240×240 coordinates start in the scene */
export const COOP_OFFSET = (WORLD_SIZE - COOP_SIZE) / 2;

export interface RingSlot {
  index: number;
  /** The wrist of the hand */
  x: number;
  y: number;
  /** Radians that turn the upright hand of the sprite towards the centre */
  rotation: number;
  /** Hands on the left half are mirrored */
  flipX: boolean;
}

/** `count` slots from the top, clockwise, all facing the centre */
export function ringSlots(
  count: number = slotCount('clicker'),
  radius: number = RING_RADIUS,
): RingSlot[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / count;
    const x = CENTER + radius * Math.cos(angle);
    return {
      index,
      x,
      y: CENTER + radius * Math.sin(angle),
      // The sprite's hand points up (−90°); towards the centre is angle + 180°
      rotation: angle - Math.PI / 2,
      flipX: x < CENTER - 1e-9,
    };
  });
}

/** The level of the clicker in each filled slot, highest first, so the best hands sit at the top of the ring */
export function slotLevels(counts: LevelCounts): number[] {
  const levels: number[] = [];
  for (let level = counts.length; level >= 1; level--) {
    for (let n = 0; n < (counts[level - 1] ?? 0); n++) levels.push(level);
  }
  return levels.slice(0, slotCount('clicker'));
}

/**
 * Whether the clicker in slot `index` hits between `from` (excluded) and `to` (included) ms. Every clicker hits once
 * per interval; their hits are spread over the interval so the ring does not hit all at once.
 */
export function hitsBetween(
  index: number,
  count: number,
  intervalMs: number,
  from: number,
  to: number,
): boolean {
  if (to <= from || intervalMs <= 0) return false;
  const offset = (intervalMs * index) / count;
  // The last hit at or before `to`
  const last = offset + Math.floor((to - offset) / intervalMs) * intervalMs;
  return last > from && last <= to && last >= offset;
}
