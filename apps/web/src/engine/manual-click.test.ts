import { describe, expect, it, vi } from 'vitest';
import { BALANCE } from '@chicken-farm/shared';
import { clickCoop, newGame, tick } from './game';

describe('PBI-11 manual clicks in the saved game', () => {
  it.each([
    [0.9, 0.9, 1],
    [0, 0.9, 3],
    [0.9, 0, 2],
    [0, 0, 6],
  ])('rolls critical %s and double %s independently', (crit, double, multiplier) => {
    // A full bar gives combo 2 at the start cap, feed 3: T × 2 × 3 = 6
    const before = { ...newGame(), comboFill: 1 };
    const rng = vi.fn().mockReturnValueOnce(crit).mockReturnValueOnce(double);
    const after = clickCoop(before, 100, rng, 3);
    expect(after.save.eggs).toBe(6 * multiplier);
    expect(after.save.xp).toBe(after.save.eggs);
    expect(after.save.manualClicks).toBe(1);
    expect(before.save.eggs).toBe(0);
    expect(rng).toHaveBeenCalledTimes(2);
  });
  it('preserves the rolling limit through ticks and releases at exactly one second', () => {
    let state = newGame();
    const rng = vi.fn(() => 0.9);
    for (let i = 0; i < BALANCE.maxManualClicksPerSecond; i++)
      state = clickCoop(state, 900 + i, rng);
    state = tick(state, 250, rng);
    rng.mockClear();
    expect(clickCoop(state, 1000, rng)).toBe(state);
    expect(clickCoop(state, 1899, rng)).toBe(state);
    expect(clickCoop(state, 800, rng)).toBe(state);
    expect(rng).not.toHaveBeenCalled();
    expect(clickCoop(state, 1900, rng).save.manualClicks).toBe(21);
  });
});
