// The whole game in one state object (PBI-09, GDD §7.3): the save document of packages/shared plus what is not
// saved. Actions are pure, (state, ...args) => newState, with randomness and time passed in. Every rule comes
// from packages/shared; this file maps the save onto the shared round and player types and back.

import {
  BALANCE,
  acceptManualClick,
  manualClick,
  type ClickResult,
  UPGRADE_IDS,
  UPGRADES,
  activeFeed,
  autoClick,
  autoMerge,
  autoClickRate,
  buyMax,
  buyIntoMerge,
  buyIntoMergeCount,
  buyIntoMergePrice,
  buyMaxAutoMerge,
  buyOne,
  canBuyIntoMerge,
  buyUpgrade,
  canBuyFeed,
  canMerge,
  clickValue,
  comboFillAfterClick,
  comboFillAfterDecay,
  comboMultiplier,
  emptyCounts,
  feedMultiplier,
  feedPrices,
  feedReferenceIncome,
  freeSlots,
  gainXp,
  highestLevel,
  killChicken,
  maxBuyCount,
  maxLevel,
  mergeUnits,
  newRound,
  newSave,
  nextPrice,
  nextUpgradeCost,
  isUpgradeUnlocked,
  remainingBaseUpgradeTiers,
  offlineEarnings,
  offlineTimeLimitSeconds,
  prestige,
  prestigeGain,
  prestigeMultiplier,
  rollFeed,
  slotCount,
  startFeed,
  totalPower,
  unlockAchievements,
  upgradeEffects,
  upgradeTiersOf,
  type BonusRolls,
  type FeedId,
  type PlayerProgress,
  type RoundState,
  type Rng,
  type SaveGame,
  type UnitKind,
  type UpgradeArea,
  type UpgradeEffects,
  type UpgradeId,
  type UpgradeTiers,
  type AchievementEvent,
} from '@chicken-farm/shared';

const UNIT_KINDS: readonly UnitKind[] = ['chicken', 'clicker'];

export interface GameState {
  manualClickTimes: readonly number[];
  lastManualClick: ClickResult | null;
  save: SaveGame;
  /** Auto-clicks owed per clicker level; fractions carry over to the next tick. Not saved. */
  clickerCarry: readonly number[];
  /** What the last feed did, for the message on the screen. Not saved: after a reload the save only has its seed. */
  lastFeed: FeedReport | null;
  /** The combo bar, 0 (empty) to 1 (full), at `comboAt` (§3.2). Not saved: a loaded game starts with an empty bar. */
  comboFill: number;
  /** When the last manual click filled the bar, on the clock of `clickCoop`'s `now`; null before the first */
  comboAt: number | null;
  /** Achievements unlocked and not shown yet, oldest first, for the toast (§6.3). Not saved: the save has the ids. */
  achievementsUnlocked: readonly string[];
}

/**
 * A longer gap between two ticks means the tab was frozen or asleep; it counts like offline time: expected
 * value, capped by the offline limit (§5.2). Shorter gaps, even from a throttled background tab, are rolled.
 */
export const MAX_ROLLED_TICK_MS = 60_000;

export function newGame(save: SaveGame = newSave()): GameState {
  return {
    save,
    clickerCarry: emptyCounts('clicker'),
    lastFeed: null,
    comboFill: 0,
    comboAt: null,
    manualClickTimes: [],
    lastManualClick: null,
    achievementsUnlocked: [],
  };
}

// ---- The save as the shared round and player types ----

export function roundOf(save: SaveGame): RoundState {
  return {
    eggs: save.eggs,
    chicken: { counts: save.units.chicken, bought: save.bought.chicken },
    clicker: { counts: save.units.clicker, bought: save.bought.clicker },
  };
}

function withRound(save: SaveGame, round: RoundState): SaveGame {
  return {
    ...save,
    eggs: round.eggs,
    units: { chicken: round.chicken.counts, clicker: round.clicker.counts },
    bought: { chicken: round.chicken.bought, clicker: round.clicker.bought },
  };
}

export function playerOf(save: SaveGame): PlayerProgress {
  const upgrades = upgradeTiersOf(save.upgrades);
  return {
    xp: save.xp,
    goldenEggs: save.goldenEggs,
    prestigePoints: save.prestigePointsTaken,
    prestigeCount: save.prestigeCount,
    upgrades: upgrades as UpgradeTiers,
  };
}

