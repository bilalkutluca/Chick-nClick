import { describe, expect, it, vi } from 'vitest';
import {
  BALANCE,
  UPGRADES,
  UPGRADE_IDS,
  comboMultiplier,
  maxLevel,
  newSave,
  playerLevelFromXp,
  rollFeed,
  saveGameSchema,
  totalUnits,
  unitPrice,
  type FeedId,
  type SaveGame,
} from '@chicken-farm/shared';
import {
  MAX_ROLLED_TICK_MS,
  buyUnit,
  buyMaxUnits,
  buyUpgradeTier,
  upgradeRows,
  autoMergeOn,
  clickCoop,
  feedPriceList,
  feedFactor,
  canBuyFeedNow,
  buyFeed,
  eggsPerClick,
  comboFillAt,
  comboOf,
  buyCount,
  buyPrice,
  canBuy,
  canMergeInto,
  maxBuy,
  mergeInto,
  panelRows,
  prestigePoints,
  prestigePreview,
  newGame,
  playerOf,
  prestigeNow,
  tick,
  type GameState,
} from './game';

/** No critical hit and no double click: both chances are far below 0.999 */
const plain = () => 0.999;
/** The combo of a click on an empty bar: the click fills the bar first (§3.2) */
const FIRST = comboMultiplier(BALANCE.combo.fillPerClick);
const HOUR = 3_600_000;

function game(change: Partial<SaveGame> = {}): GameState {
  return newGame({ ...newSave(), ...change });
}

/** A game with Level 1 auto-clickers and the round's start chicken, so T = 1. */
const withClickers = (count: number) =>
  game({ units: { chicken: newSave().units.chicken, clicker: [count, 0, 0, 0, 0] } });

const eggsAfter = (state: GameState, ticks: number[]) =>
  ticks.reduce((s, ms) => tick(s, ms, plain), state).save.eggs;

describe('game state (PBI-09)', () => {
  it('is the save document of PBI-04 before and after every action', () => {
    let state = game({ eggs: 1_000 });
    expect(saveGameSchema.safeParse(state.save).success).toBe(true);
    state = clickCoop(buyUnit(buyUnit(buyUnit(state))), 0, plain);
    state = tick(mergeInto(state, 2), 1000, plain);
    expect(saveGameSchema.safeParse(state.save).success).toBe(true);
  });

  it('a click earns T × combo, counts as XP and manual click, and pays golden eggs on a new level (§5.1)', () => {
    let state = clickCoop(game({ xp: 998 }), 0, plain);
    expect(state.save.eggs).toBe(FIRST);
    expect(state.save.xp).toBe(998 + FIRST);
    expect(state.save.manualClicks).toBe(1);
    expect(state.save.goldenEggs).toBe(0);
    // The second click passes 1,000 XP: level 2 pays 2^(2−1) golden eggs
    state = clickCoop(state, 50, plain);
    expect(state.save.manualClicks).toBe(2);
    expect(state.save.goldenEggs).toBe(2);
  });

  it('a merge counts and raises the highest level of the round and of all time', () => {
    const state = mergeInto(
      game({ units: { ...newSave().units, chicken: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0] } }),
      2,
    );
    expect(state.save.units.chicken.slice(0, 2)).toEqual([0, 1]);
    expect(state.save.merges).toBe(1);
    expect(state.save.runMaxLevel.chicken).toBe(2);
    expect(state.save.maxChickenLevel).toBe(2);
  });

  it('prestige keeps XP, golden eggs and upgrades and resets the round (§4.3)', () => {
    const before = game({
      eggs: 500,
      units: { chicken: [0, 0, 0, 0, 2, 1, 0, 0, 0, 0], clicker: [3, 1, 0, 0, 0] },
      bought: { chicken: 400, clicker: 6 },
      runMaxLevel: { chicken: 6, clicker: 2 },
      feed: { active: { id: 'corn', seed: 7, endsAt: 1000 }, cooldownEndsAt: 5000 },
      xp: BALANCE.prestigeEMin,
      goldenEggs: 40,
      upgrades: { comboCap: 1 },
    });
    const after = prestigeNow(before).save;
    const fresh = newSave();
    expect(after.eggs).toBe(0);
    expect(after.units).toEqual(fresh.units);
    expect(after.bought).toEqual(fresh.bought);
    expect(after.runMaxLevel).toEqual(fresh.runMaxLevel);
    expect(after.feed).toEqual({ active: null, cooldownEndsAt: 5000 });
    expect(after.xp).toBe(BALANCE.prestigeEMin);
    expect(after.goldenEggs).toBe(40);
    expect(after.upgrades).toEqual({ comboCap: 1 });
    expect(after.prestigePointsTaken).toBe(10);
    expect(after.prestigeCount).toBe(1);
  });

  it('refuses prestige below Level 6 or without points', () => {
    const early = game({ xp: BALANCE.prestigeEMin, runMaxLevel: { chicken: 5, clicker: 0 } });
    const noXp = game({ runMaxLevel: { chicken: 6, clicker: 0 } });
    expect(prestigeNow(early)).toBe(early);
    expect(prestigeNow(noXp)).toBe(noXp);
  });

  it('prestige stays possible when the Level 6 chicken is gone again (§4.2)', () => {
    // Level 6 was reached this round (runMaxLevel), but the coop has none now, e.g. merged on into Level 7
    const state = game({
      xp: BALANCE.prestigeEMin,
      units: { ...newSave().units, chicken: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0] },
      runMaxLevel: { chicken: 7, clicker: 0 },
    });
    expect(state.save.units.chicken[5]).toBe(0);
    expect(prestigePoints(state.save)).toBe(10);
    expect(prestigeNow(state).save.prestigePointsTaken).toBe(10);
  });

  it('a second prestige gives only the points above the ones already taken (§4.2)', () => {
    const first = prestigeNow(
      game({ xp: BALANCE.prestigeEMin, runMaxLevel: { chicken: 6, clicker: 0 } }),
    );
    // Level 6 again, but no new XP: 10 − 10 = 0 points, so it is refused
    const again = { ...first, save: { ...first.save, runMaxLevel: { chicken: 6, clicker: 0 } } };
    expect(prestigePoints(again.save)).toBe(0);
    expect(prestigeNow(again)).toBe(again);
    // 4 times the XP: ⌊10 × √4⌋ = 20 in all, 10 of them new; the multiplier counts all 20
    const richer = { ...again, save: { ...again.save, xp: 4 * BALANCE.prestigeEMin } };
    expect(prestigePoints(richer.save)).toBe(10);
    const second = prestigeNow(richer).save;
    expect(second.prestigePointsTaken).toBe(20);
    expect(second.prestigeCount).toBe(2);
    expect(eggsPerClick(second)).toBeCloseTo(1 + 0.075 * 20);
  });

  it('previews the points and the bonus before and after for the confirmation window', () => {
    const state = game({ xp: BALANCE.prestigeEMin, runMaxLevel: { chicken: 6, clicker: 0 } });
    expect(prestigePreview(state.save)).toEqual({ points: 10, bonusNow: 1, bonusAfter: 1.75 });
    const taken = prestigeNow(state).save;
    expect(prestigePreview(taken)).toEqual({ points: 0, bonusNow: 1.75, bonusAfter: 1.75 });
    const early = game({ xp: BALANCE.prestigeEMin });
    expect(prestigePreview(early.save).points).toBe(0);
  });

  it('maps upgrade tiers between the save and the shared player, listing bought ones only', () => {
    const player = playerOf(newSave());
    expect(Object.values(player.upgrades).every((tier) => tier === 0)).toBe(true);
    expect(
      playerOf({ ...newSave(), upgrades: { clickerInterval: 3 } }).upgrades.clickerInterval,
    ).toBe(3);
  });
});

