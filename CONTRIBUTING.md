# How we work

Everything about the game itself is in [docs/game-design.md](docs/game-design.md) (Turkish; the game is in
English). This page is about how the team works on the code.

## Repository layout

| Folder | What lives there |
| --- | --- |
| `packages/shared` | Every game formula (production, prices, merge, XP, prestige, upgrades, offline, combo, feeds), the save document and the API types. Pure TypeScript, no `Math.random()` or `Date.now()`; randomness and time are passed in |
| `apps/web` | The client: Phaser for the coop and the clicker ring, React + Vite for the top bar, panel and popups, PWA |
| `apps/api` | Node.js + Express + Prisma + PostgreSQL: accounts, cloud save, offline earnings, cheat checks, leaderboard, friends |
| `scripts/` | `github-backlog.mjs` syncs `backlog.json` to GitHub |
| `docs/` | Game design, API contract, decisions, playtest notes |

A formula is written once, in `packages/shared`, and imported by the client, the server and the balance
simulation. Tunable numbers and game content (upgrades, achievements, coefficients) live in data files.

## Backlog

| Level | What it is | Where |
| --- | --- | --- |
| **Epic** | One Görev of the design doc (Epic 1–5) | Issue labelled `epic` |
| **PBI** | Product Backlog Item: something that fits in one sprint, with acceptance criteria | Issue `PBI-nn …`, sub-issue of its epic, labelled `pbi` |
| **Task** | A piece of work inside a PBI, a few hours to a day | Sub-issue of the PBI, `PBI-nn · Activity`, labelled `task`, created in Sprint Planning |

- `backlog.json` is the source for epics and PBIs. To change one, edit the file in a PR and run
  `node scripts/github-backlog.mjs --dry-run`, then without `--dry-run`. The script only creates what is missing;
  it does not overwrite issues the team has edited.
- PBI numbers follow a safe working order: a PBI never waits for one with a higher number. Real waits are
  GitHub "blocked by" links (from `blocked_by` in `backlog.json`), so a blocked PBI shows it on the board.
- Tasks and bugs are created directly on GitHub; `backlog.json` does not list them.
- Tasks use the PBI number and an activity as their title, e.g. `PBI-01 · Code Review`. The activities:
  Technical Discussion with Dev Team, Code Implementation, Code Review, Backend Unit Test, Code Review - Backend
  Unit Test, Test Planning, Test Planning Review, Test Execution, Update Documentation, Update Documentation
  Review. Pick the ones a PBI needs; add a specific one when nothing fits (e.g. `PBI-05 · Domain and DNS Setup`).
  A task has the same Iteration and Priority as its PBI.
- The Project board has the fields Item Type, Priority (Must / Should / Could), Points and Iteration (two-week
  sprints). Points are estimated with Planning Poker in Sprint Planning.

## Branches and commits

- Never commit directly to `main`.
- One branch per issue: `feature/<issue>-short-name`, `fix/<issue>-short-name`, `chore/<issue>-short-name`.
- [Conventional Commits](https://www.conventionalcommits.org): `feat(shared): add merge formula (#64)`,
  `fix(api): reject stale saves (#81)`, `docs: …`, `test: …`, `chore: …`.

## Pull requests

- The description contains `Fixes #<issue>` and a short test plan (the template asks for both).
- Keep a PR under about 400 changed lines; split bigger work into several PBI tasks.
- Before opening it: `npm run lint && npm run typecheck && npm run test`.
- The `ci` check (lint, type check, tests with coverage, build, API tests, SonarQube) must be green, and at
  least one teammate approves it. Merge with **Squash and merge**.
- Every pipeline result is posted to the team's Teams chat. Whoever turns `main` red fixes it first.
- Merging to `main` deploys to staging automatically.

## Definition of Done

- Acceptance criteria met and checked by the Product Owner
- Tests added; `ci` and the SonarQube quality gate are green; game logic keeps at least 80% coverage
- Reviewed by at least one teammate and merged to `main`
- Works on the staging URL, no console errors in Chrome and Firefox

## Local setup

See the [README](README.md#local-development): Node.js 24, `npm install`, `docker compose up -d`, `npm run dev`.
