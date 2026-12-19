// PBI-36: the React side of the coop creates the game once, sends the chickens and passes taps on.
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  CoopView,
  createPhaserCoop,
  type CoopGame,
  type CoopOptions,
  type CreateCoopGame,
} from './CoopView';

const games: Array<{ config: Record<string, unknown>; destroy: ReturnType<typeof vi.fn> }> = [];
const scenes: Array<{
  options: { onTap: () => void };
  setChickens: ReturnType<typeof vi.fn>;
  setClickers: ReturnType<typeof vi.fn>;
  showClick: ReturnType<typeof vi.fn>;
}> = [];

vi.mock('phaser', () => ({
  default: {
    AUTO: 0,
    Scale: { FIT: 3, CENTER_BOTH: 1 },
    Game: class {
      destroy = vi.fn();
      constructor(config: Record<string, unknown>) {
        games.push({ config, destroy: this.destroy });
      }
    },
  },
}));

vi.mock('./CoopScene', () => ({
  CoopScene: class {
    setChickens = vi.fn();
    setClickers = vi.fn();
    showClick = vi.fn();
    constructor(public options: { onTap: () => void }) {
      scenes.push(this);
    }
  },
}));

function fakeCreate() {
  const game: CoopGame = {
    setChickens: vi.fn(),
    setClickers: vi.fn(),
    showClick: vi.fn(),
    destroy: vi.fn(),
  };
  let options: CoopOptions | null = null;
  const create: CreateCoopGame = vi.fn((_parent, o) => {
    options = o;
    return game;
  });
  return { game, create, options: () => options! };
}

describe('the coop view (PBI-36)', () => {
  it('creates the game once, sends the chickens when they change and destroys the game on unmount', () => {
    const { game, create } = fakeCreate();
    const first = [1, 0, 0];
    const { rerender, unmount } = render(
      <CoopView
        chickens={first}
        clickers={[]}
        clickerIntervalMs={10_000}
        onTap={() => undefined}
        onClickerTap={() => undefined}
        random={() => 0}
        create={create}
      />,
    );
    rerender(
      <CoopView
        chickens={first}
        clickers={[]}
        clickerIntervalMs={10_000}
        onTap={() => undefined}
        onClickerTap={() => undefined}
        random={() => 0}
        create={create}
      />,
    );
    expect(create).toHaveBeenCalledOnce();
    expect(game.setChickens).toHaveBeenCalledTimes(1);
    expect(game.setClickers).toHaveBeenCalledWith([], 10_000);
    rerender(
      <CoopView
        chickens={[2, 0, 0]}
        clickers={[]}
        clickerIntervalMs={10_000}
        onTap={() => undefined}
        onClickerTap={() => undefined}
        random={() => 0}
        create={create}
      />,
    );
    expect(game.setChickens).toHaveBeenLastCalledWith([2, 0, 0]);
    unmount();
    expect(game.destroy).toHaveBeenCalledOnce();
  });

  it('always passes a tap to the latest handler', () => {
    const { create, options } = fakeCreate();
    const before = vi.fn();
    const after = vi.fn();
    const clicker = vi.fn();
    const { rerender } = render(
      <CoopView
        chickens={[]}
        clickers={[]}
        clickerIntervalMs={10_000}
        onTap={before}
        onClickerTap={() => undefined}
        random={() => 0}
        create={create}
      />,
    );
    rerender(
      <CoopView
        chickens={[]}
        clickers={[]}
        clickerIntervalMs={10_000}
        onTap={after}
        onClickerTap={clicker}
        random={() => 0.3}
        create={create}
      />,
    );
    options().onTap();
    expect(after).toHaveBeenCalledOnce();
    expect(before).not.toHaveBeenCalled();
    expect(options().random()).toBe(0.3);
    options().onClickerTap();
    expect(clicker).toHaveBeenCalledOnce();
  });
});

describe('the Phaser coop', () => {
  it('starts a 240×240 pixel-art game with the scene and hands over chickens sent before it is ready', async () => {
    const parent = document.createElement('div');
    const coop = createPhaserCoop(parent, {
      onTap: () => undefined,
      onClickerTap: () => undefined,
      random: () => 0,
    });
    coop.setChickens([4]);
    coop.setClickers([2], 5_000);
    await vi.waitFor(() => expect(games).toHaveLength(1));
    // The coop with room for the clicker ring around it
    expect(games[0]!.config).toMatchObject({ parent, width: 420, height: 420, pixelArt: true });
    expect(scenes[0]!.setClickers).toHaveBeenCalledWith([2], 5_000);
    expect(scenes[0]!.setChickens).toHaveBeenCalledWith([4]);
    coop.setChickens([5]);
    expect(scenes[0]!.setChickens).toHaveBeenLastCalledWith([5]);
    coop.setClickers([3], 10_000);
    expect(scenes[0]!.setClickers).toHaveBeenLastCalledWith([3], 10_000);
    coop.showClick({ eggs: 4, critical: true, double: false });
    expect(scenes[0]!.showClick).toHaveBeenCalledWith({ eggs: 4, critical: true, double: false });
    coop.destroy();
    expect(games[0]!.destroy).toHaveBeenCalledWith(true);
  });

  it('does not start when it is destroyed before Phaser has loaded', async () => {
    const before = games.length;
    const coop = createPhaserCoop(document.createElement('div'), {
      onTap: () => undefined,
      onClickerTap: () => undefined,
      random: () => 0,
    });
    coop.destroy();
    await new Promise((done) => setTimeout(done, 20));
    expect(games).toHaveLength(before);
  });
});

describe('the click effects (PBI-40)', () => {
  it('shows the effects of each new manual click once', () => {
    const { game, create } = fakeCreate();
    const props = {
      chickens: [1],
      clickers: [],
      clickerIntervalMs: 10_000,
      onTap: () => undefined,
      onClickerTap: () => undefined,
      random: () => 0,
      create,
    };
    const { rerender } = render(<CoopView {...props} lastClick={null} />);
    expect(game.showClick).not.toHaveBeenCalled();
    const click = { eggs: 3, critical: true, double: true };
    rerender(<CoopView {...props} lastClick={click} />);
    rerender(<CoopView {...props} lastClick={click} />);
    expect(game.showClick).toHaveBeenCalledOnce();
    expect(game.showClick).toHaveBeenCalledWith(click);
  });

  it('logs an effect that fails instead of breaking the screen', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const before = scenes.length;
    const coop = createPhaserCoop(document.createElement('div'), {
      onTap: () => undefined,
      onClickerTap: () => undefined,
      random: () => 0,
    });
    await vi.waitFor(() => expect(scenes.length).toBe(before + 1));
    scenes.at(-1)!.showClick.mockImplementation(() => {
      throw new Error('texture');
    });
    expect(() => coop.showClick({ eggs: 1, critical: true, double: false })).not.toThrow();
    expect(error).toHaveBeenCalledOnce();
    coop.destroy();
    error.mockRestore();
  });

  it('drops a click sent while Phaser is still loading', () => {
    const coop = createPhaserCoop(document.createElement('div'), {
      onTap: () => undefined,
      onClickerTap: () => undefined,
      random: () => 0,
    });
    expect(() => coop.showClick({ eggs: 1, critical: false, double: false })).not.toThrow();
    coop.destroy();
  });
});
