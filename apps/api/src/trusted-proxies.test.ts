import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { CLOUDFLARE_RANGES, RENDER_RANGES, TRUSTED_PROXIES } from './trusted-proxies.js';

// An app with nothing but the setting of the real one and a route that says which address it counts
const app = express();
app.set('trust proxy', TRUSTED_PROXIES);
app.get('/ip', (req, res) => {
  res.json({ ip: req.ip });
});

/** The address the server counts for a request that arrives with this X-Forwarded-For */
async function callerOf(forwardedFor?: string): Promise<string> {
  const req = request(app).get('/ip');
  const res = await (forwardedFor === undefined ? req : req.set('X-Forwarded-For', forwardedFor));
  expect(res.status).toBe(200);
  return res.body.ip;
}

const PLAYER = '203.0.113.7';

describe('the caller behind Render and Cloudflare (#415)', () => {
  it('is the player on the way a player comes: through the static site rewrite', async () => {
    // As measured on staging: the player, Cloudflare twice, the rewrite of the static site (Render), Cloudflare,
    // Render's internal proxy
    const chain = `${PLAYER}, 172.71.151.132, 172.71.151.132,74.220.48.207, 162.158.110.239, 10.198.80.87`;
    expect(await callerOf(chain)).toBe(PLAYER);
  });

  it('is the same player whichever of Render and Cloudflare happen to carry the request', async () => {
    // Before #415 was fixed the counted address was the last one, which changes from request to request; the
    // rewrite of the static site was also seen at 74.220.48.216
    const first = `${PLAYER}, 172.71.151.132, 172.71.151.132,74.220.48.207, 162.158.110.239, 10.198.80.87`;
    const second = `${PLAYER}, 172.71.151.131, 172.71.151.131,74.220.48.216, 172.71.150.246, 10.199.214.8`;
    expect(await callerOf(first)).toBe(await callerOf(second));
  });

  it('is the player on the direct way to the API service too', async () => {
    expect(await callerOf(`${PLAYER}, 172.70.51.213, 10.199.227.225`)).toBe(PLAYER);
    expect(await callerOf(`${PLAYER}, 104.23.180.38, 10.199.214.8`)).toBe(PLAYER);
  });

  it('keeps two players apart', async () => {
    const via = (player: string) => `${player}, 172.70.51.213, 10.199.227.225`;
    expect(await callerOf(via('203.0.113.7'))).not.toBe(await callerOf(via('198.51.100.20')));
  });

  it('cannot be chosen by the caller: fake addresses in the header are to the left of the real one', async () => {
    expect(await callerOf(`1.2.3.4, ${PLAYER}, 172.70.51.213, 10.199.227.225`)).toBe(PLAYER);
    // Even a fake that looks like one of our proxies
    expect(await callerOf(`10.0.0.1, 172.70.0.1, ${PLAYER}, 172.70.51.213, 10.199.227.225`)).toBe(
      PLAYER,
    );
  });

  it('knows Cloudflare over IPv6', async () => {
    expect(await callerOf('2001:db8::7, 2606:4700:10::6814:b4, 10.199.227.225')).toBe(
      '2001:db8::7',
    );
  });

  it('counts an address it does not know as the caller: players behind a new proxy share a counter', async () => {
    expect(await callerOf(`${PLAYER}, 198.51.100.9, 10.199.227.225`)).toBe('198.51.100.9');
  });

  it('answers a request without the header with the address of the peer', async () => {
    expect(await callerOf()).toMatch(/127\.0\.0\.1|::1/);
  });
});

describe('the list of trusted proxies', () => {
  it('is what the API uses: the limits count the caller, not a proxy', () => {
    const real = createApp({ pingDatabase: () => Promise.resolve() });
    expect(real.get('trust proxy')).toBe(TRUSTED_PROXIES);
  });

  it('has Cloudflare and Render, the internal addresses and the local peer', () => {
    expect(TRUSTED_PROXIES).toEqual(expect.arrayContaining(['loopback', 'uniquelocal']));
    expect(TRUSTED_PROXIES).toEqual(
      expect.arrayContaining([...CLOUDFLARE_RANGES, ...RENDER_RANGES]),
    );
  });

  it('holds only entries Express can read: a bad one would throw when the app starts', () => {
    expect(() => createApp({ pingDatabase: () => Promise.resolve() })).not.toThrow();
    expect(TRUSTED_PROXIES.every((entry) => /^[a-z]+$|^[0-9a-f:.]+\/\d{1,3}$/i.test(entry))).toBe(
      true,
    );
  });
});
