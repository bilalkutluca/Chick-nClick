// Markdown for the simulation report, read against the targets of GDD §7.2.

import {
  BALANCE,
  UPGRADES,
  UPGRADE_IDS,
  levelForGoldenEggs,
  levelRewardsBetweenXp,
  maxLevel,
  nextLevelXp,
  noUpgrades,
  playerLevelFromXp,
  upgradesCost,
  type UpgradeTiers,
} from '@chicken-farm/shared';
import { TARGETS, type SimConfig } from './model.js';
import type { RoundResult } from './simulate-round.js';
import type { RunResult } from './simulate-run.js';

const pad = (n: number): string => String(n).padStart(2, '0');

/** 3725 → "1:02:05", 65 → "1:05"; null (never reached) → "—". */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  // Round first, so 59.6 s becomes 1:00 and never 0:60
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Whole numbers up to 9,999, scientific notation above (5.12e7). */
export function formatEggs(eggs: number): string {
  return eggs < 10_000 ? String(Math.round(eggs)) : eggs.toExponential(2).replace('e+', 'e');
}

const stats = (s: SimConfig['manual']): string =>
  `critical ${s.critChance * 100} % × ${s.critMultiplier}, double click ${s.doubleChance * 100} %`;

export function describeModel(c: SimConfig): string {
  return [
    `- Player: ${c.manualClicksPerSecond} manual clicks/s, ${c.mergePressesPerSecond} merge press/s, buys the unit with the best eggs per second per egg and saves for it`,
    `- Combo: +${c.comboFillPerClick} per click, −${c.comboDecayPerSecond} per second, cap ${c.comboCap}x`,
    `- Manual clicks: ${stats(c.manual)}; auto-clickers: ${stats(c.auto)}, every ${c.clickerIntervalSeconds} s`,
    `- Prices: ⌈base × (1 + n)^${c.priceExponent}⌉, chicken base ${c.chickenPriceBase}, clicker base ${c.clickerPriceBase}`,
    `- Upgrades: golden eggs buy a priority list in order (${c.upgradePriority.map((p) => `${p.id} ${p.tier}`).join(', ') || 'none'}), then the cheapest next tier${c.spendLeftovers ? '' : ' (off)'}; no feeds; the prestige multiplier is 1 + ${c.prestigeBonusPerPoint} × the points taken`,
  ].join('\n');
}

const autoMergeText = (r: RoundResult): string => {
  const bought = r.upgradesBought.find((b) => b.id === 'chickenAutoMerge');
  return bought ? `at ${formatDuration(bought.second)}` : 'not bought';
};

export function roundReport(r: RoundResult): string {
  const rows = r.chickenLevelSeconds.map(
    (t, i) =>
      `| ${i + 1} | ${formatDuration(t)} | ${formatDuration(r.clickerLevelSeconds[i] ?? null)} |`,
  );
  const manualShare = r.eggsEarned > 0 ? Math.round((100 * r.manualEggs) / r.eggsEarned) : 0;
  return [
    '| Level | Chicken first reached | Auto-clicker first reached |',
    '| --- | --- | --- |',
    ...rows.slice(0, rows.findLastIndex((row) => !row.includes('| — | — |')) + 1),
    '',
    `- Eggs earned (XP, E_min candidate): ${formatEggs(r.eggsEarned)}; ${manualShare} % from manual clicks, ${100 - manualShare} % from auto-clickers`,
    `- Player level at the end: ${playerLevelFromXp(r.eggsEarned)}, golden eggs earned: ${levelRewardsBetweenXp(0, r.eggsEarned)}`,
    `- Purchases: ${r.final.chicken.bought} chickens, ${r.final.clicker.bought} auto-clickers; ${r.mergePresses} merge presses`,
    `- Auto-clickers at the end by level: ${r.final.clicker.counts.join(' / ')}`,
    `- Upgrades bought: ${r.upgradesBought.length}; chicken auto-merge ${autoMergeText(r)}`,
    `- Coop or clicker ring locked: ${r.locked ? 'yes' : 'never'}`,
  ].join('\n');
}

