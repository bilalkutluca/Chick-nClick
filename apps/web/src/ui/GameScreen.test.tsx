// PBI-35: the side and bottom layouts, the top bar and the combo bar (GDD §1).
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { formatAmount } from '@chicken-farm/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newPrototype, prototypeReducer } from '../engine/prototype';
import { testState } from '../engine/test-states';
import type { CloudApi } from '../services/cloud-api';
import { fakeApi, ok, refused, session, unreachable } from '../test/cloud-fakes';
import type { CreateCoopGame } from './coop/CoopView';
import { GameScreen } from './GameScreen';
import { layoutFor } from './useLayout';

/** A window of the given size that can be resized */
function fakeWindow(width: number, height: number) {
  const win = Object.assign(new EventTarget(), { innerWidth: width, innerHeight: height });
  const resize = (w: number, h: number) =>
    act(() => {
      win.innerWidth = w;
      win.innerHeight = h;
      win.dispatchEvent(new Event('resize'));
    });
  return { win: win as unknown as Window, resize };
}

/** The coop without Phaser (jsdom has no canvas): it records the taps handler and the chickens it gets */
const coop = {
  onTap: () => undefined as void,
  onClickerTap: () => undefined as void,
  random: () => 0,
  chickens: [] as readonly number[],
  clickers: [] as readonly number[],
  intervalMs: 0,
  shown: [] as unknown[],
};
const fakeCoop: CreateCoopGame = (_parent, options) => {
  coop.onTap = options.onTap;
  coop.onClickerTap = options.onClickerTap;
  coop.random = options.random;
  return {
    setChickens: (counts) => (coop.chickens = counts),
    setClickers: (counts, intervalMs) => {
      coop.clickers = counts;
      coop.intervalMs = intervalMs;
    },
    showClick: (result) => coop.shown.push(result),
    destroy: () => undefined,
  };
};

/** The monotonic clock of the screen; tests move it forward */
let time = 1000;
afterEach(() => {
  time = 1000;
  vi.useRealTimers();
});

const open = (width: number, height: number, search = '', cloudApi: CloudApi | null = null) => {
  const { win, resize } = fakeWindow(width, height);
  render(
    <GameScreen
      search={search}
      storage={null}
      now={() => time}
      wall={() => 0}
      random={() => 0.99}
      win={win}
      createCoop={fakeCoop}
      sceneRandom={() => 0.25}
      cloudApi={cloudApi}
    />,
  );
  return resize;
};

describe('the layout (PBI-35)', () => {
  it('is the side layout when the width is greater than the height, otherwise the bottom layout', () => {
    expect(layoutFor(1280, 720)).toBe('side');
    expect(layoutFor(390, 844)).toBe('bottom');
    expect(layoutFor(800, 800)).toBe('bottom');
  });

  it('follows the window when it is resized or the phone is turned', () => {
    const resize = open(1280, 720);
    expect(screen.getByTestId('game')).toHaveAttribute('data-layout', 'side');
    resize(390, 844);
    expect(screen.getByTestId('game')).toHaveAttribute('data-layout', 'bottom');
    resize(844, 390);
    expect(screen.getByTestId('game')).toHaveAttribute('data-layout', 'side');
  });
});

describe('the top bar (PBI-35)', () => {
  it('shows eggs, income per second, golden eggs, the player level with its XP bar, prestige and menu', () => {
    open(1280, 720, '?state=clicker-upgrades');
    const bar = screen.getByRole('banner');
    expect(within(bar).getByTestId('eggs')).toHaveTextContent('0');
    // One Level 5 auto-clicker: power 256, a click every 10 s, expected click 1.122 → 28.7 eggs a second
    expect(within(bar).getByTestId('income')).toHaveTextContent('+28.7/s');
    expect(within(bar).getByTestId('golden-eggs')).toHaveTextContent('4K');
    expect(within(bar).getByTestId('player-level')).toHaveTextContent('Lv 3');
    expect(within(bar).getByRole('progressbar', { name: 'XP to level 4' })).toHaveAttribute(
      'aria-valuetext',
      '3K of 9K XP',
    );
    expect(within(bar).getByRole('button', { name: 'Menu' })).toBeInTheDocument();
  });

  it('keeps the prestige icon plain when no prestige is possible', () => {
    open(1280, 720);
    const plain = screen.getByRole('button', { name: 'Prestige' });
    expect(plain).toHaveAttribute('data-ready', 'false');
    expect(plain).not.toHaveClass('is-glow');
    // The prestige button opens its confirmation (PBI-41); the menu is not wired yet (PBI-43)
    expect(plain).not.toHaveAttribute('aria-disabled');
    // The menu works since PBI-43
    expect(screen.getByRole('button', { name: 'Menu' })).not.toHaveAttribute('aria-disabled');
  });

  it('keeps it plain with enough XP but no Level 6 chicken this round', () => {
    open(1280, 720, '?state=level-5');
    expect(screen.getByRole('button', { name: 'Prestige' })).toHaveAttribute('data-ready', 'false');
  });

  it('turns the prestige icon on with a Level 6 chicken and enough XP', () => {
    open(1280, 720, '?state=feeds');
    const ready = screen.getByRole('button', { name: /^Prestige: \+\d+ points$/ });
    expect(ready).toHaveAttribute('data-ready', 'true');
    expect(ready).toHaveClass('is-glow', 'pbtn--royal');
    expect(ready.querySelector('img')!.getAttribute('src')).toMatch(/prestige_icon_glow/);
  });
});

