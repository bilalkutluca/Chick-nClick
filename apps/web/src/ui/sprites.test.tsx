// PBI-37: a sprite for every level, the clicker animation data, the preview page and the licence list.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen } from '@testing-library/react';
import { BALANCE } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { SpritePreview } from './SpritePreview';
import {
  CHICKEN_FRAME,
  CHICKEN_IDLE_FRAMES,
  CHICKEN_SKINS,
  CHICKEN_SPRITES,
  CHICKEN_WALK_FRAMES,
  CLICKER_ANIMATION,
  CLICKER_IDLE,
  CLICKER_SKINS,
  CLICKER_SPRITES,
  firstIdleFrame,
  spriteOf,
} from './sprites';

const here = dirname(fileURLToPath(import.meta.url));

/** Width and height of a PNG, from its IHDR chunk */
function pngSize(file: string): [number, number] {
  const bytes = readFileSync(join(here, file));
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

describe('level visuals (PBI-37)', () => {
  it('has a different still, idle and walk sprite for each of the 10 chicken levels', () => {
    expect(CHICKEN_SPRITES).toHaveLength(BALANCE.chicken.maxLevel);
    const urls = CHICKEN_SPRITES.flatMap((s) => [s.still, s.idle, s.walk]);
    expect(new Set(urls).size).toBe(urls.length);
    expect(spriteOf('chicken', 10).skin).toBe('queen');
  });

  it('has an idle image and a hit animation sheet for each of the 5 auto-clicker levels', () => {
    expect(CLICKER_SPRITES).toHaveLength(BALANCE.clicker.maxLevel);
    const urls = CLICKER_SPRITES.flatMap((s) => [s.idle, s.sheet]);
    expect(new Set(urls).size).toBe(urls.length);
    expect(spriteOf('clicker', 1).skin).toBe('default');
  });

  it('refuses a level that does not exist', () => {
    expect(() => spriteOf('chicken', 0)).toThrow(RangeError);
    expect(() => spriteOf('chicken', 11)).toThrow(RangeError);
    expect(() => spriteOf('clicker', 6)).toThrow(RangeError);
    expect(() => spriteOf('clicker', 1.5)).toThrow(RangeError);
  });

  it('ships chicken images of 24 px frames: one still, 8 idle and 4 walk frames', () => {
    CHICKEN_SKINS.forEach((skin, i) => {
      const base = `assets/chickens/chicken_L${String(i + 1).padStart(2, '0')}_${skin}`;
      expect(pngSize(`${base}.png`)).toEqual([CHICKEN_FRAME, CHICKEN_FRAME]);
      expect(pngSize(`${base}_idle.png`)).toEqual([
        CHICKEN_FRAME * CHICKEN_IDLE_FRAMES,
        CHICKEN_FRAME,
      ]);
      expect(pngSize(`${base}_walk.png`)).toEqual([
        CHICKEN_FRAME * CHICKEN_WALK_FRAMES,
        CHICKEN_FRAME,
      ]);
    });
  });

  it('ships clicker images whose widths match the frames of the animation and idle data', () => {
    const [width, height] = CLICKER_ANIMATION.frame_size;
    const sheetFrames = CLICKER_ANIMATION.animations.at(-1)!.to + 1;
    CLICKER_SKINS.forEach((skin, i) => {
      const sprite = CLICKER_SPRITES[i]!;
      const base = `assets/clickers/clicker_L${i + 1}_${skin}`;
      expect(pngSize(`${base}_anim.png`)).toEqual([width * sheetFrames, height]);
      expect(pngSize(`${base}_idle.png`)).toEqual([width * sprite.idleFrames, height]);
    });
    // Level 1 has one idle frame; levels 2 to 5 have 9 shimmer loops of 12 frames
    expect(CLICKER_SPRITES.map((s) => s.idleFrames)).toEqual([1, 108, 108, 108, 108]);
  });

  it('describes back-to-back hit animations and idle loops with their frames inside the strips', () => {
    let next = 0;
    for (const animation of CLICKER_ANIMATION.animations) {
      expect(animation.from).toBe(next);
      expect(animation.to - animation.from + 1).toBe(animation.frames);
      expect(animation.hit_frame).toBeGreaterThanOrEqual(0);
      expect(animation.hit_frame).toBeLessThan(animation.frames);
      next = animation.to + 1;
    }
    expect(CLICKER_ANIMATION.animations).toHaveLength(9);
    // One idle loop for the end pose of each move
    expect(CLICKER_IDLE.idle_loops.map((l) => l.after)).toEqual(
      CLICKER_ANIMATION.animations.map((a) => a.id),
    );
    CLICKER_IDLE.idle_loops.forEach((loop, i) => {
      expect(loop.from).toBe(i * CLICKER_IDLE.idle_frames_per_loop);
      expect(loop.to - loop.from + 1).toBe(CLICKER_IDLE.idle_frames_per_loop);
    });
    expect(firstIdleFrame(CLICKER_SPRITES[0]!)).toBe(0);
    expect(firstIdleFrame(CLICKER_SPRITES[1]!)).toBe(96);
  });

  it('shows every level on the preview page at whole-number scales', () => {
    render(<SpritePreview />);
    for (const [scale, px] of [
      [1, 24],
      [2, 48],
    ]) {
      const images = screen
        .getByRole('region', { name: `Chickens at ${scale}×` })
        .querySelectorAll('img');
      expect(images).toHaveLength(10);
      expect(images[0]).toHaveAttribute('width', String(px));
    }
    // A clicker shows one frame of its strip: the first of the loop after the relaxed open hand
    const silver = screen.getByRole('img', { name: 'Level 2 auto-clicker (silver)' });
    expect(silver).toHaveStyle({ width: '86px', height: '88px', backgroundPosition: '-8256px 0' });
  });
});

describe('the licence list (PBI-37 AC 3)', () => {
  const list = readFileSync(join(here, 'assets/LICENSES.md'), 'utf8');
  /** The folders in the table's "Files in the game" column, e.g. apps/web/src/ui/assets/chickens/ */
  const listed = [...list.matchAll(/`(apps\/web\/src\/ui\/[^`]+\/)`/g)].map((m) => m[1]!);
  const filesIn = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? filesIn(join(dir, entry.name)) : [join(dir, entry.name)],
    );

  it('lists folders that exist', () => {
    expect(listed.length).toBeGreaterThan(0);
    for (const folder of listed) {
      expect(existsSync(join(here, folder.replace('apps/web/src/ui/', ''))), folder).toBe(true);
    }
  });

  it('names a folder for every image, font and sound the game ships', () => {
    const shipped = [...filesIn(join(here, 'assets')), ...filesIn(join(here, 'kit'))].filter((f) =>
      /\.(png|jpe?g|gif|webp|svg|ttf|otf|woff2?|mp3|ogg|wav|m4a)$/i.test(f),
    );
    expect(shipped.length).toBeGreaterThan(0);
    for (const file of shipped) {
      const path = `apps/web/src/ui/${relative(here, file).split(sep).join('/')}`;
      expect(
        listed.some((folder) => path.startsWith(folder)),
        path,
      ).toBe(true);
    }
  });

  it('gives the font its licence', () => {
    expect(list).toContain('SIL Open Font License 1.1');
  });
});
