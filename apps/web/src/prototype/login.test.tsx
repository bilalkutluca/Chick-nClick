// "Log in", "Forgot?" and "Log out" (PBI-43, GDD §1), through the whole prototype with a fake server.
import { newSave, type SaveGame } from '@chicken-farm/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudApi } from '../services/cloud-api';
import { retryDelayMs } from '../services/cloud-sync';
import { loadLocalSave } from '../services/local-save';
import { fakeApi, ok, refused, session, unreachable } from '../test/cloud-fakes';
import { Prototype } from './Prototype';

const advance = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const button = (name: RegExp | string) => screen.getByRole('button', { name });
const eggsSave = (eggs: number): SaveGame => ({ ...newSave(), eggs });
const guest = { id: 'g1', username: null, guest: true };
const saved = { id: 'u1', username: 'Hen_1', guest: false };

async function open(api: ReturnType<typeof fakeApi>) {
  render(
    <Prototype
      storage={localStorage}
      search=""
      now={() => Date.now()}
      random={() => 0.5}
      cloudApi={api as CloudApi}
    />,
  );
  await advance();
  return api;
}
async function openLogin(api: ReturnType<typeof fakeApi>) {
  await open(api);
  fireEvent.click(button('Log in'));
  return screen.getByRole('dialog', { name: 'Log in' });
}
const type = (dialog: HTMLElement, label: string, value: string) =>
  fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });

