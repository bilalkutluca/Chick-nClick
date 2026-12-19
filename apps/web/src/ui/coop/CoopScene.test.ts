// PBI-36: the Phaser scene draws the flock and passes taps on. Phaser needs a real canvas, so a small fake of the
// parts the scene uses stands in for it.
import { describe, expect, it, vi } from 'vitest';

type Chain = ReturnType<typeof vi.fn>;

interface FakeObject {
  handlers: Record<string, (pointer?: unknown) => void>;
  once: Record<string, () => void>;
  flipX: boolean;
  visible: boolean;
  anims: { currentAnim: { key: string } | null };
  setScale: Chain;
  setOrigin: Chain;
  setRotation: Chain;
  setAlpha: Chain;
  setVisible: Chain;
  setFlipX: Chain;
  setInteractive: Chain;
  setTexture: Chain;
  off: Chain;
  on: (event: string, handler: (pointer?: unknown) => void) => FakeObject;
  setPosition: Chain;
  setDepth: Chain;
  play: Chain;
  destroy: Chain;
}

/** A game object whose setters chain, as Phaser's do */
function fakeObject(): FakeObject {
  const object = {
    handlers: {},
    once: {},
    flipX: false,
    visible: true,
    anims: { currentAnim: null },
  } as unknown as FakeObject;
  const chain = (apply?: (value: never) => void) =>
    vi.fn((value: never) => {
      apply?.(value);
      return object;
    });
  Object.assign(object, {
    setScale: chain(),
    setOrigin: chain(),
    setRotation: chain(),
    setAlpha: chain(),
    setVisible: chain((v: boolean) => (object.visible = v)),
    setFlipX: chain((v: boolean) => (object.flipX = v)),
    setPosition: chain(),
    setDepth: chain(),
    setInteractive: chain(),
    setTexture: chain(),
    off: chain(),
    on: (event: string, handler: () => void) => {
      object.handlers[event] = handler;
      return object;
    },
    play: chain((key: string) => (object.anims.currentAnim = { key })),
    destroy: vi.fn(),
  });
  (object as unknown as { once: unknown }).once = Object.assign(
    (event: string, handler: () => void) => {
      (object as unknown as { onceHandlers: Record<string, () => void> }).onceHandlers[event] =
        handler;
      return object;
    },
    {},
  );
  (object as unknown as { onceHandlers: Record<string, () => void> }).onceHandlers = {};
  return object;
}

/** Ends the animation a sprite is playing, as Phaser does when the last frame has shown */
const finish = (o: FakeObject) =>
  (o as unknown as { onceHandlers: Record<string, () => void> }).onceHandlers.animationcomplete?.();

vi.mock('phaser', () => {
  class Scene {
    key: string;
    load = { image: vi.fn(), spritesheet: vi.fn() };
    anims = { create: vi.fn(), generateFrameNumbers: vi.fn(() => []) };
    tweens = {
      add: vi.fn((config: { onComplete?: () => void }) => {
        this.tweenConfigs.push(config);
      }),
      killTweensOf: vi.fn(),
    };
    tweenConfigs: Array<{ onComplete?: () => void; targets?: unknown }> = [];
    fakeTexts: Array<FakeObject & { text: string }> = [];
    fakeImages: FakeObject[] = [];
    fakeSprites: FakeObject[] = [];
    add = {
      image: vi.fn(() => {
        const o = fakeObject();
        this.fakeImages.push(o);
        return o;
      }),
      text: vi.fn((_x: number, _y: number, text: string) => {
        const o = Object.assign(fakeObject(), { text });
        this.fakeTexts.push(o);
        return o;
      }),
      sprite: vi.fn(() => {
        const o = fakeObject();
        this.fakeSprites.push(o);
        return o;
      }),
    };
    constructor(key: string) {
      this.key = key;
    }
  }
  class Rectangle {
    static Contains = () => true;
    constructor(
      public x: number,
      public y: number,
      public width: number,
      public height: number,
    ) {}
  }
  return { default: { Scene, Geom: { Rectangle } } };
});

