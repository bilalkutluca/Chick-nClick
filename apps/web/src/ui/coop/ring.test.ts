// PBI-38: 25 slots evenly spaced around the coop, facing it, and when each hand hits.
import { describe, expect, it } from 'vitest';
import { CENTER, RING_RADIUS, WORLD_SIZE, hitsBetween, ringSlots, slotLevels } from './ring';

const counts = (byLevel: Record<number, number>) =>
  Array.from({ length: 5 }, (_, i) => byLevel[i + 1] ?? 0);

describe('the ring slots (PBI-38 AC 1)', () => {
  const slots = ringSlots();

  it('has 25 slots evenly spaced on one circle around the coop, inside the scene', () => {
    expect(slots).toHaveLength(25);
    const gaps = slots.map((s, i) => {
      const next = slots[(i + 1) % slots.length]!;
      return Math.hypot(next.x - s.x, next.y - s.y);
    });
    for (const s of slots) {
      expect(Math.hypot(s.x - CENTER, s.y - CENTER)).toBeCloseTo(RING_RADIUS, 9);
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(WORLD_SIZE);
    }
    for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0]!, 9);
    // The first slot is at the top
    expect(slots[0]!.x).toBeCloseTo(CENTER, 9);
    expect(slots[0]!.y).toBeCloseTo(CENTER - RING_RADIUS, 9);
  });

  it('turns every upright hand towards the centre and mirrors the left half', () => {
    for (const s of slots) {
      // The sprite points up, (0, −1); turned by `rotation` it must point at the centre
      const pointX = Math.sin(s.rotation);
      const pointY = -Math.cos(s.rotation);
      const toCentreX = (CENTER - s.x) / RING_RADIUS;
      const toCentreY = (CENTER - s.y) / RING_RADIUS;
      expect(pointX).toBeCloseTo(toCentreX, 9);
      expect(pointY).toBeCloseTo(toCentreY, 9);
      expect(s.flipX).toBe(s.x < CENTER - 1e-9);
    }
    expect(slots.filter((s) => s.flipX)).toHaveLength(12);
  });
});

describe('which slots hold which clickers', () => {
  it('puts the highest levels first and stops at 25', () => {
    expect(slotLevels(counts({ 1: 2, 3: 1, 5: 1 }))).toEqual([5, 3, 1, 1]);
    expect(slotLevels(counts({ 1: 30 }))).toHaveLength(25);
    expect(slotLevels(counts({}))).toEqual([]);
  });
});

describe('when a hand hits (PBI-38 AC 2)', () => {
  it('hits once per interval, the slots spread over the interval', () => {
    const interval = 10_000;
    // Slot 0 hits at 0, 10 s, 20 s …; slot 5 of 25 at 2 s, 12 s …
    expect(hitsBetween(0, 25, interval, -1, 0)).toBe(true);
    expect(hitsBetween(5, 25, interval, 1_999, 2_000)).toBe(true);
    expect(hitsBetween(5, 25, interval, 2_000, 2_100)).toBe(false);
    expect(hitsBetween(5, 25, interval, 11_900, 12_000)).toBe(true);
    let hits = 0;
    for (let t = 0; t < 60_000; t += 100) if (hitsBetween(7, 25, interval, t, t + 100)) hits++;
    expect(hits).toBe(6);
  });

  it('keeps one hit per interval when the interval changes mid-run', () => {
    let hits = 0;
    for (let t = 0; t < 20_000; t += 100) if (hitsBetween(3, 25, 10_000, t, t + 100)) hits++;
    // After the upgrade the same slot hits every 5 s
    for (let t = 20_000; t < 40_000; t += 100) if (hitsBetween(3, 25, 5_000, t, t + 100)) hits++;
    expect(hits).toBe(2 + 4);
  });

  it('never hits before its first turn, in an empty frame or without an interval', () => {
    expect(hitsBetween(5, 25, 10_000, 0, 1_000)).toBe(false);
    expect(hitsBetween(0, 25, 10_000, 500, 500)).toBe(false);
    expect(hitsBetween(0, 25, 0, 0, 1_000)).toBe(false);
  });
});