function withPlayer(save: SaveGame, player: PlayerProgress): SaveGame {
  return {
    ...save,
    xp: player.xp,
    goldenEggs: player.goldenEggs,
    prestigePointsTaken: player.prestigePoints,
    prestigeCount: player.prestigeCount,
    // The save lists bought upgrades only (§7.3); ids this version does not know (a newer save) are kept as they are
    upgrades: Object.fromEntries([
      ...Object.entries(save.upgrades).filter(
        ([id]) => !(UPGRADE_IDS as readonly string[]).includes(id),
      ),
      ...Object.entries(player.upgrades).filter(([, tier]) => tier > 0),
    ]),
  };
}

/** Adds eggs to the round and to XP, which pays golden eggs per level (§5.1). */
function earn(save: SaveGame, eggs: number): SaveGame {
  if (eggs === 0) return save;
  return withPlayer({ ...save, eggs: save.eggs + eggs }, gainXp(playerOf(save), eggs));
}

/** Every action reads the effects from the bought tiers, so a new tier works from the next click or tick (§4.1). */
const effectsOf = (save: SaveGame) => upgradeEffects(playerOf(save).upgrades);

// ---- What the screen shows ----

/** The offline time limit of the save's upgrades, in seconds (§5.2) */
export function offlineLimitSeconds(save: SaveGame): number {
  return offlineTimeLimitSeconds(effectsOf(save).offlineTier);
}

/** Eggs one click earns: T = Σ p(Lᵢ) × prestige multiplier (§3.1). */
export function eggsPerClick(save: SaveGame): number {
  return clickValue(save.units.chicken, prestigeMultiplier(save.prestigePointsTaken));
}

/** The bar at `now` (the clock of `clickCoop`): it drains at a fixed rate from the last manual click (§3.2). */
export function comboFillAt(state: GameState, now: number): number {
  if (state.comboAt === null) return state.comboFill;
  return comboFillAfterDecay(state.comboFill, Math.max(0, now - state.comboAt) / 1000);
}

/** What a feed did at purchase: a boost, nothing, or a death, with the level of the chicken that died (§3.8). */
export type FeedReport =
  | { id: FeedId; kind: 'boost'; multiplier: number }
  | { id: FeedId; kind: 'nothing' }
  | { id: FeedId; kind: 'death'; level: number }
  /** A death was rolled, but it was the last chicken */
  | { id: FeedId; kind: 'spared' };

/** The feed multiplier at `at` (epoch ms): the boost of the feed that is working, or 1 (§3.8). */
export function feedFactor(save: SaveGame, at: number): number {
  const active = activeFeed(save.feed, at);
  return active ? feedMultiplier(active.id, active.seed) : 1;
}

/** Egg prices of the feeds: seconds of the reference income R = T × (auto-click rate + 5) (§3.8). */
export function feedPriceList(save: SaveGame): Record<FeedId, number> {
  const rate = autoClickRate(
    totalPower('clicker', save.units.clicker),
    effectsOf(save).clickerIntervalSeconds,
  );
  return feedPrices(feedReferenceIncome(eggsPerClick(save), rate));
}

/** A feed can be bought with enough eggs once the cooldown of the one before is over (§3.8). */
export function canBuyFeedNow(save: SaveGame, id: FeedId, at: number): boolean {
  return canBuyFeed(save.feed, at) && save.eggs >= feedPriceList(save)[id];
}

/** The combo multiplier at `now`: 1 + fill × (cap − 1); the cap grows with the Combo cap upgrade (§3.2). */
export function comboOf(state: GameState, now: number): number {
  return comboMultiplier(comboFillAt(state, now), effectsOf(state.save).comboCap);
}

// Chickens and auto-clickers are bought and merged the same way (§3.6, §3.7); `kind` picks the row set.

/**
 * How many units the Buy button buys: 1, or in a full coop the units that merge and make room, bought at once
 * (§3.4, §3.7; issues #526, #529).
 */
