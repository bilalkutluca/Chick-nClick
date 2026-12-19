// The entry of /sw.js (PBI-46). The build (vite.config.ts, pwaPlugin) replaces the two placeholders with the list of the
// game's files and a version made from their names, so a new deploy installs a new cache and deletes the old one.
import { installServiceWorker, type ServiceWorkerScopeLike } from './service-worker';

declare const self: ServiceWorkerScopeLike;

// File names never hold a comma
const PRECACHE = '__PWA_PRECACHE__'.split(',');
installServiceWorker(self, PRECACHE, '__PWA_VERSION__');
