# PBI-17 · Test cases: Permanent upgrades

PBI: #76 · Design doc: §1, §4.1, §4.3 · Written by: Keray535 (#277) · Reviewed by: Keray535 (#278)

**Scope:** the Upgrades list, buying tiers with golden eggs, the price of each tier, the values of the upgrades the
acceptance criteria name (manual and clicker critical hit chance and multiplier, double click chance, combo cap,
clicker interval) and keeping upgrades through prestige (PBI-17 acceptance criteria). The combo bar comes with
PBI-12, and the "2 from one purchase / merge" and Auto-Merge upgrades take effect in their own PBIs; here only their
row, price and shown value are tested.

**Test states:** cases marked *(test state)* open the game with `?state=<name>`; a test state is never saved.
- `level-5`: 8 Level 5 chickens and 60M XP, so 4,094 golden eggs (from the PBI-06 cases)
- `clicker-upgrades`: one Level 5 auto-clicker, 4,092 golden eggs (exactly the 10 tiers of Clicker interval) and
  3,000 XP, so the clicks of TC-17-05 stay below player level 4 (9,000 XP) and pay no golden eggs

**Numbers that depend on balance data:** the base prices, caps and steps are in
`packages/shared/src/data/upgrades.ts` (PBI-03, #142); tier k costs base × 2^(k−1). Used here: Critical Hit chance
base 2, +1% a tier from 5%; Critical Hit multiplier base 4, +0.5 from ×3; Double Click chance base 4, +1% from 2%;
Combo cap base 2, +0.1 from ×2; Clicker interval base 4, −0.5 s from 10 s (10 tiers, 4 × (2^10 − 1) = 4,092 in
all); Auto-Merge 2,000 (chickens) and 4,000 (clickers); Offline time limit base 8, 4 h → 12 h in 8 tiers.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-17-01 | The Upgrades list shows the 17 upgrades by area | Manual *(test state)* | AC 1 · §1, §4.1 |
| TC-17-02 | Each tier costs twice the one before | Manual *(test state)* | AC 1 · §4.1 |
| TC-17-03 | No purchase without enough golden eggs or above the cap | Manual *(test state)* | AC 1 · §4.1 |
| TC-17-04 | A bought tier changes the value at once | Manual *(test state)* | AC 2 · §4.1 |
| TC-17-05 | A shorter clicker interval works at once | Manual *(test state)* | AC 2 · §3.7, §4.1 |
| TC-17-06 | Upgrades survive prestige | Manual *(test state)* | AC 3 · §4.3 |
| TC-17-07 | Critical hit and double click tiers work from the next click | Automated | AC 2 · §3.1, §4.1 |
| TC-17-08 | Unit tests of the upgrade list and its values | Automated | AC 1–3 |
| TC-17-09 | The 17 upgrades are data, the rules come from packages/shared | Review | AC 1 · CLAUDE.md |

## TC-17-01 · The Upgrades list shows the 17 upgrades by area

- **Covers:** AC 1 · GDD §1 (Upgrades: grouped by area, golden eggs on top), §4.1
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Scroll to "Upgrades".
- **Expected:** "4K golden eggs" above five tables captioned "Manual clicks" (4 rows), "Auto-clickers" (4), "Buying"
  (4), "Merging" (4) and "Offline" (1): 17 rows, each at "Tier 0/…". For example "Critical Hit chance · Tier 0/10 ·
  5% → 6% · Buy · 2", "Chicken Auto-Merge · Tier 0/1 · Off → On · Buy · 2K" and "Offline time limit · Tier 0/8 · 4 h
  → 5 h · Buy · 8".

## TC-17-02 · Each tier costs twice the one before

- **Covers:** AC 1 · GDD §4.1 (tier k costs base × 2^(k−1))
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Press the Critical Hit chance button four times, reading it before each press.
- **Expected:** The button reads "Buy · 2", "Buy · 4", "Buy · 8", "Buy · 16", then "Buy · 32"; the row shows "Tier
  4/10" and "9% → 10%"; 30 golden eggs were spent (4,064 left, still shown as "4K"; the exact count is checked by
  the automated tests).

## TC-17-03 · No purchase without enough golden eggs or above the cap

- **Covers:** AC 1 · GDD §4.1 (every upgrade has a cap)
- **Type:** Manual *(test state `level-5`)*
- **Preconditions:** First open the game in a private window without a test state and check that every Upgrades
  button is disabled (0 golden eggs).
- **Steps:**
  1. With `level-5`, press "Buy · 2K" in the Chicken Auto-Merge row.
  2. Look at the Clicker Auto-Merge row.