describe('game loop (PBI-09 AC 2)', () => {
  it('every auto-clicker clicks once per interval of real time; fractions carry over', () => {
    const interval = BALANCE.clicker.intervalSeconds * 1000;
    let state = tick(withClickers(2), interval * 0.75, plain);
    // 2 clickers owe 1.5 clicks: one is made, half of one carries over
    expect(state.save.eggs).toBe(1);
    expect(state.clickerCarry[0]).toBeCloseTo(0.5);
    state = tick(state, interval * 0.25, plain);
    expect(state.save.eggs).toBe(2);
  });

  it('a throttled background tab loses no auto-click: one 60 s tick earns what 240 ticks of 250 ms do', () => {
    const state = withClickers(25);
    expect(eggsAfter(state, [MAX_ROLLED_TICK_MS])).toBe(
      eggsAfter(
        state,
        Array.from({ length: 240 }, () => 250),
      ),
    );
  });

  it('a longer gap counts like offline time: expected value, capped at the offline limit (§5.2)', () => {
    const state = withClickers(10);
    const oneHour = eggsAfter(state, [HOUR]);
    const fourHours = eggsAfter(state, [4 * HOUR]);
    expect(fourHours).toBeCloseTo(4 * oneHour);
    expect(eggsAfter(state, [10 * HOUR])).toBeCloseTo(fourHours);
  });

  it('a tick without auto-clickers, or of zero, negative or NaN length, earns nothing', () => {
    const state = game();
    expect(tick(state, 1000, plain).save).toBe(state.save);
    for (const ms of [0, -5, Number.NaN]) expect(tick(state, ms, plain)).toBe(state);
  });

  it('never changes the state it is given', () => {
    const deepFreeze = <T>(value: T): T => {
      if (value && typeof value === 'object') Object.values(value).forEach(deepFreeze);
      return Object.freeze(value);
    };
    const state = deepFreeze(withClickers(3));
    expect(() =>
      tick(prestigeNow(mergeInto(buyUnit(clickCoop(state, 0, plain)), 2)), 30_000, plain),
    ).not.toThrow();
  });
});

describe('buying Level 1 chickens with ×1 and Max (PBI-13)', () => {
  const base = BALANCE.chicken.priceBase;
  /** Eggs for the purchases n = from … to − 1 */
  const cost = (from: number, to: number) => {
    let sum = 0;
    for (let n = from; n < to; n++) sum += unitPrice(base, n);
    return sum;
  };

  it('Max buys as many chickens as the eggs pay for, at ⌈base × (1 + n)^exponent⌉ each (§3.6)', () => {
    const state = game({ eggs: cost(0, 7) + unitPrice(base, 7) - 1 });
    expect(maxBuy(state.save)).toBe(7);
    const after = buyMaxUnits(state);
    expect(after.save.units.chicken[0]).toBe(8);
    expect(after.save.bought.chicken).toBe(7);
    expect(after.save.eggs).toBe(unitPrice(base, 7) - 1);
    expect(maxBuy(after.save)).toBe(0);
  });

  it('Max continues the price curve where ×1 left it', () => {
    let state = game({ eggs: cost(0, 5) });
    state = buyUnit(buyUnit(state));
    expect(maxBuy(state.save)).toBe(3);
    state = buyMaxUnits(state);
    expect(state.save.bought.chicken).toBe(5);
    expect(state.save.eggs).toBe(0);
  });

  it('Max stops at the 50 places of the coop (§3.4)', () => {
    const state = game({ eggs: 1e15 });
    expect(maxBuy(state.save)).toBe(BALANCE.chicken.slots - 1);
    const full = buyMaxUnits(state);
    expect(totalUnits(full.save.units.chicken)).toBe(BALANCE.chicken.slots);
    expect(full.save.eggs).toBe(1e15 - cost(0, BALANCE.chicken.slots - 1));
    expect(maxBuy(full.save)).toBe(0);
    expect(buyMaxUnits(full)).toBe(full);
    expect(buyUnit(full)).toBe(full);
  });

  it('Max without enough eggs for one chicken changes nothing', () => {
    const state = game({ eggs: unitPrice(base, 0) - 1 });
    expect(maxBuy(state.save)).toBe(0);
    expect(buyMaxUnits(state)).toBe(state);
  });

  it('nothing is bought automatically: eggs only grow while time passes', () => {
    const state = withClickers(5);
    const later = tick(state, 50_000, plain);
    expect(later.save.bought.chicken).toBe(0);
    expect(later.save.units.chicken).toEqual(state.save.units.chicken);
    expect(later.save.eggs).toBeGreaterThan(state.save.eggs);
  });
});

describe('auto-clickers (PBI-14, §3.7)', () => {
  const clickerBase = BALANCE.clicker.priceBase;
  const clickers = (counts: number[], change: Partial<SaveGame> = {}) =>
    game({ units: { chicken: newSave().units.chicken, clicker: counts }, ...change });

  it('a Level 1 clicker costs 10× a chicken and its price grows with every clicker bought', () => {
    expect(clickerBase).toBe(BALANCE.chicken.priceBase * 10);
    let state = game({ eggs: unitPrice(clickerBase, 0) + unitPrice(clickerBase, 1) });
    expect(buyPrice(state.save, 'clicker')).toBe(unitPrice(clickerBase, 0));
    state = buyUnit(state, 'clicker');
    expect(buyPrice(state.save, 'clicker')).toBe(unitPrice(clickerBase, 1));
    state = buyUnit(state, 'clicker');
    expect(state.save.units.clicker[0]).toBe(2);
    expect(state.save.bought).toEqual({ chicken: 0, clicker: 2 });
    expect(state.save.eggs).toBe(0);
    expect(state.save.runMaxLevel.clicker).toBe(1);
    // Buying clickers does not change the chicken price
    expect(buyPrice(state.save)).toBe(unitPrice(BALANCE.chicken.priceBase, 0));
  });

  it('Max buys clickers into 25 fixed slots, separate from the coop', () => {
    const state = buyMaxUnits(game({ eggs: 1e15 }), 'clicker');
    expect(totalUnits(state.save.units.clicker)).toBe(BALANCE.clicker.slots);
    expect(totalUnits(state.save.units.chicken)).toBe(1);
    expect(maxBuy(state.save, 'clicker')).toBe(0);
    expect(canBuy(state.save, 'clicker')).toBe(false);
    expect(buyUnit(state, 'clicker')).toBe(state);
    // The coop still has its own 49 free places
    expect(maxBuy(state.save)).toBe(BALANCE.chicken.slots - 1);
  });

  it('3 clickers merge into the next level, up to Level 5; rows show the levels reached', () => {
    let state = clickers([3, 0, 0, 0, 0], { runMaxLevel: { chicken: 1, clicker: 1 } });
    expect(panelRows(state.save, 'clicker')).toEqual([
      { level: 1, locked: false },
      { level: 2, locked: true },
    ]);
    state = mergeInto(state, 2, 'clicker');
    expect(state.save.units.clicker).toEqual([0, 1, 0, 0, 0]);
    expect(state.save.runMaxLevel.clicker).toBe(2);
    expect(state.save.maxChickenLevel).toBe(1);
    expect(state.save.merges).toBe(1);
    expect(mergeInto(state, 6, 'clicker')).toBe(state);
    const top = clickers([0, 0, 0, 3, 0], { runMaxLevel: { chicken: 1, clicker: 4 } });
    expect(panelRows(top.save, 'clicker').map((row) => row.level)).toEqual([1, 2, 3, 4, 5]);
  });

  it('a new game shows the Level 1 clicker row to buy and Level 2 locked', () => {
    expect(panelRows(newSave(), 'clicker')).toEqual([
      { level: 1, locked: false },
      { level: 2, locked: true },
    ]);
  });

  it('a Level L clicker earns T × 4^(L−1) per click, every 10 s, without combo', () => {
    // One Level 3 clicker, T = 1: one click of power 16 after 10 s
    const state = tick(clickers([0, 0, 1, 0, 0]), BALANCE.clicker.intervalSeconds * 1000, plain);
    expect(state.save.eggs).toBe(16);
  });

  it('clickers roll their own critical hit chance, not the manual one', () => {
    const interval = BALANCE.clicker.intervalSeconds * 1000;
    // 0.07 is above the 5% start chance and below 5% + 5 tiers × 1%
    const roll = () => 0.07;
    expect(tick(clickers([1, 0, 0, 0, 0]), interval, roll).save.eggs).toBe(1);
    const upgraded = clickers([1, 0, 0, 0, 0], { upgrades: { clickerCritChance: 5 } });
    expect(tick(upgraded, interval, roll).save.eggs).toBe(
      BALANCE.clicker.clickStats.critMultiplier,
    );
    const manualOnly = clickers([1, 0, 0, 0, 0], { upgrades: { manualCritChance: 5 } });
    expect(tick(manualOnly, interval, roll).save.eggs).toBe(1);
  });

  it('clickers roll their own double click chance, not the manual one', () => {
    const interval = BALANCE.clicker.intervalSeconds * 1000;
    // 0.03 is above the 2% start chance and below 2% + 5 tiers × 1%; the first roll (critical) misses
    const rolls = [0.5, 0.03];
    const roll = () => rolls.shift() ?? 0.5;
    const upgraded = clickers([1, 0, 0, 0, 0], { upgrades: { clickerDoubleChance: 5 } });
    expect(tick(upgraded, interval, roll).save.eggs).toBe(2);
    rolls.push(0.5, 0.03);
    const manualOnly = clickers([1, 0, 0, 0, 0], { upgrades: { manualDoubleChance: 5 } });
    expect(tick(manualOnly, interval, roll).save.eggs).toBe(1);
  });
});

