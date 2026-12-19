# Chick'nClick

> **Note:** This is a read-only copy of our university team project, published so the code can be viewed. Development
> happens in a private team repository, so the commit history, issues and pull requests are not included here.

An idle/clicker game for the browser and phones: tap the coop for eggs, buy chickens and auto-clickers,
merge 3 of a level into 1 of the next level, collect golden eggs for permanent upgrades and prestige.
Software engineering class project, built with Scrum by a team of 6.

- **Game design and project plan (source of truth):** [docs/game-design.md](docs/game-design.md)
- Backlog source (Epic 1–5 = the design doc's Görev 1–5, each with PBIs): [backlog.json](backlog.json)
- How we work (branches, PRs, backlog, Definition of Done): [CONTRIBUTING.md](CONTRIBUTING.md)

## Staging

- Game: https://chicknclick.onrender.com
- API health: https://chicknclick.onrender.com/api/health
- Does the API reach the database: https://chicknclick.onrender.com/api/health/db

`main` deploys automatically to [Render](https://render.com) (free plan, see [render.yaml](render.yaml)) once the
`ci` check has passed. The free API sleeps after 15 minutes without traffic; the first request then takes up to a
minute, and until it answers the game shows "Farm server offline" but stays playable. The database is PostgreSQL
on [Neon](https://neon.com)'s free plan, in Frankfurt like the API. Why these hosts:
[docs/decisions/0002-hosting.md](docs/decisions/0002-hosting.md). How it was set up:
[Staging setup](#staging-setup-render-and-neon).

## Local development

1. Install [Node.js 24](https://nodejs.org), [Git](https://git-scm.com) and [Docker Desktop](https://www.docker.com/products/docker-desktop/).
2. `gh repo clone bilalkutluca/Chick-nClick` and `cd Chick-nClick`
3. `npm install` (installs all workspaces and builds `packages/shared`)
4. Copy `.env.example` to `.env`
5. `docker compose up -d` to start PostgreSQL
6. `npm run db:deploy -w @chicken-farm/api` to create the tables (again after pulling a new migration)
7. `npm run dev` and open http://localhost:5173 (API on http://localhost:3000/api/health)

The game itself runs without Docker or the API; steps 4 to 6 are only needed for accounts and cloud saves.

After `git pull`, run `npm install` again: it also rebuilds `packages/shared`, and the web app uses that build. A
stale one shows up as errors like `… is not a function` (`npm run dev` keeps it built while it runs).

### Addresses for development

| Address | What opens |
| --- | --- |
| `/` | The game (`apps/web/src/ui/GameScreen.tsx`) |
| `/?ui=prototype` | The plain prototype of PBI-06, to compare the rules |
| `/?ui=sprites` | All chicken and auto-clicker graphics |
| `/?state=level-5` | A prepared game that is never saved; more names in `apps/web/src/engine/test-states.ts` |
| `/?popup=friends` | A window without clicking to it: `offline`, `device`, `flag`, `account`, `delete`, `leaderboard`, `friends`, `achievements`, `login` (`ui/popups/popup-state.ts`) |
| `/?page=privacy`, `/?page=kvkk` | The legal pages |

| Command | What it does |
| --- | --- |
| `npm run dev` | Web (Vite) + API (tsx) + shared types in watch mode |
| `npm run lint` | ESLint + Prettier check (`npm run format` fixes formatting) |
| `npm run typecheck` | TypeScript in every workspace |
| `npm run test` | Unit tests (Vitest); add `-- --coverage` for a coverage report |
| `npm run test:integration` | API tests against PostgreSQL (needs steps 4 to 6) |
| `npm run test:e2e` | Playwright browser tests (first time: `npx playwright install chromium`) |
| `npm run build` | Production build of shared, api and web |
| `docker compose --profile full up -d` | PostgreSQL + the API in a container, as on Render |
| `npm run db:migrate -w @chicken-farm/api -- --name <what-changed>` | After changing `schema.prisma`: writes a new migration and applies it locally |
| `npm run db:deploy -w @chicken-farm/api` | Applies the migrations that are not applied yet |
| `npm run db:check -w @chicken-farm/api` | Fails if `schema.prisma` has a change without a migration |

## Database

The tables are defined in [apps/api/prisma/schema.prisma](apps/api/prisma/schema.prisma) (how the save is stored:
[ADR 0001](docs/decisions/0001-save-storage.md)). Every change to them is a **migration**: a folder with one SQL
file in `apps/api/prisma/migrations`, named with the time it was written.

**Changing the schema**

1. Edit `schema.prisma`.
2. `npm run db:migrate -w @chicken-farm/api -- --name add-device-keys` writes the migration and applies it to your
   local database. Read the SQL it wrote.
3. Commit `schema.prisma` and the new migration folder together.

Rules:

- A migration that is on `main` is never edited or deleted: staging has already applied it. To correct it, write a
  new one.
- Eggs and XP are `Float` in Prisma (`double precision`), never `BigInt`: they pass 10^18 (GDD §7.1). An
  integration test fails for any `bigint` column.
- The Prisma client is generated code in `apps/api/src/generated`. It is not committed; `npm install` writes it,
  and `npm run db:generate -w @chicken-farm/api` writes it again after a change to the schema.

**What checks it**

- `ci` applies every migration to an empty PostgreSQL, runs `db:check` and the API integration tests.
- On a deploy the API container compares the migrations of the build with the ones the database has, and runs
  `prisma migrate deploy` when there is a new one (`apps/api/src/migrations.ts`). If a migration fails, the new
  version does not start and Render keeps the old one running; the Render log says why.

### Staging setup (Render and Neon)

Done once, on 15.11.2026 (PBI-22). To repeat it, for example for a second environment:

1. **Neon:** create a project with PostgreSQL 18 (the major version of `docker-compose.yml` and `ci`) in the region AWS
   Europe (Frankfurt), where the API runs. The region cannot be changed later.
2. In the Neon console press **Connect**, turn **Connection pooling off** and copy the connection string. Its host
   name must not contain `-pooler`: migrations need a direct connection, and one server that keeps running does
   not need the pooler. Keep `sslmode=require` in it as Neon writes it (the Prisma CLI needs that spelling; the
   server itself asks for the stricter `verify-full`, see `apps/api/src/db.ts`).
3. **Render:** open the service `chicknclick-api`, then **Environment**, and add the variable `DATABASE_URL` with
   that string. It is a secret: it is only in the Render dashboard, never in the repository, a chat or an issue.
   `render.yaml` names the variable with `sync: false`, which means "the value is set by hand".
4. Deploy (merge to `main`, or **Manual Deploy** on Render). The log of the API shows the migrations being applied
   and then `API listening`.
5. Check https://chicknclick.onrender.com/api/health/db: `{"status":"ok"}`.

If the password is ever exposed: reset it in the Neon console (Roles), put the new connection string into
`DATABASE_URL` on Render and choose **Save and deploy**.

### Google sign-in (PBI-26)

The API checks Google ID tokens against the OAuth client of the game and stores only the Google account ID (GDD
§6.5). Until `GOOGLE_CLIENT_ID` is set, the API runs but every Google sign-in answers 503 `GOOGLE_UNAVAILABLE`. To
set it up, once per
environment:

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project for the game (or use the
   team's) and open **APIs & Services → OAuth consent screen**: app name "Chick'nClick", a support email of the team,
   user type **External**, scopes `openid` only. Google still puts the email and name into the ID token; the server
   ignores them and keeps nothing but the account ID. While the app is in **Testing**, only the test users listed
   there can sign in: choose **Publish app** before real players use it.
2. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type **Web application**. Under
   **Authorized JavaScript origins** add the game's address: `https://chicknclick.onrender.com` for staging, and the
   production domain once it exists. For local development use a separate client with both `http://localhost`
   and `http://localhost:5173`.
3. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`; it is not a secret, the client sends it to
   Google too). On Render open `chicknclick-api` → **Environment** and set `GOOGLE_CLIENT_ID` to it, then **Save and
   deploy**. The API log no longer shows `GOOGLE_CLIENT_ID is not set`.
4. The game screen calls Google Identity Services with the same client ID and sends the ID token to
   `POST /api/auth/google` (docs/api.md). No client secret is needed: the server only checks ID tokens.

## CI

[GitHub Actions](.github/workflows/ci.yml) runs on every pull request: lint, type check, unit tests with
coverage, build and API integration tests (against PostgreSQL). Merges to `main` also run the Playwright
E2E tests. Only merge a PR when its `ci` check is green; whoever turns `main` red fixes it first.

Every result (passed or failed) is posted to the team's Teams chat through a Teams Workflows webhook stored
in the repository secret `TEAMS_WEBHOOK_URL`. Failures are fixed by hand. Without the secret the step is skipped.

[SonarQube Cloud](https://sonarcloud.io/project/overview?id=bedirhan20_chicken-farm) analyses every PR and `main`
for bugs, code smells, duplication and coverage (settings in [sonar-project.properties](sonar-project.properties),
token in the secret `SONAR_TOKEN`). Its quality gate shows up as a check on the PR, next to `ci`. In VS Code, the
free SonarQube for IDE extension shows the same issues while you type.

## Repository layout

```text
apps/web          Client: Phaser coop and clicker ring, React + Vite panels, PWA (placeholder page for now)
apps/api          Node.js + Express API: accounts, cloud save, offline earnings, leaderboard
packages/shared   Every game formula, the save document and API types (used by web, api and the simulation)
scripts/          backlog.json → GitHub issues
docs/             Game design (game-design.md), old design, concept art
```

### Password reset (PBI-27)

Set RESEND_API_KEY (sending permission), PASSWORD_RESET_FROM (a verified Resend domain sender), and PASSWORD_RESET_URL (public HTTPS web app root without query or fragment) on the API service. Never expose the key to the web build. Resend offers a free tier; verify the sender domain and disable click tracking for recovery emails. See [Resend send API](https://resend.com/docs/api-reference/emails/send-email). Apply the migration with npm run db:deploy -w @chicken-farm/api.

Partial configuration fails startup. With none of the three settings, email is disabled and startup logs a warning; requests still return the usual empty response. Signup needs no email verification. Links carry the token in a fragment, removed from browser history on load. They expire after 30 minutes; new requests replace old links. Reset revokes all devices/session and preserves saves.

Requests return empty 204 for known, unknown and email-throttled addresses, including delivery failure. Delivery runs after the response and logs only a generic error. It is best effort: process restart can lose pending delivery; the player can retry. Shared policy limits: 10 requests/IP/hour, 3 deliveries/address/hour, 20 confirmations/IP/hour. Counters are in memory for the single API instance (ADR 0002); multiple replicas require a shared limiter.
