import { afterAll } from 'vitest';
import { createDb } from './db.js';
import { createPrismaStore } from './prisma-store.js';
import { cosmeticsContract } from './test/cosmetics-contract.js';
const url = process.env.DATABASE_URL;
if (!url) throw Error('Integration tests require DATABASE_URL');
const db = createDb(url);
const created: string[] = [];
afterAll(async () => {
  await db.flagLog.deleteMany({ where: { userId: { in: created } } });
  await db.user.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});
cosmeticsContract(createPrismaStore(db), created);
