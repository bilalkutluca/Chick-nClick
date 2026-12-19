// The plausibility check of PUT /api/save (GDD §6.2-3 and §6.2-4), a pure function of two saves and the time between
// them, so the server, the tests and the balance simulation judge a save the same way. A save above the limit is
// still accepted: the server flags the account (§6.2, "Sınırı aşan ya da tutarsız kayıtlar").

import { checkAchievements } from './achievements.js';
import { BALANCE } from './data/balance.js';
import { FEEDS } from './data/feeds.js';
import { ACHIEVEMENT_REWARDS, PLAUSIBILITY } from './data/plausibility.js';
import { autoIncomePerSecond, upgradeTiersOf } from './offline.js';
import { clickValue } from './production.js';
import {
  comboMultiplier,
  expectedClickMultiplier,
  levelRewardsBetweenXp,
  prestigeMultiplier,
  totalPrestigePoints,
} from './progression.js';
import type { SaveGame } from './save.js';
import { emptyCounts, maxLevel, slotCount } from './units.js';
import type { UnitKind } from './data/balance.js';
import { isSavedUpgradeStateValid, upgradeEffects, upgradesCost } from './upgrades.js';
import { cosmeticsCost, isSavedCosmeticsValid } from './cosmetics.js';

/** What a save claimed beyond what the rules allow */
export type FindingKind =
  'egg-growth' | 'golden-eggs' | 'prestige-points' | 'achievements' | 'unreadable';

export interface Finding {
  kind: FindingKind;
  /**
   * What the save says (XP gained since the last save, golden eggs, prestige points, achievements the server can check);
   * 0 for `unreadable`
   */
  claimed: number;
  /** The most the rules allow for it, with the margin; 0 for `unreadable` */
  allowed: number;
}

/** The biggest multiplier a feed can give (§3.8): the best boost of any feed */
const MAX_FEED_MULTIPLIER = Math.max(
  1,
  ...Object.values(FEEDS).flatMap(({ outcomes }) =>
    outcomes.flatMap((outcome) => (outcome.kind === 'boost' ? [outcome.multiplier] : [])),
  ),
);

/**
 * The most eggs a second a game in this state can earn: 20 manual clicks a second at the full combo, each worth T with
 * the expected critical hit and double click, plus the auto-clickers, all under the best feed (§6.2-3). T already has
 * the prestige multiplier in it (§3.1), which is therefore not applied again.
 */
export function maxEggsPerSecond(save: SaveGame): number {
  const effects = upgradeEffects(upgradeTiersOf(save.upgrades));
  const t = clickValue(save.units.chicken, prestigeMultiplier(save.prestigePointsTaken));
  const manualClick =
    t *
    comboMultiplier(1, effects.comboCap) *
    expectedClickMultiplier(
      effects.manual.critChance,
      effects.manual.critMultiplier,
      effects.manual.doubleChance,
    );
  const manual = BALANCE.maxManualClicksPerSecond * manualClick;
  return (manual + autoIncomePerSecond(save)) * MAX_FEED_MULTIPLIER;
}

/**
 * The most XP (every egg earned, §5.1) a player can gain between two saves, with the margin. Between the two saves the
 * player can buy, merge and prestige, so the faster of the two states sets the pace. `elapsedSeconds` is the server's
 * time between them.
 */
export function maxXpGain(previous: SaveGame, next: SaveGame, elapsedSeconds: number): number {
  const seconds = Math.max(0, elapsedSeconds) + PLAUSIBILITY.graceSeconds;
  const rate = Math.max(maxEggsPerSecond(previous), maxEggsPerSecond(next));
  return PLAUSIBILITY.margin * rate * seconds;
}

/**
 * The same save with the fullest coop an honest player can build before a prestige: every place a Level 10 chicken and
 * every slot a Level 5 auto-clicker. Its upgrades and prestige points stay, so it bounds the gain of a round whose coop
 * the saves no longer show.
 */
export function withFullCoop(save: SaveGame): SaveGame {
  const full = (kind: UnitKind) => emptyCounts(kind).with(maxLevel(kind) - 1, slotCount(kind));
  return { ...save, units: { chicken: full('chicken'), clicker: full('clicker') } };
}

/** Golden eggs paid for the achievements of a save; an id the game does not know pays nothing */
export function achievementRewards(
  achievements: readonly string[],
  rewards: Readonly<Record<string, number>> = ACHIEVEMENT_REWARDS,
): number {
  return [...new Set(achievements)].reduce((sum, id) => sum + (rewards[id] ?? 0), 0);
}