export function buyCount(save: SaveGame, kind: UnitKind = 'chicken'): number {
  return Math.max(1, buyIntoMergeCount(roundOf(save), kind));
}

/** Price on the Buy button; a clicker's base is 10× a chicken's (§3.6). */
export function buyPrice(save: SaveGame, kind: UnitKind = 'chicken'): number {
  const round = roundOf(save);
  const base = effectsOf(save).priceBase[kind];
  return canBuyIntoMerge(round, kind)
    ? buyIntoMergePrice(round, kind, base)
    : nextPrice(round, kind, base);
}

/**
 * The Buy button is active with enough eggs and a free place (50 in the coop, 25 clicker slots), or in a full coop
 * that can buy into a merge (§3.4, §3.7).
 */
export function canBuy(save: SaveGame, kind: UnitKind = 'chicken'): boolean {
  const room = freeSlots(kind, save.units[kind]) > 0 || canBuyIntoMerge(roundOf(save), kind);
  return room && save.eggs >= buyPrice(save, kind);
}

/** Whether the auto-merge upgrade of this tab is on: its Merge buttons are hidden then (§1, §3.5). */
export function autoMergeOn(save: SaveGame, kind: UnitKind = 'chicken'): boolean {
  return effectsOf(save).autoMerge[kind];
}

/**
 * How many units the Max button buys now: limited by the eggs and the free places, or by the eggs alone while
 * merging makes room again with auto-merge (§3.4, §3.6).
 */
export function maxBuy(save: SaveGame, kind: UnitKind = 'chicken'): number {
  const { priceBase, autoMerge } = effectsOf(save);
  return autoMerge[kind]
    ? buyMaxAutoMerge(roundOf(save), kind, priceBase[kind]).bought
    : maxBuyCount(roundOf(save), kind, priceBase[kind]).count;
}

export function canMergeInto(save: SaveGame, level: number, kind: UnitKind = 'chicken'): boolean {
  return canMerge(roundOf(save), kind, level);
}

/** Panel rows: every level reached this round, then the next one locked "?" (§1). Level 1 is always open. */
export function panelRows(
  save: SaveGame,
  kind: UnitKind = 'chicken',
): { level: number; locked: boolean }[] {
  const highest = Math.max(save.runMaxLevel[kind], 1);
  const shown = Math.min(highest + 1, maxLevel(kind));
  return Array.from({ length: shown }, (_, i) => ({ level: i + 1, locked: i + 1 > highest }));
}

export interface UpgradeRow {
  id: UpgradeId;
  area: UpgradeArea;
  tier: number;
  maxTier: number;
  /** Golden eggs for the next tier, null at the cap */
  cost: number | null;
  affordable: boolean;
  locked: boolean;
  remainingBaseTiers: number;
  firstTierCost: number;
  /** The effects now and after the next tier (null at the cap), for the value shown in the row */
  effects: UpgradeEffects;
  nextEffects: UpgradeEffects | null;
}

/** The rows of the Upgrades list in the order of the design doc (§1, §4.1). */
export function upgradeRows(save: SaveGame): UpgradeRow[] {
  const { upgrades } = playerOf(save);
  const effects = upgradeEffects(upgrades);
  return UPGRADE_IDS.map((id) => {
    const cost = nextUpgradeCost(upgrades, id);
    return {
      id,
      area: UPGRADES[id].area,
      tier: upgrades[id],
      maxTier: UPGRADES[id].maxTier,
      cost,
      affordable: cost !== null && cost <= save.goldenEggs,
      locked: !isUpgradeUnlocked(upgrades, id),
      remainingBaseTiers: remainingBaseUpgradeTiers(upgrades),
      firstTierCost: UPGRADES[id].baseCost,
      effects,
      nextEffects: cost === null ? null : upgradeEffects({ ...upgrades, [id]: upgrades[id] + 1 }),
    };
  });
}

/** "+X points" on the prestige button; 0 means the button is disabled (§4.2). */
export function prestigePoints(save: SaveGame): number {
  return prestigeGain(playerOf(save), save.runMaxLevel.chicken, BALANCE.prestigeEMin);
}

export interface PrestigePreview {
  /** The points this prestige gives; 0 means it is not possible */
  points: number;
  /** The prestige multiplier now and after taking the points (§4.2) */
  bonusNow: number;
  bonusAfter: number;
}

