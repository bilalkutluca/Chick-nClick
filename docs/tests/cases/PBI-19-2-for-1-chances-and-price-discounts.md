# PBI-19 · Test cases: 2-for-1 chances and price discounts

PBI: #78 · Design doc: §3.5, §3.6, §4.1 · Written by: Bedirhan Kalkan, with Claude Code (#289) · Reviewed by: _(#290)_

**Scope:** the permanent upgrades that give a chance of 2 units from one purchase or one merge, and the upgrades that
lower the base price (PBI-19 acceptance criteria):
- a chance of 2 chickens or 2 clickers from one purchase, and the extra unit does not count for the price (n);
- a chance of 2 units from one merge of chickens or clickers;
- the discounts lower the base price only.

Not covered here:
- Buying the upgrades with golden eggs (price, tiers) is PBI-17. The test states below start with the last tier bought.
- The 2-for-1 chance together with auto-merge is checked by the automated cases (TC-19-08); the manual cases use the
  Merge button.

**Forcing a result:** the chance is decided by `Math.random()`. To get a result on purpose, open the browser console
(F12) and type one of these lines **before** pressing a button, then press Enter:
- `Math.random = () => 0.05`: below 20% (a purchase) and below 10% (a merge), so every chance is lucky. It is not below
  the 5% critical hit, so a tap stays plain.
- `Math.random = () => 0.5`: above both, so no chance is lucky.

Reload the page to get the real random numbers back. A chance of 0 (no upgrade) never gives a second unit, whatever the
number is.

**Test states:** cases marked *(test state)* open the game with `?state=<name>`; a test state is never saved.
- `double-chances`: a new round with 1,103 eggs (as `chicken-shop`) and the last tier of the four 2-for-1 upgrades: 20%
  for a purchase and 10% for a merge, chickens and clickers. Max buys 7 chickens here.
- `double-chances-45`: 45 Level 1 chickens, the last tier of the chicken purchase chance and exactly the eggs for the 5
  free places (73,122): Max shows 5.
- `discounts`: a new round with 1,103 eggs and the last tier of both discounts, 20% off the base price.