/** Seconds until the first Level 6 of round i (0-based), null when never reached or there is no such round. */
const level6 = (run: RunResult, i: number): number | null =>
  run.rounds[i]?.result.chickenLevelSeconds[BALANCE.prestigeChickenLevel - 1] ?? null;

/**
 * §4.2: the time round i (0-based) took to get back to the previous prestige point ÷ the full time of round i−1,
 * null when either is missing.
 */
function ratioToPrevious(run: RunResult, i: number): number | null {
  const [back, before] = [
    run.rounds[i]?.result.eggMarkSeconds ?? null,
    run.rounds[i - 1]?.result.seconds ?? null,
  ];
  return back === null || before === null ? null : back / before;
}

/** Prestige-point time ratios of rounds 2, 3, … to the round before; null where either time is missing. */
export const roundRatios = (run: RunResult): (number | null)[] =>
  run.rounds.slice(1).map((_, i) => ratioToPrevious(run, i + 1));

const formatRatio = (ratio: number | null): string =>
  ratio === null ? '—' : `${ratio.toFixed(2)}x`;

/** One line per seed: the first-prestige time and the speed-up of round 2 should barely depend on the dice. */
export function seedSummary(runs: RunResult[]): string {
  return runs
    .map(
      (run) =>
        `- Seed ${run.seed}: Level 6 after ${formatDuration(level6(run, 0))}, round 2 back at ${formatRatio(ratioToPrevious(run, 1))} of round 1's time`,
    )
    .join('\n');
}

export interface TargetCheck {
  target: string;
  value: string;
  /** null: only for information, no target to pass (shown as "info") */
  pass: boolean | null;
}

const within = (value: number | null, min: number, max: number): boolean =>
  value !== null && value >= min && value <= max;

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

const probeTooShort = (run: RunResult): string => `probe too short (${run.probeSeconds / 3600}h)`;

/** §7.2 "Level 7–8 in rounds after a prestige": the round played on after the first prestige (a probe). */
function playedOnCheck(run: RunResult): TargetCheck {
  const limit = TARGETS.laterRoundMaxSeconds;
  const target = `Round 2, played on: Level 7 / Level 8 within ${limit / 3600} h`;
  const probe = run.rounds[0]?.probe;
  if (!probe) return { target, value: '—', pass: null };
  const [l7, l8] = [probe.chickenLevelSeconds[6] ?? null, probe.chickenLevelSeconds[7] ?? null];
  // A probe shorter than the limit cannot show a failure
  if (l8 === null && run.probeSeconds < limit) {
    return { target, value: probeTooShort(run), pass: null };
  }
  return {
    target,
    value: `L7 ${formatDuration(l7)} / L8 ${formatDuration(l8)}`,
    pass: within(l8, 0, limit),
  };
}

/** §7.2 "Level 10 after a few prestiges": the first probe, after k prestiges, that reaches the top level. */
function level10Check(run: RunResult): TargetCheck {
  const max = TARGETS.level10MaxPrestiges;
  const target = `Level 10 within ${plural(max, 'prestige')} (PO assumption)`;
  const probes = run.rounds.flatMap((r) =>
    r.probe
      ? [
          {
            k: r.player.prestigeCount,
            seconds: r.probe.chickenLevelSeconds[maxLevel('chicken') - 1] ?? null,
          },
        ]
      : [],
  );
  if (probes.length === 0) return { target, value: '—', pass: null };
  const hit = probes.find((p) => p.seconds !== null);
  if (!hit && run.probeSeconds < TARGETS.laterRoundMaxSeconds) {
    return { target, value: probeTooShort(run), pass: null };
  }
  if (!hit) {
    // Fewer probes than the limit cannot show a failure yet
    return {
      target,
      value: `not within ${plural(probes.length, 'probe')}`,
      pass: probes.length >= max ? false : null,
    };
  }
  return {
    target,
    value: `after ${plural(hit.k, 'prestige')} (${formatDuration(hit.seconds)} into that round)`,
    pass: hit.k <= max,
  };
}