describe('the combo bar (PBI-35)', () => {
  it('is vertical next to the ring in the side layout and horizontal under it in the bottom layout', () => {
    const resize = open(1280, 720);
    expect(screen.getByRole('meter', { name: 'Combo' })).toHaveAttribute(
      'aria-orientation',
      'vertical',
    );
    resize(390, 844);
    expect(screen.getByRole('meter', { name: 'Combo' })).toHaveAttribute(
      'aria-orientation',
      'horizontal',
    );
  });

  it('fills with taps on the coop and shows the multiplier', () => {
    open(1280, 720);
    expect(screen.getByTestId('combo')).toHaveTextContent('×1');
    const coop = screen.getByRole('button', { name: /^Coop/ });
    for (let i = 0; i < 5; i++) fireEvent.click(coop);
    expect(
      Number(screen.getByRole('meter', { name: 'Combo' }).getAttribute('aria-valuenow')),
    ).toBeGreaterThan(0);
    // The same five clicks on the engine: no critical hit or double click with rolls of 0.99
    let expected = newPrototype();
    for (let i = 0; i < 5; i++)
      expected = prototypeReducer(expected, {
        type: 'click',
        now: 1000,
        rolls: [0.99, 0.99],
        at: 0,
      });
    expect(screen.getByTestId('eggs')).toHaveTextContent(formatAmount(expected.game.save.eggs));
  });

  it('drains as time passes without a tap', () => {
    vi.useFakeTimers();
    open(1280, 720);
    const coop = screen.getByRole('button', { name: /^Coop/ });
    for (let i = 0; i < 5; i++) fireEvent.click(coop);
    const meter = () =>
      Number(screen.getByRole('meter', { name: 'Combo' }).getAttribute('aria-valuenow'));
    expect(meter()).toBeGreaterThan(0);
    time += 30_000;
    act(() => vi.advanceTimersByTime(300));
    expect(meter()).toBe(0);
  });
});

describe('the coop (PBI-36)', () => {
  it('gets the chickens of the save and turns a tap into a click', () => {
    open(1280, 720, '?state=coop-49');
    expect(coop.chickens.reduce((a, b) => a + b, 0)).toBe(49);
    act(() => coop.onTap());
    expect(screen.getByTestId('eggs')).not.toHaveTextContent(/^0$/);
  });

  it('wanders with its own randomness, never with the rolls of the game', () => {
    open(1280, 720);
    expect(coop.random()).toBe(0.25);
  });

  it('can be tapped with the keyboard through the coop button', () => {
    open(1280, 720);
    fireEvent.click(screen.getByRole('button', { name: 'Coop 1/50' }));
    expect(
      Number(screen.getByRole('meter', { name: 'Combo' }).getAttribute('aria-valuenow')),
    ).toBeGreaterThan(0);
  });
});

