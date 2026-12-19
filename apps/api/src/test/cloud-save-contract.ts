// PBI-24: the same HTTP contract against memory and PostgreSQL.
import request from 'supertest';
import { AUTOSAVE_INTERVAL_MS, newSave, type SaveGame } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import type { AccountStore } from '../accounts.js';
import { createApp } from '../app.js';

export function cloudSaveContract(store: AccountStore, created: string[]) {
  let time = Date.parse('2026-11-17T12:00:00Z');
  // Keep the production per-IP request limit: several players can share a network.
  const server = createApp({
    pingDatabase: () => Promise.resolve(),
    store,
    now: () => new Date(time),
    limits: { guest: 100, perMinute: 120 },
  });
  async function player() {
    const res = await request(server).post('/api/auth/guest');
    expect(res.status).toBe(201);
    created.push(res.body.user.id);
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0]!.split(';')[0]!;
    const session = await request(server).post('/api/session').set('Cookie', cookie);
    expect(session.status).toBe(200);
    return { cookie, ...session.body } as {
      cookie: string;
      sessionId: string;
      version: number;
      savedAt: number;
      save: SaveGame;
    };
  }
  const put = (p: Awaited<ReturnType<typeof player>>, baseVersion: number, save = p.save) =>
    request(server).put('/api/save').set('Cookie', p.cookie).send({
      sessionId: p.sessionId,
      baseVersion,
      save,
      // A device cannot choose the server's metadata, even if it sends extra fields.
      savedAt: 1,
      version: 999,
    });

  describe('versioned cloud save (PBI-24, GDD §6.2, §7.3)', () => {
    it('authenticates before validating a save, then validates before checking the session', async () => {
      const unauthenticated = await request(server).put('/api/save').send({});
      expect(unauthenticated.status).toBe(401);
      expect(unauthenticated.body.error.code).toBe('UNAUTHENTICATED');
      const p = await player();
      const invalid = await request(server)
        .put('/api/save')
        .set('Cookie', p.cookie)
        .send({
          sessionId: 'replaced',
          baseVersion: p.version,
          save: { ...p.save, eggs: -1 },
        });
      expect(invalid.status).toBe(400);
      expect(invalid.body.error.code).toBe('INVALID_REQUEST');
      expect((await put(p, p.version)).status).toBe(200);
    });

    it('round-trips the complete document, with server timestamps and increasing versions', async () => {
      const p = await player();
      expect(p).toMatchObject({ version: 1, savedAt: time, save: newSave() });
      const save: SaveGame = {
        ...newSave(),
        eggs: 1e30,
        xp: 1.23e36,
        goldenEggs: 12,
        settings: { sound: false, music: false, hints: false },
        hintsShown: ['shop'],
        achievements: ['first-click'],
      };
      time += AUTOSAVE_INTERVAL_MS;
      const accepted = await put(p, p.version, save);
      expect(accepted.status).toBe(200);
      expect(accepted.body).toEqual({ version: 2, savedAt: time, flagged: false });
      const loaded = await request(server).post('/api/session').set('Cookie', p.cookie);
      expect(loaded.status).toBe(200);
      expect(loaded.body).toMatchObject({ version: 3, savedAt: time, save, offline: null });
    });

    it('rejects stale, future and oversized versions without overwriting the winner', async () => {
      const p = await player();
      const save = { ...p.save, eggs: 42 };
      expect((await put(p, p.version, save)).status).toBe(200);
      for (const version of [p.version, p.version + 2, 2 ** 31]) {
        const rejected = await put(p, version, { ...p.save, eggs: 999 });
        expect(rejected.status).toBe(409);
        expect(rejected.body.error.code).toBe('STALE_VERSION');
      }
      const loaded = await request(server).post('/api/session').set('Cookie', p.cookie);
      expect(loaded.body).toMatchObject({ version: p.version + 2, save });
    });

    it('checks replaced sessions before even an oversized version', async () => {
      const p = await player();
      await request(server).post('/api/session').set('Cookie', p.cookie);
      const rejected = await put(p, 2 ** 31);
      expect(rejected.status).toBe(409);
      expect(rejected.body.error.code).toBe('SESSION_REPLACED');
    });

    it('accepts exactly one simultaneous save on the same version and keeps its payload', async () => {
      const p = await player();
      const saves = [11, 22, 33].map((eggs) => ({ ...p.save, eggs, xp: eggs }));
      const results = await Promise.all(saves.map((save) => put(p, p.version, save)));
      expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
      for (const r of results.filter((r) => r.status === 409))
        expect(r.body.error.code).toBe('STALE_VERSION');
      const winner = saves[results.findIndex((r) => r.status === 200)];
      const loaded = await request(server).post('/api/session').set('Cookie', p.cookie);
      expect(loaded.body).toMatchObject({ version: p.version + 2, save: winner });
    });

    it('handles four 15-second autosave rounds for eight players on the same IP', async () => {
      const players = await Promise.all(Array.from({ length: 8 }, () => player()));
      for (let round = 1; round <= 4; round++) {
        time += AUTOSAVE_INTERVAL_MS;
        const results = await Promise.all(
          players.map((p, i) => put(p, p.version, { ...p.save, eggs: (i + 1) * round })),
        );
        results.forEach((res, i) => {
          expect(res.status).toBe(200);
          expect(res.body).toEqual({ version: round + 1, savedAt: time, flagged: false });
          players[i]!.version = res.body.version;
        });
      }
      const loaded = await Promise.all(
        players.map((p) => request(server).post('/api/session').set('Cookie', p.cookie)),
      );
      loaded.forEach((res, i) => {
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ version: 6, save: { eggs: (i + 1) * 4 } });
      });
    });
  });
}