/** Round r's auto-merge purchase against §3.5: round 1 from its minimum share of Level 6, round 2 before Level 6. */
function autoMergeTiming(round: number, second: number, l6: number | null): string | null {
  if (l6 === null) return round <= TARGETS.autoMergeByRound ? 'no Level 6' : null;
  if (round === 1) return second >= TARGETS.autoMergeMinShareOfRound1 * l6 ? null : 'too early';
  return round <= TARGETS.autoMergeByRound && second <= l6 ? null : 'too late';
}

/** §3.5 "chicken auto-merge around the first prestige": late in round 1 or by round 2, before that round's Level 6. */
function autoMergeCheck(run: RunResult): TargetCheck {
  const target = 'Chicken auto-merge around the first prestige';
  for (const [i, r] of run.rounds.entries()) {
    const bought = r.result.upgradesBought.find((b) => b.id === 'chickenAutoMerge');
    if (!bought) continue;
    const problem = autoMergeTiming(r.round, bought.second, level6(run, i));
    const when = `round ${r.round} at ${formatDuration(bought.second)}`;
    return {
      target,
      value: problem === 'too early' ? `${when} (too early)` : when,
      pass: problem === null,
    };
  }
  if (run.rounds.length < 2) return { target, value: 'run too short', pass: null };
  return { target, value: 'not bought', pass: false };
}

/** Every upgrade at its last tier. */
function maxedTiers(): UpgradeTiers {
  const tiers = { ...noUpgrades() };
  for (const id of UPGRADE_IDS) tiers[id] = UPGRADES[id].maxTier;
  return tiers;
}

/** §7.2 "all upgrades maxed is a long-term goal": the player level that pays for every tier. Information only. */
function maxedCheck(run: RunResult): TargetCheck {
  const cost = upgradesCost(maxedTiers());
  const level = levelForGoldenEggs(cost);
  const xp = level === 1 ? 0 : nextLevelXp(level - 1);
  const reached = run.rounds.find((r) => r.player.xp >= xp);
  const lastXp = run.rounds.at(-1)?.player.xp ?? 0;
  const status = reached
    ? `reached in round ${reached.round}`
    : `not reached (run ended at level ${playerLevelFromXp(lastXp)})`;
  return {
    target: 'All upgrades maxed (achievement golden eggs not counted)',
    value: `${cost} golden eggs = player level ${level} (${formatEggs(xp)} XP); ${status}`,
    pass: null,
  };
}

/** Compares a run with the §7.2 targets; a time that never happened is "—" and fails. */
export function checkTargets(run: RunResult): TargetCheck[] {
  const first = run.rounds[0]?.result.chickenLevelSeconds ?? [];
  const [l3, l4] = [first[2] ?? null, first[3] ?? null];
  const minutes = (seconds: number): number => seconds / 60;
  const checks: TargetCheck[] = [
    {
      target: `Round 1: Level 3 within ${minutes(TARGETS.level3MaxSeconds)} min`,
      value: `${formatDuration(l3)} (Level 4: ${formatDuration(l4)})`,
      pass: within(l3, 0, TARGETS.level3MaxSeconds),
    },
    {
      target: `Round 1 Level 6 after ${minutes(TARGETS.firstPrestigeMinSeconds)}–${minutes(TARGETS.firstPrestigeMaxSeconds)} min`,
      value: formatDuration(level6(run, 0)),
      pass: within(
        level6(run, 0),
        TARGETS.firstPrestigeMinSeconds,
        TARGETS.firstPrestigeMaxSeconds,
      ),
    },
  ];
  for (let i = 1; i < run.rounds.length; i++) {
    const ratio = ratioToPrevious(run, i);
    checks.push({
      target: `Round ${i + 1} back at round ${i}'s prestige point at ${TARGETS.roundRatioMin.toFixed(2)}–${TARGETS.roundRatioMax.toFixed(2)}x of its time`,
      value: formatRatio(ratio),
      pass: within(ratio, TARGETS.roundRatioMin, TARGETS.roundRatioMax),
    });
  }
  const locked = run.rounds.some((r) => r.result.locked);
  checks.push({
    target: 'No round locked (§3.4, §3.7)',
    value: locked ? 'locked' : 'never',
    pass: !locked,
  });
  checks.push(playedOnCheck(run), level10Check(run), autoMergeCheck(run), maxedCheck(run));
  return checks;
}

