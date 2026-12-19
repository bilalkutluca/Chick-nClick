// PBI-40 AC 3: the feed button in the stage corner and the window with the three feeds and their odds, on the real
// engine through the game screen.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { feedOdds } from '../../content/feed-texts';
import type { CreateCoopGame } from '../coop/CoopView';
import { GameScreen } from '../GameScreen';

const noCoop: CreateCoopGame = () => ({
  setChickens: () => undefined,
  setClickers: () => undefined,
  showClick: () => undefined,
  destroy: () => undefined,
});
const win = Object.assign(new EventTarget(), {
  innerWidth: 1280,
  innerHeight: 720,
}) as unknown as Window;

const seedRandom = vi.fn(() => 0.25);

/** The wall clock of the feeds; tests move it forward and let the game loop render */
let wallTime = 0;
const later = (ms: number) => {
  wallTime += ms;
  act(() => vi.advanceTimersByTime(300));
};

beforeEach(() => {
  wallTime = Date.UTC(2026, 10, 21);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const open = (state: string) =>
  render(
    <GameScreen
      search={`?state=${state}`}
      storage={null}
      now={() => 1000}
      wall={() => wallTime}
      random={() => 0.5}
      sceneRandom={() => 0.5}
      seedRandom={seedRandom}
      win={win}
      createCoop={noCoop}
    />,
  );
const feedButton = () => screen.getByRole('button', { name: /^Feed/ });

describe('the feed button (PBI-40 AC 3)', () => {
  it('glows when a feed can be bought and opens the feed window', () => {
    open('feeds');
    expect(feedButton()).toHaveAttribute('data-state', 'ready');
    expect(feedButton()).toHaveClass('is-glow');
    fireEvent.click(feedButton());
    expect(screen.getByRole('dialog', { name: 'Feeds' })).toBeInTheDocument();
  });

  it('shows the time left while a feed works, then the cooldown', () => {
    open('feeds');
    fireEvent.click(feedButton());
    fireEvent.click(screen.getByRole('button', { name: /: Corn$/ }));
    expect(feedButton()).toHaveAttribute('data-state', 'active');
    expect(feedButton()).toHaveAccessibleName('Feed: Corn, 1:00 left');
    expect(feedButton()).not.toHaveClass('is-glow');
    later(15_000);
    expect(feedButton()).toHaveAccessibleName('Feed: Corn, 0:45 left');
    later(46_000);
    expect(feedButton()).toHaveAttribute('data-state', 'cooldown');
    expect(feedButton()).toHaveAccessibleName('Feed: ready in 2:59');
    later(180_000);
    expect(feedButton()).toHaveAttribute('data-state', 'ready');
  });
});

describe('the feed window (PBI-40 AC 3, PBI-41 AC 2)', () => {
  it('lists the three feeds with their odds and prices, the first buy button focused', () => {
    open('feeds');
    fireEvent.click(feedButton());
    const dialog = screen.getByRole('dialog', { name: 'Feeds' });
    for (const [id, name] of [
      ['corn', 'Corn'],
      ['worm', 'Worm'],
      ['mystery', 'Mystery Feed'],
    ] as const) {
      const card = within(dialog).getByTestId(`feed-${id}`);
      expect(card).toHaveTextContent(name);
      expect(card).toHaveTextContent(feedOdds(id));
      expect(
        within(card).getByRole('button', { name: new RegExp(`^Buy · .+ eggs: ${name}$`) }),
      ).toBeEnabled();
    }
    expect(within(dialog).getByRole('button', { name: /: Corn$/ })).toHaveFocus();
    expect(screen.getByTestId('feed-status')).toHaveTextContent('Choose a feed.');
  });

  it('shows the working feed and turns the buy buttons off until the cooldown ends', () => {
    open('feeds');
    fireEvent.click(feedButton());
    fireEvent.click(screen.getByRole('button', { name: /: Worm$/ }));
    expect(screen.getByTestId('feed-status')).toHaveTextContent(/^Worm · .+ · 1:00 left$/);
    expect(screen.getByRole('button', { name: /: Corn$/ })).toBeDisabled();
    later(61_000);
    expect(screen.getByTestId('feed-status')).toHaveTextContent('Next feed in 2:59');
  });

  it('turns the feeds off when the eggs are not enough, and starts on the close button', () => {
    open('clicker-levels');
    fireEvent.click(feedButton());
    expect(screen.getByRole('button', { name: /: Corn$/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /: Mystery Feed$/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  });

  it('closes with the close button, Escape or a tap outside it', () => {
    open('feeds');
    fireEvent.click(feedButton());
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(feedButton());
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    // After a purchase the focused button is off and the focus is on the page: Escape still closes
    fireEvent.click(feedButton());
    fireEvent.click(screen.getByRole('button', { name: /: Corn$/ }));
    (document.activeElement as HTMLElement | null)?.blur();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(document.body, { key: 'Enter' });
    fireEvent.click(feedButton());
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(screen.queryByRole('dialog')).toBeNull();
    // A tap inside the window keeps it open
    fireEvent.click(feedButton());
    fireEvent.click(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('the feed window keyboard (review of #465)', () => {
  it('keeps Tab inside the window and gives the focus back to the feed button on close', () => {
    open('feeds');
    feedButton().focus();
    fireEvent.click(feedButton());
    const dialog = screen.getByRole('dialog');
    const buttons = within(dialog).getAllByRole('button');
    // From the last button Tab goes round to the first, and Shift+Tab from the first to the last
    buttons.at(-1)!.focus();
    fireEvent.keyDown(buttons.at(-1)!, { key: 'Tab' });
    expect(buttons[0]).toHaveFocus();
    fireEvent.keyDown(buttons[0]!, { key: 'Tab', shiftKey: true });
    expect(buttons.at(-1)).toHaveFocus();
    // A Tab in the middle is left to the browser
    buttons[1]!.focus();
    fireEvent.keyDown(buttons[1]!, { key: 'Tab' });
    expect(buttons[1]).toHaveFocus();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(feedButton()).toHaveFocus();
  });

  it('seeds a feed from its own source, not from the click rolls', () => {
    open('feeds');
    fireEvent.click(feedButton());
    seedRandom.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /: Corn$/ }));
    expect(seedRandom).toHaveBeenCalledOnce();
  });
});