describe('merging per row (PBI-15, §1, §3.5)', () => {
  const kinds = ['chicken', 'clicker'] as const;
  /** A game whose `kind` has the given counts; the other kind keeps its new-game counts. */
  const withUnits = (kind: (typeof kinds)[number], counts: number[], reached: number) =>
    game({
      units: { ...newSave().units, [kind]: counts },
      runMaxLevel: { ...newSave().runMaxLevel, [kind]: reached },
    });
  const counts = (kind: (typeof kinds)[number], levels: Record<number, number>) =>
    Array.from({ length: maxLevel(kind) }, (_, i) => levels[i + 1] ?? 0);

  it.each(kinds)(
    '%s: Merge is enabled from 3 units of the level below, never on Level 1',
    (kind) => {
      const two = withUnits(kind, counts(kind, { 1: 2 }), 1).save;
      const three = withUnits(kind, counts(kind, { 1: 3 }), 1).save;
      expect(canMergeInto(two, 2, kind)).toBe(false);
      expect(canMergeInto(three, 2, kind)).toBe(true);
      expect(canMergeInto(three, 1, kind)).toBe(false);
      expect(canMergeInto(three, 0, kind)).toBe(false);
      expect(canMergeInto(three, -1, kind)).toBe(false);
      // 5 units still make only one triple, but the button is enabled
      expect(canMergeInto(withUnits(kind, counts(kind, { 1: 5 }), 1).save, 2, kind)).toBe(true);
    },
  );

  it.each(kinds)('%s: one press merges one triple, costs nothing and frees 2 slots', (kind) => {
    const state = withUnits(kind, counts(kind, { 1: 7 }), 1);
    const before = { ...state, save: { ...state.save, eggs: 123 } };
    const snapshot = structuredClone(before);
    const after = mergeInto(before, 2, kind).save;
    expect(before).toEqual(snapshot);
    expect(after.merges).toBe(before.save.merges + 1);
    expect(after.units[kind].slice(0, 2)).toEqual([4, 1]);
    expect(after.eggs).toBe(123);
    expect(totalUnits(after.units[kind])).toBe(totalUnits(before.save.units[kind]) - 2);
    expect(after.bought).toEqual(before.save.bought);
  });

  it.each(kinds)('%s: a full row set gets room to buy again after a merge', (kind) => {
    const slots = BALANCE[kind].slots;
    const full = withUnits(kind, counts(kind, { 1: slots }), 1);
    const rich = { ...full, save: { ...full.save, eggs: 1e15 } };
    expect(canBuy(rich.save, kind)).toBe(false);
    const merged = mergeInto(rich, 2, kind);
    expect(totalUnits(merged.save.units[kind])).toBe(slots - 2);
    expect(maxBuy(merged.save, kind)).toBe(2);
  });

  it.each(kinds)(
    '%s: merging into the locked row reveals it and adds the next locked row',
    (kind) => {
      const state = withUnits(kind, counts(kind, { 1: 3 }), 1);
      expect(panelRows(state.save, kind)).toEqual([
        { level: 1, locked: false },
        { level: 2, locked: true },
      ]);
      expect(panelRows(mergeInto(state, 2, kind).save, kind)).toEqual([
        { level: 1, locked: false },
        { level: 2, locked: false },
        { level: 3, locked: true },
      ]);
    },
  );

  it.each([
    ['chicken', 10],
    ['clicker', 5],
  ] as const)('%s: the highest level is %i and gets no locked row above it', (kind, top) => {
    const state = withUnits(kind, counts(kind, { [top - 1]: 3 }), top - 1);
    const merged = mergeInto(state, top, kind);
    const rows = panelRows(merged.save, kind);
    expect(rows).toHaveLength(top);
    expect(rows.every((row) => !row.locked)).toBe(true);
    expect(mergeInto(merged, top + 1, kind)).toBe(merged);
  });

  it('after prestige both lists are back to Level 1 and a locked Level 2', () => {
    const before = game({
      units: { chicken: [0, 0, 0, 0, 0, 1, 0, 0, 0, 0], clicker: [0, 0, 0, 2, 1] },
      runMaxLevel: { chicken: 6, clicker: 5 },
      xp: BALANCE.prestigeEMin,
    });
    const after = prestigeNow(before).save;
    expect(after.units).toEqual(newSave().units);
    for (const kind of kinds) {
      expect(panelRows(after, kind)).toEqual([
        { level: 1, locked: false },
        { level: 2, locked: true },
      ]);
    }
  });
});

