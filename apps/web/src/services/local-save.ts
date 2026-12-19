// The save in the browser's localStorage: the copy the game plays from while the server cannot be reached, and the
// cache that survives a closed tab (PBI-09, PBI-34, ADR 0003). Whatever is stored is checked against the save schema
// before it is used; anything broken starts a new game instead.

import { saveGameSchema, type SaveGame } from '@chicken-farm/shared';

export const LOCAL_SAVE_KEY = 'chicknclick.save';

/**
 * What the copy knows about the cloud (ADR 0003): the version of the last answer, whether this copy holds progress
 * the cloud does not have, and whose account the version belongs to.
 */
export interface CloudMark {
  version: number | null;
  dirty: boolean;
  userId: string | null;
}

/** A game played before there was an account, or by a version of the game that never talked to the server */
export const UNSYNCED: CloudMark = { version: null, dirty: true, userId: null };

/** The save plus the prototype's two playtest numbers (PBI-06 AC 3), which the save document does not hold. */
export interface LocalSave {
  save: SaveGame;
  playedMs: number;
  firstPrestigeAfterMs: number | null;
  cloud: CloudMark;
}

const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

function readCloudMark(value: unknown): CloudMark | null {
  // A copy stored before PBI-34 has no mark: it was never sent anywhere
  if (value === undefined) return UNSYNCED;
  if (typeof value !== 'object' || value === null) return null;
  const { version, dirty, userId } = value as Record<string, unknown>;
  if (version !== null && !(Number.isInteger(version) && (version as number) >= 0)) return null;
  if (typeof dirty !== 'boolean') return null;
  if (userId !== null && typeof userId !== 'string') return null;
  return { version: version as number | null, dirty, userId };
}

/** The stored save, or null when there is none, it does not parse, or storage is blocked. */
export function loadLocalSave(storage: Storage): LocalSave | null {
  try {
    const raw = storage.getItem(LOCAL_SAVE_KEY);
    if (raw === null) return null;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;
    const { save, playedMs, firstPrestigeAfterMs, cloud } = data as Record<string, unknown>;
    const parsed = saveGameSchema.safeParse(save);
    if (!parsed.success || !isTime(playedMs)) return null;
    if (firstPrestigeAfterMs !== null && !isTime(firstPrestigeAfterMs)) return null;
    const mark = readCloudMark(cloud);
    if (mark === null) return null;
    return { save: parsed.data, playedMs, firstPrestigeAfterMs, cloud: mark };
  } catch {
    return null;
  }
}

/**
 * Stores the save; returns false when storage is full or blocked (private mode), so the game just goes on. Without a
 * `cloud` mark the copy counts as never sent.
 */
export function writeLocalSave(
  storage: Storage,
  local: Omit<LocalSave, 'cloud'> & { cloud?: CloudMark },
): boolean {
  try {
    storage.setItem(LOCAL_SAVE_KEY, JSON.stringify({ ...local, cloud: local.cloud ?? UNSYNCED }));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalSave(storage: Storage): void {
  try {
    storage.removeItem(LOCAL_SAVE_KEY);
  } catch {
    // Nothing stored that could be removed
  }
}
