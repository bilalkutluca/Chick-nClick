# PBI-22 · Test cases: Production setup (domain, HTTPS, database, deploy)

PBI: #82 · Design doc: §7.1, §8 · ADR 0001, ADR 0002 · Written by: Bedirhan Kalkan, with Claude Code (#237) ·
Reviewed by: _(no review task for this PBI)_

**Scope:** the server and the database on their hosts (PBI-22 acceptance criteria):
- the API on Render and PostgreSQL on Neon, both reached over HTTPS;
- the Prisma schema and its migrations, with `double precision` for XP and no `bigint`;
- the automatic deploy after the `ci` check, and `/api/health`.

The AC numbers are the ones of the issue as it was written: AC 2 was the domain. It was moved to PBI-51 on
15.11.2026 (#111), and TC-22-10 went with it.

Not covered here: accounts, sessions and saves, which use the database from PBI-23 on. No route of the game reads
or writes it yet, so "the database works" is tested with `/api/health/db`, the migrations and the integration tests.

**Addresses**
- Game: https://chicknclick.onrender.com (the static site; it forwards `/api/*` to the API)
- API service: https://chicknclick-api.onrender.com
- A domain: none yet. It belongs to PBI-51 now (#111, task #150).

**What a tester needs**
- TC-22-01 to -03 and -06 need a terminal with `curl` (or a browser) and a GitHub account that can read the
  repository.
- TC-22-04 and -05 need access to the Render dashboard and the Neon console (the Product Owner has it). Without
  access they are **Blocked**, not failed.
- TC-22-11 needs Docker Desktop.

**The API sleeps** after 15 minutes without traffic (Render's free plan). The first request can take a minute; wait
for it, then run the case. A slow first answer is not a failure.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-22-01 | HTTPS with a valid certificate, and HTTP redirects to it | Manual | AC 1 · ADR 0002 |
| TC-22-02 | `/api/health` answers 200 | Manual | AC 4 |
| TC-22-03 | The API reaches PostgreSQL | Manual | AC 1 |
| TC-22-04 | The hosts and regions of ADR 0002 | Manual *(dashboard access)* | AC 1 · ADR 0002 |
| TC-22-05 | A deploy applies a new migration, and a plain start does not run the Prisma CLI | Manual *(dashboard access)* | AC 3, AC 4 |
| TC-22-06 | `main` deploys after the `ci` check, and only then | Manual | AC 4 |
| TC-22-07 | The schema and the migrations: tables, column types, no `bigint` | Automated | AC 3 · §7.1, ADR 0001 |
| TC-22-08 | Unit tests of the health routes and the start of the container | Automated | AC 1, AC 4 |
| TC-22-09 | The connection string is not in the repository | Review | AC 1 · ADR 0002 |
| TC-22-10 | ~~The domain points at the game, with HTTPS~~ *Retired: moved to PBI-51* | Manual | AC 2 |
| TC-22-11 | The container on a teammate's machine | Manual *(Docker)* | AC 1, AC 3 |

## TC-22-01 · HTTPS with a valid certificate, and HTTP redirects to it

- **Covers:** AC 1 · ADR 0002 (HTTPS is needed for the PWA, Google sign-in and secure cookies)
- **Type:** Manual
- **Steps:**
  1. Open https://chicknclick.onrender.com in a browser and look at the lock symbol (or its certificate).
  2. `curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" http://chicknclick.onrender.com/api/health`
  3. The same for `http://chicknclick-api.onrender.com/api/health`.
- **Expected:**
  - Step 1: the page loads without a certificate warning; the certificate is valid today and covers the host name.
  - Steps 2 and 3: `301` and the same address starting with `https://`. Nothing is served over plain HTTP.

## TC-22-02 · `/api/health` answers 200

- **Covers:** AC 4
- **Type:** Manual
- **Steps:**
  1. `curl -s -w " [%{http_code}]\n" https://chicknclick.onrender.com/api/health`
  2. The same for `https://chicknclick-api.onrender.com/api/health`.
- **Expected:** both answer `{"status":"ok","uptimeSeconds":<a number>} [200]`. The first goes through the game's
  address, which shows that the static site forwards `/api/*` to the API (one origin, as the device-key cookie
  needs it).

## TC-22-03 · The API reaches PostgreSQL

- **Covers:** AC 1 (the API and PostgreSQL run on their hosts)
- **Type:** Manual
- **Steps:**
  1. `curl -s -w " [%{http_code}]\n" https://chicknclick.onrender.com/api/health/db`
  2. Wait 6 minutes without calling the API, so that Neon has stopped the idle database, and repeat step 1.
- **Expected:**
  - Step 1: `{"status":"ok"} [200]`: the server ran a query on the database.
  - Step 2: `{"status":"ok"} [200]` again, possibly after a few seconds: the database woke up within the 10-second
    connection timeout of the server. (If the API itself slept, the answer takes up to a minute.)

## TC-22-04 · The hosts and regions of ADR 0002

- **Covers:** AC 1 · ADR 0002 (Render and Neon, both in Frankfurt)
- **Type:** Manual *(needs the Render dashboard and the Neon console)*
- **Steps:**
  1. Render dashboard: open the service `chicknclick-api` and read its region and instance type; open **Environment**.
  2. Neon console: open the project and read its region and PostgreSQL version; open **Tables**.
- **Expected:**
  - Step 1: region Frankfurt, instance type Free. **Environment** has `DATABASE_URL`; its value is hidden or shown
    only to the owner, and its host name ends with `.eu-central-1.aws.neon.tech` and does not contain `-pooler`.
  - Step 2: region AWS Europe (Frankfurt), PostgreSQL 18. The tables `users`, `saves` and `_prisma_migrations`
    exist; `_prisma_migrations` has one row per folder of `apps/api/prisma/migrations`.

## TC-22-05 · A deploy applies a new migration, and a plain start does not run the Prisma CLI

- **Covers:** AC 3, AC 4 (migrations on deploy; ADR 0002 "As built")
- **Type:** Manual *(needs the Render dashboard)*
- **Steps:**
  1. Render dashboard, `chicknclick-api`, **Logs**: read the log of the first deploy with the database (commit
     `4b1080c`, 15.11.2026), or of any later deploy that brought a new migration.
  2. Read the log of a deploy, or of a start after a sleep, that brought no new migration.
- **Expected:**
  - Step 1: `Applying migration` with the name of the migration, then `All migrations have been successfully
    applied.`, and only then `API listening`.
  - Step 2: `No migration to apply: the database has all <n> of this build.` and then `API listening`. The lines
    of the Prisma CLI (`Prisma schema loaded`, `Datasource "db"`) do not appear: the CLI was not started.

## TC-22-06 · `main` deploys after the `ci` check, and only then

- **Covers:** AC 4 (merging to `main` deploys automatically after the `ci` check passes)
- **Type:** Manual
- **Steps:**
  1. On GitHub, open a merged pull request and its merge commit on `main`: note when its checks finished. Open the
     repository's **Deployments** and find the same commit.
  2. Read `/api/health` right after such a deploy.
  3. `gh run list --branch main --event push --status failure` lists the commits of `main` whose `ci` failed. Look
     for each of them in **Deployments**.
- **Expected:**
  - Step 1: both services (`chicknclick`, `chicknclick-api`) have a deployment of that commit, created after the
    last check finished (seconds later).
  - Step 2: `uptimeSeconds` is small: the server was started by the deploy.
  - Step 3: no commit with a failed `ci` has a deployment. `render.yaml` sets `autoDeployTrigger: checksPass` for
    both services.

## TC-22-07 · The schema and the migrations: tables, column types, no `bigint`

- **Covers:** AC 3 · GDD §7.1, ADR 0001
- **Type:** Automated:
  - `apps/api/src/db.int.test.ts` (the integration tests, on the PostgreSQL of the `ci` job);
  - the `ci` steps "Apply the migrations" and "Check that the schema matches the migrations".
- **Steps:**
  1. Read the `ci` run of the latest commit on `main`. Locally: `docker compose up -d`, then
     `npm run db:deploy -w @chicken-farm/api`, `npm run db:check -w @chicken-farm/api` and `npm run test:integration`.
- **Expected:** all pass. They check:
  - every migration applies to an empty database, and `schema.prisma` has no change without a migration;
  - `saves` has `user_id uuid`, `version integer`, `saved_at timestamp with time zone`, `data jsonb` and
    `xp double precision`; `users` has `id uuid` and `created_at`;
  - no column of the database is `bigint`;
  - 1.23 × 10^36 XP and 10^30 eggs are read back exactly, from the `xp` column and from the document;
  - one save per account, deleted with its account, none without an account; an index on `xp`, highest first.

## TC-22-08 · Unit tests of the health routes and the start of the container

- **Covers:** AC 1, AC 4
- **Type:** Automated: `apps/api/src/app.test.ts`, `migrations.test.ts`, `migrations.run.test.ts`, `db.test.ts`
- **Steps:**
  1. `npm run test`.
- **Expected:** all pass. They check:
  - `/api/health` answers 200 without calling the database; `/api/health/db` answers 200 or 503, and the reason of
    a failure is in the log, not in the answer;
  - the start runs `prisma migrate deploy` when the build has a migration the database lacks, or when the
    migration table cannot be read, and not otherwise; a failed migration fails the start; without `DATABASE_URL`
    it refuses to start;
  - the server's driver asks for `sslmode=verify-full` where the connection string says `require`.

## TC-22-09 · The connection string is not in the repository

- **Covers:** AC 1 · ADR 0002 (`DATABASE_URL` is a secret of the API service, never committed)
- **Type:** Review
- **Steps:**
  1. `git grep -n -I -E "neon\.tech|postgres(ql)?://[^ ]+:[^ ]+@"` in the repository, and
     `git log --all --oneline -S"neon.tech"` for its history.
  2. Read `render.yaml`, `.env.example`, `.gitignore` and the workflow files.
- **Expected:**
  - Step 1: the only matches are local or made-up addresses: `localhost`, the `db` host of docker compose, the `ci`
    database, and example host names in tests and documentation (`ep-example…`, `ep-secret-host…`). No real Neon host
    with a password.
  - Step 2: `render.yaml` names `DATABASE_URL` with `sync: false` and no value; `.env.example` has the local
    database only; `.env` is ignored by git; no workflow uses a Neon secret.

## TC-22-10 · The domain points at the game, with HTTPS

- **Retired** on 15.11.2026: the domain was moved from PBI-22 to PBI-51 (#111, task #150). The steps stay here
  for the case that PBI-51 writes.
- **Covers:** AC 2 (the domain is bought and points at the game)
- **Type:** Manual
- **Preconditions:** the domain exists and is added to the static site on Render (#150).
- **Steps:**
  1. Open `https://<domain>` and `https://www.<domain>` in a browser.
  2. `curl -s -w " [%{http_code}]\n" https://<domain>/api/health/db`
  3. `curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" http://<domain>/`
- **Expected:**
  - Step 1: the game loads on both, without a certificate warning; one of the two redirects to the other.
  - Step 2: `{"status":"ok"} [200]`: `/api/*` is forwarded on the domain too.
  - Step 3: `301` to `https://`.

## TC-22-11 · The container on a teammate's machine

- **Covers:** AC 1, AC 3 (the image of `apps/api/Dockerfile` is what Render runs)
- **Type:** Manual *(needs Docker Desktop; port 3000 free)*
- **Steps:**
  1. `docker compose --profile full up -d --build`, then `docker compose logs api`.
  2. `curl -s -w " [%{http_code}]\n" localhost:3000/api/health/db`
  3. `docker compose stop db`, repeat step 2, then read `localhost:3000/api/health`; `docker compose start db`.
  4. `docker compose stop api`, then `docker compose ps -a` and `docker compose logs api`.
- **Expected:**
  - Step 1: the log ends with `All migrations have been successfully applied.` (a new local database) or
    `No migration to apply: the database has all <n> of this build.`, followed by `API listening`.
  - Step 2: `{"status":"ok"} [200]`.
  - Step 3: `{"status":"unavailable"} [503]` within about 10 seconds, while `/api/health` still answers 200: the
    server stays up without its database.
  - Step 4: the `api` container is `Exited (0)` after a few seconds, and its log ends with `SIGTERM: shutting down`.