const { CoopScene } = await import('./CoopScene');
/** The scene with the fake Phaser parts the tests read */
interface Fake {
  preload: () => void;
  create: () => void;
  setChickens: (counts: number[]) => void;
  setClickers: (counts: number[], intervalMs: number) => void;
  update: (time: number, delta: number) => void;
  load: { image: ReturnType<typeof vi.fn>; spritesheet: ReturnType<typeof vi.fn> };
  anims: { create: ReturnType<typeof vi.fn> };
  tweens: { add: ReturnType<typeof vi.fn>; killTweensOf: ReturnType<typeof vi.fn> };
  fakeImages: FakeObject[];
  fakeSprites: FakeObject[];
  fakeTexts: Array<FakeObject & { text: string }>;
  tweenConfigs: Array<{ onComplete?: () => void; targets?: unknown }>;
  showClick: (result: { eggs: number; critical: boolean; double: boolean }) => void;
}

const counts = (byLevel: Record<number, number>) =>
  Array.from({ length: 10 }, (_, i) => byLevel[i + 1] ?? 0);

/** Rolls that go round 0.1, 0.9, 0.5: a chicken never picks the spot it stands on */
function scene() {
  const onTap = vi.fn();
  const onClickerTap = vi.fn();
  let i = 0;
  const random = () => [0.1, 0.9, 0.5][i++ % 3]!;
  const coop = new CoopScene({ onTap, onClickerTap, random }) as unknown as Fake;
  return { coop, onTap, onClickerTap };
}

describe('the coop scene (PBI-36)', () => {
  it('loads the coop and the idle and walk strips of all 10 levels, and makes their animations', () => {
    const { coop } = scene();
    coop.preload();
    expect(coop.load.image).toHaveBeenCalledWith('coop', expect.any(String));
    // 10 chicken levels × idle and walk, 5 clicker levels × hit sheet and idle image
    expect(coop.load.spritesheet).toHaveBeenCalledTimes(30);
    expect(coop.load.image).toHaveBeenCalledWith('slot', expect.any(String));
    expect(coop.load.spritesheet).toHaveBeenCalledWith('chicken-10-walk', expect.any(String), {
      frameWidth: 24,
      frameHeight: 24,
    });
    coop.create();
    // 20 chicken animations, 9 moves × 5 clicker levels, 9 shimmer loops × levels 2–5
    expect(coop.anims.create).toHaveBeenCalledTimes(20 + 45 + 36);
  });

  it('passes a tap on the coop to the click logic and pushes the coop', () => {
    const { coop, onTap } = scene();
    coop.create();
    coop.fakeImages[0]!.handlers.pointerdown!();
    expect(onTap).toHaveBeenCalledOnce();
    expect(coop.tweens.add).toHaveBeenCalledOnce();
    // A fast second tap restarts the push from full size instead of stacking it
    coop.fakeImages[0]!.handlers.pointerdown!();
    expect(coop.tweens.killTweensOf).toHaveBeenCalledTimes(2);
    expect(coop.fakeImages[0]!.setScale).toHaveBeenLastCalledWith(1);
  });

  it('draws one sprite per chicken, sent before or after the scene starts, and removes merged ones', () => {
    const { coop } = scene();
    coop.setChickens(counts({ 1: 3 }));
    expect(coop.fakeSprites).toHaveLength(0);
    coop.create();
    expect(coop.fakeSprites).toHaveLength(3);
    expect(coop.fakeSprites[0]!.play).toHaveBeenCalledWith('chicken-1-idle');
    coop.setChickens(counts({ 2: 1 }));
    expect(coop.fakeSprites).toHaveLength(4);
    expect(coop.fakeSprites.slice(0, 3).every((s) => s.destroy.mock.calls.length === 1)).toBe(true);
    expect(coop.fakeSprites[3]!.destroy).not.toHaveBeenCalled();
  });

  it('moves the chickens every frame and switches to the walk animation', () => {
    const { coop } = scene();
    coop.create();
    coop.setChickens(counts({ 1: 1 }));
    // Past the longest rest (4 s in 100 ms frames) the chicken starts walking
    for (let i = 0; i < 41; i++) coop.update(0, 100);
    coop.update(0, 100);
    const sprite = coop.fakeSprites[0]!;
    expect(sprite.play).toHaveBeenLastCalledWith('chicken-1-walk');
    expect(sprite.setDepth).toHaveBeenCalled();
    expect(sprite.setPosition).toHaveBeenCalled();
    // The animation and the facing are set only when they change
    const plays = sprite.play.mock.calls.length;
    const flips = sprite.setFlipX.mock.calls.length;
    coop.update(0, 16);
    expect(sprite.play.mock.calls.length).toBe(plays);
    expect(sprite.setFlipX.mock.calls.length).toBe(flips);
  });

  it('counts a long frame as 100 ms, so a returning tab does not make the chickens jump', () => {
    const { coop } = scene();
    coop.create();
    coop.setChickens(counts({ 1: 1 }));
    for (let i = 0; i < 41; i++) coop.update(0, 100);
    coop.update(0, 100);
    const [x] = coop.fakeSprites[0]!.setPosition.mock.calls.at(-1)!;
    coop.update(0, 60_000);
    const [later] = coop.fakeSprites[0]!.setPosition.mock.calls.at(-1)!;
    // 100 ms at 14 art pixels a second is under 2 pixels
    expect(Math.abs((later as number) - (x as number))).toBeLessThanOrEqual(2);
  });
});

