import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  feedPrices,
  feedReferenceIncome,
  gainXp,
  newRound,
  newSave,
  prestigeMultiplier,
  totalUnits,
  unitPrice,
  type SaveGame,
} from '@chicken-farm/shared';
import {
  canBuy,
  canMergeInto,
  maxBuy,
  buyPrice,
  eggsPerClick,
  newGame,
  panelRows,
  playerOf,
  prestigePoints,
  roundOf,
} from './game';
import {
  newPrototype,
  prototypeReducer,
  type PrototypeAction,
  type PrototypeState,
} from './prototype';
import { TEST_STATES, testState } from './test-states';

// The test case ids refer to docs/tests/cases/PBI-06-prototype.md

const click: PrototypeAction = { type: 'click', now: 0, rolls: [0.5, 0.5] };
const buy: PrototypeAction = { type: 'buy' };
const prestige: PrototypeAction = { type: 'prestige' };
const merge = (level: number): PrototypeAction => ({ type: 'merge', level });
const tick = (elapsedMs: number): PrototypeAction => ({ type: 'tick', elapsedMs, rng: () => 0.5 });
const clicks = (n: number): PrototypeAction[] => Array.from({ length: n }, () => click);
const play = (state: PrototypeState, ...actions: PrototypeAction[]) =>
  actions.reduce(
    (s, action) =>
      prototypeReducer(
        s,
        action.type === 'click'
          ? { ...action, now: (s.game.manualClickTimes.at(-1) ?? -50) + 50 }
          : action,
      ),
    state,
  );
const saveOf = (state: PrototypeState) => state.game.save;
const prepared = (name: string) => testState(name)!;

/** A new game with the given Level 1 and Level 2 chickens. */
function chickens(level1: number, level2 = 0, eggs = 0): PrototypeState {
  const save: SaveGame = newSave();
  const chicken = save.units.chicken.map((_, i) => [level1, level2][i] ?? 0);
  return newPrototype(
    newGame({
      ...save,
      eggs,
      units: { ...save.units, chicken },
      bought: { ...save.bought, chicken: level1 - 1 },
    }),
  );
}

