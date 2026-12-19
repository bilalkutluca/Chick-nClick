# PBI-18 · Test cases: Auto-merge and Max with auto-merge

PBI: #77 · Design doc: §1, §3.5, §3.6, §4.1 · Written by: Bedirhan Kalkan, with Claude Code (#283) · Reviewed by:
_(skipped by the team, #284)_

**Scope:** the two auto-merge upgrades (one for chickens, one for clickers) and what they change (PBI-18 acceptance
criteria):
- every possible merge runs after each purchase, lowest level first, and counts as a merge;
- the Merge buttons of that tab are hidden and its title shows "Auto-Merge on";
- Max keeps buying while the eggs last and is not limited by the free places.

Not covered here:
- Buying the upgrades with golden eggs (price, tiers, kept through prestige) is PBI-17.
- The prototype shows the tabs as two tables, so the "tab title" is the heading of the table ("Coop 4/50 ·
  Auto-Merge on"). The real tabs come with the game screen.
- The "2 from one merge" upgrade has its own PBI.

**Test states:** cases marked *(test state)* open the game with `?state=<name>`; a test state is never saved.
- `level-5`: 8 Level 5 chickens and 60M XP, so 4,094 golden eggs (from the PBI-06 cases)
- `auto-merge-shop`: a new round with 1,103 eggs and Chicken Auto-Merge already bought. Without the upgrade, Max
  buys 7 here too (the first 7 chickens cost 749, the 8th 355).
- `auto-merge-full`: Chicken Auto-Merge, 2 chickens of each Level 1–9 and 31 of Level 10: 49 of 50 places taken, and
  exactly the eggs for 5 purchases (33,930,529,322,004, shown as 33.9T; a purchase costs 6.7T)
- `auto-merge-clickers`: 3 auto-clickers of each Level 1–4 and 4,094 golden eggs, enough for Clicker Auto-Merge (4,000)
  once

**Numbers that depend on balance data:** chicken base 4.5, price ⌈base × (1 + n)^2.1⌉ (§3.6): the first prices are 5,
20, 46, 83, 133. Chicken Auto-Merge costs 2,000 golden eggs and Clicker Auto-Merge 4,000 (§4.1). If they change,
recompute the prices and the eggs of the test states.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-18-01 | Buying Chicken Auto-Merge merges at once and hides the Merge buttons | Manual *(test state)* | AC 1, AC 2 · §3.5, §4.1 |
| TC-18-02 | Buy ×1 merges after every purchase | Manual *(test state)* | AC 1 · §3.5 |
| TC-18-03 | Max buys, merges and buys again | Manual *(test state)* | AC 3 · §3.6 |
| TC-18-04 | Max is not limited by the free places | Manual *(test state)* | AC 3 · §3.6 |
| TC-18-05 | Clicker Auto-Merge chains from the lowest level, apart from the chickens | Manual *(test state)* | AC 1, AC 2 · §3.5, §3.7 |
| TC-18-06 | Auto-merge stays on in the next round | Manual *(test state)* | AC 1, AC 2 · §4.3 |
| TC-18-07 | Unit, component and E2E tests of auto-merge | Automated | AC 1–3 |
| TC-18-08 | The merge and Max rules come from packages/shared | Review | AC 1, AC 3 · CLAUDE.md |

## TC-18-01 · Buying Chicken Auto-Merge merges at once and hides the Merge buttons

- **Covers:** AC 1, AC 2 · GDD §1 (Auto-Merge on: Merge buttons hidden), §3.5, §4.1
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Look at the coop heading and the Merge buttons, then at the Auto-clickers table.
  2. Press "Buy · 2K" in the Chicken Auto-Merge row (Upgrades, "Merging"). Look at the coop heading, the rows, the
     prestige button and the golden eggs, then at the Auto-clickers table again.
- **Expected:**
  - Step 1: "Coop 8/50" with no label; "Merge" buttons in the chicken rows; "Auto-clickers 0/25" with its own
    Merge button.
  - Step 2:
    - The coop heading reads "Coop 4/50 · Auto-Merge on". The 8 Level 5 chickens merged at once: Lv 5 shows 2
      chickens and Lv 6 shows 2 (power 1K), and the locked row below is "Lv 7 · ?".
    - No chicken row has a Merge button; the Level 1 row still has Buy ×1 and Max.
    - The prestige button reads "Prestige · +10 points" and is enabled: the Level 6 chicken that auto-merge made
      counts.
    - "2K golden eggs" are left (4,094 − 2,000 = 2,094).
    - The Auto-clickers table is unchanged: "Auto-clickers 0/25" without a label, and its Merge button is still there
      (disabled). The upgrades are separate.

## TC-18-02 · Buy ×1 merges after every purchase

- **Covers:** AC 1 · GDD §3.5 ("after every purchase, every possible merge")
- **Type:** Manual *(test state `auto-merge-shop`)*
- **Steps:**
  1. Note the coop heading and the price on Buy ×1. Press Buy ×1 once and look at the rows. Repeat for the third and
     fourth purchase, reading the price before each and the eggs after the last.
  2. Press Buy ×1 for the fifth time.
- **Expected:**
  - The prices are 5, 20, 46, 83 and 133. Each purchase takes exactly the shown price (1,103 − 5 − 20 − 46 − 83 =
    949 eggs after four purchases, 816 after five).
  - After the first: Lv 1 shows 2 chickens ("Coop 2/50").
  - After the second: Lv 1 shows 0 and Lv 2 shows 1 ("Coop 1/50"); the 3 Level 1 chickens merged by themselves, a
    locked "Lv 3 · ?" row opens, and the coop button reads "+4 eggs × Combo". There is no Merge button.
  - After the third: Lv 1 shows 1, Lv 2 shows 1. After the fourth: Lv 1 shows 2, Lv 2 shows 1 ("Coop 3/50").
  - After the fifth: Lv 1 shows 0 and Lv 2 shows 2 ("Coop 2/50").

## TC-18-03 · Max buys, merges and buys again

- **Covers:** AC 3 · GDD §3.6
- **Type:** Manual *(test state `auto-merge-shop`)*
- **Steps:**
  1. Look at the Max button and the eggs.
  2. Press Max. Look at the rows, the eggs, the price on Buy ×1 and the Max button.
- **Expected:**
  - Step 1: "Max · 7" (the eggs pay for 7 chickens, as without the upgrade); 1,103 eggs.
  - Step 2:
    - "Coop 4/50 · Auto-Merge on": 7 purchases and the merges between them made 2 Level 1 and 2 Level 2
      chickens.
    - 354 eggs (1,103 − 749). Buy ×1 reads "· 355" and is disabled, and Max reads "Max · 0" and is disabled.
    - Pressing Max again changes nothing.

## TC-18-04 · Max is not limited by the free places

- **Covers:** AC 3 · GDD §3.6 ("with auto-merge Max is not limited by the number of free places")
- **Type:** Manual *(test state `auto-merge-full`)*
- **Steps:**
  1. Look at the coop heading, the rows, the eggs, Buy ×1 and Max.
  2. Press Max. Look at the same things again.
- **Expected:**
  - Step 1:
    - "Coop 49/50 · Auto-Merge on": Lv 1 to Lv 9 show 2 chickens each, Lv 10 shows 31.
    - 33.9T eggs; "Buy ×1 · 6.7T" is enabled and "Max · 5" is shown. One free place would allow only 1 without
      auto-merge; the eggs are for 5.
  - Step 2:
    - 0 eggs. Lv 1 shows 1 chicken, Lv 2 shows 1, Lv 3 to Lv 9 show 0 and Lv 10 shows 32: "Coop 34/50 ·
      Auto-Merge on". The 5 purchases chained all the way up to Level 10 and freed the places.
    - "Max · 0" and Buy ×1 are disabled.

## TC-18-05 · Clicker Auto-Merge chains from the lowest level, apart from the chickens

- **Covers:** AC 1, AC 2 · GDD §3.5, §3.7 (the clickers have their own upgrade)
- **Type:** Manual *(test state `auto-merge-clickers`)*
- **Steps:**
  1. Look at the Auto-clickers table and the coop.
  2. Press "Buy · 4K" in the Clicker Auto-Merge row. Look at the Auto-clickers table, the golden eggs and the coop.
- **Expected:**
  - Step 1: "Auto-clickers 12/25"; Lv 1 to Lv 4 show 3 clickers each, a locked "Lv 5 · ?" row, and a Merge button
    in each row from Lv 2. "Coop 1/50" with no label.
  - Step 2:
    - "Auto-clickers 4/25 · Auto-Merge on": Lv 1 shows 0 and Lv 2, Lv 3, Lv 4 and Lv 5 show 1 each. The merge ran from the
      lowest level and chained: 3 + 3 + 3 + 3 Level 1–4 clickers became one of each Level 2–5, with one left at
      each of Level 2–4 (4 merges).
    - There is no Merge button in the Auto-clickers table.
    - "94 golden eggs" (4,094 − 4,000).
    - The coop is unchanged: "Coop 1/50" without a label, and its Merge buttons are still there (disabled).

## TC-18-06 · Auto-merge stays on in the next round

- **Covers:** AC 1, AC 2 · GDD §4.3 (upgrades are kept through prestige)
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Buy Chicken Auto-Merge (TC-18-01), then press "Prestige · +10 points" and "Confirm prestige".
  2. Tap the coop until Buy ×1 is enabled and buy, and again for the second chicken.
- **Expected:**
  - Step 1: "Coop 1/50 · Auto-Merge on" in the new round, with no Merge buttons; the prestige line shows
    "10 points · ×1.75"; the Chicken Auto-Merge row still reads "Tier 1/1 · On".
  - Step 2: the prices are 5 and 20. After the second purchase the 3 Level 1 chickens have merged: Lv 1 shows 0, Lv 2
    shows 1, "Coop 1/50".

## TC-18-07 · Unit, component and E2E tests of auto-merge

- **Covers:** AC 1–3
- **Type:** Automated:
  - `packages/shared/tests/round.test.ts` › "buyMaxAutoMerge: Max with auto-merge (§3.6)";
  - `apps/web/src/engine/game.test.ts` › "auto-merge (PBI-18, §3.5, §3.6)";
  - `apps/web/src/engine/prototype.test.ts` › "prepares the auto-merge test states of PBI-18";
  - `apps/web/src/prototype/Prototype.test.tsx` › "hides the Merge buttons and shows Auto-Merge on once the upgrade is
    bought" and "Max buys, merges and buys again with auto-merge, past the free places".
- **Steps:**
  1. `npm run test`.
- **Expected:** all pass. They check:
  - Max with auto-merge gives the same result as pressing Buy ×1 until nothing can be bought, merges included.
  - It is not limited by the free places (49 of 50 taken, more than 50 bought).
  - It stops when only top-level units are left (24 Level 5 clickers: buys 1) and returns the same state when nothing
    can be bought. It ends with eggs for more than the places can hold (10^25).
  - Buy ×1 merges every possible triple afterwards, chains upward, and adds every merge to the merge counter
    (GDD §6.3: auto-merges count).
  - The highest level reached by merging is recorded, so a Level 6 made by auto-merge unlocks prestige and opens its row.
  - The two upgrades are separate; buying one merges what is already in its tab.

## TC-18-08 · The merge and Max rules come from packages/shared

- **Covers:** AC 1, AC 3 · CLAUDE.md (every game formula in `packages/shared`)
- **Type:** Review
- **Steps:**
  1. Read `buyMaxAutoMerge` and `autoMerge` in `packages/shared/src/round.ts`, `buyUnit`, `buyMaxUnits` and `maxBuy` in
     `apps/web/src/engine/game.ts`, and `UnitRows` in `apps/web/src/prototype/Prototype.tsx`.
- **Expected:**
  - The merge rule (3 of a level make 1 of the next, lowest level first) and the Max loop are in `packages/shared`.
  - `game.ts` only decides whether the upgrade is on (`upgradeEffects().autoMerge`), calls the shared functions and
    stores the result and the counters. `Prototype.tsx` only hides the buttons and adds the label.
  - No merge or price arithmetic in `apps/web`.
