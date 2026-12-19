import { useState, type FormEvent } from 'react';
import { passwordResetConfirmSchema, PASSWORD_RULES } from '@chicken-farm/shared';
export function PasswordReset({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!passwordResetConfirmSchema.safeParse({ token, password }).success) {
      setMessage(
        'Use at least ' +
          PASSWORD_RULES.minLength +
          ' characters and at most ' +
          PASSWORD_RULES.maxBytes +
          ' UTF-8 bytes.',
      );
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/auth/password-reset/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      if (response.ok) {
        setDone(true);
        setPassword('');
        setMessage('Password changed. Sign in again with your new password.');
      } else
        setMessage(
          response.status === 401
            ? 'This link has expired or was already used. Request a new one.'
            : 'Unable to reset your password. Try again later.',
        );
    } catch {
      setMessage('Unable to connect. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main style={{ maxWidth: 420, margin: '10vh auto', padding: 24 }}>
      <h1>Reset password</h1>
      {!done && (
        <form onSubmit={(event) => void submit(event)}>
          <label htmlFor="new-password">New password</label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <button disabled={busy} type="submit">
            {busy ? 'Saving…' : 'Set new password'}
          </button>
        </form>
      )}
      <p role="status">{message}</p>
      <a href="/">Return to Chicken Farm</a>
    </main>
  );
}
