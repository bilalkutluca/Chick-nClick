# PBI-15 · Test cases: Manual merge per row, locked next-level row

PBI: #73 · Design doc: §1, §3.5, §4.3 · Written by: Keray535 (#228) · Reviewed by: Keray535 (#231)

**Scope:** the Merge button of every row from Level 2 up, the rows shown (levels reached this round and one locked
"?" row), the highest levels and the reset after prestige, for chickens and auto-clickers (PBI-15 acceptance
criteria). Auto-merge and the "2 from one merge" upgrade have their own PBIs and are not tested here.

**Test states:** cases marked *(test state)* open the game with `?state=<name>`; a test state is never saved.
- `chicken-shop`: a new round with 1,103 eggs, enough for 7 chickens (from the PBI-13 cases)
- `coop-49`: 49 Level 1 chickens and exactly the eggs for the 50th
- `level-5`: 8 Level 5 chickens and XP for a 10-point prestige
- `level-9`: 3 Level 8 and 2 Level 9 chickens
- `clicker-levels`: 3 auto-clickers each of Levels 1–4 (from the PBI-14 cases)

**Numbers that depend on balance data:** none, apart from the prices that the test states are built on (PBI-03,
#142). A merge always takes 3 units and gives 1 (§3.5).

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-15-01 | A new game shows Level 1 and a locked Level 2 for both kinds | Manual | AC 2, 3 · §1 |
| TC-15-02 | One press merges one triple, costs nothing and frees 2 places | Manual *(test state)* | AC 1, 2 · §3.5 |
| TC-15-03 | Exactly 3 units enable Merge; merging into the locked row reveals it | Manual *(test state)* | AC 2 · §1 |
| TC-15-04 | A full coop gets room again after a merge | Manual *(test state)* | AC 1 · §3.4, §3.5 |
| TC-15-05 | Level 10 is the highest chicken level | Manual *(test state)* | AC 3 · §3.3 |
| TC-15-06 | Auto-clickers merge from their rows up to Level 5 | Manual *(test state)* | AC 1–3 · §3.7 |
| TC-15-07 | After prestige both lists are back to Level 1 and a locked Level 2 | Manual *(test state)* | AC 3 · §4.3 |
| TC-15-08 | Unit and component tests of merging | Automated | AC 1–3 |
| TC-15-09 | One Merge button per row, no bulk merge; rules from packages/shared | Review | AC 1 · §3.5 |

## TC-15-01 · A new game shows Level 1 and a locked Level 2 for both kinds

- **Covers:** AC 2, 3 · GDD §1 (Panel: visible rows)
- **Type:** Manual
- **Preconditions:** The game is opened in a private window, or after "Start over".
- **Steps:**
  1. Look at the coop table and the auto-clicker table.
- **Expected:** Each table has two rows: "Lv 1" (1 chicken, 0 clickers) and a locked "Lv 2 · ?" with an empty count.
  The Level 1 row has no Merge button; "Merge into Level 2" and "Merge clickers into Level 2" are disabled.

## TC-15-02 · One press merges one triple, costs nothing and frees 2 places

- **Covers:** AC 1, 2 · GDD §3.5 (free, one triple per press, no bulk merge)
- **Type:** Manual *(test state `chicken-shop`)*
- **Steps:**
  1. Press "Max · 7": the coop has 8 Level 1 chickens and 354 eggs.
  2. Press "Merge" in the Level 2 row once.
  3. Press it a second time.
- **Expected:** Step 2: Level 1 shows 5, Level 2 shows 1, "Coop 6/50", still 354 eggs. Step 3: Level 1 shows 2,
  Level 2 shows 2, "Coop 4/50", still 354 eggs, and the Level 2 Merge button is now disabled: only 2 Level 1
  chickens are left.

## TC-15-03 · Exactly 3 units enable Merge; merging into the locked row reveals it

- **Covers:** AC 1, 2 · GDD §1, §3.5
- **Type:** Manual *(test state `chicken-shop`)*
- **Steps:**
  1. Look at the rows, then press "Buy ×1 · 5" and look at the Level 2 Merge button.
  2. Press "Buy ×1 · 20" and look at the button again.
  3. Press "Merge" in the locked "Lv 2 · ?" row.
- **Expected:** Step 1: rows "Lv 1" and "Lv 2 · ?"; with 2 Level 1 chickens the Merge button is disabled. Step 2: with
  exactly 3 it is enabled, although the row is still locked. Step 3: Level 1 shows 0, the row turns into "Lv 2" with
  1 chicken and power 4, and a new locked "Lv 3 · ?" row appears below it; nothing beyond Level 3 is shown; "Coop
  1/50".

## TC-15-04 · A full coop gets room again after a merge

- **Covers:** AC 1 · GDD §3.4, §3.5 (a merge frees 2 places)
- **Type:** Manual *(test state `coop-49`)*
- **Steps:**
  1. Press "Buy ×1 · 15.9K".
  2. Press "Merge" in the locked "Lv 2 · ?" row.
- **Expected:** Step 1: "Coop 50/50". Step 2: "Coop 48/50", Level 1 shows 47 and Level 2 shows 1; 0 eggs.

## TC-15-05 · Level 10 is the highest chicken level

- **Covers:** AC 3 · GDD §3.3 (10 levels)
- **Type:** Manual *(test state `level-9`)*
- **Steps:**
  1. Look at the "Lv 10 · ?" row's Merge button.
  2. Press "Merge" in the Level 9 row, then in the Level 10 row.
- **Expected:** Step 1: disabled (only 2 Level 9 chickens). Step 2: after the Level 9 merge the Level 10 button is
  enabled; after the Level 10 merge the row reads "Lv 10" with 1 chicken and power 262,144 ("262.1K"), "Coop 1/50",
  no row above Level 10 and no "Merge into Level 11" button. The Lv 8 row stays visible with 0 chickens: it was
  reached this round.

## TC-15-06 · Auto-clickers merge from their rows up to Level 5

- **Covers:** AC 1–3 · GDD §3.5, §3.7 (5 levels)
- **Type:** Manual *(test state `clicker-levels`)*
- **Steps:**
  1. Note the eggs, then press "Merge" in the clicker Level 2 row.
  2. Press "Merge" in the locked "Lv 5 · ?" clicker row.
- **Expected:** Step 1: clicker Level 1 shows 0, Level 2 shows 4, "Auto-clickers 10/25"; the eggs are not lower than
  before (the clickers keep earning while you test; the merge itself costs nothing).
  Step 2: the row reads "Lv 5" with 1 clicker and power 256, "Auto-clickers 8/25", no row above Level 5 and no
  "Merge clickers into Level 6" button.

## TC-15-07 · After prestige both lists are back to Level 1 and a locked Level 2

- **Covers:** AC 3 · GDD §4.3 (prestige resets chickens and auto-clickers)
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Tap the coop once (8 Level 5 chickens give at least 2,048 eggs), press "Max clickers" and then "Merge" in the
     clicker Level 2 row.
  2. Press "Merge" in the "Lv 6 · ?" chicken row, then "Prestige · +10 points" and "Confirm prestige".
- **Expected:** Step 1: the clicker table shows "Lv 2" with 1 clicker and a locked "Lv 3 · ?"; the Level 1 count
  depends on the tap (Max buys 4 or more clickers, so at least 1 is left). After step 2 both
  tables are back to two rows: "Lv 1" and a locked "Lv 2 · ?"; "Coop 1/50" and "Auto-clickers 0/25".

## TC-15-08 · Unit and component tests of merging

- **Covers:** AC 1–3
- **Type:** Automated (`apps/web/src/engine/game.test.ts`: "merging per row (PBI-15)";
  `apps/web/src/prototype/Prototype.test.tsx`: "merges chickens from their own row…" and "merges auto-clickers from
  their own row…"; `packages/shared/tests/round.test.ts`)
- **Expected:** The tests pass in `ci`.

## TC-15-09 · One Merge button per row, no bulk merge; rules from packages/shared

- **Covers:** AC 1 · GDD §3.5, CLAUDE.md
- **Type:** Review
- **Steps:**
  1. Read `UnitRows` in `apps/web/src/prototype/Prototype.tsx` and `canMergeInto`, `mergeInto`, `panelRows` in
     `apps/web/src/engine/game.ts`.
- **Expected:** Every row from Level 2 up renders one Merge button that dispatches one merge of its own level; there
  is no "merge all" button. The rules come from `canMerge`, `mergeUnits` and `maxLevel` in `@chicken-farm/shared`.