describe('player level, XP and golden eggs (PBI-16, §2, §5.1)', () => {
  it('golden eggs never come from clicks: clicks below 1,000 XP pay none', () => {
    let state = game();
    for (let i = 0; i < 400; i++) state = clickCoop(state, i * 50, plain);
    expect(state.save.xp).toBeGreaterThan(700);
    expect(state.save.xp).toBeLessThan(1000);
    expect(state.save.goldenEggs).toBe(0);
  });

  it('auto-clicks count as XP and pay the level rewards too', () => {
    // 25 clickers earn 2.5 eggs a second: 1,000 XP after 400 s of 250 ms ticks
    let state = withClickers(25);
    for (let i = 0; i < 1600; i++) state = tick(state, 250, plain);
    expect(state.save.xp).toBe(1000);
    expect(state.save.goldenEggs).toBe(2);
  });

  it('offline time counts as XP and pays every level crossed while away (§5.2)', () => {
    // 25 Level 5 clickers for 4 hours cross many levels in one tick
    const state = game({
      units: { chicken: newSave().units.chicken, clicker: [0, 0, 0, 0, 25] },
    });
    const after = tick(state, 4 * HOUR, plain).save;
    expect(after.xp).toBe(after.eggs);
    // Reaching level L pays 2^(L−1): the sum for levels 2…L is 2^L − 2
    // 25 × 256 power / 10 s × 1.122 (critical hit and double click) × 14,400 s ≈ 10.3M XP: level 10
    const level = playerLevelFromXp(after.xp);
    expect(level).toBe(10);
    expect(after.goldenEggs).toBe(2 ** level - 2);
    expect(after.goldenEggs).toBe(1022);
  });

  it('a save that already has golden eggs keeps them and adds only the new rewards', () => {
    const state = clickCoop(game({ xp: 999, goldenEggs: 5 }), 0, plain);
    expect(state.save.xp).toBe(999 + FIRST);
    expect(state.save.goldenEggs).toBe(7);
  });
});

describe('permanent upgrades (PBI-17, §4.1)', () => {
  it('lists the 17 upgrades with tier, cap, area and the price of the next tier', () => {
    const rows = upgradeRows(game({ goldenEggs: 2 }).save);
    expect(rows.map((row) => row.id)).toEqual(UPGRADE_IDS);
    expect(rows[0]).toMatchObject({
      area: 'manual',
      tier: 0,
      maxTier: 10,
      cost: 2,
      affordable: true,
    });
    expect(rows.find((row) => row.id === 'chickenAutoMerge')).toMatchObject({
      area: 'merging',
      maxTier: 1,
      cost: 2000,
      affordable: false,
    });
  });

  it('tier k costs base × 2^(k−1) golden eggs', () => {
    let state = game({ goldenEggs: 2 + 4 + 8 });
    for (let k = 1; k <= 3; k++) {
      expect(upgradeRows(state.save)[0]!.cost).toBe(
        UPGRADES.manualCritChance.baseCost * 2 ** (k - 1),
      );
      state = buyUpgradeTier(state, 'manualCritChance');
    }
    expect(state.save.upgrades).toEqual({ manualCritChance: 3 });
    expect(state.save.goldenEggs).toBe(0);
    expect(upgradeRows(state.save)[0]!.cost).toBe(16);
  });

  it('does nothing without enough golden eggs or at the cap', () => {
    const poor = game({ goldenEggs: 1 });
    expect(buyUpgradeTier(poor, 'manualCritChance')).toBe(poor);
    const capped = game({ goldenEggs: 1e9, upgrades: { chickenAutoMerge: 1 } });
    expect(buyUpgradeTier(capped, 'chickenAutoMerge')).toBe(capped);
    const row = upgradeRows(capped.save).find((r) => r.id === 'chickenAutoMerge');
    expect(row).toMatchObject({ tier: 1, cost: null, affordable: false, nextEffects: null });
  });

  it('a manual critical hit tier works from the next click', () => {
    // 0.07 is above the 5% start chance and below 5% + 5 tiers × 1%
    const roll = () => 0.07;
    let state = game({ goldenEggs: 2 + 4 + 8 + 16 + 32 });
    expect(clickCoop(state, 0, roll).save.eggs).toBe(FIRST);
    for (let k = 0; k < 5; k++) state = buyUpgradeTier(state, 'manualCritChance');
    expect(clickCoop(state, 0, roll).save.eggs).toBeCloseTo(
      FIRST * BALANCE.manualClick.critMultiplier,
    );
  });

  it('a clicker interval tier works from the next tick: 9.5 s instead of 10 s', () => {
    const state = game({
      goldenEggs: 4,
      units: { chicken: newSave().units.chicken, clicker: [1, 0, 0, 0, 0] },
    });
    expect(tick(state, 9_500, plain).save.eggs).toBe(0);
    expect(tick(buyUpgradeTier(state, 'clickerInterval'), 9_500, plain).save.eggs).toBe(1);
  });

  it.each([
    // [upgrade, rolls of one click: critical hit, double click, eggs with T = 1 after one tier, before the combo]
    ['manualCritMultiplier', [0, 0.5], 3.5],
    ['manualDoubleChance', [0.5, 0.025], 2],
  ] as const)('a %s tier works from the next click', (id, rolls, eggs) => {
    const state = game({ goldenEggs: 4 });
    const roll = (r: readonly number[]) => {
      let i = 0;
      return () => r[i++] ?? 0.5;
    };
    const before = clickCoop(state, 0, roll(rolls)).save.eggs;
    const after = clickCoop(buyUpgradeTier(state, id), 0, roll(rolls)).save.eggs;
    expect(before).toBeCloseTo(FIRST * (id === 'manualCritMultiplier' ? 3 : 1));
    expect(after).toBeCloseTo(FIRST * eggs);
  });

  it.each([
    // [upgrade, rolls of one auto-click, eggs of one Level 1 clicker click after one tier]
    ['clickerCritChance', [0.055, 0.5], 3],
    ['clickerCritMultiplier', [0, 0.5], 3.5],
    ['clickerDoubleChance', [0.5, 0.025], 2],
  ] as const)('a %s tier works from the next auto-click', (id, rolls, eggs) => {
    const state = game({
      goldenEggs: 4,
      units: { chicken: newSave().units.chicken, clicker: [1, 0, 0, 0, 0] },
    });
    const roll = () => {
      let i = 0;
      return () => rolls[i++] ?? 0.5;
    };
    const interval = BALANCE.clicker.intervalSeconds * 1000;
    expect(tick(buyUpgradeTier(state, id), interval, roll()).save.eggs).toBe(eggs);
  });

  it('keeps upgrade ids it does not know, from a newer save version', () => {
    const state = game({ goldenEggs: 2, upgrades: { futureUpgrade: 3 } });
    expect(buyUpgradeTier(state, 'manualCritChance').save.upgrades).toEqual({
      futureUpgrade: 3,
      manualCritChance: 1,
    });
  });

  it('shows the value now and after the next tier: combo cap +0.1x per tier', () => {
    const row = upgradeRows(game().save).find((r) => r.id === 'comboCap')!;
    expect(row.effects.comboCap).toBe(2);
    expect(row.nextEffects!.comboCap).toBeCloseTo(2.1);
  });

  it('bought tiers survive prestige (§4.3)', () => {
    const before = game({
      units: { ...newSave().units, chicken: [0, 0, 0, 0, 0, 1, 0, 0, 0, 0] },
      runMaxLevel: { chicken: 6, clicker: 0 },
      xp: BALANCE.prestigeEMin,
      goldenEggs: 4,
    });
    const after = prestigeNow(buyUpgradeTier(before, 'clickerInterval')).save;
    expect(after.upgrades).toEqual({ clickerInterval: 1 });
    expect(after.goldenEggs).toBe(0);
  });
});

