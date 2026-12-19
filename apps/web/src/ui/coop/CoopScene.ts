// The Phaser coop (GDD §1, PBI-36, PBI-38): the fenced coop sprite as the tap area, with the chickens of the save
// wandering in it and the auto-clicker ring around it. The wandering and the ring's layout are pure (flock.ts,
// ring.ts); this scene only draws them and passes taps on.
import Phaser from 'phaser';
import { formatAmount, type ClickResult, type LevelCounts } from '@chicken-farm/shared';
import eggImage from '../assets/effects/egg.png';
import goldenEggImage from '../assets/effects/egg_golden.png';
import doubleImage from '../assets/icons/double_click_icon.png';
import coopImage from '../assets/coop/coop_main.png';
import {
  CHICKEN_FRAME,
  CHICKEN_IDLE_FRAMES,
  CHICKEN_SPRITES,
  CHICKEN_WALK_FRAMES,
} from '../sprites';
import { ClickerRing } from './ClickerRing';
import { emptyFlock, isWalking, stepFlock, syncFlock, type Flock } from './flock';
import { CENTER, COOP_OFFSET } from './ring';

export interface CoopSceneOptions {
  /** A tap or click on the coop, with mouse or touch */
  onTap: () => void;
  /** A tap on an auto-clicker: opens the Clickers tab */
  onClickerTap: () => void;
  random: () => number;
}

/** A longer frame (a hidden tab coming back) counts as this long, so the chickens walk on instead of jumping */
export const MAX_FRAME_MS = 100;
/** Golden eggs in the burst of a critical hit (GDD §3.1: the surprise moment) */
export const BURST_EGGS = 8;
const TEXT_STYLE = {
  fontFamily: "'Pixelify Sans', sans-serif",
  fontSize: '14px',
  color: '#f2f2f2',
};

const idleKey = (level: number) => `chicken-${level}-idle`;
const walkKey = (level: number) => `chicken-${level}-walk`;

export class CoopScene extends Phaser.Scene {
  private flock: Flock = emptyFlock();
  private counts: LevelCounts = [];
  private clickers: { counts: LevelCounts; intervalMs: number } = {
    counts: [],
    intervalMs: 10_000,
  };
  private ring: ClickerRing | null = null;
  private ready = false;
  private readonly sprites = new Map<number, Phaser.GameObjects.Sprite>();
  /** Where the last tap touched the coop; keyboard taps use the centre */
  private tap = { x: CENTER, y: CENTER };

  constructor(private readonly options: CoopSceneOptions) {
    super('coop');
  }

  preload() {
    this.load.image('coop', coopImage);
    this.load.image('egg', eggImage);
    this.load.image('egg-golden', goldenEggImage);
    this.load.image('double', doubleImage);
    for (const sprite of CHICKEN_SPRITES) {
      const frame = { frameWidth: CHICKEN_FRAME, frameHeight: CHICKEN_FRAME };
      this.load.spritesheet(idleKey(sprite.level), sprite.idle, frame);
      this.load.spritesheet(walkKey(sprite.level), sprite.walk, frame);
    }
    ClickerRing.preload(this);
  }

  create() {
    for (const { level } of CHICKEN_SPRITES) {
      this.anims.create({
        key: idleKey(level),
        frames: this.anims.generateFrameNumbers(idleKey(level), {
          start: 0,
          end: CHICKEN_IDLE_FRAMES - 1,
        }),
        frameRate: 6,
        repeat: -1,
      });
      this.anims.create({
        key: walkKey(level),
        frames: this.anims.generateFrameNumbers(walkKey(level), {
          start: 0,
          end: CHICKEN_WALK_FRAMES - 1,
        }),
        frameRate: 8,
        repeat: -1,
      });
    }
    const coop = this.add.image(CENTER, CENTER, 'coop').setInteractive();
    coop.on('pointerdown', (pointer?: { worldX: number; worldY: number }) => {
      this.tap = pointer ? { x: pointer.worldX, y: pointer.worldY } : { x: CENTER, y: CENTER };
      this.options.onTap();
      // The coop is pushed a little with each tap; a new tap restarts the push instead of stacking it
      this.tweens.killTweensOf(coop);
      coop.setScale(1);
      this.tweens.add({ targets: coop, scale: 0.97, duration: 60, yoyo: true });
    });
    this.ring = new ClickerRing(this, () => this.options.onClickerTap());
    this.ring.create();
    this.ready = true;
    this.setChickens(this.counts);
    this.setClickers(this.clickers.counts, this.clickers.intervalMs);
  }

