import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/data/balance.ts';
import { PLAUSIBILITY } from '../src/data/plausibility.ts';
import {
  achievementRewards,
  checkSave,
  goldenEggCeiling,
  maxEggsPerSecond,
  maxXpGain,
  shouldLogAgain,
  withFullCoop,
} from '../src/plausibility.ts';
import { levelRewardsBetweenXp } from '../src/progression.ts';
import { newSave, type SaveGame } from '../src/save.ts';

// PBI-30, GDD §6.2-3 and §6.2-4

/** A new save (one Level 1 chicken, T = 1) with changes */
const save = (change: Partial<SaveGame> = {}): SaveGame => ({ ...newSave(), ...change });

/** 20 manual clicks a second × the combo cap 2 × the expected click (1 + 0.05 × 2) × (1 + 0.02) × the 10× feed */
const NEW_GAME_PER_SECOND = 20 * 2 * 1.122 * 10;

describe('the most eggs a second (§6.2-3)', () => {
  it('counts 20 manual clicks a second at the full combo, with the expected critical and double click, under the 10× feed', () => {
    expect(maxEggsPerSecond(save())).toBeCloseTo(NEW_GAME_PER_SECOND, 9);
  });

  it('adds the auto-clickers, which also get the feed', () => {
    const withClicker = save({
      units: { ...newSave().units, clicker: newSave().units.clicker.with(0, 1) },
    });
    // One Level 1 clicker clicks every 10 s: 0.1 × 1.122 eggs a second
    expect(maxEggsPerSecond(withClicker)).toBeCloseTo(NEW_GAME_PER_SECOND + 0.1122 * 10, 9);
  });

  it('follows T, which already has the prestige multiplier in it', () => {
    // 10 points: T = 1 × (1 + 0.075 × 10) = 1.75, applied once
    expect(maxEggsPerSecond(save({ prestigePointsTaken: 10 }))).toBeCloseTo(
      NEW_GAME_PER_SECOND * 1.75,
      9,
    );
  });

  it('follows the chickens of the coop: a Level 2 chicken lays 4 eggs a click', () => {
    const chickens = newSave().units.chicken.with(0, 0).with(1, 1);
    expect(
      maxEggsPerSecond(save({ units: { ...newSave().units, chicken: chickens } })),
    ).toBeCloseTo(NEW_GAME_PER_SECOND * 4, 9);
  });

  it('follows the combo cap upgrade: tier 5 is a cap of 2.5', () => {
    expect(maxEggsPerSecond(save({ upgrades: { comboCap: 5 } }))).toBeCloseTo(
      NEW_GAME_PER_SECOND * (2.5 / 2),
      9,
    );
  });

  it('counts a tier above the cap as the cap and an unknown upgrade as nothing, and never throws', () => {
    expect(() =>
      maxEggsPerSecond(save({ upgrades: { comboCap: 999, nothingLikeIt: 4 } })),
    ).not.toThrow();
    expect(maxEggsPerSecond(save({ upgrades: { comboCap: 999 } }))).toBeCloseTo(
      NEW_GAME_PER_SECOND * (3 / 2),
      9,
    );
  });
});

describe('the most XP between two saves, with the margin', () => {
  const perSecond = NEW_GAME_PER_SECOND;

  it('is the margin times the rate times the seconds between the saves and the grace', () => {
    expect(maxXpGain(save(), save(), 15)).toBeCloseTo(
      PLAUSIBILITY.margin * perSecond * (15 + PLAUSIBILITY.graceSeconds),
      6,
    );
    expect(PLAUSIBILITY.margin).toBe(2);
  });

  it('gives two saves in the same second the grace, and treats a clock that went back as no time', () => {
    const grace = PLAUSIBILITY.margin * perSecond * PLAUSIBILITY.graceSeconds;
    expect(maxXpGain(save(), save(), 0)).toBeCloseTo(grace, 6);
    expect(maxXpGain(save(), save(), -50)).toBeCloseTo(grace, 6);
  });

  it('uses the faster of the two states: what is bought between the saves counts', () => {
    const grown = save({
      units: { ...newSave().units, chicken: newSave().units.chicken.with(0, 5) },
    });
    expect(maxXpGain(save(), grown, 15)).toBe(maxXpGain(grown, save(), 15));
    expect(maxXpGain(save(), grown, 15)).toBeCloseTo(maxXpGain(grown, grown, 15), 6);
    expect(maxXpGain(save(), grown, 15)).toBeGreaterThan(maxXpGain(save(), save(), 15));
  });

  it('grows with the time, so a player who was away for an hour may have gained an hour', () => {
    expect(maxXpGain(save(), save(), 3600)).toBeCloseTo(
      PLAUSIBILITY.margin * perSecond * (3600 + PLAUSIBILITY.graceSeconds),
      4,
    );
  });
});