- **Expected:** Step 1: the row reads "Tier 1/1 · On" and its button "Max tier", disabled; 2,094 golden eggs are
  left, shown as "2K golden eggs". The same "Max tier" button appears on a 10-tier row at "Tier 10/10" (TC-17-05).
  Step 2: "Buy · 4K" is disabled now, although it was enabled before step 1 (4,094 ≥ 4,000).

## TC-17-04 · A bought tier changes the value at once

- **Covers:** AC 2 · GDD §4.1
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Buy one tier of each: Critical Hit multiplier, Double Click chance, Combo cap, Clicker interval, Clicker
     Critical Hit chance, Clicker Critical Hit multiplier and Clicker Double Click chance.
- **Expected:** The rows change from "now → next" to: Critical Hit multiplier "×3.5 → ×4", Double Click chance "3% →
  4%", Combo cap "×2.1 → ×2.2", Clicker interval "9.5 s → 9 s", Clicker Critical Hit chance "6% → 7%", Clicker
  Critical Hit multiplier "×3.5 → ×4", Clicker Double Click chance "3% → 4%"; each row "Tier 1/10" and its button
  shows twice the first price. The effect in play of the critical hit and double click tiers is checked in TC-17-07;
  the combo cap is only a shown value until the combo bar exists (PBI-12), which will test that it takes effect.

## TC-17-05 · A shorter clicker interval works at once

- **Covers:** AC 2 · GDD §3.7 (10 s → 5 s), §4.1
- **Type:** Manual *(test state `clicker-upgrades`)*
- **Preconditions:** Keep the tab in the foreground.
- **Steps:**
  1. Watch the eggs for 30 seconds without touching anything.
  2. Press the Clicker interval button ten times.
  3. Watch the eggs for another 30 seconds.
- **Expected:** Step 1: the eggs jump by 256 about every 10 seconds (3 jumps; a jump of 512 is a double click, 768 a
  critical hit). Step 2: the row reads "Tier 10/10 · 5 s", the button "Max tier", 0 golden eggs. Step 3: a
  jump about every 5 seconds, 6 jumps in 30 seconds: the eggs grow about twice as fast as in step 1. The golden eggs
  stay at 0.

## TC-17-06 · Upgrades survive prestige

- **Covers:** AC 3 · GDD §4.3 (upgrades are kept)
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Buy one tier of Critical Hit chance (2) and of Clicker interval (4).
  2. Press "Merge" in the "Lv 6 · ?" chicken row, then "Prestige · +10 points" and "Confirm prestige".
- **Expected:** After step 2 the round is reset (eggs 0, "Coop 1/50"), but Critical Hit chance still reads "Tier
  1/10 · 6% → 7%" and Clicker interval "Tier 1/10 · 9.5 s → 9 s"; 4,088 golden eggs are left, shown as "4K".

## TC-17-07 · Critical hit and double click tiers work from the next click

- **Covers:** AC 2 · GDD §3.1, §4.1 (a chance cannot be seen in a few clicks, so it is tested with fixed rolls)
- **Type:** Automated (`apps/web/src/engine/game.test.ts`: "a manual critical hit tier works from the next click",
  "a manualCritMultiplier / manualDoubleChance tier works from the next click", "a clickerCritChance /
  clickerCritMultiplier / clickerDoubleChance tier works from the next auto-click" and "a clicker interval tier works
  from the next tick")
- **Expected:** With fixed rolls, one tier changes the next click: a roll of 0.07 is a critical hit only after 5
  tiers of Critical Hit chance (10%); one tier of the multiplier gives ×3.5 instead of ×3; a roll of 0.025 is a double
  click only after one tier of Double Click chance (3%); the same for the clicker stats. The tests pass in `ci`.

## TC-17-08 · Unit tests of the upgrade list and its values

- **Covers:** AC 1–3
- **Type:** Automated (`apps/web/src/engine/game.test.ts`: "permanent upgrades (PBI-17)";
  `apps/web/src/content/upgrade-texts.test.ts`; `apps/web/src/prototype/Prototype.test.tsx`: "buys a permanent
  upgrade with golden eggs"; `packages/shared/tests/upgrades.test.ts`)
- **Expected:** The tests pass in `ci`.

## TC-17-09 · The 17 upgrades are data, the rules come from packages/shared

- **Covers:** AC 1 · CLAUDE.md (content in data files, formulas in packages/shared)
- **Type:** Review
- **Steps:**
  1. Read `packages/shared/src/data/upgrades.ts`, `apps/web/src/content/upgrade-texts.ts` and `upgradeRows` /
     `buyUpgradeTier` in `apps/web/src/engine/game.ts`.
- **Expected:** The data file lists 17 upgrades, each with area, base cost, cap and step; `apps/web` takes prices from
  `nextUpgradeCost`, buys with `buyUpgrade` and shows values from `upgradeEffects`; its own file only holds names and
  how a value is written.