describe('log in (PBI-43)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('is offered while the server answers, and tells a guest what happens to its game', async () => {
    const api = fakeApi({ openSession: () => Promise.resolve(ok(session({ user: guest }))) });
    const dialog = await openLogin(api);
    expect(dialog).toHaveTextContent('To keep this guest game, save it as an account first.');
    cleanup();
    await open(fakeApi({ openSession: () => Promise.resolve(unreachable) }));
    expect(screen.queryByRole('button', { name: 'Log in' })).not.toBeInTheDocument();
  });

  it('asks for both fields before it sends anything', async () => {
    const api = fakeApi();
    const dialog = await openLogin(api);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log in' }));
    await advance();
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Enter your username or e-mail and your password.',
    );
    expect(api.login).not.toHaveBeenCalled();
  });

  it.each([
    ['INVALID_CREDENTIALS', 401, 'Wrong username, e-mail or password.'],
    ['RATE_LIMITED', 429, 'Too many tries.'],
    ['STALE_VERSION', 409, 'You could not be logged in. Try again.'],
  ] as const)('says why a login was refused with %s', async (code, status, text) => {
    const dialog = await openLogin(
      fakeApi({ login: () => Promise.resolve(refused(code, status)) }),
    );
    type(dialog, 'Username or e-mail', 'Hen_1');
    type(dialog, 'Password', 'wrong password');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log in' }));
    await advance();
    expect(within(dialog).getByRole('alert')).toHaveTextContent(text);
  });

  it("logs in, opens the account's game in place of the guest's, and closes", async () => {
    const openSession = vi
      .fn<CloudApi['openSession']>()
      .mockResolvedValueOnce(ok(session({ user: guest, save: eggsSave(5) })))
      .mockResolvedValue(ok(session({ user: saved, version: 9, save: eggsSave(900) })));
    const api = fakeApi({
      openSession,
      login: () => Promise.resolve(ok({ user: saved })),
    });
    const dialog = await openLogin(api);
    type(dialog, 'Username or e-mail', ' Hen_1 ');
    type(dialog, 'Password', 'correct horse battery');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log in' }));
    await advance();
    expect(api.login).toHaveBeenCalledWith({ login: 'Hen_1', password: 'correct horse battery' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('eggs')).toHaveTextContent('900');
    expect(button('Log out')).toBeInTheDocument();
  });

  it('says so when the server cannot be reached', async () => {
    const dialog = await openLogin(fakeApi());
    type(dialog, 'Username or e-mail', 'Hen_1');
    type(dialog, 'Password', 'correct horse battery');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log in' }));
    await advance();
    expect(within(dialog).getByRole('alert')).toHaveTextContent('cannot be reached');
  });

  it('sends the link to set a new password, with the same words whether the e-mail has an account or not', async () => {
    const api = fakeApi();
    const dialog = await openLogin(api);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Forgot?' }));
    const reset = screen.getByRole('dialog', { name: 'Forgot your password?' });
    type(reset, 'E-mail', 'not an email');
    fireEvent.click(within(reset).getByRole('button', { name: 'Send link' }));
    await advance();
    expect(within(reset).getByRole('alert')).toHaveTextContent('Enter a valid email address.');
    type(reset, 'E-mail', ' hen@example.com ');
    fireEvent.click(within(reset).getByRole('button', { name: 'Send link' }));
    await advance();
    expect(api.requestPasswordReset).toHaveBeenCalledWith('hen@example.com');
    expect(within(reset).getByRole('status')).toHaveTextContent('If an account has this e-mail');
    fireEvent.click(within(reset).getByRole('button', { name: 'Back to log in' }));
    expect(screen.getByRole('dialog', { name: 'Log in' })).toBeInTheDocument();
  });

  it('says so when the link could not be sent', async () => {
    const dialog = await openLogin(
      fakeApi({ requestPasswordReset: () => Promise.resolve(refused('RATE_LIMITED', 429)) }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Forgot?' }));
    const reset = screen.getByRole('dialog', { name: 'Forgot your password?' });
    type(reset, 'E-mail', 'hen@example.com');
    fireEvent.click(within(reset).getByRole('button', { name: 'Send link' }));
    await advance();
    expect(within(reset).getByRole('alert')).toHaveTextContent('could not be sent');
  });

  it('lets a guest save its own game as an account instead', async () => {
    const dialog = await openLogin(
      fakeApi({ openSession: () => Promise.resolve(ok(session({ user: guest }))) }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create account' }));
    expect(screen.getByRole('dialog', { name: 'Save your account' })).toBeInTheDocument();
  });
});

describe('log out (PBI-43)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('is not offered to a guest', async () => {
    await open(fakeApi({ openSession: () => Promise.resolve(ok(session({ user: guest }))) }));
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
  });

  it('logs out, forgets the copy in this browser and starts a new guest game', async () => {
    const openSession = vi
      .fn<CloudApi['openSession']>()
      .mockResolvedValueOnce(ok(session({ user: saved, save: eggsSave(900) })))
      .mockResolvedValueOnce(refused('UNAUTHENTICATED', 401))
      .mockResolvedValue(ok(session({ user: guest, version: 0, save: newSave() })));
    const api = await open(
      fakeApi({ openSession, createGuest: () => Promise.resolve(ok({ user: guest })) }),
    );
    expect(screen.getByTestId('eggs')).toHaveTextContent('900');
    fireEvent.click(button('Log out'));
    await advance();
    expect(api.logout).toHaveBeenCalled();
    expect(api.createGuest).toHaveBeenCalled();
    expect(screen.getByTestId('eggs')).toHaveTextContent(/^0/);
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
    expect(loadLocalSave(localStorage)?.save.eggs ?? 0).toBe(0);
  });

  it('says so when it could not log out, and keeps the game', async () => {
    await open(
      fakeApi({
        openSession: () => Promise.resolve(ok(session({ user: saved, save: eggsSave(900) }))),
        logout: () => Promise.resolve(unreachable),
      }),
    );
    fireEvent.click(button('Log out'));
    await advance();
    expect(screen.getByRole('alert')).toHaveTextContent('You could not be logged out.');
    expect(screen.getByTestId('eggs')).toHaveTextContent('900');
  });
});

describe('the menu of the prototype (PBI-43)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it.each([
    ['Leaderboard', 'Leaderboard'],
    ['Friends', 'Friends'],
    ['Achievements', 'Achievements'],
    ['Account', 'Account'],
    ['Settings', 'Settings'],
  ])('opens %s', async (item, title) => {
    await open(fakeApi({ openSession: () => Promise.resolve(ok(session({ user: saved }))) }));
    fireEvent.click(button('Menu'));
    const menu = screen.getByRole('dialog', { name: 'Menu' });
    fireEvent.click(
      within(within(menu).getByRole('navigation')).getByRole('button', { name: item }),
    );
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
  });

  it('opens the account windows from the settings, and stores a switch in the save', async () => {
    await open(fakeApi({ openSession: () => Promise.resolve(ok(session({ user: guest }))) }));
    const settings = () => {
      fireEvent.click(button('Menu'));
      fireEvent.click(
        within(
          within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('navigation'),
        ).getByRole('button', { name: 'Settings' }),
      );
      return screen.getByRole('dialog', { name: 'Settings' });
    };
    fireEvent.click(within(settings()).getByRole('switch', { name: 'Hints' }));
    expect(
      (within(settings()).getByRole('switch', { name: 'Hints' }) as HTMLInputElement).checked,
    ).toBe(false);
    for (const [name, title] of [
      ['Save account', 'Save your account'],
      ['Log in', 'Log in'],
      ['Delete account', 'Delete account'],
    ] as const) {
      cleanup();
      await open(fakeApi({ openSession: () => Promise.resolve(ok(session({ user: guest }))) }));
      fireEvent.click(within(settings()).getByRole('button', { name }));
      expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
    }
  });
});

