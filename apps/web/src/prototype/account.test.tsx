import { newSave, type SaveGame } from '@chicken-farm/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudApi } from '../services/cloud-api';
import { loadLocalSave } from '../services/local-save';
import { conflict, fakeApi, ok, refused, session, unreachable } from '../test/cloud-fakes';
import { Prototype } from './Prototype';

// "Save your account" (PBI-34, ADR 0003, §6.1-2 and §6.1-3), through the whole prototype with a fake server.

const now = () => Date.now();
const random = () => 0.5;
const eggsSave = (eggs: number): SaveGame => ({ ...newSave(), eggs });
const button = (name: RegExp | string) => screen.getByRole('button', { name });
const permanent = { id: 'u1', username: 'Hen_1', guest: false };
const request = {
  method: 'password',
  email: 'hen@example.com',
  username: 'Hen_1',
  password: 'correct horse battery',
} as const;

const advance = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fillIn = (
  email: string = request.email,
  username: string = request.username,
  password: string = request.password,
) => {
  type('Email', email);
  type('Username', username);
  type('Password', password);
};
const submit = async () => {
  fireEvent.click(button('Save account'));
  await advance();
};

const renderGame = (api?: ReturnType<typeof fakeApi>) =>
  render(
    <Prototype
      storage={localStorage}
      search=""
      now={now}
      random={random}
      cloudApi={api as CloudApi | undefined}
    />,
  );

/** The game, online as a guest, with the form open */
async function openForm(over: Partial<CloudApi> = {}) {
  const api = fakeApi({ link: () => Promise.resolve(ok({ user: permanent })), ...over });
  renderGame(api);
  await advance();
  fireEvent.click(button('Save your account'));
  return api;
}

