// Draws the auto-clicker ring in the coop scene (GDD §1, PBI-38): a faded marker in every empty slot, a hand in
// every filled one, a hit animation towards the coop when a hand clicks, and a tap on a hand that opens the
// Clickers tab. Where the slots are and when a hand hits come from the pure ring.ts.
import Phaser from 'phaser';
import type { LevelCounts } from '@chicken-farm/shared';
import slotImage from '../assets/coop/slot.png';
import { CLICKER_ANIMATION, CLICKER_IDLE, CLICKER_SPRITES, FIRST_IDLE_AFTER } from '../sprites';
import { CENTER, RING_RADIUS, hitsBetween, ringSlots, slotLevels, type RingSlot } from './ring';

const sheetKey = (level: number) => `clicker-${level}-sheet`;
const idleTexture = (level: number) => `clicker-${level}-idle`;
const moveKey = (level: number, move: string) => `clicker-${level}-${move}`;
const shimmerKey = (level: number, move: string) => `clicker-${level}-idle-${move}`;
const MOVES = CLICKER_ANIMATION.animations;
/** Empty slot markers sit a little inside the wrists, where the hands are */
const MARKER_INSET = 14;
/** Art pixels added around a hand for taps, so it is about 44 px on a phone */
export const TOUCH_PAD = 4;

interface Hand {
  level: number;
  sprite: Phaser.GameObjects.Sprite;
  /** The move it plays next; each hand goes round the 9 moves */
  move: number;
  /** The move whose end pose it rests in */
  after: string;
}

export class ClickerRing {
  private readonly slots: RingSlot[] = ringSlots();
  private readonly markers: Phaser.GameObjects.Image[] = [];
  private readonly hands: (Hand | null)[] = this.slots.map(() => null);
  private intervalMs = 10_000;
  private elapsed = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly onTap: () => void,
  ) {}

  /** Queues the slot marker, the hit sheets and the idle images */
  static preload(scene: Phaser.Scene) {
    const [frameWidth, frameHeight] = CLICKER_ANIMATION.frame_size;
    scene.load.image('slot', slotImage);
    for (const sprite of CLICKER_SPRITES) {
      scene.load.spritesheet(sheetKey(sprite.level), sprite.sheet, { frameWidth, frameHeight });
      scene.load.spritesheet(idleTexture(sprite.level), sprite.idle, { frameWidth, frameHeight });
    }
  }

  /** Makes the animations and the 25 faded slot markers */
  create() {
    const { anims } = this.scene;
    for (const sprite of CLICKER_SPRITES) {
      for (const move of MOVES) {
        anims.create({
          key: moveKey(sprite.level, move.id),
          frames: anims.generateFrameNumbers(sheetKey(sprite.level), {
            start: move.from,
            end: move.to,
          }),
          frameRate: CLICKER_ANIMATION.fps,
          repeat: 0,
        });
      }
      // From Level 2 a resting hand shimmers with the loop for the pose its last move ended in
      if (sprite.idleFrames > 1) {
        for (const loop of CLICKER_IDLE.idle_loops) {
          anims.create({
            key: shimmerKey(sprite.level, loop.after),
            frames: anims.generateFrameNumbers(idleTexture(sprite.level), {
              start: loop.from,
              end: loop.to,
            }),
            frameRate: CLICKER_ANIMATION.fps,
            repeat: -1,
          });
        }
      }
    }
    const inward = (RING_RADIUS - MARKER_INSET) / RING_RADIUS;
    for (const slot of this.slots) {
      this.markers.push(
        this.scene.add
          .image(CENTER + (slot.x - CENTER) * inward, CENTER + (slot.y - CENTER) * inward, 'slot')
          .setScale(0.5)
          .setAlpha(0.45),
      );
    }
  }

  /** The clickers per level of the save, and their common interval */
  setClickers(counts: LevelCounts, intervalMs: number) {
    this.intervalMs = intervalMs;
    const levels = slotLevels(counts);
    this.slots.forEach((slot, i) => {
      const level = levels[i] ?? null;
      const hand = this.hands[i] ?? null;
      this.markers[i]?.setVisible(level === null);
      if (hand && level !== null) {
        // The levels shift after a merge or a purchase: the same hand takes the new level and keeps its turn
        if (hand.level !== level) {
          hand.level = level;
          hand.sprite.setTexture(idleTexture(level));
          this.rest(hand, hand.after);
        }
        return;
      }
      hand?.sprite.destroy();
      this.hands[i] = level === null ? null : this.makeHand(slot, level);
    });
  }

  /** Plays the hit of every hand whose click falls in this frame */
  update(delta: number) {
    const from = this.elapsed;
    this.elapsed += delta;
    this.hands.forEach((hand, i) => {
      if (hand && hitsBetween(i, this.slots.length, this.intervalMs, from, this.elapsed))
        this.hit(hand);
    });
  }

  private makeHand(slot: RingSlot, level: number): Hand {
    const [width, height] = CLICKER_ANIMATION.frame_size;
    const [wristX, wristY] = CLICKER_ANIMATION.wrist_anchor;
    const sprite = this.scene.add
      .sprite(slot.x, slot.y, idleTexture(level))
      .setOrigin(wristX / width, wristY / height)
      .setRotation(slot.rotation)
      .setFlipX(slot.flipX)
      .setInteractive(
        new Phaser.Geom.Rectangle(
          -TOUCH_PAD,
          -TOUCH_PAD,
          width + 2 * TOUCH_PAD,
          height + 2 * TOUCH_PAD,
        ),
        Phaser.Geom.Rectangle.Contains,
      );
    sprite.on('pointerdown', () => this.onTap());
    const hand: Hand = { level, sprite, move: 0, after: FIRST_IDLE_AFTER };
    this.rest(hand, FIRST_IDLE_AFTER);
    return hand;
  }

  private hit(hand: Hand) {
    const move = MOVES[hand.move]!;
    hand.move = (hand.move + 1) % MOVES.length;
    hand.after = move.id;
    // A hit that interrupts a move drops the rest of the interrupted one
    hand.sprite.off('animationcomplete');
    hand.sprite.play(moveKey(hand.level, move.id));
    hand.sprite.once('animationcomplete', () => this.rest(hand, move.id));
  }

  /** Level 1 keeps the last frame of its move; higher levels shimmer */
  private rest(hand: Hand, after: string) {
    if (CLICKER_SPRITES[hand.level - 1]!.idleFrames > 1)
      hand.sprite.play(shimmerKey(hand.level, after));
  }
}
