// The friends of a saved account (PBI-32, GDD §6.4): ask a player by username, answer the requests that came, see the
// friends with what a friend may see, and remove one. There is no messaging. Every number comes from the server.
import { useEffect, useState, type FormEvent } from 'react';
import { usernameSchema, type FriendsResponse } from '@chicken-farm/shared';
import {
  FRIENDS_ACCEPT_LIMIT,
  FRIENDS_ADD_HELP,
  FRIENDS_ADD_TITLE,
  FRIENDS_ASK_ERRORS,
  FRIENDS_GUEST,
  FRIENDS_INCOMING_TITLE,
  FRIENDS_LIST_TITLE,
  FRIENDS_LOADING,
  FRIENDS_NO_FRIENDS,
  FRIENDS_OTHER_ERROR,
  FRIENDS_OUTGOING_TITLE,
  FRIENDS_TITLE,
  FRIENDS_UNREACHABLE,
  FRIENDS_USERNAME_RULE,
  FRIENDS_WAITING,
  friendsAccepted,
  friendsAsked,
  friendsRemoved,
  profileLine,
} from '../../content/friends-texts';
import type { Answer, Cloud } from '../../prototype/useCloud';
import './friends-window.css';
import { Window } from './Popups';

type Load =
  | { kind: 'loading' }
  | { kind: 'ready'; list: FriendsResponse }
  | { kind: 'failed'; message: string };

const failure = (answer: Exclude<Answer<unknown>, { kind: 'ready' }>): string =>
  answer.kind === 'unreachable' ? FRIENDS_UNREACHABLE : FRIENDS_OTHER_ERROR;

