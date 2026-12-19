# PBI-01 · Test cases: Shared formulas (production, prices, merge, capacity)

PBI: #61 · Design doc: §3.1, §3.3–§3.7 · Written by: Bilal Kutluca (#119) · Reviewed by: _(#120)_

**Scope:** click value, manual and auto click yield, chicken and clicker prices, Max, merge and the fixed
capacities. Combo fill, feeds, XP, prestige points and upgrades belong to PBI-02 and are not tested here; where a
formula needs one of them (combo, feed multiplier, prestige multiplier) it is just a number passed in.

Almost everything here is a unit test in `packages/shared/tests/`, written in #116 / #126. The cases give the
inputs and the expected numbers, the test names are up to whoever writes them. Each test should name its case ID
(e.g. `it('TC-01-07 chicken price', …)`) so #121 can tick them off.

**Balance numbers:** chicken base 4.35 and clicker base 43.5 are today's values (§3.6) and can change after the
simulation (PBI-03). Tests should read the base from the data file and only hardcode the expected prices for
4.35 / 43.5. Critical multipliers and chances below are made-up example values, not game values.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-01-01 | Production per chicken level | Automated | AC 1, AC 4 · §3.3 |
| TC-01-02 | Click value T sums the coop | Automated | AC 1 · §3.1 |
| TC-01-03 | Manual click yield | Automated | AC 1 · §3.1 |
| TC-01-04 | Critical hit and double click use the passed-in rng | Automated | AC 1 · §3.1 |
| TC-01-05 | Auto-click yield | Automated | AC 1 · §3.1, §3.7 |
| TC-01-06 | Clicker power per level | Automated | AC 4 · §3.7 |
| TC-01-07 | Chicken price | Automated | AC 2 · §3.6 |
| TC-01-08 | Clicker price | Automated | AC 2 · §3.6 |
| TC-01-09 | Prices are rounded up to whole numbers | Automated | AC 2 · §3.6 |
| TC-01-10 | Max: how many the eggs can pay for | Automated | AC 2 · §3.6 |
| TC-01-11 | Max is limited by free slots | Automated | AC 2, AC 3 · §3.4, §3.6 |
| TC-01-12 | Buying one unit | Automated | AC 2 · §3.6 |
| TC-01-13 | Merge turns 3 into 1 | Automated | AC 3 · §3.5 |
| TC-01-14 | Merge needs 3 of the same level, one triple per call | Automated | AC 3 · §3.5 |
| TC-01-15 | Top levels cannot be merged | Automated | AC 3 · §3.3, §3.7 |
| TC-01-16 | Coop holds 50 chickens | Automated | AC 3 · §3.4 |
| TC-01-17 | 25 clicker slots | Automated | AC 3 · §3.7 |
| TC-01-18 | Level 1 units and merges needed per level | Automated | AC 4 · §3.3, §3.5 |
| TC-01-19 | Functions do not change their input | Automated | AC 1–3 |
| TC-01-20 | Lint rejects Math.random and Date.now in packages/shared | Manual | AC 4 |
| TC-01-21 | The prototype shows the same numbers | Manual | AC 1–3 · PBI-06 |

## Click value and yield

### TC-01-01 · Production per chicken level

- **Covers:** AC 1, AC 4 · GDD §3.3 (table)
- **Expected:** p(L) = 4^(L−1) for every level:

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p(L) | 1 | 4 | 16 | 64 | 256 | 1,024 | 4,096 | 16,384 | 65,536 | 262,144 |

- **Boundary:** level 0, level 11 and 2.5 are not valid levels (error or rejected, not a silent number).

### TC-01-02 · Click value T sums the coop

- **Covers:** AC 1 · GDD §3.1

| Coop | Prestige multiplier | T |
| --- | --- | --- |
| 1 × L1 (start of a round) | 1 | 1 |
| 3 × L1 | 1 | 3 |
| 1 × L1 + 1 × L3 | 1 | 17 |
| 2 of every level 1–10 | 1 | 699,050 |
| 50 × L10 (full coop, the maximum) | 1 | 13,107,200 |
| 3 × L1 + 1 × L2 | 1.5 | 10.5 |
| 1 × L1 | 2 | 2 |

