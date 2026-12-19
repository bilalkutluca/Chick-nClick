# PBI-06 · Test cases: Playable prototype (no server, no graphics)

PBI: #66 · Design doc: §1, §3.1, §3.3–§3.6, §4.2, §4.3, §8 · Written by: Bedirhan Kalkan, Ozan Atasoy (#155) ·
Reviewed by: _(#156)_

**Scope:** the prototype covers clicking, buying Level 1 chickens with ×1, one Merge button per row and prestige
(PBI-06 acceptance criteria). Combo, critical hits, auto-clickers, Max, upgrades, saving and graphics are not
part of it and are not tested here.

**Since PBI-11 and PBI-12 (#205):**
- A tap earns T × combo. Steps that count eggs tap once a second, so the combo bar is empty before each tap, and
  each tap earns T × 1.05: the tap fills 0.05 of the bar first (§3.2).
- A tap can be a critical hit or a double click. If the line under the coop says "Critical Hit" or "Double Click",
  repeat the step.

**Note for the implementation (#153):** cases marked *(test state)* need the prototype to start from a prepared
state, e.g. a URL parameter such as `?state=coop-49` or a small debug menu. Reaching Level 6 by normal play takes
60–90 minutes (§4.2), which is too slow for a test run. Suggested states:
- `coop-49`: 49 Level 1 chickens and enough eggs for one more
- `level-5`: 8 Level 5 chickens and XP equal to E_min, so the first prestige gives 10 points (⌊10 × √1⌋)
- `level-5-no-xp`: 8 Level 5 chickens and 0 XP
- `level-9`: 2 Level 9 chickens and 3 Level 8 chickens

**Numbers that depend on balance data:** the expected values use the values PBI-03 set (#142, §3.6, §4.2):
chicken base 4.5, price ⌈base × (1 + n)^2.1⌉, prestige multiplier 1 + 0.075 × points, E_min = 6 × 10^7 in
`BALANCE`. If they change again, recompute the prices and the multiplier. The prestige cases do not depend on
E_min, only on the XP of the test state.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-06-01 | A new round starts with one Level 1 chicken | Manual | AC 1 · §3.1, §1 |
| TC-06-02 | A click earns the click value of all chickens | Manual | AC 1 · §3.1, §3.3 |
| TC-06-03 | Buy ×1 charges the price and the price grows | Manual | AC 1 · §3.6 |
| TC-06-04 | Buy ×1 is disabled without enough eggs | Manual | AC 1 · §3.6 |
| TC-06-05 | The coop holds 50 chickens | Manual *(test state)* | AC 1 · §3.4 |
| TC-06-06 | Merge needs 3 chickens of the level below | Manual | AC 1 · §3.5 |
| TC-06-07 | One press merges exactly one triple | Manual | AC 1 · §3.5 |
| TC-06-08 | Merging into the locked row reveals the next level | Manual | AC 1 · §1 |
| TC-06-09 | Level 10 is the highest level | Manual *(test state)* | AC 1 · §3.3 |
| TC-06-10 | Prestige is not possible before Level 6 | Manual | AC 1 · §4.2 |
| TC-06-11 | Prestige becomes possible after reaching Level 6 | Manual *(test state)* | AC 1 · §4.2 |
| TC-06-12 | Prestige resets the round and keeps the bonus | Manual *(test state)* | AC 1 · §4.2, §4.3 |
| TC-06-13 | Time played and time to the first prestige | Manual *(test state)* | AC 3 |
| TC-06-14 | Nothing but the game's own calls is sent | Manual | AC 2 |
| TC-06-15 | All numbers come from packages/shared | Review | AC 2 |
| TC-06-16 | A 20-minute session runs without errors | Manual | AC 3 · DoD |
| TC-06-17 | Prestige stays disabled when it would give 0 points | Manual *(test state)* | AC 1 · §4.2 |

## TC-06-01 · A new round starts with one Level 1 chicken

- **Covers:** AC 1 · GDD §3.1, §1 (Panel: visible rows)
- **Type:** Manual
- **Preconditions:** The prototype is opened in a new tab.
- **Steps:**
  1. Look at the eggs, the chicken rows and the prestige button.
- **Expected:** 0 eggs; the Level 1 row shows 1 chicken; below it only a locked "?" Level 2 row; the coop shows
  1/50; the prestige button is disabled.

## TC-06-02 · A click earns the click value of all chickens

- **Covers:** AC 1 · GDD §3.1, §3.3
- **Type:** Manual
- **Preconditions:** A new round (TC-06-01).
- **Steps:**
  1. Tap the coop button 10 times, once a second.
  2. Tap until you can buy 2 Level 1 chickens (5 + 20 eggs), buy them, note the eggs, wait a second and tap once.
- **Expected:**
  - Step 1: 10.5 eggs. One Level 1 chicken lays 1 egg per tap, × 1.05 for the combo; a tap never earns 0.
  - Step 2: with 3 Level 1 chickens the coop button shows "+3 eggs". The tap adds 3.15 eggs (3 × 1.05), and the
    line under the coop says "+3.1 Eggs".

## TC-06-03 · Buy ×1 charges the price and the price grows

- **Covers:** AC 1 · GDD §3.6
- **Type:** Manual
- **Preconditions:** A new round; click until there are at least 154 eggs (5 + 20 + 46 + 83).
- **Steps:**
  1. Note the price on the Level 1 buy button, press Buy ×1, note the eggs and the chicken count.
  2. Repeat three more times.
- **Expected:** The prices are 5, 20, 46, 83 (⌈4.5 × (1 + n)^2.1⌉, n = purchases this round). Each purchase lowers
  the eggs by exactly the shown price and adds one Level 1 chicken. The price is a whole number.

## TC-06-04 · Buy ×1 is disabled without enough eggs

- **Covers:** AC 1 · GDD §3.6
- **Type:** Manual
- **Preconditions:** A new round.
- **Steps:**
  1. With 0–4 eggs, try to press Buy ×1.
  2. Tap until Buy ×1 is enabled, note the eggs and press it.
- **Expected:**
  - Step 1: the button is disabled and nothing changes.
  - Step 2: the button is enabled from 5 eggs. The purchase works and the eggs drop by exactly 5, never below 0.

## TC-06-05 · The coop holds 50 chickens

- **Covers:** AC 1 · GDD §3.4
- **Type:** Manual *(test state `coop-49`)*
- **Steps:**
  1. Buy one Level 1 chicken.
  2. Click until there are enough eggs for the next price; look at Buy ×1.
  3. Merge once (Level 2 row).
- **Expected:** Step 1: the coop shows 50/50. Step 2: Buy ×1 stays disabled although there are enough eggs.
  Step 3: the coop shows 48/50 and Buy ×1 is enabled again.

## TC-06-06 · Merge needs 3 chickens of the level below

- **Covers:** AC 1 · GDD §3.5
- **Type:** Manual
- **Preconditions:** A new round with 2 Level 1 chickens (1 start + 1 bought).
- **Steps:**
  1. Look at the Merge button on the Level 2 row (still locked "?").
  2. Buy one more Level 1 chicken (3 in total).
- **Expected:** Step 1: Merge is disabled. Step 2: Merge is enabled. The Level 1 row has no Merge button and no
  merge costs eggs.

## TC-06-07 · One press merges exactly one triple

- **Covers:** AC 1 · GDD §3.5
- **Type:** Manual
- **Preconditions:** 7 Level 1 chickens and 0 Level 2.
- **Steps:**
  1. Note the eggs per tap on the coop button (+7 eggs).
  2. Press Merge on the Level 2 row once.
  3. Look at the coop button again.
- **Expected:**
  - After step 2: 4 Level 1 and 1 Level 2 (not 1 and 2). The coop count drops by 2 and the eggs do not change.
  - Step 3: "+8 eggs" (4 × 1 + 1 × 4): the merged triple went from 3 to 4 eggs per tap.

## TC-06-08 · Merging into the locked row reveals the next level

- **Covers:** AC 1 · GDD §1 (Panel: visible rows)
- **Type:** Manual
- **Preconditions:** A new round with 3 Level 1 chickens.
- **Steps:**
  1. Press Merge on the locked "?" Level 2 row.
- **Expected:** The Level 2 row now shows its level and 1 chicken, and a new locked "?" Level 3 row appears below
  it. Levels that were never reached this round are not shown.

## TC-06-09 · Level 10 is the highest level

- **Covers:** AC 1 · GDD §3.3
- **Type:** Manual *(test state `level-9`)*
- **Steps:**
  1. Merge Level 8 chickens into a third Level 9, then merge three Level 9 chickens into Level 10.
  2. Look at the rows below Level 10.
- **Expected:** A Level 10 chicken exists and adds 262,144 eggs per click (4⁹); there is no Level 11 row.

## TC-06-10 · Prestige is not possible before Level 6

- **Covers:** AC 1 · GDD §4.2
- **Type:** Manual
- **Preconditions:** Any round in which no Level 6 chicken was reached.
- **Steps:**
  1. Look at the prestige button and try to press it.
- **Expected:** The button is disabled and nothing resets.

## TC-06-11 · Prestige becomes possible after reaching Level 6

- **Covers:** AC 1 · GDD §4.2
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Merge three Level 5 chickens into a Level 6.
  2. Look at the prestige button.
- **Expected:** The button is enabled and shows "+10 points": X = ⌊10 × √(XP / E_min)⌋ minus the points already
  taken, with XP = E_min and 0 points taken in this test state.

## TC-06-12 · Prestige resets the round and keeps the bonus

- **Covers:** AC 1 · GDD §4.2, §4.3
- **Type:** Manual *(test state `level-5`, after TC-06-11)*
- **Steps:**
  1. Press prestige with "+10 points" and press "Confirm prestige" in the window (PBI-20).
  2. Look at the eggs, the rows and the price on Buy ×1; tap once.
- **Expected:**
  - 0 eggs; 1 Level 1 chicken and only the locked Level 2 row.
  - The next price is back to 5, because the purchase counter is reset.
  - The coop button shows "+1.7 eggs": 1 × (1 + 0.075 × 10) = 1.75, and the multiplier shows ×1.75.
  - The tap earns 1.75 × 1.05 = 1.8375 with the combo, and the eggs show 1.8.
  - The prestige button is disabled again until Level 6 is reached in the new round.

## TC-06-13 · Time played and time to the first prestige

- **Covers:** AC 3
- **Type:** Manual *(test state `level-5` for step 2)*
- **Steps:**
  1. Open the prototype, start a stopwatch, play for 2 minutes and compare the time played with the stopwatch.
  2. Reach Level 6 and prestige; note the time to the first prestige; play one more minute.
- **Expected:** Step 1: the time played differs from the stopwatch by at most 2 seconds. Step 2: the time to the
  first prestige appears when the first prestige happens and does not change afterwards, while the time played
  keeps running.

## TC-06-14 · Nothing but the game's own calls is sent

- **Covers:** AC 2 (as changed by PBI-34: the prototype first sent nothing at all; since it plays on the farm
  server, [ADR 0003](../../decisions/0003-client-cloud-sync.md) allows its own calls and nothing else)
- **Type:** Manual
- **Steps:**
  1. Open the browser developer tools on the Network tab, reload the prototype.
  2. Play for 2 minutes: click, buy, merge.
- **Expected:** Besides the page and its files, the only requests are to the game's own address under `/api`:
  `POST /api/session`, on the very first visit `POST /api/auth/guest`, and `PUT /api/save` about every 15 seconds
  while something has changed. No other address is called, and no request carries anything but the game. On the very
  first visit the console shows one `401` for `/api/session`: that is the answer the game waits for before it makes
  a guest, not an error.

## TC-06-15 · All numbers come from packages/shared

- **Covers:** AC 2 · CLAUDE.md "every game formula lives in packages/shared"
- **Type:** Review
- **Steps:**
  1. Read the prototype code in `apps/web`.
- **Expected:** Prices, click values, merge rules, capacity and prestige points are computed by functions imported
  from `@chicken-farm/shared`; `apps/web` contains no formula or balance constant of its own.

## TC-06-16 · A 20-minute session runs without errors

- **Covers:** AC 3 · Definition of Done (no console errors in Chrome and Firefox)
- **Type:** Manual
- **Preconditions:** Developer tools open on the Console tab.
- **Steps:**
  1. In Chrome, play for 20 minutes: click, buy and merge as a normal player would.
  2. Repeat for 5 minutes in Firefox.
- **Expected:** No errors in the console; the page never freezes; no number is negative, `NaN` or empty.

## TC-06-17 · Prestige stays disabled when it would give 0 points

- **Covers:** AC 1 · GDD §4.2 (the button is disabled when X is 0)
- **Type:** Manual *(test state `level-5-no-xp`)*
- **Steps:**
  1. Without clicking, merge three Level 5 chickens into a Level 6.
  2. Look at the prestige button.
- **Expected:** The button shows "+0 points" and is disabled although a Level 6 chicken was reached:
  ⌊10 × √(0 / E_min)⌋ = 0.