describe('the clicker ring (PBI-38)', () => {
  it('gets the auto-clickers and their interval, and a tap on one opens the Clickers tab', () => {
    open(1280, 720, '?state=clicker-levels');
    expect(coop.clickers.reduce((a, b) => a + b, 0)).toBe(12);
    expect(coop.intervalMs).toBe(10_000);
    expect(screen.getByRole('tab', { name: 'Chickens' })).toHaveAttribute('aria-selected', 'true');
    act(() => coop.onClickerTap());
    expect(screen.getByRole('tab', { name: 'Clickers' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('the click effects (PBI-40 AC 2)', () => {
  it('sends each manual click to the coop for its egg, "+N" and critical burst', () => {
    open(1280, 720);
    coop.shown = [];
    act(() => coop.onTap());
    expect(coop.shown).toHaveLength(1);
    // One Level 1 chicken with the first bit of combo, no critical hit or double click with rolls of 0.99
    expect(coop.shown[0]).toMatchObject({ critical: false, double: false });
    expect((coop.shown[0] as { eggs: number }).eggs).toBeGreaterThanOrEqual(1);
  });
});

describe('the farm server (PBI-34)', () => {
  const api = (over: Partial<CloudApi>) => fakeApi(over) as CloudApi;

  it('says "Farm server offline" in a strip under the top bar and stays playable', async () => {
    open(1280, 720, '', api({ openSession: () => Promise.resolve(unreachable) }));
    const strip = await screen.findByTestId('server-offline');
    expect(strip).toHaveTextContent('Farm server offline');
    // The strip shares the strip row of the grid; it does not float over the game
    expect(strip.parentElement).toHaveClass('strips');
    fireEvent.click(screen.getByRole('button', { name: 'Coop 1/50' }));
    expect(screen.getByRole('meter', { name: 'Combo' })).toBeInTheDocument();
  });

  it('has no strip while the server answers', async () => {
    const server = fakeApi();
    open(1280, 720, '', server as CloudApi);
    await act(async () => {
      await Promise.resolve();
    });
    expect(server.openSession).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('server-offline')).not.toBeInTheDocument();
  });

  it('shows the return summary of the server, and Collect closes it (§5.2)', async () => {
    const offline = { seconds: 14_400, eggs: 40_392, goldenEggs: 30 };
    open(1280, 720, '', api({ openSession: () => Promise.resolve(ok(session({ offline }))) }));
    expect(await screen.findByTestId('offline-eggs')).toHaveTextContent('40.3K');
    fireEvent.click(screen.getByRole('button', { name: 'Collect' }));
    expect(screen.queryByTestId('offline-eggs')).not.toBeInTheDocument();
  });

  it('says the game was opened on another device when the server refuses a save, and Continue here opens again', async () => {
    const server = fakeApi({ putSave: () => Promise.resolve(refused('SESSION_REPLACED')) });
    open(1280, 720, '', server as CloudApi);
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Coop 1/50' }));
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    const dialog = await screen.findByRole('dialog', { name: 'Opened on another device' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue here' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(server.openSession).toHaveBeenCalledTimes(2);
  });
});

describe('achievements on the game screen (PBI-42)', () => {
  it('opens the list with ?popup=achievements, for testing until the menu of PBI-43 has it', () => {
    open(1280, 800, '?popup=achievements');
    expect(screen.getByRole('dialog', { name: 'Achievements' })).toHaveTextContent(
      '0 of 24 unlocked',
    );
  });
});

describe('log in on the game screen (PBI-43)', () => {
  it('opens the login window with ?popup=login, for testing until the menu has it', () => {
    open(1280, 800, '?popup=login');
    expect(screen.getByRole('dialog', { name: 'Log in' })).toHaveTextContent('Username or e-mail');
  });
});

describe('the menu and the settings (PBI-43)', () => {
  const settle = () =>
    act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  const saved = { id: 'u1', username: 'Hen_1', guest: false };
  const menu = () => fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
  const pick = (name: string) =>
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name }),
    );

  it('opens from the top bar with the five screens of the design (AC 1)', () => {
    open(1280, 800);
    menu();
    const nav = within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('navigation');
    expect(
      within(nav)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Leaderboard', 'Friends', 'Achievements', 'Account', 'Settings']);
  });

  it.each([
    ['Leaderboard', 'Leaderboard'],
    ['Friends', 'Friends'],
    ['Achievements', 'Achievements'],
    ['Account', 'Account'],
    ['Settings', 'Settings'],
  ])('opens %s in its place', (item, title) => {
    open(1280, 800);
    menu();
    pick(item);
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
  });

  it('switches sound effects, music and hints separately, in the save (AC 2, AC 3)', () => {
    open(1280, 800);
    menu();
    pick('Settings');
    const settings = screen.getByRole('dialog', { name: 'Settings' });
    const sound = within(settings).getByRole('switch', { name: 'Sound effects' });
    const music = within(settings).getByRole('switch', { name: 'Music' });
    const hints = within(settings).getByRole('switch', { name: 'Hints' });
    expect([sound, music, hints].map((s) => (s as HTMLInputElement).checked)).toEqual([
      true,
      true,
      true,
    ]);
    fireEvent.click(music);
    fireEvent.click(hints);
    // Closed and opened again: the switches come from the save
    fireEvent.click(within(settings).getByRole('button', { name: 'Close' }));
    menu();
    pick('Settings');
    const again = screen.getByRole('dialog', { name: 'Settings' });
    expect(
      ['Sound effects', 'Music', 'Hints'].map(
        (name) => (within(again).getByRole('switch', { name }) as HTMLInputElement).checked,
      ),
    ).toEqual([true, false, false]);
    expect(within(again).getByTestId('legal-links')).toHaveTextContent('Privacy policy');
  });

  it('gives a guest Save account, Log in and Delete account, but not Log out', async () => {
    open(1280, 800, '', fakeApi() as CloudApi);
    await settle();
    menu();
    pick('Account');
    const account = screen.getByRole('dialog', { name: 'Account' });
    expect(within(account).getByTestId('account-name')).toHaveTextContent('Guest');
    expect(within(account).getByRole('button', { name: 'Log out' })).toBeDisabled();
    fireEvent.click(within(account).getByRole('button', { name: 'Save account' }));
    expect(screen.getByRole('dialog', { name: 'Save your account' })).toBeInTheDocument();
  });

  it.each([
    ['Log in', 'Log in'],
    ['Delete account', 'Delete account'],
  ])('opens %s from the settings', async (button, title) => {
    open(1280, 800, '', fakeApi() as CloudApi);
    await settle();
    menu();
    pick('Settings');
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', {
        name: button,
      }),
    );
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
  });

  it('logs a saved account out from the settings, and says so when it cannot', async () => {
    const server = fakeApi({
      openSession: () => Promise.resolve(ok(session({ user: saved }))),
      logout: () => Promise.resolve(unreachable),
    });
    open(1280, 800, '', server as CloudApi);
    await settle();
    menu();
    pick('Settings');
    const settings = screen.getByRole('dialog', { name: 'Settings' });
    expect(within(settings).getByTestId('account-name')).toHaveTextContent('Hen_1');
    expect(
      within(settings).queryByRole('button', { name: 'Save account' }),
    ).not.toBeInTheDocument();
    fireEvent.click(within(settings).getByRole('button', { name: 'Log out' }));
    await settle();
    expect(server.logout).toHaveBeenCalled();
    expect(within(settings).getByRole('alert')).toHaveTextContent('you are still logged in');
  });

  it('keeps the account buttons off while the server cannot be reached', async () => {
    open(1280, 800, '', fakeApi({ openSession: () => Promise.resolve(unreachable) }) as CloudApi);
    await settle();
    menu();
    pick('Account');
    const account = screen.getByRole('dialog', { name: 'Account' });
    expect(account).toHaveTextContent('cannot be reached');
    for (const name of ['Save account', 'Log in', 'Delete account'])
      expect(within(account).getByRole('button', { name })).toBeDisabled();
  });
});

describe('the contextual hints (PBI-44, GDD §1)', () => {
  const tab = (name: string) => screen.getByRole('tab', { name });

  it('puts a pulsing hand on the coop in a new game, gone after the first taps', () => {
    open(1280, 800);
    expect(screen.getByTestId('hint-tap-coop')).toHaveTextContent('Tap the coop');
    const coop = screen.getByRole('button', { name: /^Coop / });
    for (let i = 0; i < 3; i += 1) fireEvent.click(coop);
    expect(screen.queryByTestId('hint-tap-coop')).not.toBeInTheDocument();
  });

  it('explains the first golden eggs, and See upgrades opens the Upgrades tab', () => {
    open(1280, 800, '?state=hints');
    const window = screen.getByRole('dialog', { name: 'Golden eggs!' });
    expect(window).toHaveTextContent('Spend them on permanent upgrades. They stay after prestige!');
    fireEvent.click(within(window).getByRole('button', { name: 'See upgrades' }));
    expect(screen.queryByRole('dialog', { name: 'Golden eggs!' })).not.toBeInTheDocument();
    expect(tab('Upgrades')).toHaveAttribute('aria-selected', 'true');
  });

  it('lights the Buy button, the first Merge with its tip and the Clickers tab, each until it is used', () => {
    open(1280, 800, '?state=hints');
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Golden eggs!' })).getByRole('button', {
        name: 'See upgrades',
      }),
    );
    fireEvent.click(tab('Chickens'));
    const buy = screen.getByRole('button', { name: /^Buy ×1 · .* chickens$/ });
    const merge = screen.getByRole('button', { name: 'Merge chickens into Level 2' });
    expect(buy).toHaveClass('is-glow');
    expect(merge).toHaveClass('is-glow');
    expect(screen.getByTestId('hint-first-merge')).toHaveTextContent('Merge them!');
    expect(tab('Clickers')).toHaveClass('is-glow');
    fireEvent.click(merge);
    expect(screen.queryByTestId('hint-first-merge')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Buy ×1 · .* chickens$/ }));
    expect(screen.getByRole('button', { name: /^Buy ×1 · .* chickens$/ })).not.toHaveClass(
      'is-glow',
    );
    fireEvent.click(tab('Clickers'));
    expect(tab('Clickers')).not.toHaveClass('is-glow');
  });

  it('shows no hint once they are turned off in the settings', () => {
    open(1280, 800);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(
      within(
        within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('navigation'),
      ).getByRole('button', { name: 'Settings' }),
    );
    fireEvent.click(screen.getByRole('switch', { name: 'Hints' }));
    expect(screen.queryByTestId('hint-tap-coop')).not.toBeInTheDocument();
  });
});