describe('combo bar (PBI-12, §3.2)', () => {
  const { fillPerClick, decayPerSecond } = BALANCE.combo;
  /** `n` manual clicks `gapMs` apart; at most 20 count in one second */
  const clicks = (state: GameState, n: number, gapMs = 0) =>
    Array.from({ length: n }).reduce<GameState>((s, _, i) => clickCoop(s, i * gapMs, plain), state);
  /** A full bar, filled by a click at time 0 */
  const full = (state: GameState = game()): GameState => ({ ...state, comboFill: 1, comboAt: 0 });

  it('starts empty, at ×1, and is not saved: a loaded game starts empty again', () => {
    const state = clicks(game(), 5);
    expect(game().comboFill).toBe(0);
    expect(comboOf(game(), 0)).toBe(1);
    expect(state.comboFill).toBeGreaterThan(0);
    expect(newGame(state.save).comboFill).toBe(0);
  });

  it('each manual click fills the bar by the simulated amount, up to full', () => {
    expect(fillPerClick).toBe(0.05);
    expect(clicks(game(), 1).comboFill).toBe(fillPerClick);
    expect(clicks(game(), 3).comboFill).toBeCloseTo(3 * fillPerClick);
    // 20 clicks at once fill the bar; 50 ms apart a click adds 0.05 and the gap drains 0.01, so 25 fill it
    expect(clicks(game(), 20).comboFill).toBeCloseTo(1);
    expect(clicks(game(), 40, 50).comboFill).toBe(1);
  });

  it('a click earns T × (1 + fill × (cap − 1)) with the bar it has just filled', () => {
    // 3 Level 1 chickens: T = 3; the start cap is 2x
    let state = game({ units: { ...newSave().units, chicken: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0] } });
    const earned: number[] = [];
    for (let i = 0; i < 3; i++) {
      const before = state.save.eggs;
      state = clickCoop(state, 0, plain);
      earned.push(state.save.eggs - before);
    }
    expect(earned[0]).toBeCloseTo(3 * 1.05);
    expect(earned[1]).toBeCloseTo(3 * 1.1);
    expect(earned[2]).toBeCloseTo(3 * 1.15);
    expect(comboOf(state, 0)).toBeCloseTo(1.15);
  });

  it('gives ×2 when full at the start and up to ×3 with the 10 tiers of Combo cap', () => {
    const capped = (upgrades: SaveGame['upgrades']) => full(game({ upgrades }));
    expect(comboOf(capped({}), 0)).toBe(2);
    expect(comboOf(capped({ comboCap: 1 }), 0)).toBeCloseTo(2.1);
    expect(comboOf(capped({ comboCap: 10 }), 0)).toBeCloseTo(3);
    expect(clickCoop(capped({ comboCap: 10 }), 0, plain).save.eggs).toBeCloseTo(3);
  });

  it('drains at the simulated rate from the last click, never below empty', () => {
    expect(decayPerSecond).toBe(0.2);
    expect(comboFillAt(full(), 1000)).toBeCloseTo(0.8);
    expect(comboFillAt(full(), 500)).toBeCloseTo(0.9);
    expect(comboFillAt(full(), 5000)).toBe(0);
    expect(comboFillAt(full(), 60_000)).toBe(0);
    expect(comboOf(full(), 5000)).toBe(1);
    // Ticks do not move the bar: only the time since the last click does
    expect(comboFillAt(tick(full(), 1000, plain), 1000)).toBeCloseTo(0.8);
  });

  it('a click between two ticks starts from the bar drained up to that click', () => {
    // 0.05, then 240 ms drain 0.048 before the second click adds 0.05
    expect(clicks(game(), 2, 240).comboFill).toBeCloseTo(0.052);
  });

  it('a click after a partial drain starts from the drained bar', () => {
    // Full bar, one second without taps: 0.8; the tap fills it to 0.85 and earns T × 1.85
    const after = clickCoop(tick(full(), 1000, plain), 1000, plain);
    expect(after.comboFill).toBeCloseTo(0.85);
    expect(after.save.eggs).toBeCloseTo(1.85);
    expect(comboOf(after, 1250)).toBeCloseTo(1.8);
  });

  it('a click over the limit of 20 a second does not fill the bar', () => {
    const state = clicks(game(), BALANCE.maxManualClicksPerSecond);
    expect(clickCoop(state, 999, plain)).toBe(state);
  });

  it('never applies to auto-clicks, which do not fill the bar either', () => {
    const clickers = withClickers(1);
    // One Level 1 clicker clicks once in 10 s: T = 1 with a full bar too
    expect(eggsAfter({ ...clickers, comboFill: 1 }, [10_000])).toBe(1);
    expect(tick(clickers, 10_000, plain).comboFill).toBe(0);
  });

  it('never applies to offline earnings, and the bar is empty after a long gap (§5.2)', () => {
    const clickers = withClickers(25);
    const away = tick(clickers, 4 * HOUR, plain);
    const awayFull = tick(full(clickers), 4 * HOUR, plain);
    expect(awayFull.save.eggs).toBeGreaterThan(0);
    expect(awayFull.save.eggs).toBe(away.save.eggs);
    expect(comboFillAt(awayFull, 4 * HOUR)).toBe(0);
  });
});

