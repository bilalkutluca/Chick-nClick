// The service worker of PBI-46 against a fake scope: what it caches, what it never caches, how a new version takes
// over, and what it shows offline (with the review of #106).
import { describe, expect, it, vi } from 'vitest';
import {
  APP_PAGE,
  CACHE_PREFIX,
  NETWORK_TIMEOUT_MS,
  OFFLINE_PAGE,
  installServiceWorker,
  strategyFor,
  type ServiceWorkerScopeLike,
} from './service-worker';

const ORIGIN = 'https://chicknclick.onrender.com';
const req = (path: string, init: RequestInit = {}, mode?: RequestMode) => {
  const request = new Request(new URL(path, ORIGIN), init);
  // jsdom's Request has no navigate mode; the browser sets it for page loads
  if (mode) Object.defineProperty(request, 'mode', { value: mode });
  return request;
};
const key = (r: RequestInfo) => (typeof r === 'string' ? r : new URL(r.url).pathname);
const PRECACHE = ['/index.html', '/assets/a.js', OFFLINE_PAGE, '/icons/icon-192.png'];

function fakeScope({
  online = true,
  slow = false,
  status = 200,
  putFails = false,
}: { online?: boolean; slow?: boolean; status?: number; putFails?: boolean } = {}) {
  const stores = new Map<string, Map<string, Response>>();
  const listeners: Record<string, (event: never) => void> = {};
  const added: RequestInfo[] = [];
  let timer: (() => void) | null = null;
  const scope = {
    location: { origin: ORIGIN },
    caches: {
      open: vi.fn(async (name: string) => {
        if (!stores.has(name)) stores.set(name, new Map());
        const store = stores.get(name)!;
        return {
          addAll: vi.fn(async (requests: RequestInfo[]) => {
            for (const r of requests) {
              added.push(r);
              store.set(key(r), new Response(`file ${key(r)}`));
            }
          }),
          put: vi.fn(async (r: RequestInfo, response: Response) => {
            if (putFails) throw new DOMException('Quota exceeded', 'QuotaExceededError');
            store.set(key(r), response);
          }),
          match: vi.fn(async (r: RequestInfo) => store.get(key(r))?.clone()),
        };
      }),
      keys: vi.fn(async () => [...stores.keys()]),
      delete: vi.fn(async (name: string) => stores.delete(name)),
    },
    fetch: vi.fn((r: RequestInfo): Promise<Response> => {
      if (slow) return new Promise<Response>(() => undefined);
      if (!online) return Promise.reject(new TypeError('Failed to fetch'));
      const path = key(r);
      return Promise.resolve(
        new Response(`network ${path}`, { status: path === '/assets/missing.png' ? 404 : status }),
      );
    }),
    setTimeout: vi.fn((handler: () => void) => {
      timer = handler;
      return 1;
    }),
    clearTimeout: vi.fn(),
    addEventListener: vi.fn((type: string, listener: (event: never) => void) => {
      listeners[type] = listener;
    }),
  };
  installServiceWorker(scope as unknown as ServiceWorkerScopeLike, PRECACHE, 'v2');
  /** Fires an event; resolves with what it answered, after what it kept with waitUntil */
  async function fire(type: string, request?: Request) {
    let answer: Promise<unknown> | undefined;
    const kept: Promise<unknown>[] = [];
    const event = {
      request,
      waitUntil: (p: Promise<unknown>) => kept.push(p),
      respondWith: (p: Promise<Response>) => (answer = p),
    };
    listeners[type]!(event as never);
    const result = await answer;
    await Promise.all(kept);
    return result;
  }
  const store = () => stores.get(`${CACHE_PREFIX}v2`)!;
  return { scope, stores, store, added, fire, runTimer: () => timer?.() };
}

describe('strategyFor (PBI-46)', () => {
  it('never caches the farm server, another site, a write or a part of a file', () => {
    expect(strategyFor(req('/api/session'), ORIGIN)).toBe('network');
    expect(strategyFor(req('/assets/a.js', { method: 'POST' }), ORIGIN)).toBe('network');
    expect(strategyFor(new Request('https://fonts.example.com/a.woff2'), ORIGIN)).toBe('network');
    expect(strategyFor(req('/assets/song.mp3', { headers: { Range: 'bytes=0-' } }), ORIGIN)).toBe(
      'network',
    );
  });

  it('loads the page from the network first, and only the built and installed files from the cache first', () => {
    const installed = new Set(['/icons/icon-192.png']);
    expect(strategyFor(req('/?ui=game', {}, 'navigate'), ORIGIN)).toBe('page');
    expect(strategyFor(req('/assets/index-abc.js'), ORIGIN, installed)).toBe('cache-first');
    expect(strategyFor(req('/icons/icon-192.png'), ORIGIN, installed)).toBe('cache-first');
    expect(strategyFor(req('/version.json'), ORIGIN, installed)).toBe('network');
  });
});

