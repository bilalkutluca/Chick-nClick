// The global leaderboard (PBI-31, GDD §5.1, §6.3): the top 100 by total XP with the player level, and the player's own
// place when it is further down. Guests and flagged accounts are not listed, and the window says so in words that blame
// nobody.
import { useEffect, useState } from 'react';
import {
  formatAmount,
  type LeaderboardEntry,
  type LeaderboardResponse,
} from '@chicken-farm/shared';
import {
  LEADERBOARD_EMPTY,
  LEADERBOARD_GUEST,
  LEADERBOARD_LOADING,
  LEADERBOARD_NO_FRIENDS,
  LEADERBOARD_NOT_LISTED,
  LEADERBOARD_OTHER_ERROR,
  LEADERBOARD_SORTED,
  LEADERBOARD_TITLE,
  LEADERBOARD_UNREACHABLE,
} from '../../content/leaderboard-texts';
import type { Cloud, LeaderboardOutcome } from '../../prototype/useCloud';
import './leaderboard-window.css';
import { Window } from './Popups';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; leaderboard: LeaderboardResponse }
  | { kind: 'failed'; message: string };

const stateOf = (outcome: LeaderboardOutcome): State =>
  outcome.kind === 'ready'
    ? { kind: 'ready', leaderboard: outcome.leaderboard }
    : {
        kind: 'failed',
        message: outcome.kind === 'unreachable' ? LEADERBOARD_UNREACHABLE : LEADERBOARD_OTHER_ERROR,
      };

export function LeaderboardWindow({ cloud, onClose }: { cloud: Cloud; onClose: () => void }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // The friends tab is for a saved account: a guest has no friends (§6.1-5)
  const [scope, setScope] = useState<'global' | 'friends'>('global');
  const hasFriends = cloud.user !== null && !cloud.user.guest;
  const { loadLeaderboard } = cloud;

  // The state starts as "loading", so asking for the first time sets nothing before the answer
  useEffect(() => {
    let current = true;
    void loadLeaderboard(scope).then((outcome) => {
      if (current) setState(stateOf(outcome));
    });
    return () => {
      current = false;
    };
  }, [loadLeaderboard, scope, attempt]);

  const choose = (next: 'global' | 'friends') => {
    if (next === scope) return;
    setState({ kind: 'loading' });
    setScope(next);
  };

  const retry = () => {
    setState({ kind: 'loading' });
    setAttempt((n) => n + 1);
  };

  return (
    <Window
      id="leaderboard"
      title={LEADERBOARD_TITLE}
      frame="gold"
      className="pboard-window"
      onClose={onClose}
    >
      {hasFriends && (
        <div className="pboard__tabs" role="group" aria-label="Which leaderboard">
          <button
            type="button"
            className="pbtn"
            aria-pressed={scope === 'global'}
            onClick={() => choose('global')}
          >
            Everyone
          </button>
          <button
            type="button"
            className="pbtn"
            aria-pressed={scope === 'friends'}
            onClick={() => choose('friends')}
          >
            Friends
          </button>
        </div>
      )}
      {state.kind === 'loading' && <p role="status">{LEADERBOARD_LOADING}</p>}
      {state.kind === 'failed' && (
        <>
          <p className="paccount__error" role="alert">
            {state.message}
          </p>
          <div className="pwin__actions">
            <button type="button" className="pbtn" onClick={onClose}>
              OK
            </button>
            <button type="button" className="pbtn" data-autofocus onClick={retry}>
              Try again
            </button>
          </div>
        </>
      )}
      {state.kind === 'ready' && (
        <>
          <Board
            leaderboard={state.leaderboard}
            guest={cloud.user?.guest ?? false}
            friends={scope === 'friends'}
          />
          <div className="pwin__actions">
            <button type="button" className="pbtn" data-autofocus onClick={onClose}>
              OK
            </button>
          </div>
        </>
      )}
    </Window>
  );
}

function Board({
  leaderboard,
  guest,
  friends,
}: {
  leaderboard: LeaderboardResponse;
  guest: boolean;
  friends: boolean;
}) {
  const { entries, me } = leaderboard;
  const listed = me !== null && entries.some((entry) => entry.username === me.username);
  const row = (entry: LeaderboardEntry, own: boolean) => (
    <tr
      key={`${entry.rank}-${entry.username}`}
      aria-current={own ? 'true' : undefined}
      className={own ? 'pboard__me' : undefined}
    >
      <td>{entry.rank}</td>
      <th scope="row">
        {entry.username}
        {own && <span className="pboard__you"> (you)</span>}
      </th>
      <td>{entry.level}</td>
      <td>{formatAmount(entry.xp)}</td>
    </tr>
  );
  return (
    <>
      <p className="t-muted">{LEADERBOARD_SORTED}</p>
      {entries.length === 0 ? (
        <p data-testid="leaderboard-empty">
          {friends ? LEADERBOARD_NO_FRIENDS : LEADERBOARD_EMPTY}
        </p>
      ) : (
        <div className="pboard__scroll" role="region" aria-label="Leaderboard list" tabIndex={0}>
          <table className="pboard" data-testid="leaderboard">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Player</th>
                <th scope="col">Level</th>
                <th scope="col">XP</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => row(entry, me !== null && entry.username === me.username))}
              {/* Further down than the list: the player's own place, after a gap */}
              {me !== null && !listed && (
                <>
                  <tr aria-hidden="true">
                    <td colSpan={4} className="pboard__gap">
                      …
                    </td>
                  </tr>
                  {row(me, true)}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}
      {/* The player alone on the friends tab: say how to get company (an empty list says it in its own words above) */}
      {friends && entries.length === 1 && (
        <p className="t-muted" data-testid="leaderboard-no-friends">
          {LEADERBOARD_NO_FRIENDS}
        </p>
      )}
      {me === null && (
        <p className="t-muted" data-testid="leaderboard-note">
          {guest ? LEADERBOARD_GUEST : LEADERBOARD_NOT_LISTED}
        </p>
      )}
    </>
  );
}