- The order of the chickens in the coop does not matter.
- T already contains the prestige multiplier, nothing that uses T multiplies it again (§3.1 "T ve prestij").

### TC-01-03 · Manual click yield

- **Covers:** AC 1 · GDD §3.1
- **Inputs:** T = 20, critical multiplier = 3 (example).

| Combo | Feed | Critical | Double | Yield |
| --- | --- | --- | --- | --- |
| 1 | 1 | no | no | 20 |
| 1.5 | 1 | no | no | 30 |
| 1.5 | 2 | no | no | 60 |
| 1.5 | 2 | yes | no | 180 |
| 1.5 | 2 | no | yes | 120 |
| 1.5 | 2 | yes | yes | 360 |

- With combo 1, feed 1 and no luck the yield is exactly T, so with one Level 1 chicken a click gives 1 egg and
  never 0.

### TC-01-04 · Critical hit and double click use the passed-in rng

- **Covers:** AC 1 · GDD §3.1, architecture rule (no `Math.random()`)
- **Setup:** a fake rng that returns a fixed list of numbers.
- **Expected:**
  - chance 0 → never, even when the rng returns 0
  - chance 1 → always, even when the rng returns 0.999999
  - chance 0.25 → hit at 0.2499, no hit at 0.25 (hit when `rng() < chance`)
  - critical and double click are two separate draws: with critical chance 1 and double chance 0 the click is
    critical only, and the other way round
  - the critical draw comes first, then the double click draw. With both chances at 0.5: rng `[0.1, 0.9]` →
    critical only, rng `[0.9, 0.1]` → double only
  - a click always calls the rng exactly 2 times, also when a chance is 0 or 1. Otherwise the sequence shifts
    and client and server get different results from the same seed
  - the same rng sequence gives the same yield every time

### TC-01-05 · Auto-click yield

- **Covers:** AC 1 · GDD §3.1, §3.7
- **Inputs:** T = 20, clicker critical multiplier = 2 (example).

| Clicker level | Feed | Critical | Double | Yield |
| --- | --- | --- | --- | --- |
| 1 | 1 | no | no | 20 |
| 3 | 1 | no | no | 320 |
| 3 | 2 | no | no | 640 |
| 3 | 2 | yes | no | 1,280 |
| 3 | 2 | no | yes | 1,280 |
| 3 | 2 | yes | yes | 2,560 |
| 5 | 1 | no | no | 5,120 |

- Combo is never applied: a full combo bar (2x) does not change any row above.
- The clicker's own chances and multiplier are used, not the manual ones: manual critical chance 1 with clicker
  critical chance 0 gives no critical auto-click.

### TC-01-06 · Clicker power per level

- **Covers:** AC 4 · GDD §3.7 (table)
- **Expected:** level 1–5 → 1, 4, 16, 64, 256. Level 6 is not valid. The power of a full ring of Level 5 clickers
  is 25 × 256 = 6,400.

## Prices and buying

### TC-01-07 · Chicken price

- **Covers:** AC 2 · GDD §3.6
- **Expected:** ⌈4.35 × (1 + n)²⌉, n = purchases this round:

| n | 0 | 1 | 2 | 3 | 4 | 9 | 19 | 49 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Price | 5 | 18 | 40 | 70 | 109 | 435 | 1,740 | 10,875 |

- **Boundary:** negative n or a fraction is not valid.

### TC-01-08 · Clicker price

- **Covers:** AC 2 · GDD §3.6
- **Expected:** same formula with base 43.5. The clicker base is 10 × the chicken base and is not typed in a
  second time.

| n | 0 | 1 | 2 | 3 | 4 | 9 |
| --- | --- | --- | --- | --- | --- | --- |
| Price | 44 | 174 | 392 | 696 | 1,088 | 4,350 |

- Chickens and clickers count their own n: buying 3 chickens leaves the next clicker at 44.

### TC-01-09 · Prices are rounded up to whole numbers

- **Covers:** AC 2 · GDD §3.6 ("tam sayıya yukarı yuvarlanır")
- **Expected:**
  - for n = 0 … 2,000: `0 ≤ price − base × (1 + n)² < 1`. This fails for a missing ceil, a floor or an
    off-by-one
  - a product that is already whole stays as it is: n = 9 → 435 and n = 19 → 1,740, not 436 / 1,741. This is the
    place where floating point could add 1, so keep these two in the test.
  - a discounted base only changes the base: base 4 → 4, 16, 36; base 3.9 → 4, 16, 36 (3.9, 15.6, 35.1 rounded up)