export function FriendsWindow({
  cloud,
  onClose,
  onFriends,
}: {
  cloud: Cloud;
  onClose: () => void;
  /** Gets the number of friends each time the list is loaded ("Good Neighbor", PBI-42) */
  onFriends?: (count: number) => void;
}) {
  const guest = cloud.user?.guest ?? false;
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [username, setUsername] = useState('');
  // What the last action said, shown under the form: good news or a problem
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { friends } = cloud;

  useEffect(() => {
    if (guest) return;
    let current = true;
    void friends.load().then((answer) => {
      if (!current) return;
      if (answer.kind === 'ready') onFriends?.(answer.value.friends.length);
      setLoad(
        answer.kind === 'ready'
          ? { kind: 'ready', list: answer.value }
          : { kind: 'failed', message: failure(answer) },
      );
    });
    return () => {
      current = false;
    };
  }, [friends, guest, attempt, onFriends]);

  /** Runs an action, says what came of it, and reads the list again */
  async function act<T>(
    run: () => Promise<Answer<T>>,
    said: (value: T) => string,
    refused?: (code: string) => string,
  ) {
    setBusy(true);
    setNotice(null);
    const answer = await run();
    setBusy(false);
    if (answer.kind === 'ready') {
      setNotice({ ok: true, text: said(answer.value) });
      setAttempt((n) => n + 1);
    } else {
      setNotice({
        ok: false,
        text: answer.kind === 'refused' && refused ? refused(answer.code) : failure(answer),
      });
    }
  }

  function ask(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const name = username.trim();
    if (!usernameSchema.safeParse(name).success) {
      setNotice({ ok: false, text: FRIENDS_USERNAME_RULE });
      return;
    }
    void act(
      () => friends.send(name),
      (request) => {
        setUsername('');
        return friendsAsked(request.username);
      },
      (code) => FRIENDS_ASK_ERRORS[code as keyof typeof FRIENDS_ASK_ERRORS] ?? FRIENDS_OTHER_ERROR,
    );
  }

  if (guest) {
    return (
      <Window id="friends" title={FRIENDS_TITLE} frame="gold" onClose={onClose}>
        <p data-testid="friends-guest">{FRIENDS_GUEST}</p>
        <div className="pwin__actions">
          <button type="button" className="pbtn" data-autofocus onClick={onClose}>
            OK
          </button>
        </div>
      </Window>
    );
  }

  return (
    <Window id="friends" title={FRIENDS_TITLE} frame="gold" onClose={onClose}>
      <form className="pfriends__add" onSubmit={ask} noValidate>
        <h3>{FRIENDS_ADD_TITLE}</h3>
        <p className="t-muted">{FRIENDS_ADD_HELP}</p>
        <label className="pfriends__field">
          Username
          <input
            type="text"
            autoComplete="off"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            data-autofocus
          />
        </label>
        <button type="submit" className="pbtn pbtn--gold" disabled={busy}>
          Send request
        </button>
      </form>
      {notice && (
        <p
          className={notice.ok ? 'pfriends__ok' : 'paccount__error'}
          role={notice.ok ? 'status' : 'alert'}
          data-testid="friends-notice"
        >
          {notice.text}
        </p>
      )}

      {load.kind === 'loading' && <p role="status">{FRIENDS_LOADING}</p>}
      {load.kind === 'failed' && (
        <div role="alert">
          <p className="paccount__error">{load.message}</p>
          <button
            type="button"
            className="pbtn"
            onClick={() => {
              setLoad({ kind: 'loading' });
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
      {load.kind === 'ready' && (
        <div
          className="pfriends__scroll"
          role="region"
          aria-label="Friends and requests"
          tabIndex={0}
        >
          {load.list.incoming.length > 0 && (
            <section aria-label={FRIENDS_INCOMING_TITLE}>
              <h3>{FRIENDS_INCOMING_TITLE}</h3>
              <ul className="pfriends__list">
                {load.list.incoming.map((request) => (
                  <li key={request.id}>
                    <span className="pfriends__name">{request.username}</span>
                    <span className="pfriends__buttons">
                      <button
                        type="button"
                        className="pbtn"
                        aria-label={`Accept ${request.username}`}
                        disabled={busy}
                        onClick={() =>
                          void act(
                            () => friends.accept(request.id),
                            (profile) => friendsAccepted(profile.username),
                            (code) =>
                              code === 'FRIEND_LIMIT' ? FRIENDS_ACCEPT_LIMIT : FRIENDS_OTHER_ERROR,
                          )
                        }
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="pbtn"
                        aria-label={`Decline ${request.username}`}
                        disabled={busy}
                        onClick={() =>
                          void act(
                            () => friends.decline(request.id),
                            () => `Declined ${request.username}.`,
                          )
                        }
                      >
                        Decline
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {load.list.outgoing.length > 0 && (
            <section aria-label={FRIENDS_OUTGOING_TITLE}>
              <h3>{FRIENDS_OUTGOING_TITLE}</h3>
              <ul className="pfriends__list">
                {load.list.outgoing.map((request) => (
                  <li key={request.id}>
                    <span className="pfriends__name">{request.username}</span>
                    <span className="t-muted">{FRIENDS_WAITING}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-label={FRIENDS_LIST_TITLE}>
            <h3>{FRIENDS_LIST_TITLE}</h3>
            {load.list.friends.length === 0 ? (
              <p data-testid="friends-empty">{FRIENDS_NO_FRIENDS}</p>
            ) : (
              <ul className="pfriends__list" data-testid="friends-list">
                {load.list.friends.map((friend) => (
                  <li key={friend.id}>
                    <span className="pfriends__name">{friend.username}</span>
                    <span className="t-muted">{profileLine(friend)}</span>
                    {removing === friend.id ? (
                      <span className="pfriends__buttons">
                        <button
                          type="button"
                          className="pbtn pbtn--danger"
                          disabled={busy}
                          onClick={() => {
                            setRemoving(null);
                            void act(
                              () => friends.remove(friend.id),
                              () => friendsRemoved(friend.username),
                            );
                          }}
                        >
                          {`Remove ${friend.username}`}
                        </button>
                        <button type="button" className="pbtn" onClick={() => setRemoving(null)}>
                          Keep
                        </button>
                      </span>
                    ) : (
                      <span className="pfriends__buttons">
                        <button
                          type="button"
                          className="pbtn"
                          aria-label={`Remove ${friend.username} from your friends`}
                          onClick={() => setRemoving(friend.id)}
                        >
                          Remove
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      <div className="pwin__actions">
        <button type="button" className="pbtn" onClick={onClose}>
          OK
        </button>
      </div>
    </Window>
  );
}