describe('auto-merge (PBI-18, §3.5, §3.6)', () => {
  const chickens = (counts: number[], bought = 0, change: Partial<SaveGame> = {}) =>
    game({
      units: {
        ...newSave().units,
        chicken: [...counts, ...new Array<number>(10 - counts.length).fill(0)],
      },
      bought: { chicken: bought, clicker: 0 },
      upgrades: { chickenAutoMerge: 1 },
      ...change,
    });
  const clickers = (counts: number[], upgrades: SaveGame['upgrades']) =>
    game({ units: { ...newSave().units, clicker: counts }, upgrades });
  const merged = (counts: number[]) => [
    ...counts,
    ...new Array<number>(10 - counts.length).fill(0),
  ];

  it('is on per tab: the chicken upgrade does not turn on the clickers', () => {
    expect(autoMergeOn(game().save, 'chicken')).toBe(false);
    expect(autoMergeOn(chickens([1]).save, 'chicken')).toBe(true);
    expect(autoMergeOn(chickens([1]).save, 'clicker')).toBe(false);
    expect(autoMergeOn(clickers([1, 0, 0, 0, 0], { clickerAutoMerge: 1 }).save, 'clicker')).toBe(
      true,
    );
  });

  it('Buy ×1 merges every possible triple afterwards and counts the merge', () => {
    const state = buyUnit(chickens([2], 1, { eggs: 100 }));
    expect(state.save.units.chicken).toEqual(merged([0, 1]));
    expect(state.save.merges).toBe(1);
    expect(state.save.bought.chicken).toBe(2);
    expect(saveGameSchema.safeParse(state.save).success).toBe(true);
    // Without the upgrade the same purchase leaves 3 Level 1 chickens for the Merge button
    const manual = buyUnit(chickens([2], 1, { eggs: 100, upgrades: {} }));
    expect(manual.save.units.chicken).toEqual(merged([3]));
    expect(manual.save.merges).toBe(0);
  });

  it('chains upward from the lowest level', () => {
    const state = buyUnit(chickens([2, 2, 2], 0, { eggs: 5 }));
    expect(state.save.units.chicken).toEqual(merged([0, 0, 0, 1]));
    expect(state.save.merges).toBe(3);
  });

  it('records the highest level reached: Level 6 opens its row and unlocks prestige', () => {
    const start = chickens([2, 2, 2, 2, 2], 0, { eggs: 5, xp: BALANCE.prestigeEMin });
    expect(prestigePoints(start.save)).toBe(0);
    const state = buyUnit(start);
    expect(state.save.units.chicken).toEqual(merged([0, 0, 0, 0, 0, 1]));
    expect(state.save.runMaxLevel.chicken).toBe(6);
    expect(state.save.maxChickenLevel).toBe(6);
    expect(prestigePoints(state.save)).toBeGreaterThan(0);
    expect(panelRows(state.save).at(-1)).toEqual({ level: 7, locked: true });
  });

  it('Max keeps buying while the eggs last, not limited by the free places', () => {
    const off = chickens([49], 48, { eggs: 1e9, upgrades: {} });
    expect(maxBuy(off.save)).toBe(1);
    const on = chickens([49], 48, { eggs: 1e9 });
    expect(maxBuy(on.save)).toBeGreaterThan(50);
    const after = buyMaxUnits(on);
    expect(after.save.bought.chicken).toBe(48 + maxBuy(on.save));
    expect(totalUnits(after.save.units.chicken)).toBeLessThanOrEqual(BALANCE.chicken.slots);
    expect(after.save.merges).toBeGreaterThan(0);
    expect(after.save.eggs).toBeLessThan(1e9);
    expect(saveGameSchema.safeParse(after.save).success).toBe(true);
  });

  it('Max is the same as pressing Buy ×1 until nothing can be bought, merges included', () => {
    const start = chickens([3, 1], 4, { eggs: 120_000 });
    let pressed = start;
    for (let next = buyUnit(pressed); next !== pressed; next = buyUnit(pressed)) pressed = next;
    const max = buyMaxUnits(start);
    expect(max.save).toEqual(pressed.save);
    expect(max.save.merges).toBe(pressed.save.merges);
  });

  it('Max does nothing, and shows 0, without eggs or room', () => {
    const poor = chickens([1], 0, { eggs: 4 });
    expect(maxBuy(poor.save)).toBe(0);
    expect(buyMaxUnits(poor)).toBe(poor);
    const clogged = clickers([0, 0, 0, 0, 25], { clickerAutoMerge: 1 });
    const rich = { ...clogged, save: { ...clogged.save, eggs: 1e12 } };
    expect(maxBuy(rich.save, 'clicker')).toBe(0);
    expect(buyMaxUnits(rich, 'clicker')).toBe(rich);
  });

  it('works for the auto-clickers with their own upgrade', () => {
    const base = { ...clickers([2, 0, 0, 0, 0], { clickerAutoMerge: 1 }) };
    const state = buyUnit({ ...base, save: { ...base.save, eggs: 1_000 } }, 'clicker');
    expect(state.save.units.clicker).toEqual([0, 1, 0, 0, 0]);
    expect(state.save.merges).toBe(1);
    expect(state.save.runMaxLevel.clicker).toBe(2);
    // The chicken upgrade alone leaves the clickers to the Merge button
    const manual = clickers([2, 0, 0, 0, 0], { chickenAutoMerge: 1 });
    const bought = buyUnit({ ...manual, save: { ...manual.save, eggs: 1_000 } }, 'clicker');
    expect(bought.save.units.clicker).toEqual([3, 0, 0, 0, 0]);
  });

  it('buying the upgrade merges what is already there, since the Merge buttons are gone', () => {
    const state = buyUpgradeTier(
      game({ goldenEggs: 2_000, units: { ...newSave().units, chicken: merged([9]) } }),
      'chickenAutoMerge',
    );
    expect(state.save.units.chicken).toEqual(merged([0, 0, 1]));
    expect(state.save.merges).toBe(4);
    expect(state.save.runMaxLevel.chicken).toBe(3);
    expect(state.save.goldenEggs).toBe(0);
    // Another upgrade merges nothing, and nothing happens without the upgrade
    const other = game({ goldenEggs: 2, units: { ...newSave().units, chicken: merged([9]) } });
    expect(buyUpgradeTier(other, 'manualCritChance').save.units.chicken).toEqual(merged([9]));
  });
});

