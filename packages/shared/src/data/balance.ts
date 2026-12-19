// Tunable numbers for production, prices, merge and capacity (GDD §3.1, §3.3–§3.7, §7.2).
// Values marked "Belirlenecek" in §7.2 (critical and double click, combo speeds, E_min, price curve) were set by
// the balance simulation (PBI-03, #142); the formulas take them as stats.

/** Price base of a Level 1 chicken (§3.6) */
const CHICKEN_PRICE_BASE = 4.5;

export const BALANCE = {
  /** Each level is this many times stronger than the one below: p(L) = 4^(L−1) (§3.3, §3.7) */
  levelPowerBase: 4,
  /** Units of level N merged into 1 unit of level N+1 (§3.5) */
  mergeInputCount: 3,
  chicken: {
    maxLevel: 10,
    /** Fixed coop capacity, no upgrades (§3.4) */
    slots: 50,
    priceBase: CHICKEN_PRICE_BASE,
  },
  clicker: {
    maxLevel: 5,
    /** Fixed auto-clicker slots, no upgrades (§3.7) */
    slots: 25,
    /** A Level 1 auto-clicker costs 10× a chicken (§3.6) */
    priceBase: CHICKEN_PRICE_BASE * 10,
    /** Seconds between two clicks of an auto-clicker before upgrades (§3.7) */
    intervalSeconds: 10,
    /** Critical hit and double click of an auto-clicker before upgrades (§3.1) */
    clickStats: { critChance: 0.05, critMultiplier: 3, doubleChance: 0.02 }, // set in #142
  },
  /** Critical hit and double click of a manual click before upgrades (§3.1) */
  manualClick: { critChance: 0.05, critMultiplier: 3, doubleChance: 0.02 }, // set in #142
  /** Combo bar (§3.2): fill added by each manual click and fill lost per second */
  combo: { fillPerClick: 0.05, decayPerSecond: 0.2 }, // set in #142
  /** Price = ⌈base × (1 + n)^exponent⌉ (§3.6) */
  priceExponent: 2.1,
  /** Manual clicks above this many per second are ignored (§3.1) */
  maxManualClicksPerSecond: 20,
  /** A Level 6 chicken this round unlocks prestige (§4.2) */
  prestigeChickenLevel: 6,
  /** E_min: typical all-time eggs when Level 6 is first reached; the first prestige gives 10 points (§4.2, #142) */
  prestigeEMin: 6e7,
} as const;

export type UnitKind = 'chicken' | 'clicker';
