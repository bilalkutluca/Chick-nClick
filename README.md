# Chick'nClick

An idle/clicker game for the browser and phones: tap the coop for eggs, buy chickens and auto-clickers,
merge 3 of a level into 1 of the next level, collect golden eggs for permanent upgrades and prestige.
Software engineering class project, built with Scrum by a team of 6.

- **Game design and project plan (source of truth):** [docs/game-design.md](docs/game-design.md)
- Backlog source (Epic 1–5 = the design doc's Görev 1–5, each with PBIs): [backlog.json](backlog.json)
- How we work (branches, PRs, backlog, Definition of Done): [CONTRIBUTING.md](CONTRIBUTING.md)

## Staging

- Game: https://chicknclick.onrender.com
- API health: https://chicknclick.onrender.com/api/health

`main` deploys automatically to [Render](https://render.com) (free plan, see [render.yaml](render.yaml)) once the
`ci` check has passed. The free API sleeps after 15 minutes without traffic; the first request then takes up to a
minute, and until it answers the game shows "Farm server offline" but stays playable.

## Local development

1. Install [Node.js 24](https://nodejs.org), [Git](https://git-scm.com) and [Docker Desktop](https://www.docker.com/products/docker-desktop/).
2. `gh repo clone bedirhan20/chicken-farm` and `cd chicken-farm`
3. `npm install` (installs all workspaces and builds `packages/shared`)
4. Copy `.env.example` to `.env`
5. `docker compose up -d` to start PostgreSQL
6. `npm run dev` and open http://localhost:5173 (API on http://localhost:3000/api/health)

The game itself runs without Docker or the API; step 5 is only needed for accounts and cloud saves.

| Command | What it does |
| --- | --- |
| `npm run dev` | Web (Vite) + API (tsx) + shared types in watch mode |
| `npm run lint` | ESLint + Prettier check (`npm run format` fixes formatting) |
| `npm run typecheck` | TypeScript in every workspace |
| `npm run test` | Unit tests (Vitest); add `-- --coverage` for a coverage report |
| `npm run test:integration` | API tests against PostgreSQL |
| `npm run test:e2e` | Playwright browser tests (first time: `npx playwright install chromium`) |
| `npm run build` | Production build of shared, api and web |
| `docker compose --profile full up -d` | PostgreSQL + the API in a container |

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