describe('feeds (PBI-21, §3.8)', () => {
  const NOW = 1_000_000;
  /** The first seed whose result is `kind`: the result depends on the feed and the seed alone */
  const seedFor = (id: FeedId, kind: 'boost' | 'nothing' | 'death') => {
    for (let seed = 0; ; seed++) if (rollFeed(id, seed).kind === kind) return seed;
  };
  const withEggs = (eggs: number, change: Partial<SaveGame> = {}) => game({ eggs, ...change });
  const chickens = (counts: number[]) => ({
    units: {
      ...newSave().units,
      chicken: [...counts, ...new Array<number>(10 - counts.length).fill(0)],
    },
  });

  it('prices are 20, 80 and 210 seconds of R = T × (auto-click rate + 5), in eggs', () => {
    expect(feedPriceList(game().save)).toEqual({ corn: 100, worm: 400, mystery: 1050 });
    // 2 Level 1 clickers every 10 s: rate 0.2, R = 5.2
    const clickers = game({ units: { ...newSave().units, clicker: [2, 0, 0, 0, 0] } });
    expect(feedPriceList(clickers.save).corn).toBeCloseTo(104);
    // T includes the prestige multiplier: 1.75 × 5 = 8.75
    const prestiged = game({ prestigePointsTaken: 10 });
    expect(feedPriceList(prestiged.save).corn).toBeCloseTo(175);
  });

  it('buying takes the price, starts the feed for 60 s and the cooldown after it, and keeps the seed', () => {
    const state = buyFeed(withEggs(500), 'corn', 123, NOW);
    expect(state.save.eggs).toBe(400);
    expect(state.save.feed).toEqual({
      active: { id: 'corn', seed: 123, endsAt: NOW + 60_000 },
      cooldownEndsAt: NOW + 240_000,
    });
    expect(state.lastFeed).toEqual({ id: 'corn', kind: 'boost', multiplier: 2 });
    // Feeds spend eggs and earn no XP
    expect(state.save.xp).toBe(0);
    expect(saveGameSchema.safeParse(state.save).success).toBe(true);
  });

  it('refuses without the eggs, while a feed works and in the cooldown; allows it when that is over', () => {
    const poor = withEggs(99);
    expect(buyFeed(poor, 'corn', 1, NOW)).toBe(poor);
    const fed = buyFeed(withEggs(10_000), 'corn', 1, NOW);
    for (const at of [NOW, NOW + 59_999, NOW + 60_000, NOW + 239_999]) {
      expect(canBuyFeedNow(fed.save, 'worm', at)).toBe(false);
      expect(buyFeed(fed, 'worm', 2, at)).toBe(fed);
    }
    expect(canBuyFeedNow(fed.save, 'worm', NOW + 240_000)).toBe(true);
    expect(buyFeed(fed, 'worm', 2, NOW + 240_000).save.feed.active?.id).toBe('worm');
  });

  it('the cooldown runs on real time: after a long gap nothing works and a feed can be bought', () => {
    const fed = buyFeed(withEggs(10_000), 'worm', seedFor('worm', 'boost'), NOW);
    const later = NOW + 3_600_000;
    expect(feedFactor(fed.save, later)).toBe(1);
    expect(canBuyFeedNow(fed.save, 'corn', later)).toBe(true);
  });

  it('boosts the manual clicks and the auto-clicks while it works, and no longer afterwards', () => {
    const fed = buyFeed(withEggs(1_000), 'corn', 5, NOW);
    expect(feedFactor(fed.save, NOW + 30_000)).toBe(2);
    expect(feedFactor(fed.save, NOW + 60_000)).toBe(1);
    // Manual: T = 1 on a click of the empty bar, combo 1.05, feed ×2
    const click = clickCoop(fed, 0, plain, feedFactor(fed.save, NOW + 1));
    expect(click.save.eggs - fed.save.eggs).toBeCloseTo(1.05 * 2);
    // Auto: one Level 1 clicker clicks once in 10 s
    const ring = buyFeed(
      withEggs(1_000, { units: { ...newSave().units, clicker: [1, 0, 0, 0, 0] } }),
      'corn',
      5,
      NOW,
    );
    expect(tick(ring, 10_000, plain, NOW + 1_000).save.eggs - ring.save.eggs).toBe(2);
    expect(tick(ring, 10_000, plain, NOW + 70_000).save.eggs - ring.save.eggs).toBe(1);
    // Without a clock no feed counts
    expect(tick(ring, 10_000, plain).save.eggs - ring.save.eggs).toBe(1);
  });

  it('does not work offline: a long gap earns the same with or without a feed', () => {
    const base = game({
      units: { ...newSave().units, clicker: [0, 0, 0, 0, 25] },
      eggs: 1_000_000,
    });
    const fed = buyFeed(base, 'corn', 5, NOW);
    const away = tick(fed, 4 * HOUR, plain, NOW + 1_000).save.eggs - fed.save.eggs;
    const without = tick(base, 4 * HOUR, plain).save.eggs - base.save.eggs;
    expect(away).toBe(without);
  });

  it('worm and mystery feed multiply only when the seed says so', () => {
    const boost = buyFeed(withEggs(5_000), 'worm', seedFor('worm', 'boost'), NOW);
    expect(feedFactor(boost.save, NOW + 1)).toBe(4);
    const nothing = buyFeed(withEggs(5_000), 'worm', seedFor('worm', 'nothing'), NOW);
    expect(feedFactor(nothing.save, NOW + 1)).toBe(1);
    expect(nothing.lastFeed).toEqual({ id: 'worm', kind: 'nothing' });
    // The eggs are spent anyway, and the cooldown runs
    expect(nothing.save.eggs).toBe(4_600);
    expect(nothing.save.feed.cooldownEndsAt).toBe(NOW + 240_000);
    const mystery = buyFeed(withEggs(5_000), 'mystery', seedFor('mystery', 'boost'), NOW);
    expect(feedFactor(mystery.save, NOW + 1)).toBe(10);
  });

  it('the result is the same after a reload: it comes from the saved seed alone', () => {
    const seed = seedFor('mystery', 'boost');
    const fed = buyFeed(withEggs(5_000), 'mystery', seed, NOW);
    const reloaded = newGame(saveGameSchema.parse(JSON.parse(JSON.stringify(fed.save))));
    expect(feedFactor(reloaded.save, NOW + 5_000)).toBe(feedFactor(fed.save, NOW + 5_000));
    expect(feedFactor(reloaded.save, NOW + 5_000)).toBe(10);
  });

  it('a death removes one random chicken, once, and keeps n and the highest level reached', () => {
    // T = 3 + 16 = 19, so a Mystery Feed costs 210 × 19 × 5 = 19,950 eggs
    const start = withEggs(100_000, {
      ...chickens([3, 0, 1]),
      bought: { chicken: 5, clicker: 0 },
      runMaxLevel: { chicken: 6, clicker: 0 },
    });
    const state = buyFeed(start, 'mystery', seedFor('mystery', 'death'), NOW);
    expect(totalUnits(state.save.units.chicken)).toBe(3);
    expect(state.lastFeed?.kind).toBe('death');
    expect(state.save.bought.chicken).toBe(5);
    expect(state.save.runMaxLevel.chicken).toBe(6);
    expect(feedFactor(state.save, NOW + 1)).toBe(1);
    expect(state.save.eggs).toBe(100_000 - 19_950);
    expect(saveGameSchema.safeParse(state.save).success).toBe(true);
    // Reloading does not kill another one: nothing is rolled again
    expect(totalUnits(newGame(state.save).save.units.chicken)).toBe(3);
  });

  it('the last chicken never dies, but the feed is still paid and cooling down', () => {
    const start = withEggs(5_000);
    expect(totalUnits(start.save.units.chicken)).toBe(1);
    const state = buyFeed(start, 'mystery', seedFor('mystery', 'death'), NOW);
    expect(state.save.units.chicken).toEqual(start.save.units.chicken);
    expect(state.lastFeed).toEqual({ id: 'mystery', kind: 'spared' });
    expect(state.save.eggs).toBe(5_000 - 1_050);
    expect(state.save.feed.cooldownEndsAt).toBe(NOW + 240_000);
  });

  it('a feed does not trigger auto-merge', () => {
    const start = withEggs(5_000, { ...chickens([3]), upgrades: { chickenAutoMerge: 1 } });
    const state = buyFeed(start, 'corn', 1, NOW);
    expect(state.save.units.chicken[0]).toBe(3);
    expect(state.save.merges).toBe(0);
  });

  it('prestige ends the working feed but the cooldown stays', () => {
    const fed = buyFeed(
      withEggs(5_000, { xp: BALANCE.prestigeEMin, runMaxLevel: { chicken: 6, clicker: 0 } }),
      'corn',
      1,
      NOW,
    );
    const after = prestigeNow(fed);
    expect(after.save.feed).toEqual({ active: null, cooldownEndsAt: NOW + 240_000 });
    expect(feedFactor(after.save, NOW + 1)).toBe(1);
    expect(canBuyFeedNow({ ...after.save, eggs: 5_000 }, 'corn', NOW + 100_000)).toBe(false);
  });
});

