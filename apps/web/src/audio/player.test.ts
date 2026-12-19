// The sound player of PBI-45 against a fake Web Audio context: silent before the first gesture and while suspended,
// the music with its loop points, the two switches, and the limits of the review of #105.
import { describe, expect, it, vi } from 'vitest';
import type { SoundId } from '../engine/sounds';
import { MIN_REPEAT_MS, createAudioPlayer } from './player';

const FILES = {
  click: ['click-1', 'click-2'],
  crit: ['crit'],
  buy: ['buy'],
  merge: ['merge'],
  levelUp: ['level'],
  achievement: ['achievement'],
  prestige: ['prestige'],
  feedBoost: ['boost'],
  feedNothing: ['nothing'],
  feedDeath: ['death'],
} as Record<SoundId, string[]>;
const MUSIC = { file: 'music', loopStart: 105.9, loopEnd: 190.6 };

type Source = {
  buffer: { name: string } | null;
  loop: boolean;
  loopStart: number;
  loopEnd: number;
};

function fakeAudio({ failing = new Set<string>(), startsSuspended = false } = {}) {
  const started: Source[] = [];
  const stopped: Source[] = [];
  const musicTargets: number[] = [];
  let clock = 0;
  const context = {
    state: startsSuspended ? 'suspended' : 'running',
    currentTime: 0,
    destination: {},
    createDynamicsCompressor: () => ({ connect: vi.fn() }),
    createGain: () => ({
      gain: { value: 1, setTargetAtTime: vi.fn((to: number) => musicTargets.push(to)) },
      connect: vi.fn(),
    }),
    createBufferSource: () => {
      const source = {
        buffer: null as { name: string } | null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        connect: vi.fn(),
        start: vi.fn(() => started.push(source)),
        stop: vi.fn(() => stopped.push(source)),
      };
      return source;
    },
    decodeAudioData: vi.fn(async (data: ArrayBuffer) => ({ name: new TextDecoder().decode(data) })),
    resume: vi.fn(async () => {
      context.state = 'running';
    }),
    suspend: vi.fn(async () => {
      context.state = 'suspended';
    }),
    close: vi.fn(async () => undefined),
  };
  const newContext = vi.fn(() => context as unknown as AudioContext);
  const load = vi.fn(async (url: string) => {
    if (failing.has(url)) throw new Error('404');
    return new TextEncoder().encode(url).buffer as ArrayBuffer;
  });
  const player = createAudioPlayer({
    newContext,
    load,
    random: () => 0,
    now: () => clock,
    files: FILES,
    music: MUSIC,
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const tick = (ms: number) => (clock += ms);
  return { player, context, newContext, load, started, stopped, musicTargets, settle, tick };
}
const names = (sources: Source[]) => sources.map((s) => s.buffer?.name);

describe('the sound player (PBI-45)', () => {
  it('makes, loads and plays nothing before the first gesture', () => {
    const { player, newContext, load } = fakeAudio();
    player.play('click');
    player.setMusic(true);
    expect(newContext).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    expect(player.running).toBe(false);
  });

  it('loads the effects first, then the music, and starts the music with its loop points', async () => {
    const { player, load, started, settle } = fakeAudio();
    player.unlock();
    await settle();
    await settle();
    expect(player.running).toBe(true);
    expect(load.mock.calls.map(([url]) => url).at(-1)).toBe('music');
    expect(load).toHaveBeenCalledTimes(12);
    expect(started).toEqual([
      expect.objectContaining({
        buffer: { name: 'music' },
        loop: true,
        loopStart: 105.9,
        loopEnd: 190.6,
      }),
    ]);
  });

  it('does not load the music while its switch is off', async () => {
    const { player, load, settle } = fakeAudio();
    player.setMusic(false);
    player.unlock();
    await settle();
    expect(load.mock.calls.map(([url]) => url)).not.toContain('music');
  });

  it('plays an effect while effects are on, not the same file twice in a row, and not twice within 40 ms', async () => {
    const { player, started, settle, tick } = fakeAudio();
    player.setMusic(false);
    player.unlock();
    await settle();
    player.play('click');
    player.play('click');
    tick(MIN_REPEAT_MS);
    player.play('click');
    player.play('levelUp');
    expect(names(started)).toEqual(['click-1', 'click-2', 'level']);
    player.setEffects(false);
    tick(MIN_REPEAT_MS);
    player.play('buy');
    expect(started).toHaveLength(3);
  });

  it('starts only once a suspended context runs, and plays nothing while it is suspended', async () => {
    const { player, context, started, settle } = fakeAudio({ startsSuspended: true });
    context.resume.mockImplementationOnce(async () => undefined);
    player.unlock();
    await settle();
    expect(player.running).toBe(false);
    player.play('click');
    expect(started).toEqual([]);
    // The next gesture resumes it
    player.unlock();
    await settle();
    await settle();
    expect(player.running).toBe(true);
    expect(names(started)).toEqual(['music']);
    player.pause();
    await settle();
    player.play('buy');
    expect(names(started)).toEqual(['music']);
  });

  it('fades the music out and in with its switch, without playing the intro again', async () => {
    const { player, started, stopped, musicTargets, settle } = fakeAudio();
    player.unlock();
    await settle();
    await settle();
    player.setMusic(false);
    player.setMusic(true);
    await settle();
    expect(stopped).toEqual([]);
    expect(names(started)).toEqual(['music']);
    expect(musicTargets).toEqual([0, 0.35]);
  });

  it('is silent without Web Audio, and tries a file that failed again at the next gesture', async () => {
    const none = createAudioPlayer({
      newContext: () => {
        throw new Error('no AudioContext');
      },
    });
    expect(() => {
      none.unlock();
      none.unlock();
      none.play('click');
    }).not.toThrow();

    const failing = new Set(['crit']);
    const { player, load, started, settle } = fakeAudio({ failing });
    player.setMusic(false);
    player.unlock();
    await settle();
    player.play('crit');
    expect(started).toEqual([]);
    failing.clear();
    player.unlock();
    await settle();
    player.play('crit');
    expect(names(started)).toEqual(['crit']);
    expect(load.mock.calls.filter(([url]) => url === 'crit')).toHaveLength(2);
  });

  it('pauses with the page, resumes, and can be used again after closing', async () => {
    const { player, context, newContext, settle } = fakeAudio();
    player.unlock();
    await settle();
    player.pause();
    expect(context.suspend).toHaveBeenCalled();
    player.resume();
    expect(context.resume).toHaveBeenCalled();
    player.close();
    expect(context.close).toHaveBeenCalled();
    player.play('click');
    player.unlock();
    expect(newContext).toHaveBeenCalledTimes(2);
  });
});
