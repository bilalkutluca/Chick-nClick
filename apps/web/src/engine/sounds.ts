// What the game sounds like (PBI-45, GDD §1): the sound effects an action calls for, read from the state before and
// after it. Pure, so it is unit tested; audio/player.ts plays them.
import { playerLevelFromXp } from '@chicken-farm/shared';
import type { GameState } from './game';

export type SoundId =
  | 'click'
  | 'crit'
  | 'buy'
  | 'merge'
  | 'levelUp'
  | 'achievement'
  | 'prestige'
  | 'feedBoost'
  | 'feedNothing'
  | 'feedDeath';

/**
 * A new game is on screen: the cloud's save was loaded, the player started over or logged in or out, or prestiged. Its
 * differences to the game before are not things that just happened, so they play nothing (a prestige has its own sound).
 * `newGame` makes every such state, with a fresh list of tap times and no last tap.
 */
const isNewGame = (before: GameState, after: GameState) =>
  after.lastManualClick === null && after.manualClickTimes !== before.manualClickTimes;

/**
 * Compares the state before and after a render. Two actions in one render are one difference, so a sound can be lost
 * (two taps in one frame are one click); that is fine for sound.
 */
export function soundEventsOf(before: GameState, after: GameState): SoundId[] {
  if (before === after) return [];
  const was = before.save;
  const is = after.save;
  if (is.prestigeCount > was.prestigeCount) return ['prestige'];
  if (isNewGame(before, after)) return [];
  const sounds: SoundId[] = [];
  const click = after.lastManualClick;
  if (click && click !== before.lastManualClick) sounds.push(click.critical ? 'crit' : 'click');
  if (is.bought.chicken > was.bought.chicken || is.bought.clicker > was.bought.clicker)
    sounds.push('buy');
  if (is.merges > was.merges) sounds.push('merge');
  if (is.xp !== was.xp && playerLevelFromXp(is.xp) > playerLevelFromXp(was.xp))
    sounds.push('levelUp');
  if (is.achievements.length > was.achievements.length) sounds.push('achievement');
  const feed = after.lastFeed;
  if (feed && feed !== before.lastFeed) {
    sounds.push(
      feed.kind === 'boost' ? 'feedBoost' : feed.kind === 'death' ? 'feedDeath' : 'feedNothing',
    );
  }
  return sounds;
}
