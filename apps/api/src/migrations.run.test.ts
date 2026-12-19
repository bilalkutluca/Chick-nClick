// The parts of migrations.ts that talk to the outside: the query, the Prisma CLI as a child process and the two
// together. The database and the process are replaced here; the real ones run in db.int.test.ts and in the image.
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from './db.js';

const spawn = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ spawn }));

const fakeDb = vi.hoisted(() => ({ $queryRaw: vi.fn(), $disconnect: vi.fn() }));
vi.mock('./db.js', () => ({ createDb: vi.fn(() => fakeDb) }));

const { appliedMigrations, migrateOnStart, migrationNames, runMigrateDeploy } =
  await import('./migrations.js');

/**
 * A child process that ends with `code`, or fails to start with `error`. It is made when spawn is called, so its
 * event comes after the caller has attached its listeners.
 */
function child(result: { code: number | null } | { error: Error }) {
  const emitter = new EventEmitter();
  queueMicrotask(() =>
    'error' in result ? emitter.emit('error', result.error) : emitter.emit('exit', result.code),
  );
  return emitter;
}
const rows = (names: string[]) => names.map((migration_name) => ({ migration_name }));

beforeEach(() => {
  spawn.mockReset();
  fakeDb.$queryRaw.mockReset();
  fakeDb.$disconnect.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('appliedMigrations', () => {
  it('returns the names Prisma has recorded as applied', async () => {
    fakeDb.$queryRaw.mockResolvedValue(rows(['20261115070825_init', '20261201090000_next']));
    expect(await appliedMigrations(fakeDb as unknown as Db)).toEqual([
      '20261115070825_init',
      '20261201090000_next',
    ]);
  });

  it('asks only for migrations that finished and were not rolled back', async () => {
    fakeDb.$queryRaw.mockResolvedValue([]);
    await appliedMigrations(fakeDb as unknown as Db);
    const sql = (fakeDb.$queryRaw.mock.calls[0]![0] as readonly string[]).join('');
    expect(sql).toContain('_prisma_migrations');
    expect(sql).toContain('finished_at IS NOT NULL');
    expect(sql).toContain('rolled_back_at IS NULL');
  });

  it('rejects when the table cannot be read', async () => {
    fakeDb.$queryRaw.mockRejectedValue(new Error('relation "_prisma_migrations" does not exist'));
    await expect(appliedMigrations(fakeDb as unknown as Db)).rejects.toThrow('does not exist');
  });
});

describe('runMigrateDeploy', () => {
  it('runs `prisma migrate deploy` with this node, in apps/api, and resolves when it succeeds', async () => {
    spawn.mockImplementation(() => child({ code: 0 }));
    await expect(runMigrateDeploy()).resolves.toBeUndefined();

    const [command, args, options] = spawn.mock.calls[0]!;
    expect(command).toBe(process.execPath);
    // node_modules/prisma/build/index.js, the entry point of the CLI
    expect(path.basename(args[0])).toBe('index.js');
    expect(path.basename(path.dirname(path.dirname(args[0])))).toBe('prisma');
    expect(args.slice(1)).toEqual(['migrate', 'deploy']);
    // apps/api, the folder with prisma.config.ts
    expect(path.basename(path.resolve(options.cwd))).toBe('api');
    expect(options.stdio).toBe('inherit');
  });

  it('rejects when the CLI fails', async () => {
    spawn.mockImplementation(() => child({ code: 1 }));
    await expect(runMigrateDeploy()).rejects.toThrow('prisma migrate deploy exited with code 1');
  });

  it('rejects when the CLI was killed or could not start', async () => {
    spawn.mockImplementation(() => child({ code: null }));
    await expect(runMigrateDeploy()).rejects.toThrow('exited with code null');
    const failed = new Error('spawn ENOENT');
    spawn.mockImplementation(() => child({ error: failed }));
    await expect(runMigrateDeploy()).rejects.toBe(failed);
  });
});

describe('migrateOnStart', () => {
  it('refuses to start without DATABASE_URL', async () => {
    await expect(migrateOnStart(undefined)).rejects.toThrow('DATABASE_URL is not set');
    await expect(migrateOnStart('')).rejects.toThrow('DATABASE_URL is not set');
    expect(spawn).not.toHaveBeenCalled();
  });

  it('does not start the CLI when the database has every migration, and closes its connection', async () => {
    fakeDb.$queryRaw.mockResolvedValue(rows(migrationNames()));
    await migrateOnStart('postgres://example');
    expect(spawn).not.toHaveBeenCalled();
    expect(fakeDb.$disconnect).toHaveBeenCalledTimes(1);
  });

  it('starts the CLI on a new database', async () => {
    fakeDb.$queryRaw.mockRejectedValue(new Error('relation "_prisma_migrations" does not exist'));
    spawn.mockImplementation(() => child({ code: 0 }));
    await migrateOnStart('postgres://example');
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(fakeDb.$disconnect).toHaveBeenCalledTimes(1);
  });

  it('fails when the migration fails, and still closes its connection', async () => {
    fakeDb.$queryRaw.mockResolvedValue([]);
    spawn.mockImplementation(() => child({ code: 1 }));
    await expect(migrateOnStart('postgres://example')).rejects.toThrow('exited with code 1');
    expect(fakeDb.$disconnect).toHaveBeenCalledTimes(1);
  });
});
