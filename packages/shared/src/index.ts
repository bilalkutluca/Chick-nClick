// Game formulas and types shared by apps/web, apps/api and the balance simulation.
// The save document and the API bodies are in save.ts and api.ts (PBI-04).

export * from './api.js';
export { BALANCE, type UnitKind } from './data/balance.js';
export * from './data/feeds.js';
export { NUMBER_SUFFIXES } from './data/number-suffixes.js';
export * from './password-reset.js';
export * from './feeds.js';
export * from './format.js';
export * from './player.js';
export * from './prices.js';
export * from './production.js';
export * from './round.js';
export * from './save.js';
export * from './cosmetics.js';
export * from './units.js';
export * from './username.js';
export * from './guests.js';
export * from './offline.js';
export { ACHIEVEMENT_REWARDS, PLAUSIBILITY } from './data/plausibility.js';
export * from './data/achievements.js';
export * from './achievements.js';
export * from './plausibility.js';
export { PROFANITY } from './data/profanity.js';
export * from './upgrades.js';

export const API_PREFIX = '/api';

export interface HealthResponse {
  status: 'ok';
  uptimeSeconds: number;
}

/** `GET /api/health/db`: 200 with "ok" when the database answers, 503 with "unavailable" when it does not. */
export interface DatabaseHealthResponse {
  status: 'ok' | 'unavailable';
}

export * from './progression.js';
