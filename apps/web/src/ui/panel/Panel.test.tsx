// PBI-39: the Chickens, Clickers and Upgrades tabs, played on the real engine through the game screen.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CreateCoopGame } from '../coop/CoopView';
import { GameScreen } from '../GameScreen';
import { maxBuy } from '../../engine/game';
import { testState } from '../../engine/test-states';
import { REVEAL_MS } from './Panel';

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

afterEach(() => {
  vi.useRealTimers();
});

const open = (state: string) =>
  render(
    <GameScreen
      search={`?state=${state}`}
      storage={null}
      now={() => 1000}
      wall={() => 0}
      random={() => 0.99}
      sceneRandom={() => 0.5}
      win={win}
      createCoop={noCoop}
    />,
  );
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const row = (kind: string, level: number) => screen.getByTestId(`row-${kind}-${level}`);

describe('the panel tabs (PBI-39)', () => {
  it('has Chickens, Clickers and Upgrades tabs and shows the chosen one', () => {
    open('chicken-shop');
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Chickens',
      'Clickers',
      'Upgrades',
    ]);
    expect(screen.getByRole('tab', { name: 'Chickens' })).toHaveAttribute('aria-selected', 'true');
    tab('Clickers');
    expect(screen.getByRole('tab', { name: 'Clickers' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'tab-clicker');
  });

  it('moves between the tabs with the arrow keys, Home and End, with only the selected tab in the tab order', () => {
    open('chicken-shop');
    const chickens = screen.getByRole('tab', { name: 'Chickens' });
    expect(chickens).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Clickers' })).toHaveAttribute('tabindex', '-1');
    fireEvent.keyDown(chickens, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Clickers' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Clickers' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Upgrades' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Chickens' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Upgrades' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(screen.getByRole('tab', { name: 'Chickens' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(document.activeElement!, { key: 'a' });
    expect(screen.getByRole('tab', { name: 'Chickens' })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows coop and slot usage in the title, and the clicker interval', () => {
    open('clicker-levels');
    expect(screen.getByTestId('panel-title')).toHaveTextContent('Coop 1/50');
    tab('Clickers');
    expect(screen.getByTestId('panel-title')).toHaveTextContent('Clickers 12/25 · every 10 s');
  });
});

describe('the Chickens and Clickers rows (PBI-39 AC 1)', () => {
  it('has image, level and count; Level 1 buys one or the most, and the count follows', () => {
    open('chicken-shop');
    const first = row('chicken', 1);
    expect(first).toHaveTextContent('Lv 1 ×1');
    expect(first.querySelector('img')).toHaveAttribute(
      'src',
      expect.stringContaining('chicken_L01_base'),
    );
    // The Max count is the engine's
    const expected = maxBuy(testState('chicken-shop')!.game.save, 'chicken');
    expect(within(first).getByRole('button', { name: `Max · ${expected} chickens` })).toBeEnabled();
    fireEvent.click(within(first).getByRole('button', { name: /^Buy ×1 · .+ chickens$/ }));
    expect(row('chicken', 1)).toHaveTextContent('Lv 1 ×2');
  });

  it('turns Buy and Max off when the eggs are not enough', () => {
    open('clicker-levels');
    const first = row('chicken', 1);
    expect(within(first).getByRole('button', { name: /^Buy ×1 · / })).toBeDisabled();
    expect(within(first).getByRole('button', { name: 'Max · 0 chickens' })).toBeDisabled();
  });

  it('merges from Level 2 on, and the next level waits as a locked "?" row', () => {
    open('level-5');
    expect(row('chicken', 6)).toHaveClass('is-locked');
    expect(row('chicken', 6)).toHaveTextContent('Lv 6 · ?');
    expect(
      within(row('chicken', 2)).getByRole('button', { name: 'Merge chickens into Level 2' }),
    ).toBeDisabled();
    expect(
      within(row('chicken', 6)).getByRole('button', { name: 'Merge chickens into Level 6' }),
    ).toBeEnabled();
  });

  it('makes the reveal of a locked row a small reward moment', () => {
    vi.useFakeTimers();
    open('level-5');
    fireEvent.click(screen.getByRole('button', { name: 'Merge chickens into Level 6' }));
    expect(row('chicken', 6)).not.toHaveClass('is-locked');
    expect(row('chicken', 6)).toHaveClass('is-revealed');
    expect(row('chicken', 7)).toHaveClass('is-locked');
    act(() => vi.advanceTimersByTime(REVEAL_MS));
    expect(row('chicken', 6)).not.toHaveClass('is-revealed');
  });

  it('replaces the Merge buttons with "Auto-Merge on" when auto-merge is active', () => {
    open('auto-merge-full');
    expect(screen.queryByRole('button', { name: /^Merge chickens/ })).toBeNull();
    expect(row('chicken', 2)).toHaveTextContent('Auto-Merge on');
    expect(row('chicken', 1)).not.toHaveTextContent('Auto-Merge on');
  });

  it('shows auto-clicker rows with their own sprite and buttons', () => {
    open('clicker-levels');
    tab('Clickers');
    expect(row('clicker', 1)).toHaveTextContent('Lv 1 ×3');
    expect(
      within(row('clicker', 2)).getByRole('button', { name: 'Merge clickers into Level 2' }),
    ).toBeEnabled();
    expect(row('clicker', 5)).toHaveClass('is-locked');
  });
});

describe('the Upgrades tab (PBI-39 AC 3)', () => {
  it('lists the upgrades grouped by area under the golden-egg balance, and buys a tier', () => {
    open('clicker-upgrades');
    tab('Upgrades');
    expect(screen.getByTestId('upgrade-golden-eggs')).toHaveTextContent('4K');
    const areas = within(screen.getByRole('tabpanel'))
      .getAllByRole('region')
      .map((r) => r.getAttribute('aria-label'));
    expect(areas).toEqual([
      'Manual clicks',
      'Auto-clickers',
      'Buying',
      'Merging',
      'Offline',
      'Late-game upgrades',
      'Coop decorations',
    ]);
    const interval = screen.getByTestId('upgrade-clickerInterval');
    expect(within(interval).getByLabelText('Tier 0 of 10')).toBeInTheDocument();
    fireEvent.click(within(interval).getByRole('button', { name: /^Buy Clicker interval · / }));
    expect(
      within(screen.getByTestId('upgrade-clickerInterval')).getByLabelText('Tier 1 of 10'),
    ).toBeInTheDocument();
    // The Clickers title follows the shorter interval
    tab('Clickers');
    expect(screen.getByTestId('panel-title')).toHaveTextContent('every 9.5 s');
  });

  it('turns an upgrade off when the golden eggs are not enough', () => {
    open('chicken-shop');
    tab('Upgrades');
    expect(
      within(screen.getByTestId('upgrade-manualCritChance')).getByRole('button'),
    ).toBeDisabled();
  });

  it('shows MAX instead of a price at the last tier', () => {
    open('auto-merge-shop');
    tab('Upgrades');
    const auto = screen.getByTestId('upgrade-chickenAutoMerge');
    expect(auto).toHaveTextContent('MAX');
    expect(within(auto).queryByRole('button')).toBeNull();
  });
});
