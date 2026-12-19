// Achievements on the screen (PBI-42, GDD §6.3): the toast, the list, and the events that come from outside the game.
import { newSave } from '@chicken-farm/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudApi } from '../services/cloud-api';
import { fakeApi, ok, session } from '../test/cloud-fakes';
import { TOAST_MS } from '../ui/popups/Achievements';
import { Prototype } from './Prototype';

const advance = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const button = (name: RegExp | string) => screen.getByRole('button', { name });

function renderPrototype(search = '', api: Partial<CloudApi> | null = null) {
  render(
    <Prototype
      storage={localStorage}
      search={search}
      now={() => Date.now()}
      random={() => 0.5}
      cloudApi={api ? (fakeApi(api) as CloudApi) : null}
    />,
  );
}
const toast = () => screen.queryByTestId('achievement-toast');

describe('achievements on the screen (PBI-42)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('lists the 24 achievements, all locked in a new game', () => {
    renderPrototype();
    fireEvent.click(button('Achievements'));
    const dialog = screen.getByRole('dialog', { name: 'Achievements' });
    expect(within(dialog).getByTestId('achievements-count')).toHaveTextContent('0 of 24 unlocked');
    const items = within(within(dialog).getByTestId('achievements')).getAllByRole('listitem');
    expect(items).toHaveLength(24);
    expect(items[0]).toHaveTextContent('First CluckMake your first merge · Easy · Locked+2');
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a toast for each new achievement, one after the other, and lists them unlocked first', async () => {
    // 8 Level 5 chickens: the merge into Level 6 is the first merge and the first Level 6 chicken
    renderPrototype('?state=level-5');
    expect(toast()).toBeNull();
    fireEvent.click(button('Merge into Level 6'));
    expect(toast()).toHaveTextContent('Achievement!First Cluck+2');
    await advance(TOAST_MS);
    expect(toast()).toHaveTextContent('Pride of the Coop+10');
    // A tap closes it before its time
    fireEvent.click(toast()!);
    expect(toast()).toBeNull();

    fireEvent.click(button('Achievements'));
    const dialog = screen.getByRole('dialog', { name: 'Achievements' });
    // Spring Chicken and Seasoned Farmer came with the prepared state (Level 5 chickens, player level past 10)
    expect(within(dialog).getByTestId('achievements-count')).toHaveTextContent('4 of 24 unlocked');
    const first = within(within(dialog).getByTestId('achievements')).getAllByRole('listitem')[0]!;
    expect(first).toHaveTextContent('First Cluck');
    expect(first).not.toHaveTextContent('Locked');
  });

  it("unlocks It's Official for a saved account", async () => {
    renderPrototype('', {
      openSession: () =>
        Promise.resolve(ok(session({ user: { id: 'u1', username: 'Hen_1', guest: false } }))),
    });
    await advance();
    expect(toast()).toHaveTextContent("It's Official");
  });

  it('unlocks Sleepyhead after the whole offline limit, and not after less', async () => {
    const offline = (seconds: number) => ({
      openSession: () =>
        Promise.resolve(ok(session({ offline: { seconds, eggs: 10, goldenEggs: 0 } }))),
    });
    renderPrototype('', offline(4 * 3600 - 1));
    await advance();
    expect(toast()).toBeNull();
    cleanup();
    localStorage.clear();
    renderPrototype('', offline(4 * 3600));
    await advance();
    expect(toast()).toHaveTextContent('Sleepyhead');
  });

  it('unlocks Good Neighbor when the friends list has a friend', async () => {
    const friend = {
      id: 'f1',
      username: 'Rooster',
      level: 2,
      prestigeCount: 0,
      maxChickenLevel: 3,
      achievements: 1,
    };
    renderPrototype('', {
      openSession: () =>
        Promise.resolve(ok(session({ user: { id: 'u1', username: 'Hen_1', guest: false } }))),
      friends: () => Promise.resolve(ok({ friends: [friend], incoming: [], outgoing: [] })),
    });
    await advance();
    fireEvent.click(toast()!);
    fireEvent.click(button('Friends'));
    await advance();
    expect(toast()).toHaveTextContent('Good Neighbor');
  });

  it("gives It's Official again to a game started over, and no Sleepyhead from an old return summary", async () => {
    const saved = { id: 'u1', username: 'Hen_1', guest: false };
    // 4 hours away with a limit of 6 hours (2 tiers of the offline upgrade): not the whole limit
    const upgraded = { ...newSave(), upgrades: { offlineLimit: 2 } };
    renderPrototype('', {
      openSession: () =>
        Promise.resolve(
          ok(
            session({
              user: saved,
              save: upgraded,
              offline: { seconds: 4 * 3600, eggs: 1, goldenEggs: 0 },
            }),
          ),
        ),
    });
    await advance();
    expect(toast()).toHaveTextContent("It's Official");
    fireEvent.click(toast()!);
    // The new game's limit is 4 hours, which the old summary would cover
    fireEvent.click(button('Start over'));
    await advance();
    expect(toast()).toHaveTextContent("It's Official");
    fireEvent.click(toast()!);
    expect(toast()).toBeNull();
  });
});
