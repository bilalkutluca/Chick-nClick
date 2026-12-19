# Chick'nClick – instructions for Claude Code

Chick'nClick is an idle/clicker game for the browser and phones (PWA), built by a 6-person student team using
Scrum. Everything happens in one chicken coop: players tap the coop for eggs, buy Level 1 chickens and
auto-clickers, merge 3 units of a level into 1 of the next level, spend golden eggs on permanent upgrades and
prestige.

- **Single source of truth: `docs/game-design.md`.** It is written in Turkish; the game itself is in English
  (see its "Oyun içi metinler" table for the in-game words). Read the relevant section before starting an item
  and cite it in the PR (e.g. "GDD §3.6").
- Backlog as data: `backlog.json`: Epic 1–5 are the design doc's Görev 1–5, each holding PBIs (PBI-01 …);
  PBIs are split into tasks in Sprint Planning. `scripts/github-backlog.mjs`
  creates the GitHub issues and Project fields from it.
- If the design doc and a GitHub issue disagree, the issue wins; mention the difference in the PR.

## Tech stack

- TypeScript everywhere, npm workspaces monorepo
- `packages/shared`: **every game formula** (production, prices, merge, XP and level, prestige, upgrades,
  offline earnings, combo, feeds) plus the save document and API types. The client, the server and the
  balance simulation all import it; never write a formula a second time somewhere else.
- `apps/web`: the client. Phaser draws the coop and the auto-clicker ring on a canvas; the top bar, panel,
  tabs and popups are HTML/CSS (React + Vite). Installable as a PWA.
- `apps/api`: Node.js + Express, Prisma, PostgreSQL. Guest / password / Google accounts, cloud save, offline
  earnings, cheat checks, leaderboard, friends.
- Tests: Vitest (unit + API), React Testing Library, Supertest, Playwright (E2E)
- CI: GitHub Actions (`.github/workflows/ci.yml`) with SonarQube Cloud, Node 24

## Architecture rules

- Game logic is pure TypeScript: no React, Phaser or DOM, and no `Math.random()` or `Date.now()` called
  directly. Randomness and time are passed in (e.g. `rng: () => number`, `now: number`) so every rule is
  unit-testable.
- Actions are pure functions: `(state, ...args) => newState`. Never mutate state.
- Tunable numbers and game content (upgrade list, achievements, balance coefficients) live in data files,
  not in code.
- The server re-checks what the client sends (save version, plausibility, golden eggs, prestige points) with
  the same shared formulas.
- Egg and XP amounts grow past 10^18: use JS `number` in code and `double precision` or `numeric` in
  PostgreSQL, never `bigint` (GDD §7.1).
- Level visuals come from one base sprite, tinted in code, with size and an accessory (GDD §3.3); the art
  style is decided in PBI-37. If it is pixel art, render it sharp (`image-rendering: pixelated`, Phaser `pixelArt: true`).

## Game rules (summary of the design doc – the doc wins)

| Rule | Value |
| --- | --- |
| Chicken production | Level L lays p(L) = 4^(L−1) eggs per click; 10 levels |
| Click value | T = Σ p(Lᵢ) × prestige multiplier over all chickens in the coop; a round starts with one Level 1 chicken |
| Manual click | T × combo × feed multiplier; critical hit × critical multiplier; double click × 2; at most 20 manual clicks per second count |
| Combo | combo = 1 + fill × (cap − 1); cap 2x, +0.1x per upgrade tier; manual clicks only |
| Auto-clickers | 5 levels, power 4^(L−1); click every 10 s (5 s with upgrades); own critical and double click chances; no combo |
| Merge | 3 units of level N → 1 of level N+1, free; one Merge button per row (Level 2+), one triple per press |
| Buying | Only Level 1 chickens and clickers; price = ⌈base × (1 + n)^2.1⌉ (base 4.5 / 45), n = purchases this round; ×1 and Max buttons; no auto-buy; when full with nothing to merge, Buy takes the fewest Level 1 units that merge and free a place, at once (#526) |
| Capacity | 50 chickens and 25 auto-clickers, fixed (no capacity upgrades) |
| Golden eggs | Only from player-level and achievement rewards; spent on 17 permanent upgrades, tier k costs base × 2^(k−1) |
| XP and player level | XP = every egg ever earned; level L+1 at 1,000 × 3^(L−1) XP; reaching level L gives 2^(L−1) golden eggs |
| Prestige | Needs a Level 6 chicken this round; points = ⌊10 × √(XP / E_min)⌋ minus points already taken; multiplier 1 + 0.075 × points; E_min = 6 × 10^7 |
| Offline | Computed by the server; auto-clickers only, 100%; limit 4 h, up to 12 h with upgrades |
| Feeds (low priority) | Corn, Worm, Mystery Feed for 60 s, then a 3-minute cooldown; seeded result |
| Saving | Every 15 s, on tab close and on `visibilitychange`; one active session per account; versioned saves |
| Numbers | 1.2K, 3.4M, 5.6B, 7.8T, then Qa, Qi, Sx, Sp, Oc, No, Dc |

Values marked "Belirlenecek" in GDD §7.2 come from the balance simulation (PBI-03), not from guesses.

## Commands

- `npm install` – install all workspaces
- `npm run dev` – web + api in watch mode (`docker compose up -d` first for PostgreSQL)
- `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:integration`, `npm run test:e2e`, `npm run build`
- `npm run db:deploy -w @chicken-farm/api` – apply the migrations to the local PostgreSQL (needed for
  `test:integration`); after changing `apps/api/prisma/schema.prisma`:
  `npm run db:migrate -w @chicken-farm/api -- --name <what-changed>`, and commit the new migration folder. Never
  edit a migration that is on `main`
- `node scripts/github-backlog.mjs --dry-run` – preview syncing `backlog.json` to GitHub (drop `--dry-run` to apply)

## Workflow conventions

- Never commit directly to `main`. Branch per issue: `feature/<issue>-short-name`, `fix/<issue>-short-name`, `chore/...`.
- Conventional Commits: `feat(shared): add merge formula (#23)`.
- PR description must contain `Fixes #<issue>` and a short test plan. Keep PRs under ~400 changed lines.
- Before opening a PR: `npm run lint && npm run typecheck && npm run test` must pass.
- Game logic needs unit tests (target coverage >= 80%).

## Definition of Done

- Acceptance criteria from the issue are met and checked by the PO
- Tests added; `ci` and the SonarQube quality gate are green
- Reviewed by at least 1 teammate and merged to `main`
- Works on the staging URL, no console errors in Chrome and Firefox
