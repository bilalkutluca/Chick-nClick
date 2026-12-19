import type { FriendsResponse, PlayerProfile } from '@chicken-farm/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudApi } from '../services/cloud-api';
import { fakeApi, ok, refused, session, unreachable } from '../test/cloud-fakes';
import { FriendsWindow } from '../ui/popups/FriendsWindow';
import { Prototype } from './Prototype';
import type { Cloud } from './useCloud';

// The friends (PBI-32, GDD §6.4), through the whole prototype with a fake server.

const now = () => Date.now();
const random = () => 0.5;
const button = (name: RegExp | string) => screen.getByRole('button', { name });
const advance = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const profile = (username: string, over: Partial<PlayerProfile> = {}): PlayerProfile => ({
  id: `id-${username}`,
  username,
  level: 5,
  prestigeCount: 2,
  maxChickenLevel: 6,
  achievements: 3,
  ...over,
});
const list = (over: Partial<FriendsResponse> = {}): FriendsResponse => ({
  friends: [],
  incoming: [],
  outgoing: [],
  ...over,
});

const saved = { id: 'u1', username: 'Hen_1', guest: false };

async function open(
  over: Partial<CloudApi> = {},
  user: { id: string; username: string | null; guest: boolean } = saved,
) {
  const api = fakeApi({ openSession: () => Promise.resolve(ok(session({ user }))), ...over });
  render(
    <Prototype
      storage={localStorage}
      search=""
      now={now}
      random={random}
      cloudApi={api as CloudApi}
    />,
  );
  await advance();
  return api;
}
async function openWindow(over: Partial<CloudApi> = {}) {
  const api = await open(over);
  fireEvent.click(button('Friends'));
  await advance();
  return api;
}