/** What the confirmation window shows: the points and the bonus before and after (§1 pop-ups, §4.2). */
export function prestigePreview(save: SaveGame): PrestigePreview {
  const points = prestigePoints(save);
  return {
    points,
    bonusNow: prestigeMultiplier(save.prestigePointsTaken),
    bonusAfter: prestigeMultiplier(save.prestigePointsTaken + points),
  };
}

// ---- Actions ----

/**
 * A manual click (§3.1, §3.2): it fills the combo bar, then earns T × combo × feed, rolled for a critical hit and a
 * double click. Filling first is the order of the balance simulation the combo speeds were chosen with (#142).
 * `feed` is the multiplier of the working feed, see `feedFactor` (§3.8).
 */
export function clickCoop(state: GameState, now: number, rng: Rng, feed = 1): GameState {
  const limit = acceptManualClick(state.manualClickTimes, now);
  if (!limit.accepted) return state;
  const effects = effectsOf(state.save);
  const comboFill = comboFillAfterClick(comboFillAt(state, now));
  const result = manualClick(
    eggsPerClick(state.save),
    comboMultiplier(comboFill, effects.comboCap),
    feed,
    effects.manual,
    rng,
  );
  const save = earn(state.save, result.eggs);
  return {
    ...state,
    comboFill,
    comboAt: now,
    manualClickTimes: limit.recent,
    lastManualClick: result,
    save: { ...save, manualClicks: save.manualClicks + 1 },
  };
}

/**
 * Buys a feed with eggs. `seed` is stored in the save with the purchase and decides the result, which is rolled from
 * it alone, so loading the save again cannot change it. A death happens once, now: a random chicken is removed,
 * except the last one. Auto-merge does not follow a feed (§3.8).
 */
export function buyFeed(state: GameState, id: FeedId, seed: number, at: number): GameState {
  const { save } = state;
  if (!canBuyFeedNow(save, id, at)) return state;
  const stored = Math.trunc(seed) >>> 0;
  const outcome = rollFeed(id, stored);
  let chickens = save.units.chicken;
  let lastFeed: FeedReport;
  if (outcome.kind === 'death') {
    const killed = killChicken(chickens, outcome.draw);
    if (killed) chickens = killed.counts;
    lastFeed = killed ? { id, kind: 'death', level: killed.level } : { id, kind: 'spared' };
  } else {
    lastFeed =
      outcome.kind === 'boost'
        ? { id, kind: 'boost', multiplier: outcome.multiplier }
        : { id, kind: 'nothing' };
  }
  return {
    ...state,
    lastFeed,
    save: {
      ...save,
      eggs: save.eggs - feedPriceList(save)[id],
      units: { ...save.units, chicken: chickens },
      feed: startFeed(id, stored, at),
    },
  };
}

/** Records the highest level of the round; the all-time record only exists for chickens. */
function recordLevel(save: SaveGame, kind: UnitKind, level: number): SaveGame {
  const runMaxLevel = { ...save.runMaxLevel, [kind]: Math.max(save.runMaxLevel[kind], level) };
  return kind === 'chicken'
    ? { ...save, runMaxLevel, maxChickenLevel: Math.max(save.maxChickenLevel, level) }
    : { ...save, runMaxLevel };
}

/** Takes the state after a purchase or an auto-merge: counts the merges and records the highest level reached. */
function settle(state: GameState, kind: UnitKind, next: RoundState, merges: number): GameState {
  const save = withRound(state.save, next);
  const recorded = recordLevel(save, kind, highestLevel(next[kind].counts));
  return { ...state, save: { ...recorded, merges: recorded.merges + merges } };
}

/**
 * The chances of 2 units from one purchase and from one merge of this kind (§4.1). `rng` decides them; without it
 * there is no chance, and with chance 0 the rng is never called.
 */
function bonusRolls(effects: UpgradeEffects, kind: UnitKind, rng?: Rng): BonusRolls {
  if (!rng) return {};
  return {
    buy: { chance: effects.doubleBuyChance[kind], rng },
    merge: { chance: effects.doubleMergeChance[kind], rng },
  };
}

