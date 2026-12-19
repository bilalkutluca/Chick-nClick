// Plays the sound effects and the music (PBI-45) with the Web Audio API. Nothing is made, loaded or played before the
// first gesture of the player (`unlock`): browsers block sound before that, and the game must not start loud. The
// effects and the music are switched separately (the settings of PBI-43). Without Web Audio the game is silent.
import { MUSIC, SOUND_FILES, VOLUME } from '../content/sound-files';
import type { SoundId } from '../engine/sounds';

export interface AudioPlayer {
  /** A gesture of the player: from the first one on sound may play; a later one resumes a suspended context */
  unlock(): void;
  /** True once the context runs: the gestures need not be listened to any more */
  readonly running: boolean;
  play(id: SoundId): void;
  setEffects(on: boolean): void;
  setMusic(on: boolean): void;
  /** The page is hidden: nothing plays in the background */
  pause(): void;
  resume(): void;
  close(): void;
}

export interface PlayerOptions {
  newContext?: () => AudioContext;
  load?: (url: string) => Promise<ArrayBuffer>;
  random?: () => number;
  now?: () => number;
  files?: Readonly<Record<SoundId, readonly string[]>>;
  music?: { file: string; loopStart: number; loopEnd: number };
}

/** The same effect does not start again within this many milliseconds: 20 taps a second would pile up and clip */
export const MIN_REPEAT_MS = 40;
/** How long the music fades in and out with its switch, in seconds; a hard stop clicks */
const FADE_SECONDS = 0.05;

const loadFile = async (url: string): Promise<ArrayBuffer> => {
  const response = await fetch(url);
  // An error page is not a sound
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.arrayBuffer();
};
const quiet = () => undefined;

export function createAudioPlayer({
  newContext = () => new AudioContext(),
  load = loadFile,
  random = Math.random,
  now = () => performance.now(),
  files = SOUND_FILES,
  music = MUSIC,
}: PlayerOptions = {}): AudioPlayer {
  let context: AudioContext | null = null;
  let output: AudioNode | null = null;
  let effectsGain: GainNode | null = null;
  let musicGain: GainNode | null = null;
  let musicSource: AudioBufferSourceNode | null = null;
  let effectsOn = true;
  let musicOn = true;
  let failed = false;
  const buffers = new Map<string, AudioBuffer>();
  const loading = new Map<string, Promise<AudioBuffer | null>>();
  const lastPlayed = new Map<SoundId, { at: number; url: string }>();

  const running = () => context?.state === 'running';

  /** Loads and decodes a file once; a file that fails is tried again at the next gesture */
  const decode = (url: string): Promise<AudioBuffer | null> => {
    const known = loading.get(url);
    if (known) return known;
    const ctx = context;
    if (!ctx) return Promise.resolve(null);
    const pending = load(url)
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        buffers.set(url, buffer);
        return buffer;
      })
      .catch(() => {
        loading.delete(url);
        return null;
      });
    loading.set(url, pending);
    return pending;
  };

  const loadEffects = () =>
    Promise.all(Object.values(files).flatMap((urls) => urls.map((url) => decode(url))));

  /** The music only while its switch is on and the context runs; it decodes to a large buffer (about 70 MB) */
  async function startMusic() {
    if (!context || musicSource || !musicOn || !running()) return;
    // The effects come first: they are what a tap waits for
    await loadEffects();
    const buffer = await decode(music.file);
    // The switch or the page may have changed while the file loaded
    if (!buffer || !context || !musicGain || musicSource || !musicOn) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    // The intro once, then from loopStart again at loopEnd
    source.loop = true;
    source.loopStart = music.loopStart;
    source.loopEnd = music.loopEnd;
    source.connect(musicGain);
    source.start();
    musicSource = source;
  }

  const fadeMusic = (to: number) => {
    if (!context || !musicGain) return;
    musicGain.gain.setTargetAtTime(to, context.currentTime, FADE_SECONDS / 3);
  };

  const whenRunning = () => {
    void loadEffects();
    void startMusic();
  };

  return {
    get running() {
      return running();
    },
    unlock() {
      if (context) {
        if (!running()) context.resume().then(whenRunning, quiet);
        else void loadEffects();
        return;
      }
      if (failed) return;
      try {
        context = newContext();
      } catch {
        // No Web Audio here: the game plays without sound
        failed = true;
        return;
      }
      // A compressor on the output keeps many sounds at once from clipping
      const compressor = context.createDynamicsCompressor();
      compressor.connect(context.destination);
      output = compressor;
      effectsGain = context.createGain();
      effectsGain.gain.value = VOLUME.effects;
      effectsGain.connect(output);
      musicGain = context.createGain();
      musicGain.gain.value = VOLUME.music;
      musicGain.connect(output);
      if (running()) whenRunning();
      // Phones may hand a suspended context to the first touch; resuming it is part of the same gesture
      else context.resume().then(whenRunning, quiet);
    },
    play(id) {
      // A suspended context would keep the sound and play it later, with all the others
      if (!context || !effectsGain || !effectsOn || !running()) return;
      const urls = files[id];
      const at = now();
      const last = lastPlayed.get(id);
      if (last && at - last.at < MIN_REPEAT_MS) return;
      // One of the files at random, but not the one just heard
      const others = urls.length > 1 ? urls.filter((url) => url !== last?.url) : urls;
      const url = others[Math.min(others.length - 1, Math.floor(random() * others.length))];
      const buffer = url === undefined ? undefined : buffers.get(url);
      if (!url || !buffer) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(effectsGain);
      source.start();
      lastPlayed.set(id, { at, url });
    },
    setEffects(on) {
      effectsOn = on;
    },
    setMusic(on) {
      musicOn = on;
      if (!on) {
        // Faded, not stopped: the music keeps its place and does not play its intro again
        fadeMusic(0);
        return;
      }
      fadeMusic(VOLUME.music);
      void startMusic();
    },
    pause() {
      context?.suspend().catch(quiet);
    },
    resume() {
      context?.resume().catch(quiet);
    },
    close() {
      musicSource?.stop();
      musicSource = null;
      context?.close().catch(quiet);
      context = null;
      output = null;
      effectsGain = null;
      musicGain = null;
      buffers.clear();
      loading.clear();
      lastPlayed.clear();
    },
  };
}