describe('changing hands safely (review of #102)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });
  /** A promise the test resolves when it wants */
  function later<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
  }

  it('sends the game before it logs out, and does not log out when that save fails', async () => {
    const save = later<Awaited<ReturnType<CloudApi['putSave']>>>();
    const api = await open(
      fakeApi({
        openSession: () => Promise.resolve(ok(session({ user: saved, save: eggsSave(900) }))),
        putSave: () => save.promise,
      }),
    );
    fireEvent.click(button(/Tap the coop/));
    fireEvent.click(button('Log out'));
    await advance();
    expect(api.putSave).toHaveBeenCalledTimes(1);
    expect(api.logout).not.toHaveBeenCalled();
    save.resolve(unreachable);
    await advance();
    expect(api.logout).not.toHaveBeenCalled();
    // The game goes offline and keeps playing as the account; its account buttons wait for the server
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
    expect(Number(screen.getByTestId('eggs').textContent!.replace(/\D/g, ''))).toBeGreaterThan(900);
  });

  it('waits for an open that is running, then opens the account it logged in to', async () => {
    const second = later<Awaited<ReturnType<CloudApi['openSession']>>>();
    const openSession = vi
      .fn<CloudApi['openSession']>()
      .mockResolvedValueOnce(ok(session({ user: guest, save: eggsSave(5) })))
      .mockImplementationOnce(() => second.promise)
      .mockResolvedValue(ok(session({ user: saved, version: 9, save: eggsSave(900) })));
    const api = await open(
      fakeApi({
        openSession,
        // The cloud moved on: the game opens again, and that open is slow
        putSave: () => Promise.resolve(refused('STALE_VERSION')),
        login: () => Promise.resolve(ok({ user: saved })),
      }),
    );
    fireEvent.click(button(/Tap the coop/));
    await advance(15_000);
    expect(openSession).toHaveBeenCalledTimes(2);
    fireEvent.click(button('Log in'));
    const dialog = screen.getByRole('dialog', { name: 'Log in' });
    type(dialog, 'Username or e-mail', 'Hen_1');
    type(dialog, 'Password', 'correct horse battery');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log in' }));
    await advance();
    expect(api.login).toHaveBeenCalled();
    second.resolve(ok(session({ user: guest, save: eggsSave(5) })));
    await advance();
    expect(openSession).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId('eggs')).toHaveTextContent('900');
    expect(button('Log out')).toBeInTheDocument();
  });

  it('never sends the old game to the new guest, even when the server is away right after the logout', async () => {
    const openSession = vi
      .fn<CloudApi['openSession']>()
      .mockResolvedValueOnce(ok(session({ user: saved, save: eggsSave(900) })))
      .mockResolvedValueOnce(unreachable)
      .mockResolvedValueOnce(refused('UNAUTHENTICATED', 401))
      .mockResolvedValue(ok(session({ user: guest, version: 0, save: newSave() })));
    const api = await open(
      fakeApi({ openSession, createGuest: () => Promise.resolve(ok({ user: guest })) }),
    );
    fireEvent.click(button('Log out'));
    await advance();
    expect(api.logout).toHaveBeenCalled();
    // What was sent before the logout went to the account itself (its last game)
    const beforeLogout = api.putSave.mock.calls.length;
    // A fresh game on screen, nothing of the account left in the browser
    expect(screen.getByTestId('eggs')).toHaveTextContent(/^0/);
    expect(loadLocalSave(localStorage)?.save.eggs ?? 0).toBe(0);
    await advance(retryDelayMs(1));
    expect(api.createGuest).toHaveBeenCalled();
    for (const [request] of api.putSave.mock.calls.slice(beforeLogout))
      expect(request.save.eggs).toBe(0);
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
  });
});
