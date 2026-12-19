import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';

const up = () => Promise.resolve();
const down = () => Promise.reject(new Error('connect ECONNREFUSED ep-secret-host.neon.tech:5432'));

describe('GET /api/health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(createApp({ pingDatabase: up })).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok' });
    expect(typeof res.body.uptimeSeconds).toBe('number');
  });

  it('does not touch the database: Render calls it every few seconds', async () => {
    const pingDatabase = vi.fn(down);
    const res = await request(createApp({ pingDatabase })).get('/api/health');

    expect(res.status).toBe(200);
    expect(pingDatabase).not.toHaveBeenCalled();
  });

  it('returns 404 for unknown routes', async () => {
    const res = await request(createApp({ pingDatabase: up })).get('/api/nope');

    expect(res.status).toBe(404);
  });
});

describe('GET /api/health/db', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 200 with status ok when the database answers', async () => {
    const pingDatabase = vi.fn(up);
    const res = await request(createApp({ pingDatabase })).get('/api/health/db');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(pingDatabase).toHaveBeenCalledTimes(1);
  });

  it('returns 503 when it does not, and keeps the reason out of the answer', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(createApp({ pingDatabase: down })).get('/api/health/db');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'unavailable' });
    expect(res.text).not.toContain('neon.tech');
    // The reason is in the server log
    expect(log).toHaveBeenCalledWith('Database check failed:', expect.any(Error));
  });
});
