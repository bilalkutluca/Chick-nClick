// What the container runs (Dockerfile): bring the database up to date, then start the server. If a migration
// fails, this exits with an error before the server listens, and Render keeps the previous deploy running.
// Local development runs index.ts directly and migrates with `npm run db:migrate`.
import { migrateOnStart } from './migrations.js';

await migrateOnStart(process.env.DATABASE_URL);
await import('./index.js');