describe('prototype (PBI-06)', () => {
  it('TC-06-01 a new round has one Level 1 chicken, a locked Level 2 row and no prestige', () => {
    const save = saveOf(newPrototype());
    expect(save.eggs).toBe(0);
    expect(save.units.chicken[0]).toBe(1);
    expect(panelRows(save)).toEqual([
      { level: 1, locked: false },
      { level: 2, locked: true },
    ]);
    expect(prestigePoints(save)).toBe(0);
  });

  it('TC-06-02 a click earns the click value of all chickens, times the combo, and counts as XP', () => {
    // 3 Level 1 chickens: T = 3; the first click fills the empty combo bar to ×1.05 (PBI-12)
    const state = play(chickens(3), click);
    expect(eggsPerClick(saveOf(state))).toBe(3);
    expect(saveOf(state).eggs).toBeCloseTo(3 * 1.05);
    expect(saveOf(state).xp).toBe(saveOf(state).eggs);
    // The eggs of the first two chickens buy them, and one click then counts 3 chickens
    const twoChickens =
      unitPrice(BALANCE.chicken.priceBase, 0) + unitPrice(BALANCE.chicken.priceBase, 1);
    const bought = play(chickens(1, 0, twoChickens), buy, buy);
    expect(saveOf(bought).eggs).toBe(0);
    expect(eggsPerClick(saveOf(bought))).toBe(3);
  });

  it('TC-06-03 Buy ×1 charges the shown price, which grows with every purchase', () => {
    const base = BALANCE.chicken.priceBase;
    const total = [0, 1, 2, 3].reduce((sum, n) => sum + unitPrice(base, n), 0);
    let state = chickens(1, 0, total);
    const prices: number[] = [];
    for (let n = 0; n < 4; n++) {
      prices.push(buyPrice(saveOf(state)));
      state = prototypeReducer(state, buy);
    }
    expect(prices).toEqual([0, 1, 2, 3].map((n) => unitPrice(base, n)));
    expect(saveOf(state).eggs).toBe(0);
    expect(saveOf(state).units.chicken[0]).toBe(5);
  });

  it('TC-06-04 Buy ×1 does nothing without enough eggs', () => {
    const state = chickens(1, 0, buyPrice(newSave()) - 1);
    expect(canBuy(saveOf(state))).toBe(false);
    expect(prototypeReducer(state, buy)).toBe(state);
  });

  it('TC-06-05 the coop holds 50 chickens, and a merge makes room again', () => {
    let state = prototypeReducer(prepared('coop-49'), buy);
    expect(totalUnits(saveOf(state).units.chicken)).toBe(50);
    expect(saveOf(state).eggs).toBe(0);
    state = newPrototype(newGame({ ...saveOf(state), eggs: 1e12 }));
    expect(canBuy(saveOf(state))).toBe(false);
    expect(prototypeReducer(state, buy)).toBe(state);
    state = prototypeReducer(state, merge(2));
    expect(totalUnits(saveOf(state).units.chicken)).toBe(48);
    expect(canBuy(saveOf(state))).toBe(true);
  });

  it('TC-06-06 merging needs 3 chickens of the level below', () => {
    expect(canMergeInto(saveOf(chickens(2)), 2)).toBe(false);
    expect(prototypeReducer(chickens(2), merge(2))).toEqual(chickens(2));
    expect(canMergeInto(saveOf(chickens(3)), 2)).toBe(true);
  });

  it('TC-06-07 one press merges exactly one triple and costs nothing', () => {
    const before = chickens(7, 0, 100);
    expect(eggsPerClick(saveOf(before))).toBe(7);
    const after = saveOf(prototypeReducer(before, merge(2)));
    expect(after.units.chicken.slice(0, 2)).toEqual([4, 1]);
    expect(after.eggs).toBe(100);
    expect(eggsPerClick(after)).toBe(8);
  });

  it('TC-06-08 merging into the locked row reveals it and a new locked row below', () => {
    expect(panelRows(saveOf(prototypeReducer(chickens(3), merge(2))))).toEqual([
      { level: 1, locked: false },
      { level: 2, locked: false },
      { level: 3, locked: true },
    ]);
  });

  it('TC-06-09 Level 10 is the highest level', () => {
    const save = saveOf(play(prepared('level-9'), merge(9), merge(10)));
    expect(save.units.chicken[9]).toBe(1);
    expect(eggsPerClick(save)).toBe(262_144);
    expect(panelRows(save).at(-1)).toEqual({ level: 10, locked: false });
  });

  it('TC-06-10 prestige is not possible before Level 6', () => {
    const state = play(newPrototype(), ...clicks(50));
    expect(prestigePoints(saveOf(state))).toBe(0);
    expect(prototypeReducer(state, prestige)).toBe(state);
  });

  it('TC-06-11 and -12 prestige after Level 6 gives 10 points, resets the round and keeps the bonus', () => {
    let state = prepared('level-5');
    expect(prestigePoints(saveOf(state))).toBe(0);
    state = prototypeReducer(state, merge(6));
    expect(prestigePoints(saveOf(state))).toBe(10);

    state = prototypeReducer(state, prestige);
    const save = saveOf(state);
    expect(roundOf(save)).toEqual(newRound());
    expect(save.runMaxLevel.chicken).toBe(1);
    expect(save.prestigePointsTaken).toBe(10);
    expect(save.xp).toBe(BALANCE.prestigeEMin);
    expect(buyPrice(save)).toBe(unitPrice(BALANCE.chicken.priceBase, 0));
    expect(eggsPerClick(save)).toBe(prestigeMultiplier(10));
    expect(prestigePoints(save)).toBe(0);
  });

  it('TC-06-13 time played counts active play; the time to the first prestige stays', () => {
    let state = play(prepared('level-5'), tick(3000), tick(2000), merge(6), prestige);
    expect(state.firstPrestigeAfterMs).toBe(5000);
    // A frozen or sleeping tab is not play time
    state = play(state, tick(4000), tick(10 * 60_000));
    expect(state.playedMs).toBe(9000);

    // Four times E_min of XP gives 20 points in total, so a second prestige gives 10 more (§4.2)
    const save = saveOf(state);
    const player = gainXp(playerOf(save), 3 * BALANCE.prestigeEMin);
    state = {
      ...state,
      game: newGame({
        ...save,
        xp: player.xp,
        goldenEggs: player.goldenEggs,
        runMaxLevel: { ...save.runMaxLevel, chicken: BALANCE.prestigeChickenLevel },
      }),
    };
    state = prototypeReducer(state, prestige);
    expect(saveOf(state).prestigePointsTaken).toBe(20);
    expect(state.firstPrestigeAfterMs).toBe(5000);
  });

  it('TC-06-17 Level 6 without XP gives 0 points, so prestige stays disabled', () => {
    const state = prototypeReducer(prepared('level-5-no-xp'), merge(6));
    expect(saveOf(state).runMaxLevel.chicken).toBe(6);
    expect(prestigePoints(saveOf(state))).toBe(0);
    expect(prototypeReducer(state, prestige)).toBe(state);
  });

  it('opens a named test state; no or an unknown name gives none', () => {
    expect(testState(null)).toBeUndefined();
    expect(testState('nope')).toBeUndefined();
    expect(testState('__proto__')).toBeUndefined();
    expect(
      Object.keys(TEST_STATES).map((name) => saveOf(prepared(name)).runMaxLevel.chicken),
    ).toEqual([1, 1, 1, 1, 5, 5, 9, 10, 1, 1, 1, 1, 1, 2, 1, 10, 1, 6, 6, 6, 1, 1, 1, 1]);
  });

  it('big-numbers holds the values the PBI-10 cases expect (TC-10-10, -12)', () => {
    const state = prepared('big-numbers');
    const save = saveOf(state);
    expect(save.units.chicken).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    expect(save.bought.chicken).toBe(3 ** 9 - 1);
    expect(save.eggs).toBe(999_999_999_700_000);
    expect(save.xp).toBe(1.23e36);
    expect(buyPrice(save)).toBe(4_686_020_973);
    expect(prestigePoints(save)).toBe(1_431_782_106_327_635);

    // 262,144 × 1.05, then 50 ms later × 1.09 (the bar lost 0.01) with the combo bar (PBI-12): 999.9T, then past 1Qa
    const first = save.eggs + 275_251.2;
    expect(saveOf(play(state, click)).eggs).toBeCloseTo(first, 0);
    expect(first).toBeLessThan(1e15);
    expect(saveOf(play(state, click, click)).eggs).toBeCloseTo(first + 285_736.96, 0);
  });

  it('chicken-shop holds the eggs the PBI-13 cases expect (TC-13-02, -03)', () => {
    const save = saveOf(prepared('chicken-shop'));
    const base = BALANCE.chicken.priceBase;
    const seven = [0, 1, 2, 3, 4, 5, 6].reduce((sum, n) => sum + unitPrice(base, n), 0);
    expect(seven).toBe(749);
    expect(save.eggs).toBe(seven + unitPrice(base, 7) - 1);
    expect(maxBuy(save)).toBe(7);
  });

  it('xp-999 is one XP short of player level 2 (TC-16-02)', () => {
    const save = saveOf(prepared('xp-999'));
    expect(save.xp).toBe(999);
    expect(save.goldenEggs).toBe(0);
    const after = saveOf(play(prepared('xp-999'), click));
    expect(after.xp).toBeGreaterThanOrEqual(1000);
    expect(after.goldenEggs).toBe(2);
  });

  it('clicker-upgrades pays exactly the 10 tiers of Clicker interval (TC-17-05)', () => {
    const save = saveOf(prepared('clicker-upgrades'));
    expect(save.units.clicker).toEqual([0, 0, 0, 0, 1]);
    expect(save.xp).toBe(3_000);
    // 4 + 8 + … + 2,048 = 4 × (2^10 − 1)
    expect(save.goldenEggs).toBe(4 * (2 ** 10 - 1));
  });

  it('combo has T = 20 and exactly the golden eggs for the 10 tiers of Combo cap (TC-12-02 to -05)', () => {
    const state = prepared('combo');
    const save = saveOf(state);
    expect(save.units.chicken).toEqual([0, 5, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(eggsPerClick(save)).toBe(20);
    expect(playerOf(save).goldenEggs).toBe(2 * (2 ** 10 - 1));
    // A tap on the empty bar earns 20 × 1.05 = 21; the next level (12) is far away, so no golden eggs come
    const after = saveOf(play(state, click));
    expect(after.eggs).toBe(21);
    expect(after.goldenEggs).toBe(save.goldenEggs);
    expect(prestigePoints(save)).toBe(0);
  });

  it('prepares the auto-merge test states of PBI-18 (TC-18-02 to -05)', () => {
    const shop = prepared('auto-merge-shop');
    expect(playerOf(saveOf(shop)).upgrades.chickenAutoMerge).toBe(1);
    expect(maxBuy(saveOf(shop))).toBe(7);
    const bought = prototypeReducer(shop, { type: 'buyMax' });
    expect(saveOf(bought).units.chicken.slice(0, 3)).toEqual([2, 2, 0]);
    expect(saveOf(bought).eggs).toBe(354);

    const full = prepared('auto-merge-full');
    expect(totalUnits(saveOf(full).units.chicken)).toBe(49);
    expect(maxBuy(saveOf(full))).toBe(5);
    const filled = saveOf(prototypeReducer(full, { type: 'buyMax' }));
    expect(filled.eggs).toBe(0);
    expect(filled.units.chicken).toEqual([1, 1, 0, 0, 0, 0, 0, 0, 0, 32]);
    expect(filled.merges).toBe(10);

    const clickers = prepared('auto-merge-clickers');
    expect(saveOf(clickers).goldenEggs).toBe(4094);
    expect(saveOf(clickers).units.clicker).toEqual([3, 3, 3, 3, 0]);
    const merged = prototypeReducer(clickers, { type: 'upgrade', id: 'clickerAutoMerge' });
    expect(saveOf(merged).units.clicker).toEqual([0, 1, 1, 1, 1]);
    expect(saveOf(merged).merges).toBe(4);
    // 4,094 − 4,000, plus First Cluck (2) and Clicking Machine (50) that the merges unlocked (PBI-42)
    expect(saveOf(merged).goldenEggs).toBe(94 + 2 + 50);
  });

  it('prepares the prestige test states of PBI-20 (TC-20-06, TC-20-07)', () => {
    const reset = saveOf(prepared('prestige-reset'));
    expect(reset.units.chicken).toEqual([3, 0, 0, 0, 0, 2, 0, 0, 0, 0]);
    expect(reset.units.clicker).toEqual([3, 1, 0, 0, 0]);
    expect(eggsPerClick(reset)).toBe(2_051);
    expect(reset.eggs).toBe(5_000);
    expect(reset.goldenEggs).toBe(4_092);
    expect(prestigePoints(reset)).toBe(10);
    expect(buyPrice(reset)).toBe(1_998_763);
    expect(canBuy(reset)).toBe(false);
    expect(buyPrice(reset, 'clicker')).toBe(2_679);
    expect(maxBuy(reset, 'clicker')).toBe(1);
    const done = saveOf(play(prepared('prestige-reset'), prestige));
    expect(done.eggs).toBe(0);
    expect(done.units.clicker).toEqual([0, 0, 0, 0, 0]);
    expect(done.bought).toEqual({ chicken: 0, clicker: 0 });
    // Kept by prestige, plus Hatched Again (10) for the first prestige (PBI-42)
    expect(done.goldenEggs).toBe(4_092 + 10);
    expect(done.upgrades).toEqual({ manualCritChance: 1 });
    expect(done.xp).toBe(BALANCE.prestigeEMin);

    const twice = saveOf(prepared('prestige-twice'));
    expect(prestigePoints(twice)).toBe(10);
    expect(eggsPerClick(twice)).toBe(1_792);
    const second = saveOf(play(prepared('prestige-twice'), prestige));
    expect(second.prestigePointsTaken).toBe(20);
    expect(prestigeMultiplier(second.prestigePointsTaken)).toBe(2.5);
  });

  it('feeds has the eggs for every feed and a Level 6 chicken that can die (TC-21-06, -08)', () => {
    const save = saveOf(prepared('feeds'));
    expect(save.units.chicken).toEqual([3, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
    expect(eggsPerClick(save)).toBe(1_027);
    expect(save.eggs).toBe(5_000_000);
    // No auto-clickers: R = T × 5
    expect(feedPrices(feedReferenceIncome(eggsPerClick(save), 0))).toEqual({
      corn: 102_700,
      worm: 410_800,
      mystery: 1_078_350,
    });
    expect(buyPrice(save)).toBe(472_255);
    expect(prestigePoints(save)).toBe(10);
  });

  it('prepares the 2-for-1 and discount test states of PBI-19 (TC-19-01 to -07)', () => {
    const doubles = saveOf(prepared('double-chances'));
    expect(doubles.eggs).toBe(1_103);
    expect(doubles.upgrades).toEqual({
      chickenDoubleBuy: 10,
      clickerDoubleBuy: 10,
      chickenDoubleMerge: 10,
      clickerDoubleMerge: 10,
    });
    expect(maxBuy(doubles)).toBe(7);

    const full = saveOf(prepared('double-chances-45'));
    expect(totalUnits(full.units.chicken)).toBe(45);
    expect(full.eggs).toBe(73_122);
    expect(maxBuy(full)).toBe(5);
    expect(buyPrice(full)).toBe(13_334);
    const cheap = saveOf(prepared('discounts'));
    expect(buyPrice(cheap)).toBe(4);
    expect(buyPrice(cheap, 'clicker')).toBe(36);
    expect(maxBuy(cheap)).toBe(8);
  });

  it('prepares the auto-clicker test states of PBI-14 (TC-14-04, TC-14-05)', () => {
    const full = saveOf(prepared('clickers-24'));
    expect(full.units.clicker).toEqual([24, 0, 0, 0, 0]);
    expect(full.eggs).toBe(unitPrice(BALANCE.clicker.priceBase, 24));
    expect(full.eggs).toBe(38_805);
    const levels = saveOf(prepared('clicker-levels'));
    expect(levels.units.clicker).toEqual([3, 3, 3, 3, 0]);
    expect(levels.runMaxLevel.clicker).toBe(4);
    expect(levels.bought.clicker).toBe(3 + 9 + 27 + 81);
  });

  it('reset starts a new game', () => {
    expect(prototypeReducer(play(prepared('level-5'), tick(1000)), { type: 'reset' })).toEqual(
      newPrototype(),
    );
  });
});

describe('loading the cloud save (ADR 0003)', () => {
  it('replaces the game on this device and keeps the playtest numbers of this device', () => {
    const state: PrototypeState = {
      ...newPrototype(),
      playedMs: 90_000,
      firstPrestigeAfterMs: 60_000,
    };
    const cloud: SaveGame = { ...newSave(), eggs: 4_200, xp: 77 };
    const loaded = prototypeReducer(state, { type: 'load', save: cloud });
    expect(loaded.game.save).toBe(cloud);
    expect(loaded.playedMs).toBe(90_000);
    expect(loaded.firstPrestigeAfterMs).toBe(60_000);
  });

  it('starts the loaded game with an empty combo bar and nothing owed to the auto-clickers', () => {
    const played = prototypeReducer(newPrototype(), click);
    expect(played.game.comboFill).toBeGreaterThan(0);
    const loaded = prototypeReducer(played, { type: 'load', save: newSave() });
    expect(loaded.game.comboFill).toBe(0);
    expect(loaded.game.lastManualClick).toBeNull();
  });
});