/**
 * The Buy ×1 button: one Level 1 chicken or auto-clicker, with the chance of a second one; with auto-merge every
 * possible merge follows (§3.5, §4.1). The second unit does not count for the price. In a full coop it buys the units
 * that merge and make room, at once and merged, also without auto-merge (`buyCount`; #526).
 */
export function buyUnit(state: GameState, kind: UnitKind = 'chicken', rng?: Rng): GameState {
  const round = roundOf(state.save);
  const effects = effectsOf(state.save);
  if (canBuyIntoMerge(round, kind)) {
    const bought = buyIntoMerge(round, kind, effects.priceBase[kind]);
    return bought.state === round ? state : settle(state, kind, bought.state, bought.merges);
  }
  const bonus = bonusRolls(effects, kind, rng);
  const next = buyOne(round, kind, effects.priceBase[kind], undefined, bonus.buy);
  if (next === round) return state;
  const merged = effects.autoMerge[kind]
    ? autoMerge(next, kind, bonus.merge)
    : { state: next, merges: 0 };
  return settle(state, kind, merged.state, merged.merges);
}

/**
 * The Max button: buys as many Level 1 units as the eggs and free places allow; with auto-merge it buys, merges
 * and buys again while the eggs last. Never automatic (§3.6).
 */
export function buyMaxUnits(state: GameState, kind: UnitKind = 'chicken', rng?: Rng): GameState {
  const round = roundOf(state.save);
  const effects = effectsOf(state.save);
  const base = effects.priceBase[kind];
  const bonus = bonusRolls(effects, kind, rng);
  if (effects.autoMerge[kind]) {
    const result = buyMaxAutoMerge(round, kind, base, undefined, bonus);
    return result.state === round ? state : settle(state, kind, result.state, result.merges);
  }
  const next = buyMax(round, kind, base, undefined, bonus.buy);
  return next === round ? state : settle(state, kind, next, 0);
}

/** One press of the Merge button of row `level`, with the chance of 2 units from it (§3.5, §3.7, §4.1). */
export function mergeInto(
  state: GameState,
  level: number,
  kind: UnitKind = 'chicken',
  rng?: Rng,
): GameState {
  const round = roundOf(state.save);
  const next = mergeUnits(round, kind, level, bonusRolls(effectsOf(state.save), kind, rng).merge);
  if (next === round) return state;
  const save = withRound(state.save, next);
  return { ...state, save: recordLevel({ ...save, merges: save.merges + 1 }, kind, level) };
}

/**
 * Buys the next tier of an upgrade with golden eggs; the same state at the cap or without enough (§4.1). A new
 * auto-merge upgrade merges what is already in its tab at once, as its Merge buttons are hidden from now on.
 */
export function buyUpgradeTier(state: GameState, id: UpgradeId, rng?: Rng): GameState {
  const before = playerOf(state.save);
  const after = buyUpgrade(before, id);
  if (after === before) return state;
  return UNIT_KINDS.reduce(
    (current, kind) => {
      const effects = effectsOf(current.save);
      if (!effects.autoMerge[kind]) return current;
      const merged = autoMerge(roundOf(current.save), kind, bonusRolls(effects, kind, rng).merge);
      return merged.merges === 0 ? current : settle(current, kind, merged.state, merged.merges);
    },
    { ...state, save: withPlayer(state.save, after) },
  );
}

/** Takes the prestige points and starts a new round; what prestige keeps and resets is §4.3. */
export function prestigeNow(state: GameState): GameState {
  const { save } = state;
  const before = playerOf(save);
  const player = prestige(before, save.runMaxLevel.chicken, BALANCE.prestigeEMin);
  if (player === before) return state;
  const fresh = newSave();
  return newGame({
    ...withPlayer(withRound(save, newRound()), player),
    runMaxLevel: fresh.runMaxLevel,
    feed: { ...save.feed, active: null },
  });
}

/**
 * Advances the game by `elapsedMs` of real time: every auto-clicker clicks once per interval (§3.7). `at` is the wall
 * clock (epoch ms) for the working feed, whose multiplier counts for the auto-clicks too (§3.8).
 */
