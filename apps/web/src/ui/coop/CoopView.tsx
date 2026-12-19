// The React side of the Phaser coop: creates the game once in its box and passes the chickens and auto-clickers of
// the save and the taps between React and the scene. Pixel art is drawn sharp (pixelArt: true).
import { useEffect, useRef } from 'react';
import type { ClickResult, LevelCounts } from '@chicken-farm/shared';
import { WORLD_SIZE } from './ring';

export interface CoopGame {
  setChickens: (counts: LevelCounts) => void;
  setClickers: (counts: LevelCounts, intervalMs: number) => void;
  /** Effects of a manual click; dropped while the scene is loading */
  showClick: (result: ClickResult) => void;
  destroy: () => void;
}

export interface CoopOptions {
  onTap: () => void;
  onClickerTap: () => void;
  random: () => number;
}

export type CreateCoopGame = (parent: HTMLElement, options: CoopOptions) => CoopGame;

/** Creates the real Phaser game; loaded on demand so the rest of the screen does not wait for Phaser */
export const createPhaserCoop: CreateCoopGame = (parent, options) => {
  let destroyed = false;
  let game: { destroy: (removeCanvas: boolean) => void } | null = null;
  let scene: Omit<CoopGame, 'destroy'> | null = null;
  // What the scene should show once it exists
  const pending = { chickens: [] as LevelCounts, clickers: [] as LevelCounts, intervalMs: 10_000 };
  // The texts of the scene ("+N", "Critical!") are drawn in Pixelify Sans, so it is loaded before the scene starts
  const font = document.fonts?.load("14px 'Pixelify Sans'").catch(() => []) ?? Promise.resolve([]);
  void Promise.all([import('phaser'), import('./CoopScene'), font]).then(
    ([{ default: Phaser }, { CoopScene }]) => {
      if (destroyed) return;
      const coop = new CoopScene(options);
      coop.setChickens(pending.chickens);
      coop.setClickers(pending.clickers, pending.intervalMs);
      scene = coop;
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent,
        width: WORLD_SIZE,
        height: WORLD_SIZE,
        transparent: true,
        pixelArt: true,
        roundPixels: true,
        // Several fingers can tap at once on a phone
        input: { activePointers: 3 },
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        scene: coop,
      });
    },
  );
  return {
    setChickens: (counts) => {
      pending.chickens = counts;
      scene?.setChickens(counts);
    },
    setClickers: (counts, intervalMs) => {
      Object.assign(pending, { clickers: counts, intervalMs });
      scene?.setClickers(counts, intervalMs);
    },
    showClick: (result) => {
      // An effect that fails must never take the game screen down with it
      try {
        scene?.showClick(result);
      } catch (error) {
        console.error('Click effect failed:', error);
      }
    },
    destroy: () => {
      destroyed = true;
      game?.destroy(true);
    },
  };
};

export interface CoopViewProps {
  chickens: LevelCounts;
  clickers: LevelCounts;
  /** Milliseconds between two clicks of an auto-clicker */
  clickerIntervalMs: number;
  /** The last manual click; a new one shows its effects */
  lastClick?: ClickResult | null;
  onTap: () => void;
  onClickerTap: () => void;
  random: () => number;
  /** Replaced in tests, where there is no canvas */
  create?: CreateCoopGame;
}

export function CoopView({
  chickens,
  clickers,
  clickerIntervalMs,
  lastClick = null,
  onTap,
  onClickerTap,
  random,
  create = createPhaserCoop,
}: CoopViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const game = useRef<CoopGame | null>(null);
  // The scene keeps the first callbacks; these refs let them always reach the latest ones
  const latest = useRef({ onTap, onClickerTap, random });
  useEffect(() => {
    latest.current = { onTap, onClickerTap, random };
  });

  useEffect(() => {
    const created = create(box.current!, {
      onTap: () => latest.current.onTap(),
      onClickerTap: () => latest.current.onClickerTap(),
      random: () => latest.current.random(),
    });
    game.current = created;
    return () => {
      created.destroy();
      game.current = null;
    };
  }, [create]);

  useEffect(() => {
    game.current?.setChickens(chickens);
  }, [chickens]);

  useEffect(() => {
    game.current?.setClickers(clickers, clickerIntervalMs);
  }, [clickers, clickerIntervalMs]);

  useEffect(() => {
    if (lastClick) game.current?.showClick(lastClick);
  }, [lastClick]);

  return <div ref={box} className="coop-view" data-testid="coop-view" />;
}