/**
 * The most golden eggs a save can hold: the rewards of the levels reached and of the achievements, minus what the
 * upgrades cost (§6.2-4). An honest save is exactly at it, or below when the player is saving up. An achievement whose
 * condition the save does not meet pays nothing (§6.3, `checkAchievements`).
 */
export function goldenEggCeiling(
  save: SaveGame,
  rewards: Readonly<Record<string, number>> = ACHIEVEMENT_REWARDS,
): number {
  const unmet = new Set(checkAchievements(save).unmet);
  return (
    levelRewardsBetweenXp(0, save.xp) +
    achievementRewards(
      save.achievements.filter((id) => !unmet.has(id)),
      rewards,
    ) -
    upgradesCost(upgradeTiersOf(save.upgrades)) -
    cosmeticsCost(save)
  );
}

/**
 * What is wrong with `next`, given the save before it and the seconds between them (empty when nothing is).
 *
 * - **Egg growth:** the XP gained must be within `maxXpGain`. XP is used and not the eggs, because eggs are spent and
 *   reset by prestige, while XP only grows. A lower XP is not a finding: "Start over" begins a new game.
 * - The **first save with progress** of an account is not compared: a game played before the account existed (or while
 *   the server was away) is sent once, and there is nothing to compare it with (ADR 0003, ADR 0004).
 * - Over a **prestige** the coop of both saves can be far below the one the eggs were earned with (a long gap of local
 *   play, ADR 0003): the growth is then compared with the fullest coop (`withFullCoop`), so an honest round passes and a
 *   claimed prestige still cannot hide an endless gain (#327).
 * - **Golden eggs** and **prestige points** are checked on their own, with no history (§6.2-4).
 * - **Achievements** whose condition the save keeps (merges, taps, prestiges, chicken and player level) must be met by
 *   the save; one that happens once is the client's word (§6.3).
 * - **Unreadable:** a number the formulas cannot take (an XP beyond what they can compute) is a finding too: a save
 *   that cannot be judged is not plausible, and the flag log shows it if the formula is at fault instead.
 *
 * Never throws for a save that passed `saveGameSchema`.
 */
export function checkSave(previous: SaveGame, next: SaveGame, elapsedSeconds: number): Finding[] {
  const findings: Finding[] = [];
  let readable = isSavedUpgradeStateValid(next.upgrades) && isSavedCosmeticsValid(next);
  const attempt = (judge: () => Finding | null) => {
    try {
      const finding = judge();
      if (finding) findings.push(finding);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      readable = false;
    }
  };

  attempt(() => {
    if (previous.xp <= 0) return null;
    const claimed = next.xp - previous.xp;
    const prestiged = next.prestigeCount > previous.prestigeCount;
    const allowed = prestiged
      ? maxXpGain(withFullCoop(previous), withFullCoop(next), elapsedSeconds)
      : maxXpGain(previous, next, elapsedSeconds);
    return claimed > allowed ? { kind: 'egg-growth', claimed, allowed } : null;
  });
  attempt(() => {
    const allowed = goldenEggCeiling(next);
    return next.goldenEggs > allowed
      ? { kind: 'golden-eggs', claimed: next.goldenEggs, allowed }
      : null;
  });
  attempt(() => {
    const allowed = totalPrestigePoints(next.xp, BALANCE.prestigeEMin);
    return next.prestigePointsTaken > allowed
      ? { kind: 'prestige-points', claimed: next.prestigePointsTaken, allowed }
      : null;
  });

  attempt(() => {
    const { checked, unmet } = checkAchievements(next);
    return unmet.length > 0
      ? { kind: 'achievements', claimed: checked.length, allowed: checked.length - unmet.length }
      : null;
  });

  if (!readable) findings.push({ kind: 'unreadable', claimed: 0, allowed: 0 });
  return findings;
}

/**
 * Whether the findings of a save of an account that is flagged already go to the flag log (§6.2): an egg growth is a
 * new event and always does; a golden-egg balance, prestige points or an unreadable number that stay wrong are a
 * state, logged again only when one of them was not in the account's last logged save. When anything goes, all the
 * save's findings go, so every logged save shows its whole state. This keeps a balance that stays too high from
 * writing a row every 15 seconds.
 */
export function shouldLogAgain(
  findings: readonly Finding[],
  lastLogged: readonly FindingKind[],
): boolean {
  return findings.some(
    (finding) => finding.kind === 'egg-growth' || !lastLogged.includes(finding.kind),
  );
}
