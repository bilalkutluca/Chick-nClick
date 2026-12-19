import { afterAll } from 'vitest';
import { createDb } from './db.js';
import { createPrismaStore } from './prisma-store.js';
import { MARKER_DELETE_POINTS, accountDeleteContract } from './test/account-delete-contract.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);
const created: string[] = [];
afterAll(async () => {
  // The rows of deleted accounts have no user to find them by: the marker is the claim of that test
  await db.flagLog.deleteMany({
    where: {
      OR: [
        { userId: { in: created } },
        { reason: 'prestige-points', details: { path: ['claimed'], equals: MARKER_DELETE_POINTS } },
      ],
    },
  });
  await db.user.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

accountDeleteContract(createPrismaStore(db), created);
