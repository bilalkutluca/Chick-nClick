# PBI-12 · Test cases: Combo bar

PBI: #71 · Design doc: §1 (Combo bar next to the coop), §3.2, §4.1 · Written by: Bedirhan Kalkan, with Claude Code
(#205) · Reviewed by: _(#206)_

**Scope:** the combo bar of the prototype (PBI-12 acceptance criteria):
- each manual tap fills the bar;
- the bar drains without taps;
- the multiplier is 1 + fill × (cap − 1);
- the Combo cap upgrade raises the cap;
- auto-clicks and offline earnings get no combo.

Not covered here:
- The final layout (a vertical bar next to the clicker ring, §1) comes with the game screen. The prototype shows a
  horizontal bar under the coop button.
- The Combo Feed, under which the bar does not drain for 60 s (§3.8), is PBI-21.
- Offline time is computed by the server (PBI-25). In the prototype only a frozen tab (more than 60 s between two
  ticks) takes the offline path, so the "no combo offline" check is automated (TC-12-07).

**Test states:** cases marked *(test state)* open the game with `?state=<name>`. A test state is never saved.
- `combo`: 5 Level 2 chickens, so T = 20 and a tap shows the combo in whole eggs. It starts at player level 11, with
  2,046 golden eggs: exactly the 10 tiers of Combo cap (2 + 4 + … + 1,024).
- `clickers-24`: 24 Level 1 auto-clickers and 0 XP (from the PBI-14 cases).

**Reading the results:**
- A tap can be a critical hit (×3, 5%) or a double click (×2, 2%) (PBI-11). The line under the bar then says
  "Critical Hit" or "Double Click". Such a tap is not a combo error: ignore it and go on.
- The bar drains evenly from the last tap, and the screen shows it again every 0.25 s (the game loop). So a value
  in the middle of the bar depends on the timing. The exact values below are for an empty bar and a full one.
- The coop button shows the base value: "Tap the coop · +T eggs × Combo". Every tap earns T × the combo.

**Numbers that depend on balance data:**
- Combo: +0.05 per tap and −0.2 per second (`BALANCE.combo`, set by the balance simulation in #142, §3.2).
- Cap: 2x at the start, +0.1x per tier of Combo cap, 10 tiers, base price 2 (`packages/shared/src/data/upgrades.ts`).
- From these: one tap fills 1/20 of the bar, 4 taps a second only hold the level, and a full bar is empty after 5 s.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-12-01 | A game starts with an empty bar at ×1, and the bar is not saved | Manual | AC 1, AC 2 · §3.2 |
| TC-12-02 | A tap on an empty bar fills it by 0.05 and earns T × 1.05 | Manual *(test state)* | AC 1, AC 2 · §3.2 |
| TC-12-03 | Fast taps fill the bar up to ×2, slow taps do not | Manual *(test state)* | AC 1, AC 2 · §3.2 |
| TC-12-04 | A full bar drains in 5 seconds without taps | Manual *(test state)* | AC 1 · §3.2 |
| TC-12-05 | Combo cap raises the cap by 0.1 per tier, up to ×3 | Manual *(test state)* | AC 2 · §3.2, §4.1 |
| TC-12-06 | Auto-clicks do not fill the bar | Manual *(test state)* | AC 3 · §3.2, §3.7 |
| TC-12-07 | Unit, component and E2E tests of the combo | Automated | AC 1–3 |
| TC-12-08 | The combo rules come from packages/shared | Review | AC 1, AC 2 · CLAUDE.md |

## TC-12-01 · A game starts with an empty bar at ×1, and the bar is not saved

- **Covers:** AC 1, AC 2 · GDD §1, §3.2
- **Type:** Manual
- **Preconditions:** The game opened without a test state, in a private window.
- **Steps:**
  1. Look under the coop button.
  2. Tap the coop 10 times as fast as you can, then reload the page at once.
- **Expected:**
  - Step 1: an empty bar and "Combo ×1".
  - Step 2: before the reload the bar is partly filled and shows more than ×1. After the reload the eggs are kept,
    because the game saves when the page closes (PBI-09). The bar is empty again at "Combo ×1".

## TC-12-02 · A tap on an empty bar fills it by 0.05 and earns T × 1.05

- **Covers:** AC 1, AC 2 · GDD §3.2
- **Type:** Manual *(test state `combo`)*
- **Steps:**
  1. Look at the coop button, the eggs and the bar.
  2. Tap the coop once. Read the line under the bar and the eggs.
  3. Wait one second, then tap once more.
- **Expected:**
  - Step 1: "Tap the coop · +20 eggs × Combo", eggs 0, an empty bar at "Combo ×1".
  - Step 2:
    - The line says "+21 Eggs": 20 × (1 + 0.05 × (2 − 1)). The eggs show 21.
    - The bar shows a sliver and "Combo ×1.05" (or slightly less), and is back at ×1 within a quarter of a second:
      it loses 0.2 a second.
  - Step 3: "+21 Eggs" again and 42 eggs. One second without taps emptied the bar.

## TC-12-03 · Fast taps fill the bar up to ×2, slow taps do not

- **Covers:** AC 1, AC 2 · GDD §3.2
- **Type:** Manual *(test state `combo`)*
- **Steps:**
  1. Tap about twice a second for 10 seconds; watch the bar.
  2. Tap as fast as you can (6 or more taps a second) until the bar is full, then go on for 5 more seconds.
- **Expected:**
  - Step 1: the bar stays almost empty, at most ×1.05 right after a tap. Two taps a second add 0.1 a second and
    the bar loses 0.2.
  - Step 2:
    - The bar grows; for example, 8 taps a second add 0.4 a second against a loss of 0.2.
    - The label rises in small steps to "Combo ×2" with a full bar and stays there while you tap. It never shows
      more than ×2.
    - Taps on the full bar show "+40 Eggs" (20 × 2). "+39.9" is fine when the bar was a hair under full.
    - No tap shows more than +40 unless it says Critical Hit or Double Click.

## TC-12-04 · A full bar drains in 5 seconds without taps

- **Covers:** AC 1 · GDD §3.2
- **Type:** Manual *(test state `combo`)*
- **Steps:**
  1. Fill the bar as in TC-12-03 step 2. Stop tapping and start a stopwatch at the same moment.
  2. Read the label after about 2.5 seconds, and note when it reaches ×1.
- **Expected:**
  - About "Combo ×1.5" and a half-full bar after 2.5 s.
  - "Combo ×1" and an empty bar after 5 s (± 0.5 s).
  - The bar goes down evenly, not in one jump. The eggs do not change while it drains (no auto-clickers in this
    state).

## TC-12-05 · Combo cap raises the cap by 0.1 per tier, up to ×3

- **Covers:** AC 2 · GDD §3.2 (+0.1x per tier, 10 tiers, at most 3x), §4.1
- **Type:** Manual *(test state `combo`)*
- **Steps:**
  1. Scroll to Upgrades, table "Manual clicks". Read the Combo cap row and buy one tier.
  2. Fill the bar as in TC-12-03 step 2.
  3. Buy the other 9 tiers of Combo cap.
  4. Fill the bar again.
  5. Wait until the bar is empty (×1), then tap once.
- **Expected:**
  - Step 1: "Combo cap · Tier 0/10 · ×2 → ×2.1 · Buy · 2", then "Tier 1/10 · ×2.1 → ×2.2".
  - Step 2: the full bar shows "Combo ×2.1", and taps on it "+42 Eggs".
  - Step 3:
    - The prices are 4, 8, … 1,024; they and the first 2 add up to 2,046.
    - The golden eggs show 0.
    - The row shows "Tier 10/10 · ×3" and a disabled "Max tier".
  - Step 4: "Combo ×3", and taps on the full bar show "+60 Eggs".
  - Step 5: "+22 Eggs": 20 × (1 + 0.05 × (3 − 1)).

## TC-12-06 · Auto-clicks do not fill the bar

- **Covers:** AC 3 · GDD §3.2, §3.7
- **Type:** Manual *(test state `clickers-24`)*
- **Steps:**
  1. Do not tap. Watch the bar and the XP for 20 seconds.
- **Expected:**
  - The XP rises by about 54 (at least 48): 24 clickers click twice in 20 s with T = 1, and critical hits and
    double clicks add about 12%.
  - The bar stays empty at "Combo ×1" the whole time.
  - That the clickers' eggs are never multiplied by the combo is checked by TC-12-07.

## TC-12-07 · Unit, component and E2E tests of the combo

- **Covers:** AC 1–3
- **Type:** Automated:
  - `apps/web/src/engine/game.test.ts` › "combo bar (PBI-12, §3.2)";
  - `apps/web/src/prototype/Prototype.test.tsx` › "fills the combo bar with each tap and drains it without taps";
  - `apps/web/e2e/smoke.spec.ts` › "PBI-12 the combo bar fills while tapping and drains when the taps stop".
- **Steps:**
  1. `npm run test` and `npm run test:e2e`.
- **Expected:** all pass. They check:
  - Filling:
    - Each accepted tap adds 0.05, 20 taps fill the bar and more taps keep it at 1.
    - A tap starts from the bar drained up to that tap: two taps 240 ms apart give 0.052.
    - A tap over the limit of 20 a second does not fill it.
  - Earnings:
    - A tap earns T × (1 + fill × (cap − 1)) with the bar it has just filled: 3 chickens earn 3.15, 3.3, 3.45.
    - A full bar gives ×2 at the start, ×2.1 with one tier of Combo cap and ×3 with ten.
  - Draining: the bar loses 0.2 a second from the last tap and never goes below empty.
  - Auto-clicks: with a full bar, one Level 1 clicker earns exactly T, and auto-clicks do not fill the bar.
  - Offline: 4 hours away with a full bar earn the same as with an empty bar, and the bar is empty afterwards.
  - Saving: the bar is not saved; a loaded game starts empty.

## TC-12-08 · The combo rules come from packages/shared

- **Covers:** AC 1, AC 2 · CLAUDE.md (every game formula in `packages/shared`)
- **Type:** Review
- **Steps:**
  1. Read `apps/web/src/engine/game.ts` (`clickCoop`, `comboFillAt`, `comboOf`) and
     `apps/web/src/prototype/Prototype.tsx`.
- **Expected:**
  - The web app uses these from `@chicken-farm/shared`:
    - `comboFillAfterClick`, `comboFillAfterDecay` and `comboMultiplier`;
    - `BALANCE.combo` (0.05 and 0.2, set by the simulation in #142);
    - the cap from `upgradeEffects().comboCap`.
  - It has no combo arithmetic of its own.
  - A tap fills the bar before the multiplier is taken. This is the same order as
    `packages/balance-sim/src/simulate-round.ts`.
  - The bar drains from the time of the last tap (`comboAt`), not in steps of the game loop. `tick` does not touch
    it.
