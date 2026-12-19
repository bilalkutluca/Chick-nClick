import { afterAll } from 'vitest';
import { createDb } from './db.js';
import { createPrismaStore } from './prisma-store.js';
import { accountLogoutContract } from './test/account-logout-contract.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);
const created: string[] = [];
afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

accountLogoutContract(createPrismaStore(db), created);
