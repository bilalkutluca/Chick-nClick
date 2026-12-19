// Runs the balance simulation and prints a Markdown report (GDD §7.2):
//   npm run sim -w @chicken-farm/balance-sim
//   npm run sim -w @chicken-farm/balance-sim -- --seed 3 --rounds 8 --emin 2e6
//   npm run sim -w @chicken-farm/balance-sim -- --json > run.json
// Flags: --seed N (1), --rounds N (5), --emin XP (measured from round 1), --min-points N (1), --json,
//   --bonus X (prestige bonus per point, 0.1), --probe-hours H (rounds played on after each prestige, 6; 0 = off),
//   --round-hours H (per-round runtime budget, 6; max 24),
//   --gain-ratio X (rounds 2+ wait for X × the points taken so far before prestiging, 1 = the agreed player (#142); 0 = prestige at the first point; max 10)

import { upgradeCompletion } from './completion.js';
import { CLICKER_PRICE_FACTOR, DEFAULT_CONFIG, seededRng, type SimConfig } from './model.js';
import { parseCliOptions, type CliOptions } from './options.js';
import {
  bonusSweepTable,
  checkTargets,
  describeModel,
  formatDuration,
  roundReport,
  roundRatios,
  runTable,
  seedSummary,
  sweepTable,
  targetsTable,
} from './report.js';
import { simulateRound } from './simulate-round.js';
import { simulateRun, type RunResult } from './simulate-run.js';

const MEASURED =
  'measured: XP at the first Level 6 of round 1, so the first prestige gives 10 points by construction';

function eMinText(run: RunResult): string {
  if (run.eMin === null) return '— (round 1 never reached Level 6)';
  return `${Math.round(run.eMin)} (${run.eMinMeasured ? MEASURED : 'given'})`;
}

// Prestige bonus per point to try: the design doc's 10 % in the middle (§4.2)
const BONUSES = [0.05, 0.075, 0.1, 0.125, 0.15, 0.2];

/** Rounds 1–3 for each bonus, without probes: does the speed-up per prestige stay inside 1/3–1/2? */
function bonusSection(config: SimConfig, options: CliOptions): string {
  const cells = BONUSES.map((bonus) => ({
    bonus,
    ratios: roundRatios(
      simulateRun(
        { ...config, prestigeBonusPerPoint: bonus },
        {
          seed: 1,
          rounds: 3,
          eMin: options.eMin,
          minPrestigePoints: options.minPrestigePoints,
          prestigeGainRatio: options.prestigeGainRatio,
          maxSecondsPerRound: options.roundHours * 3600,
        },
      ),
    ),
  }));
  return bonusSweepTable(cells);
}

function main(options: CliOptions): void {
  const config = { ...DEFAULT_CONFIG, prestigeBonusPerPoint: options.bonus };
  const run = simulateRun(config, {
    ...options,
    probeSeconds: options.probeHours * 3600,
    maxSecondsPerRound: options.roundHours * 3600,
  });
  if (options.json) {
    console.log(
      JSON.stringify({ ...run, completion: upgradeCompletion(run, config.upgrades) }, null, 2),
    );
  } else {
    const seeds = [1, 2, 3, 4, 5].map((seed) =>
      simulateRun(config, {
        ...options,
        seed,
        rounds: 2,
        probeSeconds: 0,
        maxSecondsPerRound: options.roundHours * 3600,
      }),
    );

    // Price base in steps of 0.25 and exponent in steps of 0.1 (§7.2: scan both in small steps)
    const bases = Array.from({ length: 13 }, (_, i) => 3 + i * 0.25);
    const exponents = [1.8, 1.9, 2, 2.1, 2.2];
    const sweep = exponents.flatMap((exponent) =>
      bases.map((base) => ({
        base,
        exponent,
        seconds: simulateRound(
          {
            ...config,
            chickenPriceBase: base,
            clickerPriceBase: base * CLICKER_PRICE_FACTOR,
            priceExponent: exponent,
          },
          { rng: seededRng(1) },
        ).seconds,
      })),
    );

    // Before auto-merge the player's merge presses limit the round (§7.2), so show how much they matter
    const mergeRates = [0.5, 1, 2].map((rate) => {
      const { seconds } = simulateRound(
        { ...config, mergePressesPerSecond: rate },
        { rng: seededRng(1) },
      );
      return `- ${rate} merge press/s: Level 6 after ${formatDuration(seconds)}`;
    });

    console.log(
      [
        '# Balance simulation',
        '',
        `Seed: ${run.seed}`,
        `E_min: ${eMinText(run)}`,
        '',
        describeModel(config),
        '',
        '## Targets',
        '',
        targetsTable(checkTargets(run)),
        '',
        '## Rounds',
        '',
        runTable(run),
        '',
        '## Round 1 baseline',
        '',
        roundReport(run.rounds[0]!.result),
        '',
        'Seeds 1–5 (rounds 1 and 2):',
        '',
        seedSummary(seeds),
        '',
        '## Merge presses per second',
        '',
        ...mergeRates,
        '',
        '## Minutes to Level 6 for other price curves',
        '',
        'Round 1, seed 1. Clicker base = chicken base × 10. "—": not reached within 6 hours. Bold: inside the 60–90 minute target.',
        '',
        sweepTable(sweep),
        '',
        '## Upgrade completion',
        '',
        'Original and expanded trees are reported separately; unfinished milestones are null.',
        JSON.stringify(upgradeCompletion(run, config.upgrades)),
        '',
        '## Prestige bonus per point',
        '',
        'Seed 1, 3 rounds, no probes. Time to get back to the previous prestige point ÷ the time of the round before; bold: inside the 1/3–1/2 target.',
        '',
        bonusSection(config, options),
      ].join('\n'),
    );
  }
}

const parsed = parseCliOptions(process.argv.slice(2));
if (parsed.ok) {
  main(parsed.options);
} else {
  console.error(`Error: ${parsed.error}`);
  process.exitCode = 1;
}