describe('the service worker (PBI-46)', () => {
  it('caches the game files when installed, asked of the server again, and does not take over open pages', async () => {
    const { store, added, fire } = fakeScope();
    await fire('install');
    expect([...store().keys()]).toEqual(PRECACHE);
    expect(added.every((r) => typeof r !== 'string' && r.cache === 'reload')).toBe(true);
  });

  it('deletes the caches of older versions only once it takes over', async () => {
    const { stores, fire } = fakeScope();
    stores.set(`${CACHE_PREFIX}v1`, new Map());
    stores.set('another-app', new Map());
    await fire('install');
    expect([...stores.keys()]).toContain(`${CACHE_PREFIX}v1`);
    await fire('activate');
    expect([...stores.keys()].sort()).toEqual(['another-app', `${CACHE_PREFIX}v2`]);
  });

  it('leaves the requests to the farm server alone', async () => {
    const { scope, fire } = fakeScope();
    expect(await fire('fetch', req('/api/save', { method: 'PUT' }))).toBeUndefined();
    expect(await fire('fetch', req('/version.json'))).toBeUndefined();
    expect(scope.fetch).not.toHaveBeenCalled();
  });

  it('answers a built file from the cache without the network', async () => {
    const { scope, fire } = fakeScope();
    await fire('install');
    const response = (await fire('fetch', req('/assets/a.js'))) as Response;
    expect(await response.text()).toBe('file /assets/a.js');
    expect(scope.fetch).not.toHaveBeenCalled();
  });

  it('fetches a built file it does not have and keeps it, but not an error', async () => {
    const { scope, fire } = fakeScope();
    await fire('install');
    expect(await ((await fire('fetch', req('/assets/b.png'))) as Response).text()).toBe(
      'network /assets/b.png',
    );
    await fire('fetch', req('/assets/b.png'));
    expect(scope.fetch).toHaveBeenCalledTimes(1);
    expect(((await fire('fetch', req('/assets/missing.png'))) as Response).status).toBe(404);
    await fire('fetch', req('/assets/missing.png'));
    expect(scope.fetch).toHaveBeenCalledTimes(3);
  });

  it('still answers when the storage is full', async () => {
    const { fire } = fakeScope({ putFails: true });
    const response = (await fire('fetch', req('/assets/b.png'))) as Response;
    expect(await response.text()).toBe('network /assets/b.png');
  });

  it('loads the page from the network, and keeps the installed page as it was', async () => {
    const { store, fire } = fakeScope();
    await fire('install');
    const response = (await fire('fetch', req('/?ui=game', {}, 'navigate'))) as Response;
    expect(await response.text()).toBe('network /');
    expect(await store().get(APP_PAGE)!.text()).toBe('file /index.html');
  });

  it('starts the game from the cache without a connection, and when the server answers with an error', async () => {
    const offline = fakeScope({ online: false });
    await offline.fire('install');
    const page = (await offline.fire('fetch', req('/', {}, 'navigate'))) as Response;
    expect(await page.text()).toBe('file /index.html');

    const failing = fakeScope({ status: 502 });
    await failing.fire('install');
    const shown = (await failing.fire('fetch', req('/', {}, 'navigate'))) as Response;
    expect(await shown.text()).toBe('file /index.html');
  });

  it(`does not wait more than ${NETWORK_TIMEOUT_MS / 1000} s for a slow network, and clears its timer otherwise`, async () => {
    const slow = fakeScope({ slow: true });
    await slow.fire('install');
    const pending = slow.fire('fetch', req('/', {}, 'navigate')) as Promise<Response>;
    await Promise.resolve();
    slow.runTimer();
    expect(await (await pending).text()).toBe('file /index.html');

    const quick = fakeScope();
    await quick.fire('fetch', req('/', {}, 'navigate'));
    expect(quick.scope.clearTimeout).toHaveBeenCalledWith(1);
  });

  it('says "no connection" only when the network failed', async () => {
    const withPage = fakeScope({ online: false });
    const cache = await withPage.scope.caches.open(`${CACHE_PREFIX}v2`);
    await cache.addAll([OFFLINE_PAGE]);
    const offline = (await withPage.fire('fetch', req('/', {}, 'navigate'))) as Response;
    expect(await offline.text()).toBe(`file ${OFFLINE_PAGE}`);

    const bare = fakeScope({ online: false });
    expect(((await bare.fire('fetch', req('/', {}, 'navigate'))) as Response).status).toBe(503);

    // Nothing cached and the server answers with an error: its own page, not "No connection"
    const error = fakeScope({ status: 500 });
    expect(((await error.fire('fetch', req('/', {}, 'navigate'))) as Response).status).toBe(500);
  });
});