describe('the friends', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('are offered to a saved account while the server answers, and to nobody else', async () => {
    await open();
    expect(button('Friends')).toBeInTheDocument();
    cleanup();
    await open({}, { id: 'u1', username: null, guest: true });
    expect(screen.queryByRole('button', { name: 'Friends' })).not.toBeInTheDocument();
    cleanup();
    await open({ openSession: () => Promise.resolve(unreachable) });
    expect(screen.queryByRole('button', { name: 'Friends' })).not.toBeInTheDocument();
  });

  it('are listed with what a friend may see, and nothing else', async () => {
    const api = await openWindow({
      friends: () =>
        Promise.resolve(
          ok(
            list({
              friends: [
                profile('Rooster', { level: 9, prestigeCount: 1, achievements: 1 }),
                profile('Chick', {
                  level: 2,
                  prestigeCount: 0,
                  maxChickenLevel: 3,
                  achievements: 0,
                }),
              ],
            }),
          ),
        ),
    });
    expect(api.friends).toHaveBeenCalledTimes(1);
    const dialog = screen.getByRole('dialog', { name: 'Friends' });
    const rows = within(within(dialog).getByTestId('friends-list')).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Rooster'),
      expect.stringContaining('Chick'),
    ]);
    expect(rows[0]).toHaveTextContent(
      'Level 9 · 1 prestige · best chicken Level 6 · 1 achievement',
    );
    expect(rows[1]).toHaveTextContent(
      'Level 2 · 0 prestiges · best chicken Level 3 · 0 achievements',
    );
    // A friend's email, eggs and save are not shown (§6.4)
    expect(dialog).not.toHaveTextContent(/@|eggs|XP/);
  });

  it('say so when there are none yet, and send no request for a name that cannot be one', async () => {
    const api = await openWindow();
    expect(screen.getByTestId('friends-empty')).toHaveTextContent('No friends yet.');
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'a b' } });
    fireEvent.click(button('Send request'));
    await advance();
    expect(screen.getByTestId('friends-notice')).toHaveTextContent('Use 3 to 16 English letters');
    expect(api.sendFriendRequest).not.toHaveBeenCalled();
  });

  it('are asked by username: the name is trimmed, the answer is shown, the field is cleared and the list is read again', async () => {
    const friends = vi
      .fn<CloudApi['friends']>()
      .mockResolvedValueOnce(ok(list()))
      .mockResolvedValueOnce(ok(list({ outgoing: [{ id: 'r1', username: 'Hen_2' }] })));
    const api = await openWindow({ friends });
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: '  Hen_2 ' } });
    fireEvent.click(button('Send request'));
    await advance();
    expect(api.sendFriendRequest).toHaveBeenCalledExactlyOnceWith('Hen_2');
    expect(screen.getByTestId('friends-notice')).toHaveTextContent(
      'Asked Hen_2. They can accept now.',
    );
    expect(screen.getByLabelText('Username')).toHaveValue('');
    expect(friends).toHaveBeenCalledTimes(2);
    const outgoing = screen.getByRole('region', { name: 'You asked' });
    expect(outgoing).toHaveTextContent('Hen_2');
    expect(outgoing).toHaveTextContent('Waiting for an answer');
  });

  it.each([
    ['NOT_FOUND', 404, 'No player has that username'],
    ['INVALID_REQUEST', 400, 'You cannot ask this player'],
    ['FRIEND_LIMIT', 409, '100 friends'],
    ['RATE_LIMITED', 429, 'Too many tries'],
  ])(
    'tell a refused request (%s) in words, and keep the name typed',
    async (code, status, said) => {
      await openWindow({ sendFriendRequest: () => Promise.resolve(refused(code, status)) });
      fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'Hen_2' } });
      fireEvent.click(button('Send request'));
      await advance();
      expect(screen.getByRole('alert')).toHaveTextContent(said);
      expect(screen.getByLabelText('Username')).toHaveValue('Hen_2');
    },
  );

  it('say so when a request cannot be sent because the server does not answer', async () => {
    await openWindow({ sendFriendRequest: () => Promise.resolve(unreachable) });
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'Hen_2' } });
    fireEvent.click(button('Send request'));
    await advance();
    expect(screen.getByRole('alert')).toHaveTextContent('The farm server cannot be reached');
  });

  it('are made by accepting a request: the answer says who, and the list is read again', async () => {
    const friends = vi
      .fn<CloudApi['friends']>()
      .mockResolvedValueOnce(ok(list({ incoming: [{ id: 'r1', username: 'Hen_2' }] })))
      .mockResolvedValueOnce(ok(list({ friends: [profile('Hen_2')] })));
    const acceptFriendRequest = vi
      .fn<CloudApi['acceptFriendRequest']>()
      .mockResolvedValue(ok(profile('Hen_2')));
    await openWindow({ friends, acceptFriendRequest });
    const incoming = screen.getByRole('region', { name: 'Asked you' });
    expect(incoming).toHaveTextContent('Hen_2');
    fireEvent.click(button('Accept Hen_2'));
    await advance();
    expect(acceptFriendRequest).toHaveBeenCalledExactlyOnceWith('r1');
    expect(screen.getByTestId('friends-notice')).toHaveTextContent(
      'You and Hen_2 are friends now.',
    );
    expect(screen.queryByRole('region', { name: 'Asked you' })).not.toBeInTheDocument();
    expect(within(screen.getByTestId('friends-list')).getByText('Hen_2')).toBeInTheDocument();
  });

  it('cannot be made past 100: the refusal of the server is told', async () => {
    await openWindow({
      friends: () => Promise.resolve(ok(list({ incoming: [{ id: 'r1', username: 'Hen_2' }] }))),
      acceptFriendRequest: () => Promise.resolve(refused('FRIEND_LIMIT', 409)),
    });
    fireEvent.click(button('Accept Hen_2'));
    await advance();
    expect(screen.getByRole('alert')).toHaveTextContent('have 100 friends');
    // The request stays to answer later
    expect(screen.getByRole('region', { name: 'Asked you' })).toHaveTextContent('Hen_2');
  });

  it('decline a request without making a friend', async () => {
    const friends = vi
      .fn<CloudApi['friends']>()
      .mockResolvedValueOnce(ok(list({ incoming: [{ id: 'r1', username: 'Hen_2' }] })))
      .mockResolvedValueOnce(ok(list()));
    const api = await openWindow({ friends });
    fireEvent.click(button('Decline Hen_2'));
    await advance();
    expect(api.declineFriendRequest).toHaveBeenCalledExactlyOnceWith('r1');
    expect(api.acceptFriendRequest).not.toHaveBeenCalled();
    expect(screen.getByTestId('friends-notice')).toHaveTextContent('Declined Hen_2.');
    expect(screen.queryByRole('region', { name: 'Asked you' })).not.toBeInTheDocument();
  });

  it('are removed only after a second press, and Keep leaves everything as it was', async () => {
    const friends = vi
      .fn<CloudApi['friends']>()
      .mockResolvedValueOnce(ok(list({ friends: [profile('Hen_2')] })))
      .mockResolvedValueOnce(ok(list()));
    const api = await openWindow({ friends });
    fireEvent.click(button('Remove Hen_2 from your friends'));
    expect(api.removeFriend).not.toHaveBeenCalled();
    fireEvent.click(button('Keep'));
    expect(button('Remove Hen_2 from your friends')).toBeInTheDocument();
    expect(api.removeFriend).not.toHaveBeenCalled();

    fireEvent.click(button('Remove Hen_2 from your friends'));
    fireEvent.click(button('Remove Hen_2'));
    await advance();
    expect(api.removeFriend).toHaveBeenCalledExactlyOnceWith('id-Hen_2');
    expect(screen.getByTestId('friends-notice')).toHaveTextContent(
      'Hen_2 is not your friend any more.',
    );
    expect(screen.getByTestId('friends-empty')).toBeInTheDocument();
  });

  it('say so when the list cannot be loaded, and Try again asks again', async () => {
    const friends = vi
      .fn<CloudApi['friends']>()
      .mockResolvedValueOnce(unreachable)
      .mockResolvedValueOnce(ok(list({ friends: [profile('Hen_2')] })));
    await openWindow({ friends });
    expect(screen.getByRole('alert')).toHaveTextContent('The farm server cannot be reached');
    fireEvent.click(button('Try again'));
    await advance();
    expect(friends).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('friends-list')).toHaveTextContent('Hen_2');
  });

  it('say so when the server refuses the list, and OK closes the window', async () => {
    await openWindow({ friends: () => Promise.resolve(refused('RATE_LIMITED', 429)) });
    expect(screen.getByRole('alert')).toHaveTextContent('That did not work');
    fireEvent.click(button('OK'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('are not offered to a guest who opens the window by its address, and the server is not asked', () => {
    const friends = {
      load: vi.fn(),
      send: vi.fn(),
      accept: vi.fn(),
      decline: vi.fn(),
      remove: vi.fn(),
    };
    const onClose = vi.fn();
    const guest = { id: 'u1', username: null, guest: true };
    render(
      <FriendsWindow cloud={{ user: guest, friends } as unknown as Cloud} onClose={onClose} />,
    );
    expect(screen.getByTestId('friends-guest')).toHaveTextContent('Guests have no friends.');
    expect(screen.queryByLabelText('Username')).not.toBeInTheDocument();
    expect(friends.load).not.toHaveBeenCalled();
    fireEvent.click(button('OK'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
