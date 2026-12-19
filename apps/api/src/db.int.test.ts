// Against a real PostgreSQL with the migrations applied (`npm run db:deploy -w @chicken-farm/api`): what the
// database itself must guarantee, whatever the code above it does (PBI-22, ADR 0001, GDD §7.1).
import { newSave } from '@chicken-farm/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { createDb, pingDatabase } from './db.js';
import { appliedMigrations, migrationNames, pendingMigrations } from './migrations.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);

afterAll(async () => {
  await db.$disconnect();
});

interface Column {
  table_name: string;
  column_name: string;
  data_type: string;
}

describe('the database schema (PBI-22)', () => {
  it('answers a query', async () => {
    await expect(pingDatabase(db)).resolves.toBeUndefined();
  });

  it('has every migration of the repository applied, as the start of the container checks it', async () => {
    const applied = await appliedMigrations(db);
    expect(applied).toEqual(expect.arrayContaining(migrationNames()));
    expect(pendingMigrations(migrationNames(), applied)).toEqual([]);
  });

  it('has the tables of ADR 0001 with the agreed column types', async () => {
    const columns = await db.$queryRaw<Column[]>`
      SELECT table_name, column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('users', 'saves')
      ORDER BY table_name, ordinal_position`;
    expect(columns.map((c) => `${c.table_name}.${c.column_name}: ${c.data_type}`)).toEqual([
      'saves.user_id: uuid',
      'saves.version: integer',
      'saves.saved_at: timestamp with time zone',
      'saves.data: jsonb',
      'saves.xp: double precision',
      'users.id: uuid',
      'users.created_at: timestamp with time zone',
      'users.active_session_id: uuid',
      'users.guest: boolean',
      'users.email: text',
      'users.password_hash: text',
      'users.username: text',
      'users.username_key: text',
      'users.google_id: text',
      'users.last_seen_at: timestamp with time zone',
      'users.flagged_at: timestamp with time zone',
    ]);
  });

  it('has no bigint column anywhere: eggs and XP pass 10^18 (§7.1)', async () => {
    const columns = await db.$queryRaw<Column[]>`
      SELECT table_name, column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND data_type IN ('bigint', 'integer', 'smallint')`;
    // Whole-number columns that are allowed: counters that stay small
    const allowed = [
      'saves.version',
      'flag_logs.save_version',
      '_prisma_migrations.applied_steps_count',
    ];
    expect(
      columns.map((c) => `${c.table_name}.${c.column_name}`).filter((c) => !allowed.includes(c)),
    ).toEqual([]);
    expect(columns.some((c) => c.data_type === 'bigint')).toBe(false);
  });

  it('sorts the leaderboard with an index on xp, highest first', async () => {
    const indexes = await db.$queryRaw<{ indexdef: string }[]>`
      SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'saves'`;
    expect(indexes.map((i) => i.indexdef).join('\n')).toMatch(/\("?xp"? DESC\)/);
  });
});

describe('a save in the database (ADR 0001)', () => {
  it('keeps amounts far above 10^18 exactly, in the xp column and in the document', async () => {
    // 1.23 × 10^36 XP and 10^30 eggs: bigint ends at about 9.2 × 10^18
    const data = { ...newSave(), xp: 1.23e36, eggs: 1e30, goldenEggs: 123_456_789.25 };
    const user = await db.user.create({
      data: { save: { create: { version: 0, savedAt: new Date(), data, xp: data.xp } } },
    });
    try {
      const save = await db.save.findUniqueOrThrow({ where: { userId: user.id } });
      expect(save.xp).toBe(1.23e36);
      expect(save.data).toEqual(data);
      expect(save.version).toBe(0);
    } finally {
      await db.user.delete({ where: { id: user.id } });
    }
  });

  it('allows one save per account', async () => {
    const save = { version: 0, savedAt: new Date(), data: newSave(), xp: 0 };
    const user = await db.user.create({ data: { save: { create: save } } });
    try {
      await expect(db.save.create({ data: { ...save, userId: user.id } })).rejects.toThrow();
    } finally {
      await db.user.delete({ where: { id: user.id } });
    }
  });

  it('is deleted with its account', async () => {
    const user = await db.user.create({
      data: { save: { create: { version: 0, savedAt: new Date(), data: newSave(), xp: 0 } } },
    });
    await db.user.delete({ where: { id: user.id } });
    expect(await db.save.findUnique({ where: { userId: user.id } })).toBeNull();
  });

  it('cannot exist without an account', async () => {
    const orphan = db.save.create({
      data: {
        userId: '00000000-0000-4000-8000-000000000000',
        version: 0,
        savedAt: new Date(),
        data: newSave(),
        xp: 0,
      },
    });
    await expect(orphan).rejects.toThrow();
  });
});
