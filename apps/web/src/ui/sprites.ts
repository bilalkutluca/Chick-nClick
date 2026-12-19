// The level visuals (GDD §3.3, PBI-37): a hand-drawn sprite per chicken and auto-clicker level. The PO chose drawn
// costumes over one tinted base sprite (decision of 20.11.2026, Design/roadmap_trivial, G-21). Sources and licences:
// assets/LICENSES.md.
import { BALANCE, type UnitKind } from '@chicken-farm/shared';
import clickerAnimation from './assets/clickers/clicker_anim.json';
import clickerIdle from './assets/clickers/clicker_idle.json';

/** Costume names of the chicken levels, Level 1 first; used for alt text and file names */
export const CHICKEN_SKINS = [
  'base',
  'brown',
  'turkish',
  'american',
  'bavarian',
  'chinese',
  'jedi',
  'priest',
  'sith',
  'queen',
] as const;

/** Names of the auto-clicker levels, Level 1 first */
export const CLICKER_SKINS = ['default', 'silver', 'gold', 'diamond', 'rainbow'] as const;

/** Chicken sprites are 24×24 art pixels; idle has 8 frames and walk 4, side by side */
export const CHICKEN_FRAME = 24;
export const CHICKEN_IDLE_FRAMES = 8;
export const CHICKEN_WALK_FRAMES = 4;

/** Auto-clicker frames, the wrist anchor and the hit animations come from the team's animation file */
export const CLICKER_ANIMATION = clickerAnimation;

/** Idle shimmer loops of levels 2 to 5: 12 frames for the pose after each of the 9 moves, side by side */
export const CLICKER_IDLE = clickerIdle;

/** The move whose end pose a clicker shows before it has clicked (the relaxed open hand) */
export const FIRST_IDLE_AFTER = '09_pierce_left';

export interface ChickenSprite {
  level: number;
  skin: (typeof CHICKEN_SKINS)[number];
  /** URL of the single 24×24 frame, for panel rows */
  still: string;
  /** URL of the idle strip */
  idle: string;
  /** URL of the walk strip */
  walk: string;
}

export interface ClickerSprite {
  level: number;
  skin: (typeof CLICKER_SKINS)[number];
  /** URL of the idle image: one frame at Level 1, the 108-frame shimmer strip of CLICKER_IDLE from Level 2 */
  idle: string;
  /** Frames in the idle image */
  idleFrames: number;
  /** URL of the hit animation sheet, frames as in CLICKER_ANIMATION */
  sheet: string;
}

const chickenFiles = import.meta.glob<string>('./assets/chickens/*.png', {
  eager: true,
  import: 'default',
});
const clickerFiles = import.meta.glob<string>('./assets/clickers/*.png', {
  eager: true,
  import: 'default',
});

function file(files: Record<string, string>, name: string): string {
  const url = files[name];
  if (!url) throw new Error(`Missing sprite ${name}`);
  return url;
}

const pad = (level: number) => String(level).padStart(2, '0');

export const CHICKEN_SPRITES: readonly ChickenSprite[] = CHICKEN_SKINS.map((skin, i) => {
  const base = `./assets/chickens/chicken_L${pad(i + 1)}_${skin}`;
  return {
    level: i + 1,
    skin,
    still: file(chickenFiles, `${base}.png`),
    idle: file(chickenFiles, `${base}_idle.png`),
    walk: file(chickenFiles, `${base}_walk.png`),
  };
});

export const CLICKER_SPRITES: readonly ClickerSprite[] = CLICKER_SKINS.map((skin, i) => {
  const base = `./assets/clickers/clicker_L${i + 1}_${skin}`;
  return {
    level: i + 1,
    skin,
    idle: file(clickerFiles, `${base}_idle.png`),
    idleFrames: i === 0 ? 1 : CLICKER_IDLE.idle_loops.length * CLICKER_IDLE.idle_frames_per_loop,
    sheet: file(clickerFiles, `${base}_anim.png`),
  };
});

/** The sprite of a chicken or auto-clicker level (1-based) */
export function spriteOf(kind: 'chicken', level: number): ChickenSprite;
export function spriteOf(kind: 'clicker', level: number): ClickerSprite;
export function spriteOf(kind: UnitKind, level: number): ChickenSprite | ClickerSprite {
  const list = kind === 'chicken' ? CHICKEN_SPRITES : CLICKER_SPRITES;
  if (!Number.isInteger(level) || level < 1 || level > BALANCE[kind].maxLevel) {
    throw new RangeError(`No ${kind} level ${level}`);
  }
  return list[level - 1]!;
}

/** The idle frame a clicker shows on first launch: the only frame at Level 1, else the first of its shimmer loop */
export function firstIdleFrame(sprite: ClickerSprite): number {
  if (sprite.idleFrames === 1) return 0;
  const loop = CLICKER_IDLE.idle_loops.find((l) => l.after === FIRST_IDLE_AFTER);
  if (!loop) throw new Error(`No idle loop after ${FIRST_IDLE_AFTER}`);
  return loop.from;
}
