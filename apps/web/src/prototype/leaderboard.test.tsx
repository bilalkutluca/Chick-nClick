import type { LeaderboardEntry, LeaderboardResponse } from '@chicken-farm/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudApi } from '../services/cloud-api';
import { fakeApi, ok, refused, session, unreachable } from '../test/cloud-fakes';
import { Prototype } from './Prototype';

// The leaderboard (PBI-31, GDD §5.1, §6.3), through the whole prototype with a fake server.

const now = () => Date.now();
const random = () => 0.5;
const button = (name: RegExp | string) => screen.getByRole('button', { name });
const advance = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const entry = (rank: number, username: string, level: number, xp: number): LeaderboardEntry => ({
  rank,
  username,
  level,
  xp,
});
const board = (entries: LeaderboardEntry[], me: LeaderboardEntry | null): LeaderboardResponse => ({
  entries,
  me,
});

async function open(
  over: Partial<CloudApi> = {},
  user = { id: 'u1', username: null as string | null, guest: true },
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
const saved = { id: 'u1', username: 'Hen_1', guest: false };

describe('the leaderboard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('is offered while the server answers, and not otherwise', async () => {
    await open();
    expect(button('Leaderboard')).toBeInTheDocument();
    cleanup();
    await open({ openSession: () => Promise.resolve(unreachable) });
    expect(screen.queryByRole('button', { name: 'Leaderboard' })).not.toBeInTheDocument();
  });

  it('lists the players in the order of the server, with rank, level and XP, and marks the player', async () => {
    const response = board(
      [
        entry(1, 'Rooster', 9, 12_300_000),
        entry(2, 'Hen_1', 5, 45_000),
        entry(3, 'Chick', 2, 1_500),
      ],
      entry(2, 'Hen_1', 5, 45_000),
    );
    const api = await open({ leaderboard: () => Promise.resolve(ok(response)) }, saved);
    fireEvent.click(button('Leaderboard'));
    await advance();
    expect(api.leaderboard).toHaveBeenCalledTimes(1);

    const dialog = screen.getByRole('dialog', { name: 'Leaderboard' });
    expect(dialog).toHaveTextContent('Sorted by total XP.');
    const rows = within(within(dialog).getByTestId('leaderboard')).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      '1Rooster912.3M',
      '2Hen_1 (you)545K',
      '3Chick21.5K',
    ]);
    // Only the player's own row is marked
    expect(rows.map((row) => row.getAttribute('aria-current'))).toEqual([null, 'true', null]);
    expect(within(dialog).queryByTestId('leaderboard-note')).not.toBeInTheDocument();
  });

  it("shows the player's own place after a gap when it is below the list", async () => {
    const top = Array.from({ length: 3 }, (_, i) => entry(i + 1, `P${i + 1}`, 9, 9_000_000 - i));
    const response = board(top, entry(250, 'Low_1', 2, 1_200));
    await open(
      { leaderboard: () => Promise.resolve(ok(response)) },
      { id: 'u1', username: 'Low_1', guest: false },
    );
    fireEvent.click(button('Leaderboard'));
    await advance();
    const table = screen.getByTestId('leaderboard');
    const rows = within(table).getAllByRole('row', { hidden: true }).slice(1);
    expect(rows).toHaveLength(5);
    expect(rows[3]).toHaveAttribute('aria-hidden', 'true');
    expect(rows[4]).toHaveTextContent('250Low_1 (you)21.2K');
    expect(rows[4]).toHaveAttribute('aria-current', 'true');
  });

  it('tells a guest that guests are not listed, and how to appear', async () => {
    await open({
      leaderboard: () => Promise.resolve(ok(board([entry(1, 'Rooster', 9, 5_000)], null))),
    });
    fireEvent.click(button('Leaderboard'));
    await advance();
    expect(screen.getByTestId('leaderboard-note')).toHaveTextContent(
      'Guests are not on the leaderboard. Save your account to appear on it.',
    );
    expect(screen.getByTestId('leaderboard')).toHaveTextContent('Rooster');
  });

  it('tells a saved player who is not listed, in words that blame nobody (a flagged account)', async () => {
    await open(
      { leaderboard: () => Promise.resolve(ok(board([entry(1, 'Rooster', 9, 5_000)], null))) },
      saved,
    );
    fireEvent.click(button('Leaderboard'));
    await advance();
    const note = screen.getByTestId('leaderboard-note');
    expect(note).toHaveTextContent('You are not shown on the leaderboard for now.');
    expect(note).not.toHaveTextContent(/cheat|flag/i);
  });

  it('says so when nobody is on it yet', async () => {
    await open();
    fireEvent.click(button('Leaderboard'));
    await advance();
    expect(screen.getByTestId('leaderboard-empty')).toHaveTextContent(
      'Nobody is on the leaderboard yet.',
    );
  });

  it('says so when the server cannot be reached, and Try again asks again', async () => {
    const leaderboard = vi
      .fn<CloudApi['leaderboard']>()
      .mockResolvedValueOnce(unreachable)
      .mockResolvedValueOnce(ok(board([entry(1, 'Rooster', 9, 5_000)], null)));
    await open({ leaderboard }, saved);
    fireEvent.click(button('Leaderboard'));
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    await advance();
    expect(screen.getByRole('alert')).toHaveTextContent('The farm server cannot be reached');
    fireEvent.click(button('Try again'));
    await advance();
    expect(leaderboard).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('leaderboard')).toHaveTextContent('Rooster');
  });

  it('says so when the server refuses, and closes', async () => {
    await open({ leaderboard: () => Promise.resolve(refused('RATE_LIMITED', 429)) });
    fireEvent.click(button('Leaderboard'));
    await advance();
    expect(screen.getByRole('alert')).toHaveTextContent('could not be loaded');
    fireEvent.click(button('OK'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  describe('of the friends (PBI-32)', () => {
    const everyone = board(
      [entry(1, 'Rooster', 9, 12_300_000), entry(2, 'Hen_1', 5, 45_000)],
      null,
    );
    const circle = board(
      [entry(1, 'Hen_1', 5, 45_000), entry(2, 'Chick', 2, 1_500)],
      entry(1, 'Hen_1', 5, 45_000),
    );

    it('is a second tab of a saved account, and the first tab stays the global list', async () => {
      const api = await open(
        {
          leaderboard: () => Promise.resolve(ok(everyone)),
          friendsLeaderboard: () => Promise.resolve(ok(circle)),
        },
        saved,
      );
      fireEvent.click(button('Leaderboard'));
      await advance();
      const dialog = screen.getByRole('dialog', { name: 'Leaderboard' });
      const tab = (name: string) => within(dialog).getByRole('button', { name });
      expect(tab('Everyone')).toHaveAttribute('aria-pressed', 'true');
      expect(tab('Friends')).toHaveAttribute('aria-pressed', 'false');
      expect(api.friendsLeaderboard).not.toHaveBeenCalled();

      fireEvent.click(tab('Friends'));
      await advance();
      expect(api.friendsLeaderboard).toHaveBeenCalledTimes(1);
      expect(tab('Friends')).toHaveAttribute('aria-pressed', 'true');
      const rows = within(screen.getByTestId('leaderboard')).getAllByRole('row').slice(1);
      expect(rows.map((row) => row.textContent)).toEqual(['1Hen_1 (you)545K', '2Chick21.5K']);

      // Back to everyone: the global list is asked for again, so nothing stale is shown
      fireEvent.click(tab('Everyone'));
      await advance();
      expect(api.leaderboard).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('leaderboard')).toHaveTextContent('Rooster');
    });

    it('has no tabs for a guest, who has no friends', async () => {
      await open({ leaderboard: () => Promise.resolve(ok(everyone)) });
      fireEvent.click(button('Leaderboard'));
      await advance();
      const dialog = screen.getByRole('dialog', { name: 'Leaderboard' });
      expect(within(dialog).queryByRole('button', { name: 'Everyone' })).not.toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: 'Friends' })).not.toBeInTheDocument();
    });

    it('says to add friends when the player is alone on it, and when nobody is (a flagged player with no friends)', async () => {
      const alone = board([entry(1, 'Hen_1', 5, 45_000)], entry(1, 'Hen_1', 5, 45_000));
      const friendsLeaderboard = vi
        .fn<CloudApi['friendsLeaderboard']>()
        .mockResolvedValueOnce(ok(alone))
        .mockResolvedValueOnce(ok(board([], null)));
      await open({ leaderboard: () => Promise.resolve(ok(everyone)), friendsLeaderboard }, saved);
      fireEvent.click(button('Leaderboard'));
      await advance();
      const dialog = screen.getByRole('dialog', { name: 'Leaderboard' });
      const tab = (name: string) => within(dialog).getByRole('button', { name });
      fireEvent.click(tab('Friends'));
      await advance();
      // The player is listed, and the way to get company is said under the list
      expect(screen.getByTestId('leaderboard')).toHaveTextContent('Hen_1 (you)');
      expect(screen.getByTestId('leaderboard-no-friends')).toHaveTextContent(
        'Add friends to compare your progress with theirs.',
      );
      // The global list has no such note
      fireEvent.click(tab('Everyone'));
      await advance();
      expect(screen.queryByTestId('leaderboard-no-friends')).not.toBeInTheDocument();

      // An empty list says it in the same words, not that nobody is on the leaderboard
      fireEvent.click(tab('Friends'));
      await advance();
      expect(screen.getByTestId('leaderboard-empty')).toHaveTextContent(
        'Add friends to compare your progress with theirs.',
      );
    });
  });
});
