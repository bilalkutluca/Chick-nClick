// "Save your account" (PBI-34, ADR 0003, GDD §6.1-2 and §6.1-3): a guest gives an email, a username and a password and
// becomes a permanent account with the same game. If that email already has a game, both levels are shown and the
// player chooses which game is kept; the server deletes the other one, and the buttons say so.
import { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { isUsernameAllowed, linkRequestSchema, type LinkRequest } from '@chicken-farm/shared';
import {
  ACCOUNT_FIELD_ERRORS,
  ACCOUNT_INTRO,
  ACCOUNT_OTHER_ERROR,
  ACCOUNT_SERVER_ERRORS,
  ACCOUNT_TITLE,
  ACCOUNT_UNREACHABLE,
  accountSaved,
  keepOtherGame,
  keepOtherGameNote,
  keepThisGame,
  keepThisGameNote,
  linkConflictText,
} from '../../content/account-texts';
import type { Cloud, SaveAccountOutcome } from '../../prototype/useCloud';
import './account-window.css';
import { LegalLinks } from './LegalLinks';
import { Window } from './Popups';

type Field = 'email' | 'username' | 'password';
type Step =
  | { kind: 'form' }
  | { kind: 'conflict'; request: LinkRequest; guestLevel: number; existingLevel: number }
  | { kind: 'done'; username: string };

const isField = (value: unknown): value is Field =>
  value === 'email' || value === 'username' || value === 'password';

/** What is wrong with the form, by field, before anything is sent */
function fieldErrors(email: string, username: string, password: string) {
  const errors: Partial<Record<Field, string>> = {};
  const parsed = linkRequestSchema.safeParse({ method: 'password', email, username, password });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (isField(field)) errors[field] ??= ACCOUNT_FIELD_ERRORS[field];
    }
  }
  // All that is wrong is said at once: a name from the profanity list is also reported next to a short password
  if (!errors.username && !isUsernameAllowed(username)) {
    errors.username = ACCOUNT_FIELD_ERRORS.usernameNotAllowed;
  }
  // Nothing is sent while any field is wrong
  const clean = parsed.success && Object.keys(errors).length === 0;
  return { errors, request: clean ? parsed.data : null };
}

const serverError = (outcome: SaveAccountOutcome): string => {
  if (outcome.kind === 'unreachable') return ACCOUNT_UNREACHABLE;
  if (outcome.kind === 'refused') return ACCOUNT_SERVER_ERRORS[outcome.code] ?? ACCOUNT_OTHER_ERROR;
  return ACCOUNT_OTHER_ERROR;
};

export function AccountWindow({ cloud, onClose }: { cloud: Cloud; onClose: () => void }) {
  const [step, setStep] = useState<Step>({ kind: 'form' });
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  // What the server said, shown above the buttons
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Sends the request and moves on by what comes back */
  async function send(request: LinkRequest) {
    setBusy(true);
    setProblem(null);
    const outcome = await cloud.saveAccount(request);
    setBusy(false);
    if (outcome.kind === 'saved') {
      // The password is not kept anywhere once it has been sent
      setPassword('');
      setStep({ kind: 'done', username: request.username });
    } else if (outcome.kind === 'conflict') {
      setStep({
        kind: 'conflict',
        request,
        guestLevel: outcome.guestLevel,
        existingLevel: outcome.existingLevel,
      });
    } else {
      setProblem(serverError(outcome));
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const checked = fieldErrors(email.trim(), username.trim(), password);
    setErrors(checked.errors);
    if (checked.request) void send(checked.request);
  }

  if (step.kind === 'done') {
    return (
      <Window id="account" title={ACCOUNT_TITLE} frame="gold" onClose={onClose}>
        <p className="popup__big" data-testid="account-saved">
          {accountSaved(step.username)}
        </p>
        <div className="pwin__actions">
          <button type="button" className="pbtn pbtn--gold" data-autofocus onClick={onClose}>
            OK
          </button>
        </div>
      </Window>
    );
  }

  if (step.kind === 'conflict') {
    const { request, guestLevel, existingLevel } = step;
    const email = request.method === 'password' ? request.email : '';
    return (
      <Window id="link-conflict" title="You already have a game" frame="danger" onClose={onClose}>
        <p>{linkConflictText(email)}</p>
        <div className="paccount__choice">
          <button
            type="button"
            className="pbtn"
            data-autofocus
            disabled={busy}
            onClick={() => void send({ ...request, keep: 'existing' })}
          >
            {keepOtherGame(existingLevel)}
          </button>
          <p className="t-muted">{keepOtherGameNote}</p>
          <button
            type="button"
            className="pbtn pbtn--danger"
            disabled={busy}
            onClick={() => void send({ ...request, keep: 'guest' })}
          >
            {keepThisGame(guestLevel)}
          </button>
          <p className="t-muted">{keepThisGameNote}</p>
        </div>
        {problem && (
          <p className="paccount__error" role="alert">
            {problem}
          </p>
        )}
        <div className="pwin__actions">
          <button type="button" className="pbtn" disabled={busy} onClick={onClose}>
            Cancel
          </button>
        </div>
      </Window>
    );
  }

  const field = (
    name: Field,
    label: string,
    props: InputHTMLAttributes<HTMLInputElement> & { 'data-autofocus'?: boolean },
  ) => {
    const value = { email, username, password }[name];
    const set = { email: setEmail, username: setUsername, password: setPassword }[name];
    return (
      <div className="paccount__field">
        <label htmlFor={`account-${name}`}>{label}</label>
        <input
          {...props}
          id={`account-${name}`}
          value={value}
          onChange={(event) => set(event.target.value)}
          aria-invalid={errors[name] ? true : undefined}
          aria-describedby={errors[name] ? `account-${name}-error` : undefined}
        />
        {errors[name] && (
          <span className="paccount__error" id={`account-${name}-error`} role="alert">
            {errors[name]}
          </span>
        )}
      </div>
    );
  };

  return (
    <Window id="account" title={ACCOUNT_TITLE} frame="neutral" onClose={onClose}>
      <form className="paccount" onSubmit={submit} noValidate>
        <p>{ACCOUNT_INTRO}</p>
        <LegalLinks />
        {field('email', 'Email', {
          type: 'email',
          autoComplete: 'email',
          'data-autofocus': true,
        })}
        {field('username', 'Username', { type: 'text', autoComplete: 'username' })}
        {field('password', 'Password', { type: 'password', autoComplete: 'new-password' })}
        {problem && (
          <p className="paccount__error" role="alert">
            {problem}
          </p>
        )}
        <div className="pwin__actions">
          <button type="button" className="pbtn" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="pbtn pbtn--gold" disabled={busy}>
            {busy ? 'Saving…' : 'Save account'}
          </button>
        </div>
      </form>
    </Window>
  );
}
