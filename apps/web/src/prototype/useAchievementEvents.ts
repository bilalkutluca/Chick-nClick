// The achievements of things that happen outside the game's actions (PBI-42, GDD §6.3): saving the account, the first
// friend and a return after the whole offline time limit. The server trusts the client for these one-off events.
import { useCallback, useEffect, useRef } from 'react';
import type { OfflineSummary } from '@chicken-farm/shared';
import { offlineLimitSeconds } from '../engine/game';
import type { Game } from './useGame';

/** Reports the events to the game; returns what the friends window calls with the number of friends it loaded */
export function useAchievementEvents({
  state,
  dispatch,
  cloud,
}: Pick<Game, 'state' | 'dispatch' | 'cloud'>) {
  const { save } = state.game;

  // "It's Official": the account is saved. Keyed on the game too, so a game started over gets it again
  const registered = cloud.user !== null && !cloud.user.guest;
  const official = save.achievements.includes('its-official');
  useEffect(() => {
    if (registered && !official) dispatch({ type: 'achieve', event: 'registered' });
  }, [registered, official, dispatch]);

  // "Sleepyhead": the return summary covers the whole limit (the server stops counting there, §5.2). Each summary is
  // judged once, by the limit of the game it came with: a game started over afterwards has a lower limit
  const { offline } = cloud;
  const limit = offlineLimitSeconds(save);
  const judged = useRef<OfflineSummary | null>(null);
  useEffect(() => {
    if (!offline || offline === judged.current) return;
    judged.current = offline;
    if (offline.seconds >= limit) dispatch({ type: 'achieve', event: 'sleepyhead' });
  }, [offline, limit, dispatch]);

  // "Good Neighbor": a friend in the list
  return useCallback(
    (friends: number) => {
      if (friends > 0) dispatch({ type: 'achieve', event: 'firstFriend' });
    },
    [dispatch],
  );
}
