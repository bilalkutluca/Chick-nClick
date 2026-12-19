import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudApi } from '../services/cloud-api';
import { LOCAL_SAVE_KEY } from '../services/local-save';
import { fakeApi, ok, refused, session, unreachable } from '../test/cloud-fakes';
import { Prototype } from './Prototype';
import { AUTOSAVE_MS } from './useGame';

// "Delete account" (PBI-33, GDD §6.5), through the whole prototype with a fake server.

const now = () => Date.now();
const random = () => 0.5;
const button = (name: RegExp | string) => screen.getByRole('button', { name });
const advance = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

async function open(over: Partial<CloudApi> = {}) {
  const api = fakeApi(over);
  const reload = vi.fn();
  render(
    <Prototype
      storage={localStorage}
      search=""
      now={now}
      random={random}
      cloudApi={api as CloudApi}
      reload={reload}
    />,
  );
  await advance();
  return { api, reload };
}

describe('deleting the account', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('is offered while the server answers, to a guest and to a saved account, and not otherwise', async () => {
    await open();
    expect(button('Delete account')).toBeInTheDocument();
    cleanup();

    await open({
      openSession: () =>
        Promise.resolve(ok(session({ user: { id: 'u1', username: 'Hen_1', guest: false } }))),
    });
    expect(button('Delete account')).toBeInTheDocument();
    cleanup();

    await open({ openSession: () => Promise.resolve(unreachable) });
    expect(screen.queryByRole('button', { name: 'Delete account' })).not.toBeInTheDocument();
  });

  it('says what goes, with the safe button focused, and sends nothing until it is confirmed', async () => {
    const { api } = await open();
    fireEvent.click(button('Delete account'));
    const dialog = screen.getByRole('dialog', { name: 'Delete account' });
    expect(dialog).toHaveTextContent('It cannot be undone');
    expect(dialog).toHaveTextContent('Your account and your game');
    expect(dialog).toHaveTextContent('every device you are signed in on is signed out');
    expect(dialog).toHaveTextContent('your friendships');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.deleteAccount).not.toHaveBeenCalled();
  });

  it('links to the privacy policy and the KVKK notice', async () => {
    await open();
    fireEvent.click(button('Delete account'));
    const links = within(screen.getByRole('dialog')).getByTestId('legal-links');
    expect(within(links).getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
      'href',
      '?page=privacy',
    );
    expect(within(links).getByRole('link', { name: /KVKK notice/ })).toHaveAttribute(
      'href',
      '?page=kvkk',
    );
  });

  it('deletes after the confirmation, says so, and starts a new game', async () => {
    const { api, reload } = await open();
    fireEvent.click(button('Delete account'));
    fireEvent.click(button('Delete my account'));
    await advance();
    expect(api.deleteAccount).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog', { name: 'Account deleted' })).toBeInTheDocument();
    expect(screen.getByTestId('account-deleted')).toHaveTextContent(
      'Your account and your game were deleted',
    );
    // It cannot be closed away: the only way on is a new game
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(button('Start a new game'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('removes the copy in this browser and never writes it, or sends a save, again', async () => {
    const { api } = await open();
    fireEvent.click(screen.getByRole('button', { name: /Tap the coop/ }));
    await advance(AUTOSAVE_MS);
    expect(localStorage.getItem(LOCAL_SAVE_KEY)).not.toBeNull();
    const saves = api.putSave.mock.calls.length;

    fireEvent.click(button('Delete account'));
    fireEvent.click(button('Delete my account'));
    await advance();
    expect(localStorage.getItem(LOCAL_SAVE_KEY)).toBeNull();

    // The game goes on running under the window: the timer, the tab hiding and the page closing find nothing to do
    fireEvent.click(screen.getByRole('button', { name: /Tap the coop/ }));
    await advance(AUTOSAVE_MS * 3);
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(localStorage.getItem(LOCAL_SAVE_KEY)).toBeNull();
    expect(api.putSave).toHaveBeenCalledTimes(saves);
    // ...and it does not try to open a session for an account that is gone
    expect(api.openSession).toHaveBeenCalledTimes(1);
  });

  it('counts an account that is gone already as deleted', async () => {
    await open({ deleteAccount: () => Promise.resolve(refused('UNAUTHENTICATED', 401)) });
    fireEvent.click(button('Delete account'));
    fireEvent.click(button('Delete my account'));
    await advance();
    expect(screen.getByTestId('account-deleted')).toBeInTheDocument();
  });

  it('says so when the server cannot be reached, deletes nothing here, and can be tried again', async () => {
    const deleteAccount = vi
      .fn<CloudApi['deleteAccount']>()
      .mockResolvedValueOnce(unreachable)
      .mockResolvedValueOnce(ok(undefined));
    await open({ deleteAccount });
    fireEvent.click(screen.getByRole('button', { name: /Tap the coop/ }));
    await advance(AUTOSAVE_MS);
    fireEvent.click(button('Delete account'));
    fireEvent.click(button('Delete my account'));
    await advance();
    expect(screen.getByRole('alert')).toHaveTextContent('nothing was deleted');
    expect(localStorage.getItem(LOCAL_SAVE_KEY)).not.toBeNull();
    expect(screen.queryByTestId('account-deleted')).not.toBeInTheDocument();

    fireEvent.click(button('Delete my account'));
    await advance();
    expect(screen.getByTestId('account-deleted')).toBeInTheDocument();
  });

  it('keeps the account when the server refuses, and says so', async () => {
    await open({ deleteAccount: () => Promise.resolve(refused('RATE_LIMITED', 429)) });
    fireEvent.click(button('Delete account'));
    fireEvent.click(button('Delete my account'));
    await advance();
    expect(screen.getByRole('alert')).toHaveTextContent('could not be deleted');
    expect(screen.queryByTestId('account-deleted')).not.toBeInTheDocument();
  });
});
