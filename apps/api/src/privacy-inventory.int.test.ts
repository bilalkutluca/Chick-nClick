// PBI-33, GDD §6.5: "only the username, email (password accounts), Google ID and game data are stored". Every column of
// the database is listed here with what it is. A new column fails this test until it is listed, and a column of
// personal data cannot be listed without the privacy policy and the KVKK notice (apps/web/src/content/legal-texts.ts)
// being changed to say so: the test for those texts checks the same names.
import request from 'supertest';
import { newSave } from '@chicken-farm/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createDb } from './db.js';
import { createPrismaStore } from './prisma-store.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);
const created: string[] = [];
afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

type Kind =
  /** Says who the player is: named in the privacy policy */
  | 'personal'
  /** Who is a friend of whom, and who asked whom: named in the privacy policy as the friends */
  | 'social'
  /** The game itself */
  | 'game'
  /** Keeps the service working; says nothing about the person */
  | 'technical';

const INVENTORY: Record<string, Record<string, Kind>> = {
  users: {
    id: 'technical',
    created_at: 'technical',
    guest: 'technical',
    active_session_id: 'technical',
    last_seen_at: 'technical',
    flagged_at: 'technical',
    username: 'personal',
    username_key: 'personal',
    email: 'personal',
    password_hash: 'personal',
    google_id: 'personal',
  },
  device_keys: { hash: 'technical', user_id: 'technical', created_at: 'technical' },
  saves: {
    user_id: 'technical',
    version: 'technical',
    saved_at: 'technical',
    data: 'game',
    xp: 'game',
  },
  password_resets: { user_id: 'technical', token_hash: 'technical', expires_at: 'technical' },
  friend_requests: {
    id: 'technical',
    from_user_id: 'social',
    to_user_id: 'social',
    created_at: 'technical',
  },
  friendships: { user_id: 'social', friend_id: 'social', created_at: 'technical' },
  flag_logs: {
    id: 'technical',
    user_id: 'technical',
    created_at: 'technical',
    save_version: 'technical',
    reason: 'technical',
    details: 'technical',
  },
};

describe('what the database stores about a player (PBI-33, GDD §6.5)', () => {
  it('has exactly the tables and columns of the inventory', async () => {
    const rows = await db.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name <> '_prisma_migrations'
      ORDER BY table_name, column_name`;
    const found: Record<string, string[]> = {};
    for (const row of rows) (found[row.table_name] ??= []).push(row.column_name);
    const expected = Object.fromEntries(
      Object.entries(INVENTORY).map(([table, columns]) => [table, Object.keys(columns).sort()]),
    );
    expect(found).toEqual(expected);
  });

  it('keeps who is a friend of whom to the two friendship tables, and nothing else is social', () => {
    const social = Object.entries(INVENTORY).flatMap(([table, columns]) =>
      Object.entries(columns)
        .filter(([, kind]) => kind === 'social')
        .map(([column]) => `${table}.${column}`),
    );
    expect(social.sort()).toEqual([
      'friend_requests.from_user_id',
      'friend_requests.to_user_id',
      'friendships.friend_id',
      'friendships.user_id',
    ]);
  });

  it('keeps personal data to the username, the email, the Google ID and the hash of the password', () => {
    const personal = Object.entries(INVENTORY).flatMap(([table, columns]) =>
      Object.entries(columns)
        .filter(([, kind]) => kind === 'personal')
        .map(([column]) => `${table}.${column}`),
    );
    expect(personal.sort()).toEqual([
      'users.email',
      'users.google_id',
      'users.password_hash',
      'users.username',
      'users.username_key',
    ]);
  });

  it('stores the flag log as numbers: no save, no account data', async () => {
    const [row] = await db.$queryRaw<{ data_type: string }[]>`
      SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'flag_logs' AND column_name = 'user_id'`;
    // It names the account only while there is one: the key is nullable and goes null with the account (§6.5)
    expect(row?.data_type).toBe('uuid');
    const [nullable] = await db.$queryRaw<{ is_nullable: string; delete_rule: string }[]>`
      SELECT c.is_nullable, rc.delete_rule
      FROM information_schema.columns c
      JOIN information_schema.key_column_usage k
        ON k.table_name = c.table_name AND k.column_name = c.column_name
      JOIN information_schema.referential_constraints rc ON rc.constraint_name = k.constraint_name
      WHERE c.table_schema = 'public' AND c.table_name = 'flag_logs' AND c.column_name = 'user_id'`;
    expect(nullable).toEqual({ is_nullable: 'YES', delete_rule: 'SET NULL' });
  });

  it('keeps only the fields of the save document: anything else a client adds is dropped', async () => {
    const store = createPrismaStore(db);
    const server = createApp({
      pingDatabase: () => Promise.resolve(),
      store,
      limits: { guest: 100, perMinute: 1000 },
    });
    const guest = await request(server).post('/api/auth/guest');
    created.push(guest.body.user.id);
    const cookie = ([] as string[]).concat(guest.headers['set-cookie'] ?? [])[0]!.split(';')[0]!;
    const session = await request(server).post('/api/session').set('Cookie', cookie);
    const put = await request(server)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({
        sessionId: session.body.sessionId,
        baseVersion: session.body.version,
        save: { ...newSave(), email: 'hen@example.com', realName: 'Hen Hen' },
      });
    expect(put.status).toBe(200);
    const [stored] = await db.$queryRaw<{ data: Record<string, unknown> }[]>`
      SELECT data FROM saves WHERE user_id = ${guest.body.user.id}::uuid`;
    expect(Object.keys(stored!.data).sort()).toEqual(Object.keys(newSave()).sort());
    expect(JSON.stringify(stored!.data)).not.toContain('hen@example.com');
  });
});
