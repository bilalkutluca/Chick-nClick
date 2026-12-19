import { afterAll } from 'vitest';
import { createDb } from './db.js';
import { createPrismaStore } from './prisma-store.js';
import { leaderboardContract } from './test/leaderboard-contract.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);
const created: string[] = [];
afterAll(async () => {
  await db.flagLog.deleteMany({ where: { userId: { in: created } } });
  await db.user.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

leaderboardContract(createPrismaStore(db), created);
