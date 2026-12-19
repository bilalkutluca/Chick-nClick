// Contextual hints instead of a tutorial (GDD §1, PBI-44): each one shows when its moment comes and only once, the save
// marks it (`hintsShown`), and the settings can turn them all off. The sixth hint of §1, what prestige is, is part of
// the prestige confirmation itself (PBI-41) and needs nothing here.
import { playerLevelFromXp, type SaveGame } from '@chicken-farm/shared';
import { canBuy, canMergeInto, type GameState } from './game';

export type HintId = 'tap-coop' | 'buy-chicken' | 'first-merge' | 'clickers-tab' | 'golden-eggs';

/** The pulsing hand on the coop goes after this many taps (§1: "birkaç tıklamadan sonra kaybolur") */
export const TAP_COOP_CLICKS = 3;

/**
 * The hints to show now, in the order of §1. Their moments are the first ones of a game, so a game that is past them
 * (a later round, an older save) shows none, also without a mark in the save.
 */
export function activeHints(save: SaveGame): HintId[] {
  return save.settings.hints ? dueHints(save) : [];
}

/** The hints whose moment it is, whether the settings show them or not */
function dueHints(save: SaveGame): HintId[] {
  const shown = new Set(save.hintsShown);
  const firstRound = save.prestigeCount === 0;
  const hints: HintId[] = [];
  const add = (id: HintId, when: boolean) => {
    if (when && !shown.has(id)) hints.push(id);
  };
  // 1. The first visit: tap the coop
  add('tap-coop', firstRound && save.manualClicks < TAP_COOP_CLICKS);
  // 2. The eggs are enough for the first chicken: the Buy button of Level 1 glows
  add('buy-chicken', firstRound && save.bought.chicken === 0 && canBuy(save, 'chicken'));
  // 3. Three Level 1 chickens for the first time: the Merge button of Level 2 glows, with a short tip
  add('first-merge', firstRound && save.merges === 0 && canMergeInto(save, 2, 'chicken'));
  // 4. The eggs are enough for the first auto-clicker: the Clickers tab glows
  add('clickers-tab', firstRound && save.bought.clicker === 0 && canBuy(save, 'clicker'));
  // 5. The first level up and its golden eggs: a window about golden eggs and the Upgrades tab. Achievements pay golden
  // eggs too (PBI-42), First Cluck already at the first merge, so the level is what counts
  add(
    'golden-eggs',
    firstRound &&
      playerLevelFromXp(save.xp) >= 2 &&
      save.goldenEggs > 0 &&
      Object.keys(save.upgrades).length === 0,
  );
  return hints;
}

/** Marks a hint as shown in the save; the same state when it already was */
export function markHint(state: GameState, id: HintId): GameState {
  if (state.save.hintsShown.includes(id)) return state;
  return { ...state, save: { ...state.save, hintsShown: [...state.save.hintsShown, id] } };
}

/**
 * Marks the hints whose moment has passed because the player did what they point at: tapped the coop enough, bought
 * the first chicken, made the first merge. The Clickers tab and the golden-egg window are marked by the screen
 * (`hintSeen`), when the tab is opened and the window closed. This happens with the hints turned off too, so turning
 * them on again does not show what the player has done meanwhile.
 */
export function withHintsDone(before: GameState, after: GameState): GameState {
  if (after === before) return after;
  const active = dueHints(before.save);
  if (active.length === 0) return after;
  const done: [HintId, boolean][] = [
    ['tap-coop', after.save.manualClicks >= TAP_COOP_CLICKS],
    ['buy-chicken', after.save.bought.chicken > before.save.bought.chicken],
    ['first-merge', after.save.merges > before.save.merges],
  ];
  return done.reduce(
    (state, [id, passed]) => (passed && active.includes(id) ? markHint(state, id) : state),
    after,
  );
}