  /**
   * Shows what a manual click earned where it touched (Design list G-16, G-44, G-45): an egg flies up with "+N"; a
   * critical hit bursts into golden eggs with "Critical!" (PBI-40 AC 2), and a double click adds the ×2 badge.
   */
  showClick(result: ClickResult) {
    if (!this.ready) return;
    const { x, y } = this.tap;
    this.tap = { x: CENTER, y: CENTER };
    const egg = this.add.image(x, y, result.critical ? 'egg-golden' : 'egg').setDepth(1_000);
    this.tweens.add({
      targets: egg,
      y: y - 40,
      alpha: 0,
      duration: 600,
      onComplete: () => egg.destroy(),
    });
    const text = this.add
      .text(x, y - 16, `+${formatAmount(result.eggs)}`, {
        ...TEXT_STYLE,
        color: result.critical ? '#ffd700' : TEXT_STYLE.color,
      })
      .setOrigin(0.5)
      .setDepth(1_001);
    this.tweens.add({
      targets: text,
      y: y - 48,
      alpha: 0,
      duration: 800,
      onComplete: () => text.destroy(),
    });
    if (result.double) {
      const badge = this.add.image(x + 22, y - 18, 'double').setDepth(1_001);
      this.tweens.add({
        targets: badge,
        y: y - 46,
        alpha: 0,
        duration: 800,
        onComplete: () => badge.destroy(),
      });
    }
    if (!result.critical) return;
    const label = this.add
      .text(x, y - 34, 'Critical!', { ...TEXT_STYLE, color: '#ffd700' })
      .setOrigin(0.5)
      .setDepth(1_001);
    this.tweens.add({
      targets: label,
      scale: 1.4,
      alpha: 0,
      duration: 700,
      onComplete: () => label.destroy(),
    });
    for (let i = 0; i < BURST_EGGS; i++) {
      const angle = (2 * Math.PI * i) / BURST_EGGS;
      const piece = this.add.image(x, y, 'egg-golden').setDepth(1_000);
      this.tweens.add({
        targets: piece,
        x: x + Math.cos(angle) * 44,
        y: y + Math.sin(angle) * 44,
        scale: 0.5,
        alpha: 0,
        duration: 500,
        onComplete: () => piece.destroy(),
      });
    }
  }

  /** The auto-clickers per level of the save and their interval; the ring follows them */
  setClickers(counts: LevelCounts, intervalMs: number) {
    this.clickers = { counts, intervalMs };
    this.ring?.setClickers(counts, intervalMs);
  }

  /** The chickens per level of the save; the flock follows them */
  setChickens(counts: LevelCounts) {
    this.counts = counts;
    if (!this.ready) return;
    this.flock = syncFlock(this.flock, counts, this.options.random);
    this.draw();
  }

  override update(_time: number, delta: number) {
    const frame = Math.min(delta, MAX_FRAME_MS);
    this.flock = stepFlock(this.flock, frame, this.options.random);
    this.ring?.update(frame);
    this.draw();
  }

  private draw() {
    const alive = new Set<number>();
    for (const chicken of this.flock.chickens) {
      alive.add(chicken.id);
      let sprite = this.sprites.get(chicken.id);
      if (!sprite) {
        sprite = this.add.sprite(
          chicken.x + COOP_OFFSET,
          chicken.y + COOP_OFFSET,
          idleKey(chicken.level),
        );
        this.sprites.set(chicken.id, sprite);
      }
      sprite.setPosition(Math.round(chicken.x + COOP_OFFSET), Math.round(chicken.y + COOP_OFFSET));
      if (sprite.flipX !== chicken.facingLeft) sprite.setFlipX(chicken.facingLeft);
      // Lower chickens stand in front
      sprite.setDepth(chicken.y);
      const animation = isWalking(chicken) ? walkKey(chicken.level) : idleKey(chicken.level);
      if (sprite.anims.currentAnim?.key !== animation) sprite.play(animation);
    }
    for (const [id, sprite] of this.sprites) {
      if (!alive.has(id)) {
        sprite.destroy();
        this.sprites.delete(id);
      }
    }
  }
}