export function tick(
  state: GameState,
  elapsedMs: number,
  rng: Rng,
  at: number | null = null,
): GameState {
  if (!(elapsedMs > 0)) return state;
  const { save } = state;
  const effects = effectsOf(save);
  const clickValueT = eggsPerClick(save);

  if (elapsedMs > MAX_ROLLED_TICK_MS) {
    const eggs = offlineEarnings({
      clickValue: clickValueT,
      totalClickerPower: totalPower('clicker', save.units.clicker),
      intervalSeconds: effects.clickerIntervalSeconds,
      criticalChance: effects.auto.critChance,
      criticalMultiplier: effects.auto.critMultiplier,
      doubleClickChance: effects.auto.doubleChance,
      elapsedSeconds: elapsedMs / 1000,
      offlineUpgradeTier: effects.offlineTier,
    });
    // No combo and no feed offline (§3.8, §5.2)
    return { ...state, save: earn(save, eggs) };
  }

  // `count` clickers of a level click count / interval times per second
  const feed = at === null ? 1 : feedFactor(save, at);
  let eggs = 0;
  const clickerCarry = save.units.clicker.map((count, i) => {
    if (count === 0) return 0;
    let owed =
      (state.clickerCarry[i] ?? 0) +
      (autoClickRate(count, effects.clickerIntervalSeconds) * elapsedMs) / 1000;
    for (; owed >= 1; owed -= 1) {
      // Auto-clicks get the feed but never the combo (§3.2)
      eggs += autoClick(clickValueT, i + 1, feed, effects.auto, rng).eggs;
    }
    return owed;
  });
  return { ...state, save: earn(save, eggs), clickerCarry };
}

// ---- Achievements (§6.3, PBI-42) ----

/**
 * The one-off events an action led to, read from the state before and after it. The save does not keep them, so the
 * server trusts the client for these (§6.3).
 */
export function achievementEventsOf(before: GameState, after: GameState): AchievementEvent[] {
  const { save } = after;
  const events: AchievementEvent[] = [];
  if (save.units.chicken.reduce((sum, n) => sum + n, 0) >= slotCount('chicken'))
    events.push('fullHouse');
  if (after.comboFill >= 1) events.push('comboFull');
  const click = after.lastManualClick;
  if (click && click !== before.lastManualClick && click.critical && click.double)
    events.push('critAndDouble');
  if (save.units.clicker.some((n) => n > 0)) events.push('firstClicker');
  if (save.runMaxLevel.clicker >= 5) events.push('clickerLevel5');
  const feed = after.lastFeed;
  if (feed && feed !== before.lastFeed) {
    if (feed.id === 'mystery' && feed.kind === 'boost' && feed.multiplier >= 10)
      events.push('jackpot');
    if (feed.kind === 'death') events.push('fowlLuck');
  }
  return events;
}

/**
 * Unlocks what `after` has earned: the values the save keeps, the events of the action, and `reported` events that
 * happen outside the game (saving the account, a first friend, a full offline return). New ones go to the toast queue.
 */
export function withAchievements(
  before: GameState,
  after: GameState,
  reported: readonly AchievementEvent[] = [],
): GameState {
  if (after === before && reported.length === 0) return after;
  const events = new Set([...reported, ...achievementEventsOf(before, after)]);
  const { save, unlocked } = unlockAchievements(after.save, events);
  if (unlocked.length === 0) return after;
  return {
    ...after,
    save,
    achievementsUnlocked: [...after.achievementsUnlocked, ...unlocked.map((a) => a.id)],
  };
}

/** The toast showed the `shown` oldest unlocked achievements: the next ones, if any, come next */
export function dismissAchievement(state: GameState, shown = 1): GameState {
  if (state.achievementsUnlocked.length === 0 || shown < 1) return state;
  return { ...state, achievementsUnlocked: state.achievementsUnlocked.slice(shown) };
}

/** The switches of the settings menu (§1, PBI-43): stored in the save, so they go with the game to every device */
export function changeSettings(state: GameState, change: Partial<SaveGame['settings']>): GameState {
  const settings = { ...state.save.settings, ...change };
  const same = (Object.keys(settings) as (keyof typeof settings)[]).every(
    (key) => settings[key] === state.save.settings[key],
  );
  return same ? state : { ...state, save: { ...state.save, settings } };
}
