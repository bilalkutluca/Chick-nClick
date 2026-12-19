# PBI-14 · Test cases: Auto-clickers

PBI: #74 · Design doc: §3.1, §3.5–§3.7 · Written by: cloder535 (#216) · Reviewed by: cloder535 (#217)

**Scope:** buying Level 1 auto-clickers with ×1 and Max, their 25 slots, merging them up to Level 5 and their
clicks every 10 seconds with their own critical hit and double click chances (PBI-14 acceptance criteria).
Clicker upgrades, auto-merge, feeds, the combo and offline earnings have their own PBIs and are not tested here.
The prototype shows the clickers as a second table under the coop; the ring around the coop comes with the game
screen (Epic 4).

**Since PBI-11 and PBI-12 (#205):** a tap earns T × combo, and it can be a critical hit or a double click. So a
number of taps no longer gives an exact number of eggs: the cases tap until a button is enabled and check that
a purchase takes exactly its price.

**Test states:** cases marked *(test state)* open the game with `?state=<name>`; a test state is never saved.
- `clickers-24`: 24 Level 1 clickers and exactly the eggs for the 25th (38,805, shown as 38.8K)
- `clicker-levels`: 3 clickers each of Levels 1–4, so every merge can be pressed once

**Numbers that depend on balance data:** the expected values use the values PBI-03 set (#142, §3.6, §3.7):
chicken base 4.5, clicker base 10 × 4.5 = 45, price ⌈base × (1 + n)^2.1⌉, interval 10 s, critical hit ×3. The
first clicker prices are 45, 193, 453, 828; the 25th costs 38,805. If the balance values change, recompute them.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-14-01 | A new game shows an empty clicker table | Manual | AC 1 · §3.7, §1 |
| TC-14-02 | Buy ×1 costs 10× a chicken and the price grows | Manual | AC 1 · §3.6 |
| TC-14-03 | Max buys as many clickers as the eggs pay for | Manual | AC 1 · §3.6 |
| TC-14-04 | 25 clicker slots, separate from the coop; no automatic buying | Manual *(test state)* | AC 1 · §3.7 |
| TC-14-05 | 3 clickers merge into the next level, up to Level 5 | Manual *(test state)* | AC 2 · §3.5, §3.7 |
| TC-14-06 | Every clicker clicks once every 10 seconds | Manual | AC 2 · §3.7 |
| TC-14-07 | A click earns T × 4^(L−1) | Automated | AC 2 · §3.7 |
| TC-14-08 | Clickers roll their own critical hit and double click | Automated | AC 3 · §3.1, §3.7 |
| TC-14-09 | Auto-clicks get the feed multiplier but never the combo | Review | AC 2 · §3.2, §3.7 |
| TC-14-10 | All numbers come from packages/shared | Review | AC 1–3 · CLAUDE.md |
| TC-14-11 | Five minutes with clickers run without errors | Manual | DoD |

## TC-14-01 · A new game shows an empty clicker table

- **Covers:** AC 1 · GDD §3.7, §1 (Panel: visible rows)
- **Type:** Manual
- **Preconditions:** The game is opened in a new tab, or after "Start over".
- **Steps:**
  1. Look at the auto-clicker table under the coop table.
- **Expected:** The heading reads "Auto-clickers 0/25"; the Level 1 row shows 0 clickers and power 1; below it
  only a locked "Lv 2 · ?" row; "Buy clickers ×1 · 45" and "Max clickers · 0" are disabled.

## TC-14-02 · Buy ×1 costs 10× a chicken and the price grows

- **Covers:** AC 1 · GDD §3.6
- **Type:** Manual
- **Preconditions:** A new game (TC-14-01).
- **Steps:**
  1. Tap the coop until "Buy clickers ×1 · 45" is enabled; note the eggs.
  2. Press "Buy clickers ×1 · 45" and check the values right away (the new clicker earns its first egg after
     10 seconds).
- **Expected:** After step 1 the button is enabled from 45 eggs (10 × the chicken base 4.5; the chicken itself costs
  ⌈4.5⌉ = 5). After step 2: the eggs are 45 fewer, "Auto-clickers 1/25", the Level 1 row shows 1 clicker, the
  button reads "Buy clickers ×1 · 193" and is disabled. The chicken button still reads "Buy ×1 · 5" and the coop
  still "Coop 1/50".

## TC-14-03 · Max buys as many clickers as the eggs pay for

- **Covers:** AC 1 · GDD §3.6 (Max button)
- **Type:** Manual
- **Preconditions:** A new game (TC-14-01).
- **Steps:**
  1. Tap the coop until the Max button shows 2, watching it; note the eggs.
  2. Press "Max clickers · 2" and check the values right away.
- **Expected:** The Max button shows 1 from 45 eggs and 2 from 238 eggs (45 + 193). After step 2: "Auto-clickers
  2/25", the eggs are 238 fewer, the buttons read "Buy clickers ×1 · 453" and "Max clickers · 0".

## TC-14-04 · 25 clicker slots, separate from the coop; no automatic buying

- **Covers:** AC 1 · GDD §3.7 (25 fixed slots, no slot upgrade), §3.4, §3.6 (no automatic buying)
- **Type:** Manual *(test state `clickers-24`)*
- **Preconditions:** The game is opened with `?state=clickers-24`; the 24 clickers earn eggs by themselves, so the
  egg count keeps growing during the case.
- **Steps:**
  1. Wait 30 seconds without touching anything, then look at the clicker table.
  2. Press "Max clickers · 1".
  3. When there are at least 5 eggs, press "Buy ×1 · 5" in the coop table.
- **Expected:** Step 1: still "Auto-clickers 24/25" and "Max clickers · 1" although the eggs (shown as 38.8K and more)
  pay for the 25th: nothing is bought by itself. Step 2: "Auto-clickers 25/25"; from now on "Buy clickers ×1" and
  "Max clickers · 0" stay disabled however many eggs there are. Step 3: the chicken is bought, the coop shows
  "Coop 2/50" and the clicker table still 25/25.

## TC-14-05 · 3 clickers merge into the next level, up to Level 5

- **Covers:** AC 2 · GDD §3.5, §3.7 (5 levels, power 4^(L−1))
- **Type:** Manual *(test state `clicker-levels`)*
- **Steps:**
  1. Look at the clicker table.
  2. Press "Merge" in the Level 5 row, then in the Level 4, 3 and 2 rows, once each.
- **Expected:** Step 1: rows Lv 1–4 with 3 clickers each and power 1, 4, 16, 64; a locked "Lv 5 · ?" row; 12/25.
  Step 2: the Level 5 row opens with 1 clicker and power 256, and no Level 6 row appears; after all four presses
  the counts are Lv 1: 0, Lv 2: 1, Lv 3: 1, Lv 4: 1, Lv 5: 1 (4/25), every Merge button is disabled.

## TC-14-06 · Every clicker clicks once every 10 seconds

- **Covers:** AC 2 · GDD §3.7 (interval 10 s, T × power)
- **Type:** Manual
- **Preconditions:** A new game; tap the coop until you can buy one clicker and buy it (T = 1). Note the eggs
  left. Keep the tab in the foreground.
- **Steps:**
  1. Without touching anything, read the eggs about 61 seconds after the purchase.
- **Expected:** The eggs go up by 1 about every 10 seconds: 6 more than after the purchase after about 61 seconds.
  A click that was a critical hit (×3) or a double click (×2) adds 3, 2 or 6 instead of 1; the eggs never rise by
  fewer than 6. The clicks get no combo (§3.2).

## TC-14-07 · A click earns T × 4^(L−1)

- **Covers:** AC 2 · GDD §3.7
- **Type:** Automated (`apps/web/src/engine/game.test.ts`: "a Level L clicker earns T × 4^(L−1) per click, every
  10 s, without combo"; `packages/shared/tests/production.test.ts`: `autoClick`)
- **Expected:** A Level 3 clicker with T = 1 earns 16 eggs per click; the tests pass in `ci`.

## TC-14-08 · Clickers roll their own critical hit and double click

- **Covers:** AC 3 · GDD §3.1, §3.7
- **Type:** Automated (`apps/web/src/engine/game.test.ts`: "clickers roll their own critical hit chance, not the
  manual one" and "clickers roll their own double click chance, not the manual one")
- **Expected:** The clicker critical hit chance is 5% and becomes 10% with 5 tiers of the *clicker* upgrade (a
  hit gives ×3 eggs); the clicker double click chance is 2% and becomes 7% with 5 tiers (×2 eggs). The manual
  upgrades change neither. Both tests pass in `ci`.

## TC-14-09 · Auto-clicks get the feed multiplier but never the combo

- **Covers:** AC 2 · GDD §3.2 (combo: manual clicks only), §3.7
- **Type:** Review (the feed part can only be run in the game once feeds exist, PBI-21 #81)
- **Steps:**
  1. Read `tick` in `apps/web/src/engine/game.ts` and `autoClick` in `packages/shared/src/production.ts`.
- **Expected:** `autoClick(T, level, feedMultiplier, stats, rng)` earns T × power × feed multiplier with the
  clicker stats and has no combo parameter; its unit test in `packages/shared/tests/production.test.ts` covers the
  feed multiplier. `tick` passes the literal `1` as the feed multiplier until feeds exist (PBI-21, #81).

## TC-14-10 · All numbers come from packages/shared

- **Covers:** AC 1–3 · CLAUDE.md "every game formula lives in packages/shared"
- **Type:** Review
- **Steps:**
  1. Read the clicker code in `apps/web` (`engine/game.ts`, `prototype/Prototype.tsx`).
- **Expected:** Prices, slots, levels, power, interval and critical stats come from functions and `BALANCE` values
  imported from `@chicken-farm/shared`; `apps/web` has no number or formula of its own for clickers.

## TC-14-11 · Five minutes with clickers run without errors

- **Covers:** Definition of Done (no console errors in Chrome and Firefox)
- **Type:** Manual
- **Preconditions:** Developer tools open on the Console tab.
- **Steps:**
  1. In Chrome, buy clickers and chickens, merge both and let the clickers run for 5 minutes; reload the page once.
  2. Repeat for 2 minutes in Firefox.
- **Expected:** No errors in the console; after the reload the clickers and eggs are still there; no number is
  negative, `NaN` or empty.
