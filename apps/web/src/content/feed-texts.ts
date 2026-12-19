// The words of the feeds on the screen (GDD §1 table, §3.8). The numbers come from the data in packages/shared.

import { FEED_DURATION_SECONDS, FEEDS, type FeedId } from '@chicken-farm/shared';
import type { FeedReport } from '../engine/game';

export const FEED_NAMES: Readonly<Record<FeedId, string>> = {
  corn: 'Corn',
  worm: 'Worm',
  mystery: 'Mystery Feed',
};

/** The odds shown before buying (§3.8): "50% ×10 for 60 s · 35% nothing · 15% a random chicken dies". */
export function feedOdds(id: FeedId): string {
  return FEEDS[id].outcomes
    .map((outcome) => {
      const chance = `${Math.round(outcome.chance * 100)}%`;
      if (outcome.kind === 'boost') {
        return `${chance} ×${outcome.multiplier} for ${FEED_DURATION_SECONDS} s`;
      }
      return outcome.kind === 'nothing'
        ? `${chance} nothing`
        : `${chance} a random chicken dies (never the last)`;
    })
    .join(' · ');
}

/** What a feed did, for the line under the table. `report` is only there in the session that bought it. */
export function feedResult(
  outcome: 'boost' | 'nothing' | 'death',
  multiplier: number | null,
  report: FeedReport | null,
): string {
  if (report?.kind === 'death') return `a Level ${report.level} chicken died`;
  if (report?.kind === 'spared') return 'your last chicken is spared';
  if (outcome === 'boost') return `×${multiplier}`;
  return outcome === 'nothing' ? 'nothing happened' : 'bad luck';
}
