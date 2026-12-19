// The contextual hints of GDD §1 in the engine (PBI-44): when each one is due, and when it is done.
import { newSave, type SaveGame } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { buyPrice, newGame } from './game';
import { TAP_COOP_CLICKS, activeHints, markHint, withHintsDone } from './hints';
import { newPrototype, prototypeReducer } from './prototype';
import { testState } from './test-states';

const save = (over: Partial<SaveGame> = {}): SaveGame => ({ ...newSave(), ...over });

describe('activeHints', () => {
  it('shows "Tap the coop" in a new game, until the first taps', () => {
    expect(activeHints(save())).toEqual(['tap-coop']);
    expect(activeHints(save({ manualClicks: TAP_COOP_CLICKS }))).toEqual([]);
  });

  it('lights the Buy button when the eggs first reach a chicken', () => {
    const rich = save({ manualClicks: 9, eggs: buyPrice(newSave()) });
    expect(activeHints(rich)).toEqual(['buy-chicken']);
    expect(activeHints({ ...rich, bought: { chicken: 1, clicker: 0 } })).toEqual([]);
  });

  it('shows the first merge, the Clickers tab and the golden-egg window at their moments', () => {
    const prepared = testState('hints')!.game.save;
    expect(activeHints(prepared)).toEqual([
      'tap-coop',
      'buy-chicken',
      'first-merge',
      'clickers-tab',
      'golden-eggs',
    ]);
  });

  it('shows none that was shown, none when hints are off, and none in a later round', () => {
    const prepared = testState('hints')!.game.save;
    expect(activeHints({ ...prepared, hintsShown: ['tap-coop', 'golden-eggs'] })).toEqual([
      'buy-chicken',
      'first-merge',
      'clickers-tab',
    ]);
    expect(activeHints({ ...prepared, settings: { ...prepared.settings, hints: false } })).toEqual(
      [],
    );
    // They are the moments of a first game: none after a prestige
    expect(activeHints({ ...prepared, prestigeCount: 1 })).toEqual([]);
  });

  it('leaves the golden-egg window out once upgrades were bought (an older game)', () => {
    expect(
      activeHints(save({ manualClicks: 9, goldenEggs: 2, upgrades: { comboCap: 1 } })),
    ).toEqual([]);
  });
});

describe('marking the hints', () => {
  it('marks what the player did: the taps, the first chicken, the first merge', () => {
    let state = newPrototype(testState('hints')!.game);
    const marks = () => state.game.save.hintsShown;
    for (let i = 0; i < TAP_COOP_CLICKS; i += 1)
      state = prototypeReducer(state, { type: 'click', now: i * 1000, rolls: [0.5, 0.5] });
    expect(marks()).toEqual(['tap-coop']);
    state = prototypeReducer(state, { type: 'merge', level: 2 });
    expect(marks()).toEqual(['tap-coop', 'first-merge']);
    state = prototypeReducer(state, { type: 'buy' });
    expect(marks()).toEqual(['tap-coop', 'first-merge', 'buy-chicken']);
  });

  it('marks the tab and the window when the screen says they were seen, once', () => {
    const start = newPrototype(testState('hints')!.game);
    const seen = prototypeReducer(start, { type: 'hintSeen', id: 'golden-eggs' });
    expect(seen.game.save.hintsShown).toEqual(['golden-eggs']);
    expect(prototypeReducer(seen, { type: 'hintSeen', id: 'golden-eggs' })).toBe(seen);
  });

  it('marks what was done while hints were off, so turning them on does not show it again', () => {
    const off = newGame(save({ settings: { sound: true, music: true, hints: false } }));
    const tapped = { ...off, save: { ...off.save, manualClicks: 5 } };
    const marked = withHintsDone(off, tapped);
    expect(marked.save.hintsShown).toEqual(['tap-coop']);
    expect(
      activeHints({ ...marked.save, settings: { ...marked.save.settings, hints: true } }),
    ).toEqual([]);
  });

  it('marks nothing without a change, and a mark only once', () => {
    const g = newGame();
    expect(withHintsDone(g, g)).toBe(g);
    expect(markHint(markHint(g, 'tap-coop'), 'tap-coop').save.hintsShown).toEqual(['tap-coop']);
  });
});

describe('after the review of #104', () => {
  it('waits for a level for the golden-egg window: the golden eggs of the first achievement are not it', () => {
    // First Cluck pays 2 golden eggs at the first merge, long before level 2 (PBI-42)
    const merged = save({
      manualClicks: 9,
      merges: 1,
      goldenEggs: 2,
      achievements: ['first-cluck'],
      xp: 40,
    });
    expect(activeHints(merged)).not.toContain('golden-eggs');
    expect(activeHints({ ...merged, xp: 1_000 })).toContain('golden-eggs');
  });
});
