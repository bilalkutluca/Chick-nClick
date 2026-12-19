import { describe, expect, it, vi } from 'vitest';
import { migrateIfNeeded, migrationNames, pendingMigrations } from './migrations.js';

const INIT = '20261115070825_init';
const NEXT = '20261201090000_device_keys';

describe('migrationNames', () => {
  it('lists the migration folders of the repository, oldest first, without migration_lock.toml', () => {
    const names = migrationNames();
    expect(names[0]).toBe(INIT);
    expect(names).toEqual([...names].sort());
    expect(names.every((name) => /^\d{14}_\w+$/.test(name))).toBe(true);
  });
});

describe('pendingMigrations', () => {
  it('is empty when the database has every migration of the build', () => {
    expect(pendingMigrations([INIT, NEXT], [INIT, NEXT])).toEqual([]);
    expect(pendingMigrations([], [])).toEqual([]);
  });

  it('names the ones the database lacks, in the order of the build', () => {
    expect(pendingMigrations([INIT, NEXT], [INIT])).toEqual([NEXT]);
    expect(pendingMigrations([INIT, NEXT], [])).toEqual([INIT, NEXT]);
  });

  it('ignores migrations the database has from a newer build (after a rollback of the code)', () => {
    expect(pendingMigrations([INIT], [INIT, NEXT])).toEqual([]);
  });
});

describe('migrateIfNeeded', () => {
  const quiet = () => {};

  it('does not start the Prisma CLI when nothing is pending: the usual start after a sleep', async () => {
    const deploy = vi.fn(() => Promise.resolve());
    const ran = await migrateIfNeeded({
      wanted: [INIT],
      applied: () => Promise.resolve([INIT]),
      deploy,
      log: quiet,
    });
    expect(ran).toBe(false);
    expect(deploy).not.toHaveBeenCalled();
  });

  it('runs it when the build brings a new migration, and says which', async () => {
    const deploy = vi.fn(() => Promise.resolve());
    const log = vi.fn();
    const ran = await migrateIfNeeded({
      wanted: [INIT, NEXT],
      applied: () => Promise.resolve([INIT]),
      deploy,
      log,
    });
    expect(ran).toBe(true);
    expect(deploy).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(`Migrations to apply: ${NEXT}`);
  });

  it('runs it when the applied migrations cannot be read: a new database has no migration table', async () => {
    const deploy = vi.fn(() => Promise.resolve());
    const ran = await migrateIfNeeded({
      wanted: [INIT],
      applied: () => Promise.reject(new Error('relation "_prisma_migrations" does not exist')),
      deploy,
      log: quiet,
    });
    expect(ran).toBe(true);
    expect(deploy).toHaveBeenCalledTimes(1);
  });

  it('fails when the migration fails, so the server never starts on a half-migrated database', async () => {
    const failed = new Error('prisma migrate deploy exited with code 1');
    const start = migrateIfNeeded({
      wanted: [INIT, NEXT],
      applied: () => Promise.resolve([INIT]),
      deploy: () => Promise.reject(failed),
      log: quiet,
    });
    await expect(start).rejects.toBe(failed);
  });
});