describe('the golden egg ceiling (§6.2-4)', () => {
  it('is level rewards plus achievement rewards minus what the upgrades cost', () => {
    expect(goldenEggCeiling(save())).toBe(0);
    // Reaching level 2 pays 2; level 3 pays 4 more
    expect(goldenEggCeiling(save({ xp: 1000 }))).toBe(levelRewardsBetweenXp(0, 1000));
    expect(goldenEggCeiling(save({ xp: 1000 }))).toBe(2);
    // Combo cap tiers cost 2 and 4
    expect(goldenEggCeiling(save({ xp: 1000, upgrades: { comboCap: 1 } }))).toBe(0);
    expect(goldenEggCeiling(save({ xp: 4000, upgrades: { comboCap: 2 } }))).toBe(
      levelRewardsBetweenXp(0, 4000) - 6,
    );
  });

  it('pays nothing for an achievement the game does not know, and counts each id once', () => {
    expect(achievementRewards([])).toBe(0);
    expect(achievementRewards(['no-such-achievement', 'no-such-achievement'])).toBe(0);
  });
});

describe('checking a save (§6.2-3, §6.2-4)', () => {
  const before = save({ xp: 100, eggs: 50 });

  it('finds nothing in an honest save: a few taps in 15 seconds', () => {
    expect(checkSave(before, save({ xp: 130, eggs: 80 }), 15)).toEqual([]);
  });

  it('finds nothing at the limit, and flags the egg growth above it', () => {
    const allowed = maxXpGain(before, before, 15);
    expect(checkSave(before, save({ xp: before.xp + allowed }), 15)).toEqual([]);
    const cheated = save({ xp: before.xp + 1_000_000 });
    expect(checkSave(before, cheated, 15)).toEqual([
      { kind: 'egg-growth', claimed: 1_000_000, allowed: expect.closeTo(allowed, 6) },
    ]);
  });

  it('allows what two saves far apart allow: an hour of play, offline on one device', () => {
    expect(checkSave(before, save({ xp: before.xp + 300_000 }), 3600)).toEqual([]);
  });

  it('does not compare the first save with progress: a game played before the account existed is sent once', () => {
    const first = save({ xp: 5_000_000 });
    expect(checkSave(save(), first, 5)).toEqual([
      // ...but its golden eggs and prestige points are still checked on their own
    ]);
    // The second save is compared with the first
    expect(checkSave(first, save({ xp: first.xp + 9_000_000 }), 15)).toEqual([
      expect.objectContaining({ kind: 'egg-growth' }),
    ]);
  });

  it('does not flag a lower XP: "Start over" begins a new game', () => {
    expect(checkSave(save({ xp: 90_000 }), save(), 15)).toEqual([]);
  });

  it('flags golden eggs above what the levels paid', () => {
    expect(checkSave(before, save({ xp: 1000, goldenEggs: 2 }), 15)).toEqual([]);
    expect(checkSave(before, save({ xp: 1000, goldenEggs: 3 }), 15)).toEqual([
      { kind: 'golden-eggs', claimed: 3, allowed: 2 },
    ]);
    expect(checkSave(before, save({ goldenEggs: 1 }), 15)).toEqual([
      { kind: 'golden-eggs', claimed: 1, allowed: 0 },
    ]);
  });

  it('counts upgrades as spent golden eggs, so saving up or spending is fine and a refund is not', () => {
    // Level 3 paid 6 in all; a combo cap tier 2 costs 6: everything spent
    const spent = save({ xp: 4000, goldenEggs: 0, upgrades: { comboCap: 2 } });
    expect(checkSave(before, spent, 15)).toEqual([]);
    expect(checkSave(before, { ...spent, goldenEggs: 1 }, 15)).toEqual([
      { kind: 'golden-eggs', claimed: 1, allowed: 0 },
    ]);
  });

  it('flags prestige points above what the XP gives, from the first 10 at E_min', () => {
    const xp = BALANCE.prestigeEMin;
    expect(checkSave(before, save({ xp, prestigePointsTaken: 10 }), 3600 * 24)).toEqual([]);
    expect(checkSave(before, save({ xp, prestigePointsTaken: 11 }), 3600 * 24)).toEqual([
      { kind: 'prestige-points', claimed: 11, allowed: 10 },
    ]);
  });

  it('reports every finding of the save', () => {
    const findings = checkSave(
      before,
      save({ xp: 100_000, goldenEggs: 99, prestigePointsTaken: 40 }),
      15,
    );
    expect(findings.map((finding) => finding.kind)).toEqual([
      'egg-growth',
      'golden-eggs',
      'prestige-points',
    ]);
  });

  it('reports an XP the formulas cannot take as unreadable, next to what could still be judged', () => {
    const absurd = save({ xp: 1e305, goldenEggs: 1e306 });
    const findings = checkSave(before, absurd, 15);
    expect(findings.map((finding) => finding.kind)).toEqual([
      'egg-growth',
      'golden-eggs',
      'unreadable',
    ]);
    expect(findings.at(-1)).toEqual({ kind: 'unreadable', claimed: 0, allowed: 0 });
  });

  it('does not change the saves it is given', () => {
    const next = save({ xp: 9_000_000, upgrades: { comboCap: 2 } });
    const copy = structuredClone([before, next]);
    checkSave(before, next, 15);
    expect([before, next]).toEqual(copy);
  });
});

