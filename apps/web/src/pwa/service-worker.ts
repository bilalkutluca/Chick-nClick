// The service worker (PBI-46, GDD §5.2): the game files are cached so the game starts fast and plays without a
// connection on its local save (ADR 0003). The farm server is never cached: /api always goes to the network, and the
// game says itself when the server cannot be reached. The scope is passed in, so this is unit tested with fakes;
// sw-entry.ts installs it on the real `self`.
//
// A new version waits until every page of the old one is closed (no skipWaiting): a page that is open keeps the
// files it was built with, also the ones it loads later (the Phaser scene), and the cache of the old version is
// deleted only after that. The cached game page is the one installed together with its files, never a newer one.

/** The cache names start with this; the ones of an older version are deleted when a new one takes over */
export const CACHE_PREFIX = 'chicknclick-';
/** The page shown when the game was never cached and there is no connection */
export const OFFLINE_PAGE = '/offline.html';
/** The game page under one key: every address of the site (?ui=game, ?page=privacy) is the same page */
export const APP_PAGE = '/index.html';
/** How long a page request waits for the network before the cached page is shown */
export const NETWORK_TIMEOUT_MS = 3000;

interface ExtendableEventLike {
  waitUntil(promise: Promise<unknown>): void;
}
interface FetchEventLike extends ExtendableEventLike {
  request: Request;
  respondWith(response: Promise<Response>): void;
}
interface CacheLike {
  addAll(requests: RequestInfo[]): Promise<void>;
  put(request: RequestInfo, response: Response): Promise<void>;
  match(request: RequestInfo): Promise<Response | undefined>;
}
export interface ServiceWorkerScopeLike {
  location: { origin: string };
  caches: {
    open(name: string): Promise<CacheLike>;
    keys(): Promise<string[]>;
    delete(name: string): Promise<boolean>;
  };
  fetch(request: RequestInfo): Promise<Response>;
  setTimeout(handler: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
  addEventListener(
    type: 'install' | 'activate',
    listener: (event: ExtendableEventLike) => void,
  ): void;
  addEventListener(type: 'fetch', listener: (event: FetchEventLike) => void): void;
}

/** What the service worker does with a request */
export type Strategy = 'network' | 'page' | 'cache-first';

/**
 * Saves, sessions and the leaderboard must be fresh, a write cannot be cached, another site is its own business, and a
 * part of a file (a Range request) cannot be cached whole. The page comes from the network first. The built files
 * (hashed names, never changed) and the installed ones come from the cache first; anything else from the network.
 */
export function strategyFor(
  request: Request,
  origin: string,
  installed: ReadonlySet<string> = new Set(),
): Strategy {
  const url = new URL(request.url);
  if (
    request.method !== 'GET' ||
    url.origin !== origin ||
    url.pathname.startsWith('/api/') ||
    request.headers.has('range')
  )
    return 'network';
  if (request.mode === 'navigate') return 'page';
  if (url.pathname.startsWith('/assets/') || installed.has(url.pathname)) return 'cache-first';
  return 'network';
}

const ignore = () => undefined;

export function installServiceWorker(
  scope: ServiceWorkerScopeLike,
  precache: readonly string[],
  version: string,
) {
  const cacheName = `${CACHE_PREFIX}${version}`;
  const open = () => scope.caches.open(cacheName);
  const installed = new Set(precache);

  scope.addEventListener('install', (event) => {
    // Asked of the server again: an HTTP cache or Cloudflare may hold older copies of the page and of public/
    event.waitUntil(
      open().then((cache) =>
        cache.addAll(
          precache.map(
            (url) => new Request(new URL(url, scope.location.origin), { cache: 'reload' }),
          ),
        ),
      ),
    );
  });

  scope.addEventListener('activate', (event) => {
    // Only now are the pages of the old version closed, so its cache can go
    event.waitUntil(
      scope.caches
        .keys()
        .then((names) =>
          Promise.all(
            names
              .filter((name) => name.startsWith(CACHE_PREFIX) && name !== cacheName)
              .map((name) => scope.caches.delete(name)),
          ),
        ),
    );
  });

  /** The network, or nothing after `ms`: a slow connection does not keep the game from starting */
  const network = (request: Request, ms: number) =>
    new Promise<Response | undefined>((resolve) => {
      const timer = scope.setTimeout(() => resolve(undefined), ms);
      scope.fetch(request).then(
        (response) => {
          scope.clearTimeout(timer);
          resolve(response);
        },
        () => {
          scope.clearTimeout(timer);
          resolve(undefined);
        },
      );
    });

  async function page(request: Request): Promise<Response> {
    const fresh = await network(request, NETWORK_TIMEOUT_MS);
    if (fresh?.ok) return fresh;
    const cache = await open();
    const game = await cache.match(APP_PAGE);
    if (game) return game;
    // An answer of the server, an error page too, says more than "no connection"
    if (fresh) return fresh;
    return (
      (await cache.match(OFFLINE_PAGE)) ??
      new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } })
    );
  }

  async function cacheFirst(event: FetchEventLike): Promise<Response> {
    const cache = await open();
    const cached = await cache.match(event.request);
    if (cached) return cached;
    const fresh = await scope.fetch(event.request);
    // Only a whole answer is kept, next to the answer: a full storage must not turn it into an error
    if (fresh.status === 200)
      event.waitUntil(cache.put(event.request, fresh.clone()).catch(ignore));
    return fresh;
  }

  scope.addEventListener('fetch', (event) => {
    const strategy = strategyFor(event.request, scope.location.origin, installed);
    if (strategy === 'network') return;
    event.respondWith(strategy === 'page' ? page(event.request) : cacheFirst(event));
  });
}
