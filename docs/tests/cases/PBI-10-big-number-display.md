# PBI-10 · Test cases: Big number display

PBI: #75 · Design doc: §1 (Sayı gösterimi), §7.1 · Written by: Ozan Atasoy (#195) · Reviewed by: Ozan Atasoy (#196)

**Scope:** how amounts are shortened (1.2K, 3.4M … Dc) and that every amount on the prototype screen uses it. The
rules come from the PBI-10 acceptance criteria, GDD §1 and the technical discussion in #219:

- Each suffix starts at its power of 1,000: K 10³, M 10⁶, B 10⁹, T 10¹², Qa 10¹⁵, Qi 10¹⁸, Sx 10²¹, Sp 10²⁴,
  Oc 10²⁷, No 10³⁰, Dc 10³³. The number in front of a suffix is always 1 to 999.9.
- At most one decimal, always rounded down, no trailing `.0`, below 1,000 too.
- From 10³⁶ on: scientific notation with one decimal, rounded down (`1.2e36`).
- The prestige multiplier is not an amount: up to three decimals (`×1.75`); from 1,000 on it is shortened like an
  amount. Prestige points are an amount.
- NaN, ±Infinity and negative values are refused with a `RangeError`.

**Note for the implementation (#193):** TC-10-10, TC-10-12 and TC-10-15 need a new prototype test state
`?state=big-numbers`:

- 1 Level 10 chicken, the purchases a Level 10 chicken takes (n = 3⁹ − 1 = 19,682) and no points taken;
- eggs 10¹⁵ − 300,000 = 999,999,999,700,000;
- XP 1.23 × 10³⁶.

**Since PBI-11 and PBI-12 (#205):**
- A tap earns T × combo. Steps that count eggs tap once a second, so the combo bar is empty before each tap, and
  each tap earns T × 1.05: the tap fills 0.05 of the bar first (§3.2).
- If the line under the coop says "Critical Hit" or "Double Click", start the case again.

**Numbers that depend on balance data:** chicken price base 4.5 and exponent 2.1 (§3.6), E_min = 6 × 10⁷ and
+0.075 per prestige point (§4.2), as in `packages/shared/src/data/balance.ts` on 14.11.2026. If they change,
recompute the prices with ⌈4.5 × (1 + n)^2.1⌉ and the points with ⌊10 × √(XP / E_min)⌋.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-10-01 | Each suffix starts at its power of 1,000 | Automated | AC 1 · §1 |
| TC-10-02 | Just below a boundary stays on the lower suffix | Automated | AC 2 · §1 |
| TC-10-03 | One decimal, rounded down, no trailing .0 | Automated | AC 1 · §1 |
| TC-10-04 | Amounts below 1,000 | Automated | AC 1 · §1 |
| TC-10-05 | Never "7800T" | Automated | AC 2 · §1 |
| TC-10-06 | The design doc's examples and exact decimals | Automated | AC 1 · §1, §7.1 |
| TC-10-07 | After Dc: scientific notation | Automated | AC 1 · §1, §7.1 |
| TC-10-08 | Invalid amounts are refused | Automated | AC 2 |
| TC-10-09 | The prestige multiplier | Automated | AC 3 · §4.2 |
| TC-10-10 | The egg counter goes from T to Qa | Manual *(test state)* | AC 2, AC 3 · §1 |
| TC-10-11 | Every amount on the screen is shortened | Manual *(test state)* | AC 3 · §1 |
| TC-10-12 | Huge amounts and a huge prestige | Manual *(test state)* | AC 1, AC 3 · §1, §4.2 |
| TC-10-13 | Fractions after the first prestige | Manual *(test state)* | AC 1, AC 3 · §1, §4.2 |
| TC-10-14 | No other number formatting in the client | Automated | AC 3 |
| TC-10-15 | Amounts fit on a phone | Manual *(test state)* | AC 3 · §1 |

## TC-10-01 · Each suffix starts at its power of 1,000

- **Covers:** AC 1 · GDD §1
- **Type:** Automated (`packages/shared/tests/format.test.ts`)
- **Steps:**
  1. Format 10³, 10⁶, 10⁹, 10¹², 10¹⁵, 10¹⁸, 10²¹, 10²⁴, 10²⁷, 10³⁰ and 10³³.
- **Expected:** `1K`, `1M`, `1B`, `1T`, `1Qa`, `1Qi`, `1Sx`, `1Sp`, `1Oc`, `1No`, `1Dc`, in this order.

## TC-10-02 · Just below a boundary stays on the lower suffix

- **Covers:** AC 2 · GDD §1
- **Type:** Automated (`packages/shared/tests/format.test.ts`)
- **Steps:**
  1. Format 999.99 and 999.99 × 1,000ᵏ for every suffix from K to Dc (999,990; 999,990,000; …; 9.9999 × 10³⁵).
  2. Format 999,999 and the largest JavaScript number below 10⁶ (999,999.9999999999).
- **Expected:** Step 1: `999.9`, `999.9K`, `999.9M`, `999.9B`, `999.9T`, `999.9Qa`, `999.9Qi`, `999.9Sx`, `999.9Sp`,
  `999.9Oc`, `999.9No`, `999.9Dc`. Step 2: `999.9K` both times, never `1000K` and never `1M`.

## TC-10-03 · One decimal, rounded down, no trailing .0

- **Covers:** AC 1 · GDD §1 · #219 points 3 and 5
- **Type:** Automated (`packages/shared/tests/format.test.ts`)
- **Steps:**
  1. Format 1,250; 1,299; 1,050; 2,500; 12,345; 123,456 and 2,300,000.
- **Expected:** `1.2K`, `1.2K`, `1K`, `2.5K`, `12.3K`, `123.4K`, `2.3M`.

## TC-10-04 · Amounts below 1,000

- **Covers:** AC 1 · GDD §1 · #219 point 4
- **Type:** Automated (`packages/shared/tests/format.test.ts`)
- **Steps:**
  1. Format 0; 0.05; 0.5; 1.75; 5; 5.25; 999.7 and 999.99.
- **Expected:** `0`, `0`, `0.5`, `1.7`, `5`, `5.2`, `999.7`, `999.9`.

## TC-10-05 · Never "7800T"

- **Covers:** AC 2 · GDD §1
- **Type:** Automated (`packages/shared/tests/format.test.ts`)
- **Steps:**
  1. Format 7.8 × 10¹² and 7.8 × 10¹⁵.
  2. Format every power of ten from 10³ to 10³⁵.
- **Expected:** Step 1: `7.8T` and `7.8Qa`. Step 2: the number in front of the suffix is `1`, `10` or `100`, the
  suffix is the one of TC-10-01 for that power, and no result has more than three digits before the decimal point.

## TC-10-06 · The design doc's examples and exact decimals

- **Covers:** AC 1 · GDD §1, §7.1 · #219 point 7
- **Type:** Automated (`packages/shared/tests/format.test.ts`)
- **Steps:**
  1. Format 1,200; 3,400,000; 5.6 × 10⁹ and 7.8 × 10¹² (the examples of §1).
  2. Format 4.1 × 10⁹, 3.3 × 10¹⁸ and 1.05 × 10²².
  3. Format d × 10^(3k − 1) for every d from 10 to 9,999 and every suffix from K to Dc.
- **Expected:** Step 1: `1.2K`, `3.4M`, `5.6B`, `7.8T`. Step 2: `4.1B`, `3.3Qi`, `10.5Sx` (dividing and rounding
  down would give `10.4Sx`). Step 3: always d / 10 followed by the suffix, e.g. d = 105 at Sx is `10.5Sx`; trailing
  `.0` dropped as in TC-10-03.

## TC-10-07 · After Dc: scientific notation

- **Covers:** AC 1 · GDD §1, §7.1 · #219 point 6
- **Type:** Automated (`packages/shared/tests/format.test.ts`)
- **Steps:**
  1. Format 10³⁶; 1.23 × 10³⁶; 9.99 × 10⁴⁰ and the largest JavaScript number (`Number.MAX_VALUE`, about
     1.8 × 10³⁰⁸).
- **Expected:** `1e36`, `1.2e36`, `9.9e40`, `1.7e308`.

## TC-10-08 · Invalid amounts are refused

- **Covers:** AC 2 · #219 point 9
- **Type:** Automated (`packages/shared/tests/format.test.ts`)
- **Steps:**
  1. Format NaN, Infinity, −Infinity and −1.
- **Expected:** Each one throws a `RangeError`; nothing is shown as `NaN` or `Infinity`.

## TC-10-09 · The prestige multiplier

- **Covers:** AC 3 · GDD §4.2 · #219 point 8
- **Type:** Automated (`packages/shared/tests/format.test.ts`)
- **Steps:**
  1. Format the multipliers for 0, 1, 3 and 10 prestige points: 1; 1.075; 1.225; 1.75.
  2. Format the multiplier 107,383,657,974,573.62 (1.43 × 10¹⁵ points, as in TC-10-12).
- **Expected:** Step 1: `1`, `1.075`, `1.225`, `1.75` (1 + 0.075 × 3 is 1.2249999999999999 in JavaScript and
  still shows `1.225`). Step 2: `107.3T`.

## TC-10-10 · The egg counter goes from T to Qa

- **Covers:** AC 2, AC 3 · GDD §1
- **Type:** Manual *(test state `big-numbers`)*
- **Preconditions:** the prototype opened with `?state=big-numbers`.
- **Steps:**
  1. Look at the eggs.
  2. Tap the coop once; look at the eggs.
  3. Wait a second, tap the coop once more; look at the eggs.
- **Expected:**
  - Step 1: `999.9T` (999,999,999,700,000).
  - Step 2: still `999.9T` (999,999,999,975,251: + 262,144 × 1.05).
  - Step 3: `1Qa` (1,000,000,000,250,502).
  - The counter never shows `1000T` or more than three digits before the decimal point.

## TC-10-11 · Every amount on the screen is shortened

- **Covers:** AC 3 · GDD §1
- **Type:** Manual *(test state `level-9`)*
- **Preconditions:** the prototype opened with `?state=level-9` (2 Level 9 and 3 Level 8 chickens, XP = E_min).
- **Steps:**
  1. Look at the eggs, the XP, the prestige line, the coop button, the "Eggs per click each" column and the price
     on Buy ×1.
  2. Tap the coop 5 times, then once more, then once more, always once a second; look at the eggs after each
     step.
- **Expected:**
  - Step 1:
    - Eggs `0`, XP `60M`, prestige `0 points · ×1`.
    - Coop button `Tap the coop · +180.2K eggs × Combo` (180,224).
    - Column from Level 1 to Level 9: `1`, `4`, `16`, `64`, `256`, `1K`, `4K`, `16.3K`, `65.5K`; the locked Level 10
      row shows no value.
    - The Level 1 row shows `Buy ×1 · 4.6B` (4,686,020,973) and `Max · 0`.
  - Step 2: `946.1K`, then `1.1M`, then `1.3M` (each tap 180,224 × 1.05 = 189,235.2: 946,176, 1,135,411 and
    1,324,646).
  - No amount anywhere has a thousands separator (`180,224`) or more than one decimal.

## TC-10-12 · Huge amounts and a huge prestige

- **Covers:** AC 1, AC 3 · GDD §1, §4.2
- **Type:** Manual *(test state `big-numbers`)*
- **Preconditions:** the prototype opened with `?state=big-numbers`.
- **Steps:**
  1. Look at the XP, the coop button, the Level 10 row, the price on Buy ×1 and the prestige button.
  2. Press prestige and "Confirm prestige"; look at the prestige line, the eggs, the coop button and the price on Buy ×1.
- **Expected:**
  - Step 1:
    - XP `1.2e36`.
    - Coop button `+262.1K eggs`; the Level 10 row shows 1 chicken and `262.1K`.
    - `Buy ×1 · 4.6B` and `Max · 49` (the free places; the eggs pay for all of them).
    - The prestige button `Prestige · +1.4Qa points` (⌊10 × √(1.23 × 10³⁶ / 6 × 10⁷)⌋ = 1,431,782,106,327,635).
  - Step 2:
    - Prestige `1.4Qa points · ×107.3T`.
    - Eggs `0`; the coop button `+107.3T eggs`.
    - `Buy ×1 · 5` and `Max · 0`.
    - XP still `1.2e36`.

## TC-10-13 · Fractions after the first prestige

- **Covers:** AC 1, AC 3 · GDD §1, §4.2 · #219 point 4
- **Type:** Manual *(test state `level-5`)*
- **Preconditions:** the prototype opened with `?state=level-5` (8 Level 5 chickens, XP = E_min).
- **Steps:**
  1. Look at the coop button. Merge into Level 6, press prestige and "Confirm prestige".
  2. Look at the prestige line and the coop button.
  3. Tap the coop 3 times, once a second; look at the eggs after each tap.
  4. Press Buy ×1; look at the eggs and the coop button.
  5. Wait a second, tap the coop once; look at the eggs.
- **Expected:**
  - Step 1: `+2K eggs` (2,048), and the prestige button shows `+10 points` after the merge.
  - Step 2: prestige `10 points · ×1.75`; coop button `+1.7 eggs` (1.75 per tap).
  - Step 3: `1.8`, `3.6`, `5.5` (1.8375, 3.675, 5.5125: each tap 1.75 × 1.05).
  - Step 4: Buy ×1 showed `Buy ×1 · 5`. The eggs show `0.5` (0.5125) and the coop button `+3.5 eggs` (2
    chickens × 1.75).
  - Step 5: `4.1` (4.1875: + 3.5 × 1.05).

## TC-10-14 · No other number formatting in the client

- **Covers:** AC 3 · #219 point 10
- **Type:** Automated (ESLint rule in `eslint.config.js`, run by `npm run lint` in `ci`)
- **Steps:**
  1. In a scratch branch, add `(1234).toLocaleString()` and `new Intl.NumberFormat('en-US')` to a file in
     `apps/web/src`; run `npm run lint`.
  2. Remove them again; run `npm run lint`.
- **Expected:** Step 1: lint fails with one error per use, and the message points to the shared formatter.
  Step 2: lint passes.

## TC-10-15 · Amounts fit on a phone

- **Covers:** AC 3 · GDD §1 · docs/tests/README.md (phone check for screen changes)
- **Type:** Manual *(test state `big-numbers`)*
- **Preconditions:** a phone about 380 px wide (or the browser's device mode at 380 × 800), the prototype opened
  with `?state=big-numbers`.
- **Steps:**
  1. Look at the stats, the coop button, the chicken rows and the Buy ×1 button.
- **Expected:** Every amount (`999.9T`, `1.2e36`, `+262.1K`, `4.6B` on Buy ×1, `49` on Max, `+1.4Qa` on the prestige
  button) and the level label `Lv 10` stay whole on one line: none is cut off or broken in two. A button may put its
  amount on a second line (`Buy ×1 ·` above `4.6B`), and the page does not scroll sideways.
