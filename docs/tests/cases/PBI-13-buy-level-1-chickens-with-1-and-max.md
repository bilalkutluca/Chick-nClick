# PBI-13 · Test cases: Buy Level 1 chickens with ×1 and Max

PBI: #72 · Design doc: §3.3, §3.4, §3.6 · Written by: cloder535 (#211) · Reviewed by: cloder535 (#212)

**Scope:** the Buy ×1 and Max buttons of the Level 1 chicken row: the price and how it grows, the count on Max,
no automatic buying and the 50 places of the coop (PBI-13 acceptance criteria). Buying auto-clickers is PBI-14;
the bonus chicken upgrade and auto-merge have their own PBIs.

**Test states:** since manual clicks can be critical hits, double clicks and get the combo (PBI-11, PBI-12), a tap
no longer adds exactly one egg; the cases therefore start from test states with known eggs, opened with
`?state=<name>` and never saved.
- `chicken-shop`: a new round with 1,103 eggs (the first 7 chickens cost 749, the 8th 355)
- `coop-49`, `level-5`, `big-numbers`, `clickers-24`: from the PBI-06, PBI-10 and PBI-14 cases. These count a Level L
  chicken as 3^(L−1) purchases (the round's own first chicken free), which sets n and so the prices below.

**Numbers that depend on balance data:** the expected values use the values PBI-03 set (#142, §3.6): chicken base
4.5 and price ⌈base × (1 + n)^2.1⌉; the issue text still says (1 + n)², the balance simulation changed it to 2.1.
The first prices are 5, 20, 46, 83, 133, 194, 268, 355. Amounts from 1,000 on are shown shortened (PBI-10): 15,945
as "15.9K". If the balance values change, recompute them.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-13-01 | A new game cannot buy yet | Manual | AC 1, 2 · §3.6 |
| TC-13-02 | Buy ×1 charges the shown price and the price grows | Manual *(test state)* | AC 1 · §3.6 |
| TC-13-03 | Max buys as many as the eggs pay for and shows the count | Manual *(test state)* | AC 2 · §3.6 |
| TC-13-04 | A price from 1,000 on is shown shortened in the button | Manual *(test state)* | AC 1 · §3.6, PBI-10 |
| TC-13-05 | Buying stops when the coop is full | Manual *(test state)* | AC 3 · §3.4 |
| TC-13-06 | Max is limited by the free places | Manual *(test state)* | AC 2, 3 · §3.4, §3.6 |
| TC-13-07 | Nothing is bought automatically | Manual *(test state)* | AC 2 · §3.6 |
| TC-13-08 | Unit tests of ×1 and Max | Automated | AC 1–3 |
| TC-13-09 | All numbers come from packages/shared | Review | AC 1–3 · CLAUDE.md |
| TC-13-10 | A merge does not make the next chicken cheaper | Manual *(test state)* | AC 1 · §3.5, §3.6 |
| TC-13-11 | A new round starts the price curve again | Manual *(test state)* | AC 1 · §3.6, §4.3 |

## TC-13-01 · A new game cannot buy yet

- **Covers:** AC 1, 2 · GDD §3.6
- **Type:** Manual
- **Preconditions:** The game is opened in a new tab, or after "Start over".
- **Steps:**
  1. Look at the Level 1 row of the coop table.
- **Expected:** "Buy ×1 · 5" and "Max · 0", both disabled; "Coop 1/50"; 0 eggs.

## TC-13-02 · Buy ×1 charges the shown price and the price grows

- **Covers:** AC 1 · GDD §3.6 (n counts this round's purchases)
- **Type:** Manual *(test state `chicken-shop`)*
- **Steps:**
  1. Press Buy ×1 three times, reading the button before each press.
  2. Look at the Max button, then press it.
- **Expected:** Step 1: the button reads "Buy ×1 · 5", "· 20", "· 46", then "Buy ×1 · 83"; "Coop 4/50". Step 2:
  "Max · 4" (83 + 133 + 194 + 268 = 678 of the 1,032 eggs left); afterwards "Coop 8/50", 354 eggs, "Buy ×1 · 355"
  disabled and "Max · 0".

## TC-13-03 · Max buys as many as the eggs pay for and shows the count

- **Covers:** AC 2 · GDD §3.6
- **Type:** Manual *(test state `chicken-shop`)*
- **Steps:**
  1. Look at the Max button.
  2. Press it.
- **Expected:** Step 1: "Max · 7" (5 + 20 + 46 + 83 + 133 + 194 + 268 = 749 ≤ 1,103 < 749 + 355). Step 2: "Coop
  8/50", 354 eggs, "Buy ×1 · 355" disabled and "Max · 0": the same result as TC-13-02, so ×1 and Max share one
  price curve.

## TC-13-04 · A price from 1,000 on is shown shortened in the button

- **Covers:** AC 1 · GDD §3.6, PBI-10 (number format)
- **Type:** Manual *(test state `coop-49`)*
- **Steps:**
  1. Look at the Buy ×1 button.
- **Expected:** "Buy ×1 · 15.9K" (the 50th chicken costs ⌈4.5 × 49^2.1⌉ = 15,945), enabled; "Max · 1".

## TC-13-05 · Buying stops when the coop is full

- **Covers:** AC 3 · GDD §3.4 (50 places, no capacity upgrade)
- **Type:** Manual *(test state `coop-49`)*
- **Steps:**
  1. Press "Buy ×1 · 15.9K".
- **Expected:** "Coop 50/50", 0 eggs; Buy ×1 and "Max · 0" are disabled.

## TC-13-06 · Max is limited by the free places

- **Covers:** AC 2, 3 · GDD §3.4, §3.6
- **Type:** Manual *(test state `big-numbers`: 1 Level 10 chicken and almost 1Qa eggs)*
- **Steps:**
  1. Look at the Max button.
  2. Press it.
- **Expected:** Step 1: "Max · 49" although the eggs would pay for far more. Step 2: "Coop 50/50"; Buy ×1 and
  "Max · 0" are disabled while the eggs go from 999.9T to 999.7T (the 49 chickens cost 230.2B).

## TC-13-07 · Nothing is bought automatically

- **Covers:** AC 2 · GDD §3.6 (no auto-buy)
- **Type:** Manual *(test state `clickers-24`: 24 auto-clickers earn eggs by themselves)*
- **Steps:**
  1. Without touching anything, wait 30 seconds and look at the coop table.
- **Expected:** "Coop 1/50" and the Level 1 row still has 1 chicken; the Max button shows at least "Max · 26" (the
  38.8K eggs pay for 26 chickens) and the count only grows while the eggs grow.

## TC-13-08 · Unit tests of ×1 and Max

- **Covers:** AC 1–3
- **Type:** Automated (`apps/web/src/engine/game.test.ts`: "buying Level 1 chickens with ×1 and Max (PBI-13)";
  `apps/web/src/prototype/Prototype.test.tsx`: "Max shows how many chickens it buys and buys them all at once";
  `packages/shared/tests/prices.test.ts` and `round.test.ts`)
- **Expected:** Max buys exactly what the eggs pay for, continues the curve after ×1, stops at 50 chickens, does
  nothing without eggs, and a tick never buys; the tests pass in `ci`.

## TC-13-09 · All numbers come from packages/shared

- **Covers:** AC 1–3 · CLAUDE.md "every game formula lives in packages/shared"
- **Type:** Review
- **Steps:**
  1. Read `buyPrice`, `canBuy`, `maxBuy`, `buyUnit` and `buyMaxUnits` in `apps/web/src/engine/game.ts`.
- **Expected:** They call `nextPrice`, `maxBuyCount`, `buyOne`, `buyMax` and `freeSlots` from
  `@chicken-farm/shared` with the base from `upgradeEffects`; `apps/web` has no price formula or capacity number of
  its own.

## TC-13-10 · A merge does not make the next chicken cheaper

- **Covers:** AC 1 · GDD §3.5, §3.6 (n counts purchases, not the chickens in the coop)
- **Type:** Manual *(test state `chicken-shop`)*
- **Steps:**
  1. Press "Max · 7".
  2. Press "Merge" in the Level 2 row twice.
- **Expected:** After step 1: "Coop 8/50", "Buy ×1 · 355". After step 2: "Coop 4/50" (2 Level 1 and 2 Level 2
  chickens), and the button still reads "Buy ×1 · 355".

## TC-13-11 · A new round starts the price curve again

- **Covers:** AC 1 · GDD §3.6 (n counts this round's purchases), §4.3 (prestige resets the round)
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Read the Buy ×1 button.
  2. Merge three Level 5 chickens into a Level 6, then press the prestige button and "Confirm prestige".
- **Expected:** Step 1: "Buy ×1 · 3.6M" (n = 647). After step 2: "Coop 1/50" and "Buy ×1 · 5" again.