### TC-01-10 · Max: how many the eggs can pay for

- **Covers:** AC 2 · GDD §3.6
- **Setup:** chicken base 4.35, plenty of free slots. Cumulative cost from n = 0: 5, 23, 63, 133, 242.

| n so far | Eggs | Max buys | Total cost |
| --- | --- | --- | --- |
| 0 | 4 | 0 | 0 |
| 0 | 5 | 1 | 5 |
| 0 | 22 | 1 | 5 |
| 0 | 23 | 2 | 23 |
| 0 | 132 | 3 | 63 |
| 0 | 133 | 4 | 133 |
| 4 | 108 | 0 | 0 |
| 4 | 109 | 1 | 109 |
| 4 | 265 | 1 | 109 |
| 4 | 266 | 2 | 266 |

- Max returns the same result as pressing ×1 again and again until it is disabled. Compare both in one test for
  a fixed list of egg amounts: 0, 4, 5, 63, 64, 1,000, 175,875 (no random amounts, the test has to be repeatable).
- 10^18 eggs with no slot limit still returns right away (no loop that runs for seconds).

### TC-01-11 · Max is limited by free slots

- **Covers:** AC 2, AC 3 · GDD §3.4, §3.6

| Unit | In use | Eggs | n | Max buys |
| --- | --- | --- | --- | --- |
| Chicken | 1 / 50 | 175,875 | 0 | 49 |
| Chicken | 1 / 50 | 175,874 | 0 | 48 |
| Chicken | 1 / 50 | 10^18 | 0 | 49 |
| Chicken | 48 / 50 | 10^18 | 0 | 2 |
| Chicken | 50 / 50 | 10^18 | 0 | 0 |
| Clicker | 24 / 25 | 10^18 | 0 | 1 |

- Max with automatic merge on ("buy, merge, buy again", §3.6) needs the upgrade and is not part of PBI-01.

### TC-01-12 · Buying one unit

- **Covers:** AC 2 · GDD §3.3, §3.6
- **Expected:**
  - eggs = price − 1 → not bought, state unchanged
  - eggs = price → bought, eggs become 0 (never negative), one more Level 1 unit, n + 1
  - only Level 1 can be bought, for chickens and for clickers
  - after 4 purchases from a new round: 5 chickens, n = 4, 133 eggs spent, next price 109

## Merge and capacity

### TC-01-13 · Merge turns 3 into 1

- **Covers:** AC 3 · GDD §3.3, §3.5
- **Setup:** 3 × L1 chickens, 10 eggs, n = 2.
- **Expected:** after one merge to Level 2: 0 × L1 and 1 × L2, the coop count goes from 3 to 1 (2 slots free), T
  goes from 3 to 4. Eggs (10) and n (2) do not change, so the merge is free and the next price is still 40.
- Same for clickers: 3 × L1 → 1 × L2, total power 3 → 4.

### TC-01-14 · Merge needs 3 of the same level, one triple per call

- **Covers:** AC 3 · GDD §3.5

| Before | Merge to | After |
| --- | --- | --- |
| 2 × L1 | L2 | not possible, state unchanged |
| 2 × L1 + 1 × L2 | L2 | not possible (different levels do not add up) |
| 3 × L1 | L3 | not possible (needs 3 × L2) |
| 6 × L1 | L2 | 3 × L1 + 1 × L2 (one triple, not two) |
| 7 × L1 + 3 × L2 | L3 | 7 × L1 + 1 × L3 (Level 1 row untouched) |

### TC-01-15 · Top levels cannot be merged

- **Covers:** AC 3 · GDD §3.3, §3.7
- **Expected:** 3 × L9 chickens → 1 × L10 works; 3 × L10 chickens cannot be merged and just stay. 3 × L4 clickers
  → 1 × L5 works; 3 × L5 clickers cannot be merged. The level counts (10 and 5) come from one constant each.

### TC-01-16 · Coop holds 50 chickens

