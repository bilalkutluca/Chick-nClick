import { BALANCE, newSave, rollFeed, unitPrice } from '@chicken-farm/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCAL_SAVE_KEY, loadLocalSave, writeLocalSave } from '../services/local-save';
import { formatDuration, Prototype } from './Prototype';
import { AUTOSAVE_MS } from './useGame';

const button = (name: RegExp | string) => screen.getByRole('button', { name });
// Stable functions, as in the app: the game loop is set up once
const now = () => Date.now();
const random = () => 0.5;
const renderGame = (search = '') =>
  render(<Prototype search={search} storage={localStorage} now={now} random={random} />);
/** Presses the prestige button and confirms it in the window (PBI-20) */
const prestige = (name: RegExp | string) => {
  fireEvent.click(button(name));
  fireEvent.click(button('Confirm prestige'));
};
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
/** Taps the coop until the button is enabled; with the combo bar the number of taps varies (PBI-12). */
const tapUntilEnabled = (name: RegExp | string) => {
  for (let i = 0; i < 100 && button(name).hasAttribute('disabled'); i++) {
    advance(50);
    fireEvent.click(button(/Tap the coop/));
  }
};

describe('Prototype', () => {
  it('shows combined bonuses and limits rapid taps in the playable UI', () => {
    render(<Prototype storage={null} search="" now={() => 100} random={() => 0} />);
    const coop = button(/Tap the coop/);
    fireEvent.click(coop);
    expect(screen.getByTestId('eggs')).toHaveTextContent('6');
    expect(screen.getByText(/Critical Hit.*Double Click/)).toBeInTheDocument();
    for (let i = 0; i < 30; i++) fireEvent.click(coop);
    // 20 taps count; tap k has combo 1 + 0.05k: 6 × (1.05 + 1.1 + … + 2) = 183
    expect(screen.getByTestId('eggs')).toHaveTextContent('183');
    expect(screen.getByTestId('combo')).toHaveTextContent(/^Combo ×2$/);
  });
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('starts with 0 eggs, one Level 1 chicken, a locked Level 2 row and prestige disabled', () => {
    renderGame();

    expect(screen.getByTestId('eggs')).toHaveTextContent('0');
    expect(screen.getByRole('heading', { name: 'Coop 1/50' })).toBeInTheDocument();
    // The coop and the auto-clickers each show a locked Level 2 row
    expect(screen.getAllByText('Lv 2 · ?')).toHaveLength(2);
    expect(button(/Buy ×1 · 5/)).toBeDisabled();
    expect(button('Max · 0')).toBeDisabled();
    expect(button('Merge into Level 2')).toBeDisabled();
    expect(button(/Prestige · \+0 points/)).toBeDisabled();
    expect(screen.getByText(/Saved in this browser/)).toBeInTheDocument();
  });

  it('earns eggs with the coop button, then buys and merges chickens', () => {
    renderGame();
    const coop = button(/Tap the coop/);

    for (let n = 0; n < 2; n++) {
      tapUntilEnabled(/Buy ×1/);
      fireEvent.click(button(/Buy ×1/));
    }
    expect(screen.getByRole('heading', { name: 'Coop 3/50' })).toBeInTheDocument();

    fireEvent.click(button('Merge into Level 2'));
    expect(screen.getByRole('heading', { name: 'Coop 1/50' })).toBeInTheDocument();
    expect(screen.getByText('Lv 3 · ?')).toBeInTheDocument();
    expect(coop).toHaveTextContent('+4 eggs');
  });

  it('Max shows how many chickens it buys and buys them all at once (PBI-13, ?state=chicken-shop)', () => {
    renderGame('?state=chicken-shop');
    // 1,103 eggs: the first 7 chickens cost 749, the 8th 355
    expect(button('Max · 7')).toBeEnabled();

    fireEvent.click(button('Max · 7'));
    expect(screen.getByRole('heading', { name: 'Coop 8/50' })).toBeInTheDocument();
    expect(screen.getByTestId('eggs')).toHaveTextContent('354');
    expect(button('Max · 0')).toBeDisabled();
  });

  it('buys auto-clickers with ×1 and Max into their own 25 slots (PBI-14)', () => {
    renderGame();
    expect(screen.getByRole('heading', { name: 'Auto-clickers 0/25' })).toBeInTheDocument();
    expect(button(/Buy clickers ×1 · 45/)).toBeDisabled();
    expect(button('Max clickers · 0')).toBeDisabled();
    expect(button('Merge clickers into Level 2')).toBeDisabled();

    const coop = button(/Tap the coop/);
    const base = BALANCE.clicker.priceBase;
    const two = unitPrice(base, 0) + unitPrice(base, 1);
    for (let i = 0; i < two; i++) {
      advance(50);
      fireEvent.click(coop);
    }
    fireEvent.click(button(/Buy clickers ×1/));
    fireEvent.click(button('Max clickers · 1'));
    expect(screen.getByRole('heading', { name: 'Auto-clickers 2/25' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Coop 1/50' })).toBeInTheDocument();

    // 2 Level 1 clickers each click once every 10 s
    advance(BALANCE.clicker.intervalSeconds * 1000);
    expect(screen.getByTestId('eggs')).toHaveTextContent('2');
  });

  it('merges auto-clickers from their own row and reveals the next level (PBI-15)', () => {
    renderGame('?state=clicker-levels');
    expect(screen.getByText('Lv 5 · ?')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Auto-clickers 12/25' })).toBeInTheDocument();
    // The locked row's button is enabled: there are 3 Level 4 clickers
    expect(button('Merge clickers into Level 5')).toBeEnabled();

    fireEvent.click(button('Merge clickers into Level 5'));
    expect(screen.getByRole('heading', { name: 'Auto-clickers 10/25' })).toBeInTheDocument();
    expect(screen.queryByText('Lv 5 · ?')).not.toBeInTheDocument();
    // Level 5 is the highest clicker level: no locked row above it, no Level 6 button
    expect(screen.queryByRole('button', { name: 'Merge clickers into Level 6' })).toBeNull();
    expect(button('Merge clickers into Level 5')).toBeDisabled();
  });

  it('merges chickens from their own row and reveals the next level (PBI-15)', () => {
    renderGame('?state=level-9');
    // 3 Level 8 and 2 Level 9 chickens: Level 10 needs one more Level 9 first
    expect(screen.getByText('Lv 10 · ?')).toBeInTheDocument();
    expect(button('Merge into Level 10')).toBeDisabled();
    fireEvent.click(button('Merge into Level 9'));
    expect(button('Merge into Level 10')).toBeEnabled();

    fireEvent.click(button('Merge into Level 10'));
    expect(screen.queryByText('Lv 10 · ?')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Coop 1/50' })).toBeInTheDocument();
    // Level 10 is the highest chicken level: no locked row above it
    expect(screen.queryByRole('button', { name: 'Merge into Level 11' })).toBeNull();
    expect(button('Merge into Level 10')).toBeDisabled();
  });

  it('shows the player level, the XP bar and the golden eggs (PBI-16)', () => {
    renderGame();
    expect(screen.getByTestId('player-level')).toHaveTextContent('1');
    expect(screen.getByTestId('xp')).toHaveTextContent('0 / 1K');
    const bar = screen.getByRole('progressbar', { name: 'XP to level 2' });
    expect(bar).toHaveAttribute('value', '0');
    expect(bar).toHaveAttribute('aria-valuetext', '0 of 1K XP');
    expect(screen.getByTestId('golden-eggs')).toHaveTextContent('0');
    cleanup();

    // level-5 has XP = E_min = 6 × 10^7: level 12 (59M ≤ XP < 177.1M), rewards 2^12 − 2 = 4,094
    renderGame('?state=level-5');
    expect(screen.getByTestId('player-level')).toHaveTextContent('12');
    expect(screen.getByTestId('xp')).toHaveTextContent('60M / 177.1M');
    expect(screen.getByRole('progressbar', { name: 'XP to level 13' })).toBeInTheDocument();
    expect(screen.getByTestId('golden-eggs')).toHaveTextContent('4K');
  });

  it('buys a permanent upgrade with golden eggs (PBI-17, ?state=level-5)', () => {
    renderGame('?state=level-5');
    expect(screen.getByTestId('upgrade-golden-eggs')).toHaveTextContent('4K golden eggs');
    expect(screen.getByTestId('upgrade-value-manualCritChance')).toHaveTextContent('5% → 6%');
    expect(button('Buy · 2K golden eggs: Chicken Auto-Merge')).toBeEnabled();
    const upgrades = screen.getByRole('heading', { name: 'Upgrades' }).closest('section')!;
    expect(within(upgrades).getAllByRole('columnheader', { name: 'Price' })).toHaveLength(6);
    // 4,094 golden eggs pay for the 4,000 of Clicker Auto-Merge
    expect(button('Buy · 4K golden eggs: Clicker Auto-Merge')).toBeEnabled();

    fireEvent.click(button('Buy · 2 golden eggs: Critical Hit chance'));
    expect(screen.getByTestId('upgrade-value-manualCritChance')).toHaveTextContent('6% → 7%');
    expect(button('Buy · 4 golden eggs: Critical Hit chance')).toBeEnabled();

    fireEvent.click(button('Buy · 2K golden eggs: Chicken Auto-Merge'));
    expect(button('Max tier: Chicken Auto-Merge')).toBeDisabled();
    expect(screen.getByTestId('upgrade-value-chickenAutoMerge')).toHaveTextContent('On');
    // 4,094 − 2 − 2,000 = 2,092, plus 12 from First Cluck and Pride of the Coop that the auto-merge unlocked
    // (PBI-42): not enough for Clicker Auto-Merge any more
    expect(screen.getByTestId('upgrade-golden-eggs')).toHaveTextContent('2.1K golden eggs');
    expect(button('Buy · 4K golden eggs: Clicker Auto-Merge')).toBeDisabled();
  });

  it('hides the Merge buttons and shows Auto-Merge on once the upgrade is bought (PBI-18, ?state=level-5)', () => {
    renderGame('?state=level-5');
    const coopHeading = () => screen.getByRole('heading', { name: /^Coop / });
    expect(coopHeading()).toHaveTextContent(/^Coop 8\/50$/);
    expect(button('Merge into Level 6')).toBeEnabled();

    fireEvent.click(button('Buy · 2K golden eggs: Chicken Auto-Merge'));
    // The 8 Level 5 chickens merged at once: 2 Level 6 and 2 Level 5
    expect(coopHeading()).toHaveTextContent('Coop 4/50 · Auto-Merge on');
    expect(screen.queryByRole('button', { name: /^Merge into Level/ })).toBeNull();
    expect(button(/Prestige · \+10 points/)).toBeEnabled();
    // The auto-clickers have their own upgrade: still manual
    expect(screen.getByRole('heading', { name: 'Auto-clickers 0/25' })).toBeInTheDocument();
    expect(button('Merge clickers into Level 2')).toBeDisabled();
    // The rows only show counts; Level 1 keeps Buy and Max
    expect(button(/Buy ×1/)).toBeInTheDocument();
    expect(button(/^Max · /)).toBeInTheDocument();
  });

  it('Max buys, merges and buys again with auto-merge, past the free places (PBI-18)', () => {
    // 49 of 50 places taken and a lot of eggs: Max would buy 1 without the upgrade
    const save = {
      ...newSave(),
      eggs: 1e9,
      units: { ...newSave().units, chicken: [49, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
      bought: { chicken: 48, clicker: 0 },
      upgrades: { chickenAutoMerge: 1 },
    };
    writeLocalSave(localStorage, { save, playedMs: 0, firstPrestigeAfterMs: null });
    renderGame();
    expect(screen.getByRole('heading', { name: /^Coop / })).toHaveTextContent(
      'Coop 49/50 · Auto-Merge on',
    );
    const max = button(/^Max · /);
    const count = Number(/Max · ([\d.]+)/.exec(max.textContent ?? '')?.[1]);
    expect(count).toBeGreaterThan(50);

    fireEvent.click(max);
    expect(button(/^Max · 0$/)).toBeDisabled();
    expect(screen.getByRole('heading', { name: /^Coop / })).toHaveTextContent(/^Coop \d+\/50 · /);
    // The coop is merged up to higher levels and the rows are open for them
    expect(screen.getByText('Lv 6')).toBeInTheDocument();
  });

  describe('prestige confirmation (PBI-20, §1, §4.2, §4.3)', () => {
    const open = () => {
      renderGame('?state=level-5');
      fireEvent.click(button('Merge into Level 6'));
      fireEvent.click(button(/Prestige · \+10 points/));
      return screen.getByRole('dialog', { name: 'Prestige' });
    };

    it('opens a window with the points, the bonus before and after, what is lost and what stays', () => {
      const dialog = open();
      expect(screen.getByTestId('prestige-gain')).toHaveTextContent(
        'You get +10 points. Your bonus goes from ×1 to ×1.75.',
      );
      expect(dialog).toHaveTextContent('You lose');
      expect(dialog).toHaveTextContent('The active feed');
      expect(dialog).toHaveTextContent('You keep');
      expect(dialog).toHaveTextContent('Golden eggs and upgrades');
      // Nothing happens until it is confirmed
      expect(screen.getByTestId('prestige-points')).toHaveTextContent('0 points · ×1');
      expect(button('Cancel')).toHaveFocus();
      expect(button('Confirm prestige')).toBeEnabled();
    });

    it('Cancel and Escape close it and change nothing', () => {
      const dialog = open();
      fireEvent.click(button('Cancel'));
      expect(dialog).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /^Coop 6\/50/ })).toBeInTheDocument();
      expect(button(/Prestige · \+10 points/)).toHaveFocus();

      fireEvent.click(button(/Prestige · \+10 points/));
      expect(screen.getByRole('dialog', { name: 'Prestige' })).toBeInTheDocument();
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByTestId('prestige-points')).toHaveTextContent('0 points · ×1');
      expect(screen.getByTestId('first-prestige')).toHaveTextContent('—');
    });

    it('Confirm prestiges once and closes the window', () => {
      open();
      fireEvent.click(button('Confirm prestige'));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByTestId('prestige-points')).toHaveTextContent('10 points · ×1.75');
      expect(screen.getByRole('heading', { name: 'Coop 1/50' })).toBeInTheDocument();
      expect(button(/Prestige · \+0 points/)).toBeDisabled();
    });

    it('shows huge amounts shortened (?state=big-numbers)', () => {
      renderGame('?state=big-numbers');
      fireEvent.click(button('Prestige · +1.4Qa points'));
      expect(screen.getByTestId('prestige-gain')).toHaveTextContent(
        'You get +1.4Qa points. Your bonus goes from ×1 to ×107.3T.',
      );
    });
  });

  it('counts the time played and keeps the time to the first prestige (?state=level-5)', () => {
    renderGame('?state=level-5');
    expect(screen.queryByTestId('guest-reminder')).toBeNull();
    expect(screen.getByText(/Test state: nothing is saved/)).toBeInTheDocument();

    advance(65_000);
    fireEvent.click(button('Merge into Level 6'));
    prestige(/Prestige · \+10 points/);
    expect(screen.getByTestId('prestige-points')).toHaveTextContent('10 points · ×1.75');
    expect(screen.getByTestId('first-prestige')).toHaveTextContent('1:05');
    // PBI-28: the first prestige is a good moment to remind a guest of the 90-day rule (§6.1-4)
    expect(screen.getByTestId('guest-reminder')).toHaveTextContent(
      'Guest accounts that are not opened for 90 days are deleted.',
    );

    advance(5_000);
    // It stays in the next round: the first prestige has happened
    expect(screen.getByTestId('guest-reminder')).toBeInTheDocument();
    expect(screen.getByTestId('time-played')).toHaveTextContent('1:10');
    expect(screen.getByTestId('first-prestige')).toHaveTextContent('1:05');
  });

  it('shortens every amount on the screen (PBI-10, TC-10-10 and -12, ?state=big-numbers)', () => {
    renderGame('?state=big-numbers');
    const coop = button(/Tap the coop/);

    expect(screen.getByTestId('eggs')).toHaveTextContent('999.9T');
    expect(screen.getByTestId('xp')).toHaveTextContent(/^1\.2e36 \/ /);
    expect(coop).toHaveTextContent('+262.1K eggs');
    expect(button('Buy ×1 · 4.6B')).toBeEnabled();
    expect(button('Max · 49')).toBeEnabled();

    fireEvent.click(coop);
    fireEvent.click(coop);
    expect(screen.getByTestId('eggs')).toHaveTextContent('1Qa');

    prestige('Prestige · +1.4Qa points');
    expect(screen.getByTestId('prestige-points')).toHaveTextContent('1.4Qa points · ×107.3T');
    expect(screen.getByTestId('eggs')).toHaveTextContent('0');
    expect(coop).toHaveTextContent('+107.3T eggs');
    expect(button('Buy ×1 · 5')).toBeDisabled();
  });

  it('shows fractions with one decimal, rounded down (PBI-10, TC-10-13, ?state=level-5)', () => {
    renderGame('?state=level-5');
    expect(button(/Tap the coop/)).toHaveTextContent('+2K eggs');
    fireEvent.click(button('Merge into Level 6'));
    prestige(/Prestige · \+10 points/);

    const coop = button(/Tap the coop/);
    expect(coop).toHaveTextContent('+1.7 eggs');
    // One tap a second, so the combo bar is empty before each: 1.75 × 1.05 = 1.8375 a tap (PBI-12)
    const eggs = ['1.8', '3.6', '5.5'];
    for (const text of eggs) {
      advance(1000);
      fireEvent.click(coop);
      expect(screen.getByTestId('eggs')).toHaveTextContent(new RegExp(`^${text}$`));
    }
    fireEvent.click(button('Buy ×1 · 5'));
    expect(screen.getByTestId('eggs')).toHaveTextContent(/^0\.5$/);
    expect(coop).toHaveTextContent('+3.5 eggs');
    advance(1000);
    fireEvent.click(coop);
    // 0.5125 + 3.5 × 1.05 = 4.1875
    expect(screen.getByTestId('eggs')).toHaveTextContent(/^4\.1$/);
  });

  it('fills the combo bar with each tap and drains it without taps (PBI-12)', () => {
    renderGame();
    const bar = screen.getByRole('progressbar', { name: 'Combo' });
    const combo = screen.getByTestId('combo');
    expect(combo).toHaveTextContent(/^Combo ×1$/);
    expect(bar).toHaveAttribute('value', '0');

    // Each tap adds 0.05, and the click earns 1 + fill × (2 − 1)
    for (let i = 0; i < 3; i++) fireEvent.click(button(/Tap the coop/));
    expect(combo).toHaveTextContent(/^Combo ×1\.15$/);
    expect(bar).toHaveAttribute('aria-valuetext', 'Combo ×1.15');
    expect(screen.getByTestId('eggs')).toHaveTextContent('3.3');

    // 0.2 a second drains it: 0.15 − 0.05 after one 250 ms tick, empty after one second
    advance(250);
    expect(combo).toHaveTextContent(/^Combo ×1\.1$/);
    advance(1000);
    expect(combo).toHaveTextContent(/^Combo ×1$/);
    expect(bar).toHaveAttribute('value', '0');
  });

  it('saves every 15 seconds and loads the save on the next start', () => {
    renderGame();
    for (let i = 0; i < 3; i++) fireEvent.click(button(/Tap the coop/));
    expect(loadLocalSave(localStorage)).toBeNull();

    advance(AUTOSAVE_MS);
    // 1.05 + 1.1 + 1.15 with the combo bar
    expect(loadLocalSave(localStorage)?.save.eggs).toBeCloseTo(3.3);

    cleanup();
    renderGame();
    expect(screen.getByTestId('eggs')).toHaveTextContent('3.3');
    // The combo bar is not saved
    expect(screen.getByTestId('combo')).toHaveTextContent(/^Combo ×1$/);
  });

  it('saves at once when the tab is hidden or closed', () => {
    renderGame();
    fireEvent.click(button(/Tap the coop/));

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    visibility.mockRestore();
    expect(loadLocalSave(localStorage)?.save.eggs).toBeCloseTo(1.05);

    fireEvent.click(button(/Tap the coop/));
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(loadLocalSave(localStorage)?.save.eggs).toBeCloseTo(1.05 + 1.1);
  });

  it('never saves a test state over the player’s game', () => {
    renderGame('?state=level-5');
    advance(AUTOSAVE_MS);
    expect(localStorage.getItem(LOCAL_SAVE_KEY)).toBeNull();
  });

  it('Start over forgets the stored game', () => {
    renderGame();
    fireEvent.click(button(/Tap the coop/));
    advance(AUTOSAVE_MS);
    fireEvent.click(button('Start over'));
    expect(screen.getByTestId('eggs')).toHaveTextContent('0');
    expect(screen.getByTestId('time-played')).toHaveTextContent('0:00');
    expect(localStorage.getItem(LOCAL_SAVE_KEY)).toBeNull();
  });

  it.each([
    [0, '0:00'],
    [65_000, '1:05'],
    [3_725_000, '1:02:05'],
  ])('formats %i ms as %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});

describe('feeds (PBI-21, §3.8)', () => {
  // The seed of a purchase is floor(random() × 2^32), so a fixed random picks the result of the feed
  const wall = () => Date.now();
  const seedFor = (id: 'corn' | 'worm' | 'mystery', kind: 'boost' | 'nothing' | 'death') => {
    for (let seed = 0; ; seed++) if (rollFeed(id, seed).kind === kind) return seed;
  };
  const renderSeeded = (seed: number) =>
    render(
      <Prototype
        search=""
        storage={localStorage}
        now={now}
        wall={wall}
        random={() => seed / 2 ** 32}
      />,
    );
  const store = (change: Partial<ReturnType<typeof newSave>> = {}) =>
    writeLocalSave(localStorage, {
      save: { ...newSave(), eggs: 10_000, ...change },
      playedMs: 0,
      firstPrestigeAfterMs: null,
    });
  const threeChickens = {
    units: { ...newSave().units, chicken: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    bought: { chicken: 2, clicker: 0 },
  };
  const status = () => screen.getByTestId('feed-status');
  // No critical hit and no double click on a tap: the rolls are 0.9375
  const CORN_SEED = 0.9375 * 2 ** 32;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows the odds and the price of every feed before buying', () => {
    renderGame();
    expect(screen.getByRole('heading', { name: 'Feeds' })).toBeInTheDocument();
    expect(screen.getByText('100% ×2 for 60 s')).toBeInTheDocument();
    expect(screen.getByText('70% ×4 for 60 s · 30% nothing')).toBeInTheDocument();
    expect(
      screen.getByText(
        '50% ×10 for 60 s · 35% nothing · 15% a random chicken dies (never the last)',
      ),
    ).toBeInTheDocument();
    // 20, 80 and 210 seconds of R = 1 × (0 + 5) at the start; no eggs yet
    expect(button('Buy · 100 eggs: Corn')).toBeDisabled();
    expect(button('Buy · 400 eggs: Worm')).toBeDisabled();
    expect(button('Buy · 1K eggs: Mystery Feed')).toBeDisabled();
    expect(status()).toHaveTextContent('No feed working.');
  });

  it('Corn: pays, works for 60 s, then a cooldown of 3 minutes, and only then another feed', () => {
    store();
    renderSeeded(CORN_SEED);
    fireEvent.click(button('Buy · 100 eggs: Corn'));
    expect(status()).toHaveTextContent('Corn · ×2 · 1:00 left');
    expect(screen.getByTestId('eggs')).toHaveTextContent('9.9K');
    // One feed at a time
    expect(button('Buy · 400 eggs: Worm')).toBeDisabled();

    advance(30_000);
    expect(status()).toHaveTextContent('Corn · ×2 · 0:30 left');
    advance(31_000);
    expect(status()).toHaveTextContent('Next feed in 2:59');
    expect(button('Buy · 400 eggs: Worm')).toBeDisabled();

    advance(179_000);
    expect(status()).toHaveTextContent('No feed working.');
    expect(button('Buy · 400 eggs: Worm')).toBeEnabled();
  });

  it('doubles a tap while the feed works', () => {
    store();
    renderSeeded(CORN_SEED);
    fireEvent.click(button('Buy · 100 eggs: Corn'));
    advance(1_000);
    fireEvent.click(button(/Tap the coop/));
    // T = 1, the first tap of the combo bar ×1.05, the feed ×2
    expect(screen.getByText('+2.1 Eggs')).toBeInTheDocument();
  });

  it('a death is saved before it is shown, and reloading does not roll again', () => {
    const seed = seedFor('mystery', 'death');
    store(threeChickens);
    renderSeeded(seed);
    fireEvent.click(button('Buy · 3.1K eggs: Mystery Feed'));
    expect(status()).toHaveTextContent('Mystery Feed · a Level 1 chicken died · 1:00 left');
    expect(screen.getByRole('heading', { name: 'Coop 2/50' })).toBeInTheDocument();

    // Already in the browser's storage, without waiting for the 15 s autosave
    const saved = loadLocalSave(localStorage)!.save;
    expect(saved.feed.active?.seed).toBe(seed);
    expect(saved.units.chicken[0]).toBe(2);

    // Opening the game again: the same feed, the same seed, the same dead chicken
    cleanup();
    renderSeeded(0.5 * 2 ** 32);
    expect(screen.getByRole('heading', { name: 'Coop 2/50' })).toBeInTheDocument();
    expect(status()).toHaveTextContent('Mystery Feed · bad luck · 1:00 left');
    expect(button('Buy · 2.1K eggs: Mystery Feed')).toBeDisabled();
    expect(loadLocalSave(localStorage)!.save.feed.active?.seed).toBe(seed);
  });

  it('the last chicken is spared, but the feed is still paid', () => {
    store();
    renderSeeded(seedFor('mystery', 'death'));
    fireEvent.click(button('Buy · 1K eggs: Mystery Feed'));
    expect(status()).toHaveTextContent('Mystery Feed · your last chicken is spared · 1:00 left');
    expect(screen.getByRole('heading', { name: 'Coop 1/50' })).toBeInTheDocument();
    expect(screen.getByTestId('eggs')).toHaveTextContent('8.9K');
  });

  it('a Worm that does nothing says so, and a reload shows the same', () => {
    store();
    renderSeeded(seedFor('worm', 'nothing'));
    fireEvent.click(button('Buy · 400 eggs: Worm'));
    expect(status()).toHaveTextContent('Worm · nothing happened · 1:00 left');
    cleanup();
    renderSeeded(0.5 * 2 ** 32);
    expect(status()).toHaveTextContent('Worm · nothing happened · 1:00 left');
  });

  it('the cooldown keeps running while the page is closed', () => {
    store();
    renderSeeded(CORN_SEED);
    fireEvent.click(button('Buy · 100 eggs: Corn'));
    cleanup();
    // Closed for 10 minutes
    vi.advanceTimersByTime(600_000);
    renderSeeded(CORN_SEED);
    expect(status()).toHaveTextContent('No feed working.');
    expect(button('Buy · 100 eggs: Corn')).toBeEnabled();
  });
});

describe('2-for-1 chances (PBI-19, §4.1)', () => {
  // The upgrades are bought up to the last tier: 20% for a purchase and 10% for a merge
  const full = { chickenDoubleBuy: 10, chickenDoubleMerge: 10, clickerDoubleBuy: 10 };
  const renderRandom = (random: () => number) =>
    render(<Prototype search="" storage={localStorage} now={now} random={random} />);
  const store = (change: Partial<ReturnType<typeof newSave>>) =>
    writeLocalSave(localStorage, {
      save: { ...newSave(), ...change },
      playedMs: 0,
      firstPrestigeAfterMs: null,
    });

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('a lucky Buy ×1 gives 2 chickens for one price, an unlucky one gives 1', () => {
    store({ eggs: 100, upgrades: full });
    renderRandom(() => 0.05);
    fireEvent.click(button('Buy ×1 · 5'));
    expect(screen.getByRole('heading', { name: 'Coop 3/50' })).toBeInTheDocument();
    expect(screen.getByTestId('eggs')).toHaveTextContent('95');
    // The next price is the second one (20), not the third: the bonus chicken is not a purchase
    expect(button(/^Buy ×1 · 20$/)).toBeInTheDocument();
    cleanup();

    renderRandom(() => 0.5);
    fireEvent.click(button('Buy ×1 · 5'));
    expect(screen.getByRole('heading', { name: 'Coop 2/50' })).toBeInTheDocument();
  });

  it('Max rolls every purchase', () => {
    // The eggs for exactly 3 purchases (5 + 20 + 46), all lucky: 1 + 6 chickens
    store({ eggs: 71, upgrades: full });
    renderRandom(() => 0.05);
    expect(button('Max · 3')).toBeEnabled();
    fireEvent.click(button('Max · 3'));
    expect(screen.getByRole('heading', { name: 'Coop 7/50' })).toBeInTheDocument();
    expect(screen.getByTestId('eggs')).toHaveTextContent('0');
  });

  it('a lucky Merge gives 2 chickens of the level', () => {
    const chicken = [3, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    store({ units: { ...newSave().units, chicken }, upgrades: full });
    renderRandom(() => 0.05);
    fireEvent.click(button('Merge into Level 2'));
    expect(screen.getByRole('heading', { name: 'Coop 2/50' })).toBeInTheDocument();
    expect(screen.getByText('Lv 2').closest('tr')).toHaveTextContent('Lv 22');
    cleanup();

    renderRandom(() => 0.5);
    fireEvent.click(button('Merge into Level 2'));
    expect(screen.getByRole('heading', { name: 'Coop 1/50' })).toBeInTheDocument();
  });

  it('the auto-clickers have their own chance', () => {
    store({ eggs: 100, upgrades: { clickerDoubleBuy: 10 } });
    renderRandom(() => 0.05);
    fireEvent.click(button('Buy clickers ×1 · 45'));
    expect(screen.getByRole('heading', { name: 'Auto-clickers 2/25' })).toBeInTheDocument();
  });
});
