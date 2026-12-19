// Achievements on the screen (PBI-42, GDD §6.3): the toast when one unlocks, and the list of all 24, locked and
// unlocked. The badge is the frame of the difficulty with the icon of the category (Design/06-ui/windows).
import { useEffect, useState, type CSSProperties } from 'react';
import {
  ACHIEVEMENTS,
  achievementById,
  achievementReward,
  type Achievement,
} from '@chicken-farm/shared';
import {
  ACHIEVEMENTS_LOCKED,
  ACHIEVEMENTS_TITLE,
  ACHIEVEMENT_TOAST_TITLE,
  CATEGORY_ICON,
  DIFFICULTY_NAMES,
  GOLDEN_EGG_ICON,
  achievementRewardText,
  achievementsAtOnce,
  achievementsUnlocked,
} from '../../content/achievement-texts';
import '../kit/ui-tokens.css';
import '../kit/buttons/buttons.css';
import '../kit/windows/windows.css';
import './achievements.css';
import { Window } from './Popups';

/** How long a toast stays before the next one, or none, takes its place */
export const TOAST_MS = 4000;

const icon = (i: number) => ({ '--i': i }) as CSSProperties;

function Badge({ achievement, locked = false }: { achievement: Achievement; locked?: boolean }) {
  const frame = locked
    ? ' pbadge--locked'
    : achievement.difficulty === 'easy'
      ? ''
      : ` pbadge--${achievement.difficulty}`;
  return (
    <span className={`pbadge${frame}`} aria-hidden="true">
      <span className="picon9" style={icon(CATEGORY_ICON[achievement.category])} />
    </span>
  );
}

/** From this many achievements waiting, one toast says how many instead of one toast after the other */
export const TOAST_SUMMARY_FROM = 3;

/** Whether the page is on screen; a toast waits while it is not, so it is not shown to nobody */
function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

/**
 * The toast of the achievements not shown yet (§6.3): the oldest one, or one for all of them when several unlocked at
 * once (an older game's first tick). It goes after TOAST_MS on screen, or when it is tapped; `onDone` gets how many it
 * showed. The live region stays mounted, so screen readers announce what appears in it.
 */
export function AchievementToast({
  queue,
  onDone,
}: {
  queue: readonly string[];
  onDone: (shown: number) => void;
}) {
  const visible = usePageVisible();
  const known = queue.map((id) => achievementById(id)).filter((a) => a !== undefined);
  const summary = known.length >= TOAST_SUMMARY_FROM;
  const shown = summary ? queue.length : Math.min(queue.length, 1);
  const first = queue[0];
  useEffect(() => {
    if (first === undefined || !visible) return;
    const timer = setTimeout(() => onDone(shown), TOAST_MS);
    return () => clearTimeout(timer);
  }, [first, shown, visible, onDone]);
  const achievement = known[0];
  const reward = summary
    ? known.reduce((sum, a) => sum + achievementReward(a), 0)
    : achievement && achievementReward(achievement);
  return (
    <div className="pachievement-toast pixel-ui" aria-live="polite" lang="en">
      {achievement && (
        <button
          type="button"
          className="ptoast"
          onClick={() => onDone(shown)}
          data-testid="achievement-toast"
        >
          <Badge achievement={achievement} />
          <span className="pachievement-toast__text">
            <span className="ptoast__title">{ACHIEVEMENT_TOAST_TITLE}</span>
            <span>{summary ? achievementsAtOnce(known.length) : achievement.name}</span>
          </span>
          <span className="t-gold" aria-label={achievementRewardText(reward ?? 0)}>
            <span className="picon9" style={icon(GOLDEN_EGG_ICON)} aria-hidden="true" />+{reward}
          </span>
        </button>
      )}
    </div>
  );
}

/** All the achievements, unlocked first in the order of the list, then the locked ones with what to do */
export function AchievementsWindow({
  unlocked,
  onClose,
}: {
  unlocked: readonly string[];
  onClose: () => void;
}) {
  const have = new Set(unlocked);
  const count = ACHIEVEMENTS.filter((a) => have.has(a.id)).length;
  const sorted = [
    ...ACHIEVEMENTS.filter((a) => have.has(a.id)),
    ...ACHIEVEMENTS.filter((a) => !have.has(a.id)),
  ];
  return (
    <Window id="achievements" title={ACHIEVEMENTS_TITLE} frame="gold" onClose={onClose}>
      <p className="t-muted" data-testid="achievements-count">
        {achievementsUnlocked(count)}
      </p>
      <div
        className="pachievements__scroll"
        role="region"
        aria-label="Achievement list"
        tabIndex={0}
      >
        <ul className="pachievements" data-testid="achievements">
          {sorted.map((a) => {
            const locked = !have.has(a.id);
            return (
              <li key={a.id} className={locked ? 'is-locked' : undefined}>
                <Badge achievement={a} locked={locked} />
                <span className="pachievements__text">
                  <span className="pachievements__name">{a.name}</span>
                  <span className="t-muted">
                    {a.description} · {DIFFICULTY_NAMES[a.difficulty]}
                    {locked && ` · ${ACHIEVEMENTS_LOCKED}`}
                  </span>
                </span>
                <span className="t-gold" aria-label={achievementRewardText(achievementReward(a))}>
                  +{achievementReward(a)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="pwin__actions">
        <button type="button" className="pbtn" data-autofocus onClick={onClose}>
          OK
        </button>
      </div>
    </Window>
  );
}
