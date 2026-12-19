// The browser parts of the game environment (GameEnv), shared by the prototype and the game screen.
import { createCloudApi, type CloudApi } from './services/cloud-api';

/** Returns localStorage when available. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The game's own server, on the same origin as the page (ADR 0003). One for the whole page. */
export const browserCloudApi: CloudApi = createCloudApi();

// Keep stable so the game loop does not restart on each render.
export const monotonicNow = () => performance.now();
