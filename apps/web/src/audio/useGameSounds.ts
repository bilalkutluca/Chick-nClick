// The sound of the game screen (PBI-45): the effects of what happens, the music, the switches of the settings, and
// silence until the player's first tap or key and while the page is hidden.
import { useEffect, useRef, useState } from 'react';
import type { SaveGame } from '@chicken-farm/shared';
import type { GameState } from '../engine/game';
import { soundEventsOf } from '../engine/sounds';
import { createAudioPlayer, type AudioPlayer } from './player';

/** The events a browser accepts as the gesture that lets sound play */
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;

export function useGameSounds(
  game: GameState,
  settings: SaveGame['settings'],
  createPlayer: () => AudioPlayer = createAudioPlayer,
) {
  const [player] = useState(createPlayer);

  useEffect(() => player.setEffects(settings.sound), [player, settings.sound]);
  useEffect(() => player.setMusic(settings.music), [player, settings.music]);

  // The first gesture of the player unlocks sound. Phones count a touch as a gesture only when it ends, so the end of
  // a touch and a click are listened to as well; once the context runs, the gestures are not needed any more
  useEffect(() => {
    const unlock = () => {
      player.unlock();
      if (player.running) for (const type of GESTURES) document.removeEventListener(type, unlock);
    };
    for (const type of GESTURES) document.addEventListener(type, unlock);
    const onVisibility = () =>
      document.visibilityState === 'hidden' ? player.pause() : player.resume();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      for (const type of GESTURES) document.removeEventListener(type, unlock);
      document.removeEventListener('visibilitychange', onVisibility);
      player.close();
    };
  }, [player]);

  const previous = useRef(game);
  useEffect(() => {
    for (const id of soundEventsOf(previous.current, game)) player.play(id);
    previous.current = game;
  }, [player, game]);
}