const clickerCounts = (byLevel: Record<number, number>) =>
  Array.from({ length: 5 }, (_, i) => byLevel[i + 1] ?? 0);
/** The hands are the sprites that turn; chickens never do */
const hands = (coop: Fake) => coop.fakeSprites.filter((s) => s.setRotation.mock.calls.length > 0);

describe('the clicker ring (PBI-38)', () => {
  it('shows 25 faded slot markers, hiding the ones that hold a clicker', () => {
    const { coop } = scene();
    coop.create();
    const markers = coop.fakeImages.slice(1);
    expect(markers).toHaveLength(25);
    expect(markers[0]!.setAlpha).toHaveBeenCalledWith(0.45);
    coop.setClickers(clickerCounts({ 1: 2, 3: 1 }), 10_000);
    expect(markers.filter((m) => !m.visible)).toHaveLength(3);
    expect(hands(coop)).toHaveLength(3);
  });

  it('turns each hand towards the coop at its wrist, mirroring the left half', () => {
    const { coop } = scene();
    coop.create();
    coop.setClickers(clickerCounts({ 1: 25 }), 10_000);
    const all = hands(coop);
    expect(all).toHaveLength(25);
    expect(all[0]!.setOrigin).toHaveBeenCalledWith(21 / 43, 38 / 44);
    expect(all[0]!.setRotation.mock.calls[0]![0]).toBeCloseTo(-Math.PI, 9);
    expect(all.filter((h) => h.flipX)).toHaveLength(12);
  });

  it('plays a hit towards the coop when a hand clicks, then rests', () => {
    const { coop } = scene();
    coop.create();
    coop.setClickers(clickerCounts({ 2: 1, 1: 1 }), 1_000);
    const [silver, plain] = hands(coop);
    // Level 2 starts shimmering in the pose after the last move; Level 1 shows its single idle frame
    expect(silver!.play).toHaveBeenCalledWith('clicker-2-idle-09_pierce_left');
    expect(plain!.play).not.toHaveBeenCalled();
    // Slot 1 of 25 hits 40 ms into each 1 s interval; slot 0 hits at each full second
    coop.update(0, 50);
    expect(plain!.play).toHaveBeenLastCalledWith('clicker-1-01_click');
    expect(silver!.play).toHaveBeenCalledTimes(1);
    // Level 1 keeps the last frame of its move
    finish(plain!);
    expect(plain!.play).toHaveBeenCalledTimes(1);
    for (let t = 0; t < 10; t++) coop.update(0, 100);
    expect(silver!.play).toHaveBeenLastCalledWith('clicker-2-01_click');
    // Each hit plays the next of the 9 moves
    expect(plain!.play).toHaveBeenLastCalledWith('clicker-1-02_rock');
    finish(silver!);
    expect(silver!.play).toHaveBeenLastCalledWith('clicker-2-idle-01_click');
    for (let t = 0; t < 10; t++) coop.update(0, 100);
    expect(silver!.play).toHaveBeenLastCalledWith('clicker-2-02_rock');
  });

  it('opens the Clickers tab when a hand is tapped', () => {
    const { coop, onClickerTap, onTap } = scene();
    coop.create();
    coop.setClickers(clickerCounts({ 1: 1 }), 10_000);
    hands(coop)[0]!.handlers.pointerdown!();
    expect(onClickerTap).toHaveBeenCalledOnce();
    expect(onTap).not.toHaveBeenCalled();
  });

  it('keeps the hands that stay, removes merged ones and takes clickers sent before it is ready', () => {
    const { coop } = scene();
    coop.setClickers(clickerCounts({ 1: 3 }), 10_000);
    coop.create();
    expect(hands(coop)).toHaveLength(3);
    const first = hands(coop)[0]!;
    coop.setClickers(clickerCounts({ 1: 3 }), 5_000);
    expect(first.destroy).not.toHaveBeenCalled();
    // Three Level 1 clickers merged into one Level 2: the first hand turns into it, the other two go
    coop.setClickers(clickerCounts({ 2: 1 }), 5_000);
    expect(first.destroy).not.toHaveBeenCalled();
    expect(first.setTexture).toHaveBeenCalledWith('clicker-2-idle');
    expect(
      hands(coop)
        .slice(1, 3)
        .every((h) => h.destroy.mock.calls.length === 1),
    ).toBe(true);
    expect(hands(coop)).toHaveLength(3);
  });
});