describe('the hints after the review of #104', () => {
  const firstGame = () => {
    // The game of ?state=hints, as the cloud's save: level 2, its golden eggs, 3 Level 1 chickens, eggs for a clicker
    const save = testState('hints')!.game.save;
    return save;
  };
  const settle = () =>
    act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

  it('keeps the golden-egg window for after the return summary', async () => {
    const offline = { seconds: 3_600, eggs: 10, goldenEggs: 2 };
    open(
      1280,
      800,
      '',
      fakeApi({
        openSession: () => Promise.resolve(ok(session({ save: firstGame(), offline }))),
      }) as CloudApi,
    );
    await settle();
    expect(screen.getByRole('dialog', { name: 'Welcome back!' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Golden eggs!' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Collect' }));
    expect(screen.getByRole('dialog', { name: 'Golden eggs!' })).toBeInTheDocument();
  });

  it('counts the Clickers tab as seen when it was open already as its moment came', async () => {
    let answer!: (value: Awaited<ReturnType<CloudApi['openSession']>>) => void;
    open(
      1280,
      800,
      '',
      fakeApi({ openSession: () => new Promise((resolve) => (answer = resolve)) }) as CloudApi,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Clickers' }));
    answer(ok(session({ save: firstGame() })));
    await settle();
    expect(screen.getByRole('tab', { name: 'Clickers' })).not.toHaveClass('is-glow');
  });
});

describe('the sound of the game screen (PBI-45)', () => {
  const player = () => ({
    running: false,
    unlock: vi.fn(),
    play: vi.fn(),
    setEffects: vi.fn(),
    setMusic: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    close: vi.fn(),
  });
  const openWithSound = () => {
    const audio = player();
    const { win } = fakeWindow(1280, 800);
    render(
      <GameScreen
        search=""
        storage={null}
        now={() => time}
        wall={() => 0}
        random={() => 0.99}
        win={win}
        createCoop={fakeCoop}
        sceneRandom={() => 0.25}
        cloudApi={null}
        createAudio={() => audio}
      />,
    );
    return audio;
  };

  it('waits for the first gesture, then sounds the taps of the coop', () => {
    const audio = openWithSound();
    expect(audio.unlock).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);
    expect(audio.unlock).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^Coop / }));
    expect(audio.play).toHaveBeenCalledWith('click');
  });

  it('follows the two switches of the settings, and the page being hidden', () => {
    const audio = openWithSound();
    expect(audio.setEffects).toHaveBeenLastCalledWith(true);
    expect(audio.setMusic).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(
      within(
        within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('navigation'),
      ).getByRole('button', { name: 'Settings' }),
    );
    fireEvent.click(screen.getByRole('switch', { name: 'Music' }));
    expect(audio.setMusic).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole('switch', { name: 'Sound effects' }));
    expect(audio.setEffects).toHaveBeenLastCalledWith(false);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    fireEvent(document, new Event('visibilitychange'));
    expect(audio.pause).toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    fireEvent(document, new Event('visibilitychange'));
    expect(audio.resume).toHaveBeenCalled();
  });
});