describe('saving a guest account', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe('who is offered it', () => {
    it('is a guest on the server, and only after the server has answered', async () => {
      renderGame(fakeApi());
      expect(screen.queryByRole('button', { name: 'Save your account' })).not.toBeInTheDocument();
      await advance();
      expect(button('Save your account')).toBeInTheDocument();
    });

    it('is nobody when the server cannot be reached, nor without a server', async () => {
      const { unmount } = renderGame(fakeApi({ openSession: () => Promise.resolve(unreachable) }));
      await advance();
      expect(screen.queryByRole('button', { name: 'Save your account' })).not.toBeInTheDocument();
      unmount();
      renderGame();
      expect(screen.queryByRole('button', { name: 'Save your account' })).not.toBeInTheDocument();
    });

    it('is not an account that is saved already', async () => {
      renderGame(fakeApi({ openSession: () => Promise.resolve(ok(session({ user: permanent }))) }));
      await advance();
      expect(screen.queryByRole('button', { name: 'Save your account' })).not.toBeInTheDocument();
      expect(screen.getByTestId('server-status')).not.toHaveTextContent('as a guest');
    });
  });

  describe('the form', () => {
    it('says what is wrong with each field and sends nothing', async () => {
      const api = await openForm();
      await submit();
      expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
      expect(
        screen.getByText('Use 3 to 16 English letters, digits or underscores.'),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Use at least 8 characters and at most 72 bytes/),
      ).toBeInTheDocument();
      expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
      expect(api.link).not.toHaveBeenCalled();
    });

    it('does not accept a username from the profanity list', async () => {
      const api = await openForm();
      fillIn(request.email, 'fuck_you');
      await submit();
      expect(screen.getByText('Choose another username.')).toBeInTheDocument();
      expect(api.link).not.toHaveBeenCalled();
    });

    it('says all that is wrong at once: a name from the profanity list next to a short password', async () => {
      const api = await openForm();
      fillIn(request.email, 'fuck_you', 'short');
      await submit();
      expect(screen.getByText('Choose another username.')).toBeInTheDocument();
      expect(
        screen.getByText(/Use at least 8 characters and at most 72 bytes/),
      ).toBeInTheDocument();
      expect(api.link).not.toHaveBeenCalled();
    });

    it('closes with Cancel and sends nothing', async () => {
      const api = await openForm();
      fireEvent.click(button('Cancel'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.link).not.toHaveBeenCalled();
    });
  });

  describe('saving', () => {
    it('saves the account, tells the player, and the guest offers disappear', async () => {
      const api = await openForm();
      fillIn();
      await submit();
      expect(api.link).toHaveBeenCalledTimes(1);
      expect(api.link.mock.calls[0]![0]).toEqual(request);
      expect(screen.getByTestId('account-saved')).toHaveTextContent(
        'Saved. Your game now belongs to Hen_1.',
      );
      fireEvent.click(button('OK'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save your account' })).not.toBeInTheDocument();
      expect(screen.getByTestId('server-status')).not.toHaveTextContent('as a guest');
    });

    it('sends the game as it is now before the account is saved', async () => {
      const api = fakeApi({ link: () => Promise.resolve(ok({ user: permanent })) });
      renderGame(api);
      await advance();
      fireEvent.click(button(/Tap the coop/));
      fireEvent.click(button('Save your account'));
      fillIn();
      await submit();
      expect(api.putSave).toHaveBeenCalledTimes(1);
      expect(api.putSave.mock.invocationCallOrder[0]).toBeLessThan(
        api.link.mock.invocationCallOrder[0]!,
      );
    });

    it.each([
      ['USERNAME_TAKEN', 409, 'That username is taken. Choose another one.'],
      ['INVALID_CREDENTIALS', 401, /not its password/],
      ['RATE_LIMITED', 429, 'Too many tries. Wait a while and try again.'],
      ['INVALID_REQUEST', 400, 'The account could not be saved. Try again.'],
    ])('keeps the form open and says what the server said: %s', async (code, status, text) => {
      await openForm({ link: () => Promise.resolve(refused(code, status)) });
      fillIn();
      await submit();
      expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent(text);
      // What was typed is still there, so a second try is one click
      expect(screen.getByLabelText('Username')).toHaveValue('Hen_1');
    });

    it('says so when the server cannot be reached, and a second try can work', async () => {
      const link = vi
        .fn<CloudApi['link']>()
        .mockResolvedValueOnce(unreachable)
        .mockResolvedValueOnce(ok({ user: permanent }));
      await openForm({ link });
      fillIn();
      await submit();
      expect(screen.getByRole('alert')).toHaveTextContent('The farm server cannot be reached');
      await submit();
      expect(screen.getByTestId('account-saved')).toBeInTheDocument();
    });
  });

  describe('when the email already has a game', () => {
    it('shows both levels, and says for each choice that the other game is deleted', async () => {
      await openForm({ link: () => Promise.resolve(conflict(4, 9)) });
      fillIn();
      await submit();
      const dialog = screen.getByRole('dialog', { name: 'You already have a game' });
      expect(dialog).toHaveTextContent('hen@example.com already has a game');
      expect(
        within(dialog).getByRole('button', { name: 'Use that game (Level 9)' }),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByRole('button', { name: 'Keep this game (Level 4)' }),
      ).toBeInTheDocument();
      expect(dialog).toHaveTextContent('The game of that account is deleted.');
      expect(dialog).toHaveTextContent('The game on this device is deleted.');
    });

    it('sends the same request again with keep "guest" to keep this game', async () => {
      const link = vi
        .fn<CloudApi['link']>()
        .mockResolvedValueOnce(conflict(4, 9))
        .mockResolvedValueOnce(ok({ user: permanent }));
      await openForm({ link });
      fillIn();
      await submit();
      fireEvent.click(button('Keep this game (Level 4)'));
      await advance();
      expect(link.mock.calls[1]![0]).toEqual({ ...request, keep: 'guest' });
      expect(screen.getByTestId('account-saved')).toBeInTheDocument();
    });

    it('joins the other game with keep "existing": the session is opened again and its save is played', async () => {
      const link = vi
        .fn<CloudApi['link']>()
        .mockResolvedValueOnce(conflict(4, 9))
        .mockResolvedValueOnce(ok({ user: permanent }));
      const openSession = vi
        .fn<CloudApi['openSession']>()
        .mockResolvedValueOnce(ok(session()))
        .mockResolvedValueOnce(
          ok(session({ user: permanent, sessionId: 's2', version: 12, save: eggsSave(777) })),
        );
      const api = await openForm({ link, openSession });
      fillIn();
      await submit();
      fireEvent.click(button('Use that game (Level 9)'));
      await advance();
      expect(link.mock.calls[1]![0]).toEqual({ ...request, keep: 'existing' });
      expect(api.openSession).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('account-saved')).toBeInTheDocument();
      fireEvent.click(button('OK'));
      expect(screen.getByTestId('eggs')).toHaveTextContent('777');
      // The copy in the browser is that account's game now
      expect(loadLocalSave(localStorage)?.cloud).toEqual({
        version: 12,
        dirty: false,
        userId: 'u1',
      });
    });

    it('says so when the choice fails, and leaves the choice open', async () => {
      const link = vi
        .fn<CloudApi['link']>()
        .mockResolvedValueOnce(conflict(4, 9))
        .mockResolvedValueOnce(unreachable);
      await openForm({ link });
      fillIn();
      await submit();
      fireEvent.click(button('Keep this game (Level 4)'));
      await advance();
      expect(screen.getByRole('alert')).toHaveTextContent('The farm server cannot be reached');
      expect(screen.getByRole('dialog', { name: 'You already have a game' })).toBeInTheDocument();
    });

    it('changes nothing when the player cancels the choice', async () => {
      const api = await openForm({ link: () => Promise.resolve(conflict(4, 9)) });
      fillIn();
      await submit();
      fireEvent.click(button('Cancel'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(api.link).toHaveBeenCalledTimes(1);
    });
  });
});