describe('the clicker ring after the review (PBI-38)', () => {
  it('gives each hand a tap area padded to about 44 px on a phone', () => {
    const { coop } = scene();
    coop.create();
    coop.setClickers(clickerCounts({ 1: 1 }), 10_000);
    const [area] = hands(coop)[0]!.setInteractive.mock.calls[0]! as [
      { x: number; y: number; width: number; height: number },
    ];
    expect(area).toMatchObject({ x: -4, y: -4, width: 51, height: 52 });
  });

  it('keeps a hand when its slot only changes level, and drops the rest of an interrupted move', () => {
    const { coop } = scene();
    coop.create();
    coop.setClickers(clickerCounts({ 1: 1 }), 1_000);
    const hand = hands(coop)[0]!;
    // Buying a Level 2 clicker moves it to the first slot; the Level 1 hand there turns into it
    coop.setClickers(clickerCounts({ 1: 1, 2: 1 }), 1_000);
    expect(hand.destroy).not.toHaveBeenCalled();
    expect(hand.setTexture).toHaveBeenCalledWith('clicker-2-idle');
    expect(hand.play).toHaveBeenLastCalledWith('clicker-2-idle-09_pierce_left');
    expect(hands(coop)).toHaveLength(2);
    for (let t = 0; t < 11; t++) coop.update(0, 100);
    expect(hand.off).toHaveBeenCalledWith('animationcomplete');
  });
});

describe('the click effects (PBI-40 AC 2)', () => {
  /** Images added after the coop and the 25 slot markers */
  const effects = (coop: Fake) => coop.fakeImages.slice(26);

  it('flies an egg with "+N" from where the coop was tapped, and cleans up after', () => {
    const { coop } = scene();
    coop.create();
    coop.fakeImages[0]!.handlers.pointerdown!({ worldX: 150, worldY: 160 });
    coop.showClick({ eggs: 1200, critical: false, double: false });
    expect(effects(coop)).toHaveLength(1);
    expect(coop.fakeTexts.map((t) => t.text)).toEqual(['+1.2K']);
    const tween = coop.tweenConfigs.at(-1)!;
    tween.onComplete!();
    expect(coop.fakeTexts[0]!.destroy).toHaveBeenCalled();
  });

  it('bursts a critical hit into 8 golden eggs with "Critical!", and adds the ×2 badge of a double click', () => {
    const { coop } = scene();
    coop.create();
    coop.showClick({ eggs: 30, critical: true, double: true });
    // The flying egg, the ×2 badge and the 8 burst eggs
    expect(effects(coop)).toHaveLength(10);
    expect(coop.fakeTexts.map((t) => t.text)).toEqual(['+30', 'Critical!']);
    // The egg, "+N", the badge, "Critical!" and the 8 burst eggs each fade and are removed
    expect(coop.tweenConfigs).toHaveLength(12);
    for (const config of coop.tweenConfigs) config.onComplete?.();
    expect(effects(coop).every((e) => e.destroy.mock.calls.length === 1)).toBe(true);
  });

  it('shows nothing before the scene has started', () => {
    const { coop } = scene();
    coop.showClick({ eggs: 1, critical: true, double: false });
    expect(coop.fakeImages).toHaveLength(0);
  });
});
