import { describe, expect, it } from 'vitest';
import {
  buyIntoMerge,
  buyIntoMergeCount,
  buyIntoMergePrice,
  buyMaxAutoMerge,
  canBuyIntoMerge,
  freeSlots,
  newRound,
  nextPrice,
  totalUnits,
  type RoundState,
} from '../src/index.js';

// A full coop or clicker ring where no level has 3 units to merge (issues #526, #529). The fewest Level 1 units that
// merge and make room are bought at once, so the player can always bring every unit to the top level (GDD §3.4,
// §3.7).

const rich = 1e30;

/** Clickers [2, 2, 2, 2, 17]: 25 of 25, found in a playtest (#526) */
const lockedRing = (): RoundState => ({
  ...newRound(),
  eggs: rich,
  clicker: { counts: [2, 2, 2, 2, 17], bought: 80 },
});

/** Chickens 2 of each up to Level 8, 1 Level 9 and 33 Level 10: 50 of 50, found in a playtest (#529) */
const lockedCoop = (): RoundState => ({
  ...newRound(),
  eggs: rich,
  chicken: { counts: [2, 2, 2, 2, 2, 2, 2, 2, 1, 33], bought: 1_000 },
});

describe('a full coop with nothing to merge (#526, #529)', () => {
  it('can buy one more Level 1 unit when it completes a merge', () => {
    expect(canBuyIntoMerge(lockedRing(), 'clicker')).toBe(true);
    expect(canBuyIntoMerge(lockedCoop(), 'chicken')).toBe(true);
  });

  it('merges the clicker ring up the chain and frees 7 places', () => {
    const start = lockedRing();
    const { state, merges } = buyIntoMerge(start, 'clicker');
    expect(state.clicker.counts).toEqual([0, 0, 0, 0, 18]);
    expect(merges).toBe(4);
    expect(freeSlots('clicker', state.clicker.counts)).toBe(7);
    // One purchase for the price, paid at the price of the ×1 button
    expect(state.clicker.bought).toBe(81);
    expect(state.eggs).toBe(rich - nextPrice(start, 'clicker'));
  });

  it('merges the coop up to the Level 9 chickens and frees places', () => {
    const { state, merges } = buyIntoMerge(lockedCoop(), 'chicken');
    // Levels 1–8 merge in a chain; Level 9 then has 2 and stops
    expect(state.chicken.counts).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 2, 33]);
    expect(merges).toBe(8);
    expect(freeSlots('chicken', state.chicken.counts)).toBe(15);
  });

  it('buys 2 units at once when the full ring holds 1 Level 1 unit', () => {
    const start: RoundState = {
      ...lockedRing(),
      clicker: { counts: [1, 2, 2, 2, 18], bought: 80 },
    };
    expect(buyIntoMergeCount(start, 'clicker')).toBe(2);
    const price = buyIntoMergePrice(start, 'clicker');
    expect(price).toBeGreaterThan(nextPrice(start, 'clicker'));
    const { state, merges } = buyIntoMerge(start, 'clicker');
    expect(state.clicker.counts).toEqual([0, 0, 0, 0, 19]);
    expect(merges).toBe(4);
    expect(state.clicker.bought).toBe(82);
    expect(state.eggs).toBe(rich - price);
  });

  it('buys both units or none', () => {
    const start: RoundState = {
      ...lockedRing(),
      clicker: { counts: [1, 2, 2, 2, 18], bought: 80 },
    };
    const forOne: RoundState = { ...start, eggs: nextPrice(start, 'clicker') };
    expect(buyIntoMerge(forOne, 'clicker').state).toBe(forOne);
  });

  it('never holds more units than places', () => {
    const { state } = buyIntoMerge(lockedRing(), 'clicker');
    expect(totalUnits(state.clicker.counts)).toBeLessThanOrEqual(25);
  });

  it('lets a player with eggs bring all 25 clickers to Level 5', () => {
    let state = lockedRing();
    for (let i = 0; i < 10_000; i++) {
      const next = buyMaxAutoMerge(state, 'clicker').state;
      if (next === state) break;
      state = next;
    }
    expect(state.clicker.counts).toEqual([0, 0, 0, 0, 25]);
  });

  it('the Max button with auto-merge goes on through the lock', () => {
    const result = buyMaxAutoMerge(lockedRing(), 'clicker');
    expect(result.bought).toBeGreaterThan(0);
    expect(totalUnits(result.state.clicker.counts)).toBeLessThanOrEqual(25);
  });

  it('needs more units for the last top-level units: 54 for [0, 0, 0, 1, 24]', () => {
    // Level 4 has 1 of 3: 2 more Level 4 units are 54 Level 1 units, which make one Level 5 and free a place
    const start: RoundState = {
      ...lockedRing(),
      clicker: { counts: [0, 0, 0, 1, 24], bought: 80 },
    };
    expect(buyIntoMergeCount(start, 'clicker')).toBe(54);
    const { state, merges } = buyIntoMerge(start, 'clicker');
    expect(state.clicker.counts).toEqual([0, 0, 0, 0, 25]);
    expect(merges).toBe(18 + 6 + 2 + 1);
  });

  it('the coop of #529 merges its chain into Level 9 and Level 10', () => {
    expect(buyIntoMergeCount(lockedCoop(), 'chicken')).toBe(1);
  });
});

describe('when buying into a merge is not possible', () => {
  it('needs a full coop: with a free place the ×1 button buys as usual', () => {
    const state: RoundState = {
      ...lockedRing(),
      clicker: { counts: [2, 2, 2, 2, 16], bought: 80 },
    };
    expect(canBuyIntoMerge(state, 'clicker')).toBe(false);
    expect(buyIntoMerge(state, 'clicker').state).toBe(state);
  });

  it('needs 1 or 2 Level 1 units: with none, 3 new units would not fit', () => {
    const none: RoundState = { ...lockedRing(), clicker: { counts: [0, 0, 0, 0, 25], bought: 80 } };
    const three: RoundState = {
      ...lockedRing(),
      clicker: { counts: [3, 2, 2, 2, 16], bought: 80 },
    };
    expect(canBuyIntoMerge(none, 'clicker')).toBe(false);
    expect(canBuyIntoMerge(three, 'clicker')).toBe(false);
    expect(buyIntoMerge(none, 'clicker').state).toBe(none);
    expect(buyIntoMergePrice(none, 'clicker')).toBe(0);
  });

  it('needs the eggs for the unit', () => {
    const poor: RoundState = { ...lockedRing(), eggs: 0 };
    expect(canBuyIntoMerge(poor, 'clicker')).toBe(true);
    expect(buyIntoMerge(poor, 'clicker').state).toBe(poor);
  });

  it('does not change the state it was given', () => {
    const start = lockedRing();
    const copy = structuredClone(start);
    buyIntoMerge(start, 'clicker');
    expect(start).toEqual(copy);
  });
});
