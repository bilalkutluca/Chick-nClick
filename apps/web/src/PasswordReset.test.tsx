import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PasswordReset } from './PasswordReset';
afterEach(() => vi.unstubAllGlobals());
it('submits the password and clears it on success', async () => {
  const send = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', send);
  render(<PasswordReset token="secret" />);
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new password' } });
  fireEvent.click(screen.getByRole('button'));
  await screen.findByText('Password changed. Sign in again with your new password.');
  expect(screen.queryByLabelText('New password')).toBeNull();
  expect(send.mock.calls[0]![1].body).toBe(
    JSON.stringify({ token: 'secret', password: 'new password' }),
  );
});
it('shows invalid-link and network errors', async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 401 })
    .mockRejectedValueOnce(new Error());
  vi.stubGlobal('fetch', send);
  render(<PasswordReset token="secret" />);
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new password' } });
  fireEvent.click(screen.getByRole('button'));
  await screen.findByText('This link has expired or was already used. Request a new one.');
  fireEvent.click(screen.getByRole('button'));
  await screen.findByText('Unable to connect. Try again.');
});
