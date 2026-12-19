// Chickens and auto-clickers follow the same rules: only Level 1 is bought, 3 units of a level merge into
// 1 of the next, and each level is 4× stronger than the one below (GDD §3, §3.3, §3.4, §3.7).

import { BALANCE, type UnitKind } from './data/balance.js';

/** How many units of each level a player owns: index 0 is Level 1. Length is the kind's max level. */
export type LevelCounts = readonly number[];

export function maxLevel(kind: UnitKind): number {
  return BALANCE[kind].maxLevel;
}

export function slotCount(kind: UnitKind): number {
  return BALANCE[kind].slots;
}

/** Counts for a kind with nothing owned. */
export function emptyCounts(kind: UnitKind): LevelCounts {
  return new Array<number>(maxLevel(kind)).fill(0);
}

export function isValidLevel(kind: UnitKind, level: number): boolean {
  return Number.isInteger(level) && level >= 1 && level <= maxLevel(kind);
}

/** Eggs per click of a Level L chicken, or click power of a Level L auto-clicker: 4^(L−1). */
export function unitPower(kind: UnitKind, level: number): number {
  if (!isValidLevel(kind, level)) {
    throw new RangeError(
      `${kind} level must be an integer from 1 to ${maxLevel(kind)}, got ${level}`,
    );
  }
  return BALANCE.levelPowerBase ** (level - 1);
}

/** Σ power over every unit owned. */
export function totalPower(kind: UnitKind, counts: LevelCounts): number {
  return counts.reduce((sum, count, i) => sum + count * unitPower(kind, i + 1), 0);
}

export function totalUnits(counts: LevelCounts): number {
  return counts.reduce((sum, count) => sum + count, 0);
}

/** Empty coop places or clicker slots; never negative. */
export function freeSlots(kind: UnitKind, counts: LevelCounts): number {
  return Math.max(0, slotCount(kind) - totalUnits(counts));
}

/** Highest level with at least one unit, 0 when there is none. */
export function highestLevel(counts: LevelCounts): number {
  return counts.reduce((top, count, i) => (count > 0 ? i + 1 : top), 0);
}