describe('2-for-1 chances and discounts (PBI-19, §3.5, §3.6, §4.1)', () => {
  // Below the 20% of ten tiers of buying and the 10% of ten tiers of merging, and not below the 5% critical chance
  const LUCKY = () => 0.05;
  const units = (state: GameState, kind: 'chicken' | 'clicker' = 'chicken') =>
    state.save.units[kind];
  const pad = (counts: number[]) => [...counts, ...new Array<number>(10 - counts.length).fill(0)];
  const withUnits = (counts: number[], change: Partial<SaveGame> = {}) =>
    game({ units: { ...newSave().units, chicken: pad(counts) }, ...change });

  it('never calls the rng without the upgrades: no chance, no draw', () => {
    const spy = vi.fn(() => 0);
    const state = withUnits([3], { eggs: 1_000 });
    buyUnit(state, 'chicken', spy);
    buyMaxUnits(state, 'chicken', spy);
    mergeInto(state, 2, 'chicken', spy);
    expect(spy).not.toHaveBeenCalled();
  });

  it('a lucky purchase gives 2 chickens, and only one purchase counts for the price (n)', () => {
    const state = buyUnit(
      game({ eggs: 100, upgrades: { chickenDoubleBuy: 10 } }),
      'chicken',
      LUCKY,
    );
    expect(units(state)[0]).toBe(3);
    expect(state.save.bought.chicken).toBe(1);
    expect(state.save.eggs).toBe(95);
    // The next price is the one of the second purchase, not the third
    expect(buyPrice(state.save)).toBe(unitPrice(BALANCE.chicken.priceBase, 1));
    expect(saveGameSchema.safeParse(state.save).success).toBe(true);
  });

  it('the draw is rng() < chance: tier 5 is 10%', () => {
    const buy = (roll: number) =>
      units(
        buyUnit(game({ eggs: 100, upgrades: { chickenDoubleBuy: 5 } }), 'chicken', () => roll),
      )[0];
    expect(buy(0.099)).toBe(3);
    expect(buy(0.1)).toBe(2);
  });

  it('the chicken and the clicker chances are separate', () => {
    const chickenOnly = game({ eggs: 1_000, upgrades: { chickenDoubleBuy: 10 } });
    expect(units(buyUnit(chickenOnly, 'clicker', LUCKY), 'clicker')[0]).toBe(1);
    expect(units(buyUnit(chickenOnly, 'chicken', LUCKY))[0]).toBe(3);
    const clickerOnly = game({ eggs: 1_000, upgrades: { clickerDoubleBuy: 10 } });
    expect(units(buyUnit(clickerOnly, 'clicker', LUCKY), 'clicker')[0]).toBe(2);
    expect(units(buyUnit(clickerOnly, 'chicken', LUCKY))[0]).toBe(2);
  });

  it('there is no second unit without a free place', () => {
    const full = withUnits([49], { eggs: 1_000, upgrades: { chickenDoubleBuy: 10 } });
    expect(units(buyUnit(full, 'chicken', LUCKY))[0]).toBe(50);
    const room = withUnits([48], { eggs: 1_000, upgrades: { chickenDoubleBuy: 10 } });
    expect(units(buyUnit(room, 'chicken', LUCKY))[0]).toBe(50);
  });

  it('Max rolls every purchase, and the Max button shows an upper bound', () => {
    const start = withUnits([45], { eggs: 1e9, upgrades: { chickenDoubleBuy: 10 } });
    // Without the rng Max buys the 5 free places; lucky draws fill them faster: 47, 49, then one single unit
    expect(units(buyMaxUnits(start))[0]).toBe(50);
    const lucky = buyMaxUnits(start, 'chicken', LUCKY);
    expect(units(lucky)[0]).toBe(50);
    expect(lucky.save.bought.chicken).toBe(3);
    expect(maxBuy(start.save)).toBe(5);
    expect(lucky.save.bought.chicken).toBeLessThanOrEqual(maxBuy(start.save));
  });

  it('Max with the eggs for 3 purchases and every one lucky gives 6 chickens', () => {
    const prices = [0, 1, 2].reduce((sum, n) => sum + unitPrice(BALANCE.chicken.priceBase, n), 0);
    const state = buyMaxUnits(
      game({ eggs: prices, upgrades: { chickenDoubleBuy: 10 } }),
      'chicken',
      LUCKY,
    );
    expect(units(state)[0]).toBe(7);
    expect(state.save.bought.chicken).toBe(3);
    expect(state.save.eggs).toBe(0);
  });

  it('a lucky merge gives 2 units of the level, for 3 below, and counts once', () => {
    const state = withUnits([6], { upgrades: { chickenDoubleMerge: 10 } });
    const merged = mergeInto(state, 2, 'chicken', LUCKY);
    expect(units(merged).slice(0, 3)).toEqual([3, 2, 0]);
    expect(merged.save.merges).toBe(1);
    expect(merged.save.runMaxLevel.chicken).toBe(2);
    // An unlucky draw gives the usual one; the merge chance is 10%
    expect(units(mergeInto(state, 2, 'chicken', () => 0.1)).slice(0, 3)).toEqual([3, 1, 0]);
    // Clickers have their own chance
    expect(units(mergeInto(state, 2, 'clicker', LUCKY), 'clicker')).toEqual(
      units(state, 'clicker'),
    );
  });

  it('with auto-merge a lucky purchase and a lucky merge both count', () => {
    // 2 Level 1 + the purchase + its bonus = 4; the merge takes 3 and gives 2: Level 1 ×1, Level 2 ×2
    const state = withUnits([2], {
      eggs: 100,
      upgrades: { chickenAutoMerge: 1, chickenDoubleBuy: 10, chickenDoubleMerge: 10 },
    });
    const bought = buyUnit(state, 'chicken', LUCKY);
    expect(units(bought).slice(0, 3)).toEqual([1, 2, 0]);
    expect(bought.save.merges).toBe(1);
    expect(bought.save.bought.chicken).toBe(1);
    // Max draws in the order of buying one at a time
    const max = buyMaxUnits(
      withUnits([2], {
        eggs: 71,
        upgrades: { chickenAutoMerge: 1, chickenDoubleBuy: 10, chickenDoubleMerge: 10 },
      }),
      'chicken',
      LUCKY,
    );
    expect(max.save.bought.chicken).toBe(3);
  });

  it('a discount lowers only the base price: 10 tiers make the first prices 4 and 16, not 5 and 20', () => {
    const base = BALANCE.chicken.priceBase;
    const cheap = game({ eggs: 1_000, upgrades: { chickenDiscount: 10 } });
    expect(buyPrice(game().save)).toBe(5);
    expect(buyPrice(cheap.save)).toBe(4);
    const second = buyUnit(cheap);
    expect(second.save.eggs).toBe(996);
    expect(buyPrice(second.save)).toBe(16);
    // The same curve of n and the same exponent, with a base 20% lower
    for (const n of [0, 1, 5, 40])
      expect(unitPrice(base * 0.8, n)).toBeLessThan(unitPrice(base, n));
    expect(buyPrice(second.save)).toBe(unitPrice(base * 0.8, 1));
    // Each kind has its own discount
    expect(buyPrice(cheap.save, 'clicker')).toBe(45);
    const clickers = game({ upgrades: { clickerDiscount: 10 } });
    expect(buyPrice(clickers.save, 'clicker')).toBe(36);
    expect(buyPrice(clickers.save)).toBe(5);
  });

  it('a discount does not change n: the purchases are counted as before', () => {
    let cheap = game({ eggs: 1e6, upgrades: { chickenDiscount: 10 } });
    let normal = game({ eggs: 1e6 });
    for (let i = 0; i < 6; i++) {
      cheap = buyUnit(cheap);
      normal = buyUnit(normal);
    }
    expect(cheap.save.bought.chicken).toBe(normal.save.bought.chicken);
    expect(cheap.save.eggs).toBeGreaterThan(normal.save.eggs);
  });
});

describe('a full coop or clicker ring with nothing to merge (#526, #529)', () => {
  const lockedRing = () =>
    game({
      eggs: 1e30,
      bought: { chicken: 0, clicker: 80 },
      units: { chicken: newSave().units.chicken, clicker: [1, 2, 2, 2, 18] },
    });

  it('the Buy button buys the 2 units that merge, also without auto-merge', () => {
    const state = lockedRing();
    expect(autoMergeOn(state.save, 'clicker')).toBe(false);
    expect(buyCount(state.save, 'clicker')).toBe(2);
    expect(canBuy(state.save, 'clicker')).toBe(true);
    expect(buyPrice(state.save, 'clicker')).toBe(
      unitPrice(BALANCE.clicker.priceBase, 80) + unitPrice(BALANCE.clicker.priceBase, 81),
    );
    const next = buyUnit(state, 'clicker');
    expect(next.save.units.clicker).toEqual([0, 0, 0, 0, 19]);
    expect(next.save.bought.clicker).toBe(82);
    expect(next.save.merges).toBe(state.save.merges + 4);
  });

  it('a coop with free places buys ×1 as before', () => {
    const state = game({ eggs: 1e6 });
    expect(buyCount(state.save, 'chicken')).toBe(1);
  });
});