**Numbers that depend on balance data:** chicken base 4.5, clicker base 45, price ⌈base × (1 + n)^2.1⌉ (§3.6): 5, 20,
46, 83, 133 for the first chickens, 45, 193, 453 for the first clickers; 10 tiers of a purchase chance are +2% each
(20%), of a merge chance +1% each (10%), of a discount −2% each (20%) (`packages/shared/src/data/upgrades.ts`, PBI-03
#142). If they change, recompute the prices.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-19-01 | A lucky purchase gives 2 chickens for one price | Manual *(test state)* | AC 1 · §4.1, §3.6 |
| TC-19-02 | An unlucky draw gives 1, and no upgrade gives 1 | Manual *(test state)* | AC 1 · §4.1 |
| TC-19-03 | A lucky purchase of an auto-clicker gives 2 | Manual *(test state)* | AC 1 · §4.1 |
| TC-19-04 | Max rolls every purchase | Manual *(test state)* | AC 1 · §3.6, §4.1 |
| TC-19-05 | No second chicken without a free place | Manual *(test state)* | AC 1 · §3.4, §4.1 |
| TC-19-06 | A lucky merge gives 2 units | Manual *(test state)* | AC 2 · §3.5, §4.1 |
| TC-19-07 | The discounts lower only the base price | Manual *(test state)* | AC 3 · §3.6, §4.1 |
| TC-19-08 | Unit, component and E2E tests of the chances and discounts | Automated | AC 1–3 |
| TC-19-09 | The chance and price rules come from packages/shared | Review | AC 1–3 · CLAUDE.md |

## TC-19-01 · A lucky purchase gives 2 chickens for one price

- **Covers:** AC 1 · GDD §4.1, §3.6 ("the extra units do not raise n")
- **Type:** Manual *(test state `double-chances`, forced result)*
- **Steps:**
  1. Type `Math.random = () => 0.05` in the console.
  2. Press "Buy ×1 · 5". Read the coop heading, the price on Buy ×1 and the eggs.
  3. Press Buy ×1 three more times, reading the price before each press, the coop heading after it and, at the end, the
     eggs.
- **Expected:**
  - Step 2: "Coop 3/50": 1 + 2 chickens from one purchase; the price on the button is now "Buy ×1 · 20", the second
    price, not the third: the bonus chicken is not a purchase.
  - Step 3: the prices are 20, 46 and 83; the coop reads 5/50, 7/50 and 9/50. After the fourth purchase the eggs are
    949 (1,103 − 5 − 20 − 46 − 83): only four prices were paid for 8 new chickens.

## TC-19-02 · An unlucky draw gives 1, and no upgrade gives 1

- **Covers:** AC 1 · GDD §4.1 (a chance, not a certainty; chance 0 without the upgrade)
- **Type:** Manual *(test state `double-chances`; then a new game)*
- **Steps:**
  1. Type `Math.random = () => 0.5`. Press "Buy ×1 · 5" and then "Buy ×1 · 20". Read the coop heading.
  2. Open a new game without a test state, type `Math.random = () => 0.05`, tap the coop until "Buy ×1 · 5" is enabled and
     press it. Read the coop heading.
- **Expected:**
  - Step 1: "Coop 3/50" (1 + 1 + 1): 0.5 is above 20%, so each purchase gives one chicken.
  - Step 2: "Coop 2/50": without the upgrade the chance is 0, so even the lowest number gives one chicken.

## TC-19-03 · A lucky purchase of an auto-clicker gives 2

- **Covers:** AC 1 · GDD §4.1 (chickens and clickers have separate chances), §3.6
- **Type:** Manual *(test state `double-chances`, forced result)*
- **Steps:**
  1. Type `Math.random = () => 0.05`. Press "Buy clickers ×1 · 45" in the Auto-clickers table. Read its heading and the
     price on the button, and the coop heading.
- **Expected:** "Auto-clickers 2/25", and the button reads "Buy clickers ×1 · 193" (the second price, as the bonus clicker
  is not a purchase). The coop is unchanged, "Coop 1/50".

## TC-19-04 · Max rolls every purchase

- **Covers:** AC 1 · GDD §3.6, §4.1
- **Type:** Manual *(test state `double-chances`, forced result)*
- **Steps:**
  1. Look at the Max button. Type `Math.random = () => 0.05`. Press Max and read the coop heading, the eggs, the price on
     Buy ×1 and the Max button.
  2. Open the state again, type `Math.random = () => 0.5`, press Max and read the same things.
- **Expected:**
  - Step 1: before: "Max · 7". After: "Coop 15/50" (1 + 7 purchases of 2 chickens), 354 eggs (1,103 − 749), "Buy ×1 · 355"
    (the price of the eighth purchase: n counts the 7 purchases, not the 14 chickens) and "Max · 0".
  - Step 2: "Coop 8/50" (1 + 7), and the same 354 eggs and "Buy ×1 · 355": the chances change the number of chickens, not
    the price.

## TC-19-05 · No second chicken without a free place

- **Covers:** AC 1 · GDD §3.4 (50 places), §4.1
- **Type:** Manual *(test state `double-chances-45`, forced result)*
- **Steps:**
  1. Look at the coop heading, the eggs, Buy ×1 and Max. Type `Math.random = () => 0.05` and press Max. Look at the same
     things.
  2. Open the state again, type `Math.random = () => 0.5`, press Max and look at them.
- **Expected:**
  - Step 1: before: "Coop 45/50", 73.1K eggs, "Buy ×1 · 13.3K" and "Max · 5" (5 free places). After: "Coop 50/50",
    31.2K eggs, "Buy ×1 · 15.2K" disabled and "Max · 0". Only 3 purchases were made: 45 + 2 = 47, 49, and then one chicken
    for the last place, because the bonus needs a free place. The eggs for the other 2 purchases (31,215) are left, and
    the price is the one of the fourth purchase.
  - Step 2: "Coop 50/50", 0 eggs: the 5 places, 5 purchases. "Max · 5" is the most it can buy; with lucky draws it buys
    fewer.

## TC-19-06 · A lucky merge gives 2 units

- **Covers:** AC 2 · GDD §3.5, §4.1 (a chance of 2 units from a merge)
- **Type:** Manual *(test state `double-chances`, forced result)*
- **Steps:**
  1. Type `Math.random = () => 0.05`. Press "Buy ×1 · 5": 3 chickens. Press "Merge" in the Level 2 row. Read the coop
     heading and the Level 1 and Level 2 rows.
  2. Open the state again, type `Math.random = () => 0.5`, press Buy ×1 twice (5 and 20: 3 chickens) and "Merge". Read the same.
- **Expected:**
  - Step 1: "Coop 2/50": Lv 1 shows 0 and Lv 2 shows 2. The merge took 3 Level 1 chickens and gave 2 Level 2 chickens.
  - Step 2: "Coop 1/50": Lv 1 shows 0 and Lv 2 shows 1: the usual merge.
  - A merge never needs a free place: it takes 3 units and gives at most 2.

## TC-19-07 · The discounts lower only the base price

- **Covers:** AC 3 · GDD §3.6 ("a discount only lowers the base"), §4.1
- **Type:** Manual *(test state `discounts`)*
- **Steps:**
  1. Read the price on Buy ×1 and on Buy clickers ×1 and the Max button.
  2. Press Buy ×1 four times, reading the price before each press and the eggs at the end. Then press Buy clickers ×1
     twice, reading the price before each.
- **Expected:**
  - Step 1: "Buy ×1 · 4" (4.5 × 0.8 = 3.6, rounded up), "Buy clickers ×1 · 36" (45 × 0.8), "Max · 8" (7 without the
    discount: the eggs go further).
  - Step 2: the chicken prices are 4, 16, 37 and 67 (5, 20, 46 and 83 without the discount): the same curve of n and the
    same exponent, with a base 20% lower, then 106 for the fifth. The eggs after four purchases are 979 (1,103 − 4 − 16 −
    37 − 67). The clicker prices are 36 and then 155 (45 and 193 without the discount); each kind has its own discount.

## TC-19-08 · Unit, component and E2E tests of the chances and discounts

- **Covers:** AC 1–3
- **Type:** Automated:
  - `packages/shared/tests/round.test.ts` › "Max with the 2-for-1 chances (§4.1, PBI-19)" and "bonus units (§4.1)";
  - `apps/web/src/engine/game.test.ts` › "2-for-1 chances and discounts (PBI-19, §3.5, §3.6, §4.1)";
  - `apps/web/src/engine/prototype.test.ts` › "prepares the 2-for-1 and discount test states of PBI-19";
  - `apps/web/src/prototype/Prototype.test.tsx` › "2-for-1 chances (PBI-19, §4.1)".
- **Steps:**
  1. `npm run test`.
- **Expected:** all pass. They check, among others:
  - the draw is `rng() < chance`, a chance of 0 never calls the rng, and a bonus unit does not count for n;
  - the chicken and the clicker chances are separate, a bonus unit needs a free place and a merge does not;
  - Max rolls every purchase and the number on the button is an upper bound; with auto-merge it gives the same result as
    buying one at a time and merging after each purchase with the same draws (several seeds);
  - the prices with a discount: 4 and 16 instead of 5 and 20 at 10 tiers, the same n and exponent, the clicker price
    unchanged by the chicken discount;
  - the buttons of the screen pass the random numbers: with a low fixed `random` they give 2 units, with a high one 1.

## TC-19-09 · The chance and price rules come from packages/shared

- **Covers:** AC 1–3 · CLAUDE.md (every game formula in `packages/shared`; no `Math.random()` in game logic)
- **Type:** Review
- **Steps:**
  1. Read `buyOne`, `mergeUnits`, `buyMax` and `buyMaxAutoMerge` in `packages/shared/src/round.ts`, `upgradeEffects` in
     `packages/shared/src/upgrades.ts`, and `bonusRolls`, `buyUnit`, `buyMaxUnits` and `mergeInto` in
     `apps/web/src/engine/game.ts`.
- **Expected:**
  - The chances (`doubleBuyChance`, `doubleMergeChance`) and the discounted base (`priceBase`) come from `upgradeEffects`;
    the rolls and the price are in `packages/shared`.
  - `game.ts` only builds the chances of the kind and passes the `rng` it is given; `Math.random()` is only the default of
    `random` in `Prototype.tsx`. Without an `rng` there is no chance.
  - n is the purchases of the round: a bonus unit and a discount do not change it.