- **Covers:** AC 3 · GDD §3.4
- **Expected:**
  - 49 chickens and enough eggs → the purchase works, coop 50 / 50
  - 50 chickens and enough eggs → not bought, eggs and n unchanged
  - 50 chickens with 3 × L1 among them → merge still works, coop 48 / 50, buying works again
  - the capacity is the same after buying, merging or with any upgrade value passed in (no capacity upgrade)

### TC-01-17 · 25 clicker slots

- **Covers:** AC 3 · GDD §3.7
- **Expected:** same three checks as TC-01-16 with 24 / 25 and 25 / 25 clickers. Clicker slots and coop slots
  are separate: a full coop does not block buying a clicker, and the other way round.

### TC-01-18 · Level 1 units and merges needed per level

- **Covers:** AC 4 · GDD §3.3 (table), §3.5
- **How:** start with 3^(L−1) Level 1 chickens (ignore capacity for this test, or use the helper functions if
  there are any) and merge until nothing is left to merge.
- **Expected:** exactly one chicken of level L, after this many merges:

| Level | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Level 1 chickens | 3 | 9 | 27 | 81 | 243 | 729 | 2,187 | 6,561 | 19,683 |
| Merges | 1 | 4 | 13 | 40 | 121 | 364 | 1,093 | 3,280 | 9,841 |

## Rules for the code

### TC-01-19 · Functions do not change their input

- **Covers:** AC 1–3, architecture rule (pure functions)
- **How:** freeze the state (`Object.freeze`, also the nested arrays) before calling buy, Max buy and merge.
- **Expected:** no error in strict mode, the old state object is the same as before and a new one comes back.
  Calling twice with the same input gives the same output.

### TC-01-20 · Lint rejects Math.random and Date.now in packages/shared

- **Covers:** AC 4
- **Type:** Manual (once, in the review of #116)
- **Steps:**
  1. Add `const x = Math.random();` to a file in `packages/shared/src`, run `npm run lint`.
  2. Do the same with `Date.now()`.
  3. Remove both lines again.
- **Expected:** lint fails both times with the "pass it in" message. Today the rule in `eslint.config.js` only
  covers `apps/web/src/engine`, so this fails until #116 adds `packages/shared`.

### TC-01-21 · The prototype shows the same numbers

- **Covers:** AC 1–3 through PBI-06
- **Type:** Manual, done as part of the PBI-06 test run

The prototype (PBI-06, #66) has no logic of its own, so playing it is the end-to-end check for these formulas.
What it exercises, with the PBI-06 case that does it (see `PBI-06-prototype.md`, #155):

| Formula | Seen in the prototype as | PBI-06 case |
| --- | --- | --- |
| Click value T | eggs added per click with 1 and with 3 chickens | TC-06-02 |
| Chicken price | prices 5, 18, 40, 70 on the ×1 button | TC-06-03, TC-06-04 |
| Coop capacity | buying stops at 50 / 50 | TC-06-05 |
| Merge | button needs 3, one triple per press | TC-06-06, TC-06-07 |
| Level 10 is the last | Level 10 chickens cannot be merged further | TC-06-09 |
| One source for the numbers | no formula or constant copied into `apps/web` | TC-06-15 |

Not visible in the prototype, so only the unit tests cover them: critical hits and double clicks, auto-clickers
(yield, price, slots), Max, feed and combo multipliers.

## Open points

Updated after the review (#120).

1. **Fractions.** With a prestige multiplier T can be 10.5 and the design doc does not say whether it is rounded.
   Agreed in the review: no rounding inside the formulas, eggs are plain JS numbers (§7.1) and only the display
   rounds. The 10.5 row in TC-01-02 stays.
2. **Rejected actions.** Decided in #116: an action that is not possible returns the same state object, it
   does not throw. So "not possible" and "state unchanged" above can be tested with `toBe(state)`.
3. **20 clicks per second.** The manual click limit is in §3.1 but not in the acceptance criteria of PBI-01, so
   there is no numbered case for it here. #116 implements it anyway (`acceptManualClick`, the issue lists it)
   with its own unit test: 20 clicks count in any one-second window, the 21st does not.
4. **Draw order.** Decided: critical first, then double, always 2 rng calls. See TC-01-04.
