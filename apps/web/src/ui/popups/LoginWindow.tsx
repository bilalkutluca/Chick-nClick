// "Log in" (PBI-43, GDD §1): a player who played on another device logs in with a username or e-mail and the password,
// and the game opens that account's save. "Forgot?" sends the link to set a new password (PBI-27). Google sign-in is
// not offered yet: the client has no Google button and staging has no client ID (#432).
import { useState, type FormEvent } from 'react';
import {
  loginRequestSchema,
  passwordResetRequestSchema,
  type ApiErrorCode,
} from '@chicken-farm/shared';
import {
  ACCOUNT_UNREACHABLE,
  LOGIN_BUTTON,
  LOGIN_CREATE,
  LOGIN_EMPTY,
  LOGIN_FORGOT,
  LOGIN_GUEST_NOTE,
  LOGIN_NAME_LABEL,
  LOGIN_OTHER_ERROR,
  LOGIN_PASSWORD_LABEL,
  LOGIN_SERVER_ERRORS,
  LOGIN_TITLE,
  RESET_BACK,
  RESET_BUTTON,
  RESET_EMAIL_LABEL,
  RESET_INTRO,
  RESET_INVALID,
  RESET_OTHER_ERROR,
  RESET_SENT,
  RESET_TITLE,
} from '../../content/account-texts';
import type { AccountOutcome, Cloud } from '../../prototype/useCloud';
import './account-window.css';
import { Window } from './Popups';

const problemOf = (outcome: AccountOutcome, refused: (code: ApiErrorCode) => string) =>
  outcome.kind === 'unreachable'
    ? ACCOUNT_UNREACHABLE
    : outcome.kind === 'refused'
      ? refused(outcome.code)
      : null;

export function LoginWindow({
  cloud,
  onClose,
  onCreateAccount,
}: {
  cloud: Cloud;
  onClose: () => void;
  /** "Create account": a guest saves its own game as an account instead */
  onCreateAccount?: () => void;
}) {
  const [forgot, setForgot] = useState(false);
  return forgot ? (
    <ResetForm cloud={cloud} onBack={() => setForgot(false)} onClose={onClose} />
  ) : (
    <LoginForm
      cloud={cloud}
      onClose={onClose}
      onForgot={() => setForgot(true)}
      onCreateAccount={onCreateAccount}
    />
  );
}

function LoginForm({
  cloud,
  onClose,
  onForgot,
  onCreateAccount,
}: {
  cloud: Cloud;
  onClose: () => void;
  onForgot: () => void;
  onCreateAccount?: () => void;
}) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const guest = cloud.user?.guest ?? true;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const request = { login: login.trim(), password };
    if (!loginRequestSchema.safeParse(request).success) {
      setProblem(LOGIN_EMPTY);
      return;
    }
    setBusy(true);
    setProblem(null);
    const outcome = await cloud.login(request);
    setBusy(false);
    if (outcome.kind === 'done') {
      onClose();
      return;
    }
    setProblem(problemOf(outcome, (code) => LOGIN_SERVER_ERRORS[code] ?? LOGIN_OTHER_ERROR));
  }

  return (
    <Window id="login" title={LOGIN_TITLE} frame="primary" onClose={onClose}>
      <form className="paccount" onSubmit={(e) => void submit(e)} noValidate>
        {guest && <p className="t-muted">{LOGIN_GUEST_NOTE}</p>}
        <div className="paccount__field">
          <label htmlFor="login-name">{LOGIN_NAME_LABEL}</label>
          <input
            id="login-name"
            autoComplete="username"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            data-autofocus
          />
        </div>
        <div className="paccount__field">
          <label htmlFor="login-password">{LOGIN_PASSWORD_LABEL}</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? 'login-problem' : undefined}
          />
        </div>
        <div className="plogin__row">
          <span className="paccount__error" id="login-problem" role="alert">
            {problem}
          </span>
          <button type="button" className="t-link plogin__link" onClick={onForgot}>
            {LOGIN_FORGOT}
          </button>
        </div>
        <div className="pwin__actions">
          <button type="submit" className="pbtn pbtn--primary pbtn--wide" disabled={busy}>
            {LOGIN_BUTTON}
          </button>
        </div>
        {guest && onCreateAccount && (
          <p className="plogin__create">
            <button type="button" className="t-link plogin__link" onClick={onCreateAccount}>
              {LOGIN_CREATE}
            </button>
          </p>
        )}
      </form>
    </Window>
  );
}

function ResetForm({
  cloud,
  onBack,
  onClose,
}: {
  cloud: Cloud;
  onBack: () => void;
  onClose: () => void;
}) {
  const [email, setEmail] = useState('');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!passwordResetRequestSchema.safeParse({ email: email.trim() }).success) {
      setNote({ ok: false, text: RESET_INVALID });
      return;
    }
    setBusy(true);
    const outcome = await cloud.requestPasswordReset(email.trim());
    setBusy(false);
    const problem = problemOf(outcome, () => RESET_OTHER_ERROR);
    setNote(problem ? { ok: false, text: problem } : { ok: true, text: RESET_SENT });
  }

  return (
    <Window id="login" title={RESET_TITLE} frame="primary" onClose={onClose}>
      <form className="paccount" onSubmit={(e) => void submit(e)} noValidate>
        <p className="t-muted">{RESET_INTRO}</p>
        <div className="paccount__field">
          <label htmlFor="reset-email">{RESET_EMAIL_LABEL}</label>
          <input
            id="reset-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            data-autofocus
          />
        </div>
        <p
          className={note?.ok ? 't-green' : 'paccount__error'}
          role={note?.ok ? 'status' : 'alert'}
        >
          {note?.text}
        </p>
        <div className="pwin__actions">
          <button type="button" className="pbtn" onClick={onBack}>
            {RESET_BACK}
          </button>
          <button type="submit" className="pbtn pbtn--primary" disabled={busy}>
            {RESET_BUTTON}
          </button>
        </div>
      </form>
    </Window>
  );
}