describe('after the review of #479 (#325)', () => {
  it('compares the growth over a prestige with the fullest coop: an honest round passes, a made-up one does not', () => {
    const before = { ...newSave(), xp: 100 };
    // A round played out of sight: 10^9 XP in an hour, then a prestige left one Level 1 chicken
    const honest = { ...newSave(), xp: 1e9, prestigeCount: 1 };
    expect(checkSave(before, honest, 3600).map((f) => f.kind)).not.toContain('egg-growth');
    // The same growth without the prestige is flagged
    expect(checkSave(before, { ...honest, prestigeCount: 0 }, 3600).map((f) => f.kind)).toContain(
      'egg-growth',
    );
    // A claimed prestige cannot hide an endless gain: 10^20 XP in a minute is beyond even a full coop
    const madeUp = { ...newSave(), xp: 1e20, prestigeCount: 1 };
    expect(checkSave(before, madeUp, 60).map((f) => f.kind)).toContain('egg-growth');
    expect(maxXpGain(withFullCoop(before), withFullCoop(madeUp), 60)).toBeLessThan(1e20);
  });

  it('fills every place with a Level 10 chicken and every slot with a Level 5 auto-clicker for that bound', () => {
    const full = withFullCoop({ ...newSave(), upgrades: { comboCap: 3 }, prestigePointsTaken: 4 });
    expect(full.units.chicken.at(-1)).toBe(BALANCE.chicken.slots);
    expect(full.units.clicker.at(-1)).toBe(BALANCE.clicker.slots);
    expect(full.units.chicken.slice(0, -1).every((n) => n === 0)).toBe(true);
    expect(full).toMatchObject({ upgrades: { comboCap: 3 }, prestigePointsTaken: 4 });
  });

  it('logs again an egg growth always, and a lasting wrong state only when it is new', () => {
    const f = (kind: 'egg-growth' | 'golden-eggs' | 'prestige-points' | 'unreadable') => ({
      kind,
      claimed: 2,
      allowed: 1,
    });
    expect(shouldLogAgain([f('egg-growth')], ['egg-growth'])).toBe(true);
    expect(shouldLogAgain([f('golden-eggs')], ['golden-eggs'])).toBe(false);
    expect(shouldLogAgain([f('golden-eggs'), f('prestige-points')], ['golden-eggs'])).toBe(true);
    expect(shouldLogAgain([f('unreadable')], [])).toBe(true);
    expect(shouldLogAgain([], ['golden-eggs'])).toBe(false);
  });
});

describe('the review of the tests (#327)', () => {
  it('counts the achievement rewards of the table once per achievement in the golden-egg ceiling', () => {
    const rewards = { first: 3, big: 10 };
    expect(achievementRewards(['first', 'first', 'unknown'], rewards)).toBe(3);
    const save = { ...newSave(), xp: 1_000, achievements: ['first', 'big'] };
    // Level 2 at 1,000 XP pays 2, the achievements 13
    expect(goldenEggCeiling(save, rewards)).toBe(levelRewardsBetweenXp(0, 1_000) + 13);
    expect(goldenEggCeiling(save)).toBe(levelRewardsBetweenXp(0, 1_000));
  });

  it('checks golden eggs and prestige points on the first save with progress too', () => {
    const kinds = checkSave(
      newSave(),
      { ...newSave(), xp: 100, goldenEggs: 99, prestigePointsTaken: 99 },
      15,
    ).map((f) => f.kind);
    expect(kinds).toEqual(['golden-eggs', 'prestige-points']);
  });

  it('takes the interval upgrade into the rate of the auto-clickers', () => {
    const clickers = {
      ...newSave(),
      units: { chicken: newSave().units.chicken, clicker: newSave().units.clicker.with(0, 25) },
    };
    const faster = { ...clickers, upgrades: { clickerInterval: 10 } };
    // Twice the clicks of the auto-clickers, the manual part unchanged
    const manual = maxEggsPerSecond(newSave());
    expect(maxEggsPerSecond(faster) - manual).toBeCloseTo(
      2 * (maxEggsPerSecond(clickers) - manual),
      9,
    );
  });
});