export function targetsTable(checks: TargetCheck[]): string {
  return [
    '| Target | Value | Result |',
    '| --- | --- | --- |',
    ...checks.map(
      (c) =>
        `| ${c.target} | ${c.value} | ${c.pass === null ? 'info' : c.pass ? 'PASS' : 'FAIL'} |`,
    ),
  ].join('\n');
}

/** The run round by round: time, speed-up, prestige points and the player's lifetime progress after each prestige. */
export function runTable(run: RunResult): string {
  const rows = run.rounds.map((r, i) =>
    [
      r.round,
      `${Math.round(r.multiplier * 100) / 100}x`,
      formatDuration(r.result.seconds),
      formatDuration(level6(run, i)),
      formatRatio(ratioToPrevious(run, i)),
      `+${r.pointsGained}`,
      formatEggs(r.player.xp),
      playerLevelFromXp(r.player.xp),
      r.player.goldenEggs,
    ].join(' | '),
  );
  return [
    '| Round | Multiplier | Round time | Level 6 at | Previous point at | Points | XP | Player level | Golden eggs |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((row) => `| ${row} |`),
  ].join('\n');
}

export interface SweepCell {
  base: number;
  exponent: number;
  seconds: number | null;
}

/** Minutes to Level 6 per price base (columns) and exponent (rows); the 60–90 minute target is bold. */
export function sweepTable(cells: SweepCell[]): string {
  const bases = [...new Set(cells.map((c) => c.base))];
  const exponents = [...new Set(cells.map((c) => c.exponent))];
  const cell = (seconds: number | null): string => {
    if (seconds === null) return '—';
    const minutes = Math.round(seconds / 60);
    return minutes >= 60 && minutes <= 90 ? `**${minutes}**` : String(minutes);
  };
  return [
    `| Exponent \\ base | ${bases.map((b) => b.toFixed(2)).join(' | ')} |`,
    `| --- | ${bases.map(() => '---').join(' | ')} |`,
    ...exponents.map(
      (e) =>
        `| ${e.toFixed(2)} | ${bases.map((b) => cell(cells.find((c) => c.base === b && c.exponent === e)?.seconds ?? null)).join(' | ')} |`,
    ),
  ].join('\n');
}

export interface BonusCell {
  bonus: number;
  /** Prestige-point time ratios of rounds 2, 3, … to the round before (roundRatios) */
  ratios: (number | null)[];
}

/** Round-to-round speed-up per prestige bonus; the target 1/3–1/2 of the earlier time is bold. */
export function bonusSweepTable(cells: BonusCell[]): string {
  const cell = (ratio: number | null | undefined): string => {
    const text = formatRatio(ratio ?? null);
    return within(ratio ?? null, TARGETS.roundRatioMin, TARGETS.roundRatioMax)
      ? `**${text}**`
      : text;
  };
  return [
    '| Bonus per point | Round 2 / round 1 | Round 3 / round 2 |',
    '| --- | --- | --- |',
    ...cells.map((c) => `| ${c.bonus} | ${cell(c.ratios[0])} | ${cell(c.ratios[1])} |`),
  ].join('\n');
}
