# PBI-20 · Test cases: Prestige logic

PBI: #80 · Design doc: §1 (pop-ups), §4.2, §4.3 · Written by: Bedirhan Kalkan, with Claude Code (#294) · Reviewed by:
_(#295)_

**Scope:** when a prestige is possible, what it gives and what it resets and keeps (PBI-20 acceptance criteria):
- a Level 6 chicken reached this round is enough, even if it is gone again;
- the button shows "+X points" and is disabled at 0;
- points = ⌊10 × √(XP / E_min)⌋ minus the points already taken, and the multiplier is in T;
- the reset and the keep list of §4.3;
- the confirmation window (§1) that asks before it all happens.

Not covered here:
- Achievements (kept by prestige, §4.3) and the active feed (ended by prestige) have no screen yet; both are checked
  by the unit tests (TC-20-08).
- The prestige line of the top bar, "first prestige after" and the time played are PBI-06.

**Test states:** cases marked *(test state)* open the game with `?state=<name>`; a test state is never saved.
- `level-5`: 8 Level 5 chickens and XP = E_min (60M), so 4,094 golden eggs and 10 points to take (from PBI-06)
- `level-5-no-xp`: 8 Level 5 chickens and 0 XP (from PBI-06)
- `level-9`: 3 Level 8 and 2 Level 9 chickens, XP = E_min, so a Level 6 chicken was reached but there is none now
- `big-numbers`: a Level 10 chicken and XP 1.23 × 10³⁶ (from PBI-10)
- `prestige-reset`: 3 Level 1 and 2 Level 6 chickens (T = 2,051), 3 Level 1 and 1 Level 2 auto-clickers, 5,000 eggs, one
  tier of Critical Hit chance, 4,092 golden eggs and XP = E_min (player level 12)
- `prestige-twice`: one Level 6 chicken, 10 points already taken (×1.75) and XP = 4 × E_min

**Numbers that depend on balance data:** E_min = 6 × 10⁷ and +0.075 per point (`BALANCE`, PBI-03 #142), so the first
prestige gives ⌊10 × √1⌋ = 10 points and ×1.75. The issue text still says 0.1 per point; that was the value before
PBI-03. If the values change, recompute the points and the multipliers.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-20-01 | Prestige needs a Level 6 chicken this round | Manual *(test state)* | AC 1 · §4.2 |
| TC-20-02 | A Level 6 chicken that is gone again still counts | Manual *(test state)* | AC 1 · §4.2 |
| TC-20-03 | No prestige at +0 points | Manual *(test state)* | AC 1 · §4.2 |
| TC-20-04 | The confirmation window | Manual *(test state)* | AC 1, AC 3 · §1, §4.3 |
| TC-20-05 | The points and the multiplier are in T | Manual *(test state)* | AC 2 · §4.2 |
| TC-20-06 | A second prestige gives only the new points | Manual *(test state)* | AC 2 · §4.2 |
| TC-20-07 | Prestige resets the round and keeps the rest | Manual *(test state)* | AC 3 · §4.3 |
| TC-20-08 | Unit, component and E2E tests of prestige | Automated | AC 1–3 |
| TC-20-09 | The prestige rules come from packages/shared | Review | AC 2 · CLAUDE.md |

## TC-20-01 · Prestige needs a Level 6 chicken this round

- **Covers:** AC 1 · GDD §4.2
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Look at the prestige button and the line under it.
  2. Press "Merge" in the Level 6 row, then look at the button and the line again.
- **Expected:**
  - Step 1: "Prestige · +0 points", disabled, and the hint "Reach a Level 6 chicken to prestige." although the XP is
    already 60M.
  - Step 2: "Prestige · +10 points", enabled, and the hint is gone.

## TC-20-02 · A Level 6 chicken that is gone again still counts

- **Covers:** AC 1 · GDD §4.2 (also when the Level 6 chicken is gone later)
- **Type:** Manual *(test state `level-9`)*
- **Steps:**
  1. Look at the rows: there is no Level 6 chicken. Look at the prestige button and the line under it.
- **Expected:** Lv 6 shows 0 chickens (the round has been past it), "Prestige · +10 points" is enabled and there is no
  hint.

## TC-20-03 · No prestige at +0 points

- **Covers:** AC 1 · GDD §4.2 (X = 0: the button is disabled)
- **Type:** Manual *(test state `level-5-no-xp`)*
- **Steps:**
  1. Press "Merge" in the Level 6 row. Look at the button and try to press it.
- **Expected:** "Prestige · +0 points", disabled, no window opens, nothing changes. (The same as TC-06-17.)

## TC-20-04 · The confirmation window

- **Covers:** AC 1, AC 3 · GDD §1 (pop-ups: the points and what is reset), §4.3
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Merge into Level 6 and press "Prestige · +10 points". Read the window.
  2. Press "Cancel". Press prestige again and press Escape.
  3. Press prestige again and "Confirm prestige".
- **Expected:**
  - Step 1:
    - A window titled "Prestige" opens over the screen. It explains that prestige is a permanent bonus on every tap
      and auto-click.
    - It says "You get +10 points. Your bonus goes from ×1 to ×1.75."
    - It lists what you lose (eggs, chickens, auto-clickers, the purchase counters, the active feed) and what you keep
      (golden eggs and upgrades, player level and XP, prestige points, achievements).
    - The focus is on "Cancel". The screen behind does not react to clicks or the keyboard.
    - Nothing has changed yet: the prestige line still shows "0 points · ×1", the coop is still 6/50.
  - Step 2: Cancel and Escape close the window. Nothing has changed, and the focus is back on the prestige button.
  - Step 3: the window closes and the prestige happens once: "10 points · ×1.75", "Coop 1/50", the prestige button
    "+0 points" and disabled.

## TC-20-05 · The points and the multiplier are in T

- **Covers:** AC 2 · GDD §4.2 (P = ⌊10 × √(XP / E_min)⌋; multiplier = 1 + 0.075 × points, included in T)
- **Type:** Manual *(test states `level-5` and `big-numbers`)*
- **Steps:**
  1. In `level-5`, merge into Level 6, prestige and confirm. Look at the prestige line and the coop button, then tap the
     coop once.
  2. In `big-numbers`, press prestige and read the window, then confirm.
- **Expected:**
  - Step 1: "10 points · ×1.75" (XP = E_min gives ⌊10 × √1⌋). The coop button reads "+1.7 eggs × Combo": one Level 1
    chicken × 1.75, shown rounded down. The tap earns 1.75 × 1.05 = 1.8375 with the combo, so the eggs show 1.8.
  - Step 2: the button reads "Prestige · +1.4Qa points" (⌊10 × √(1.23 × 10³⁶ / 6 × 10⁷)⌋ = 1,431,782,106,327,635). The
    window says "You get +1.4Qa points. Your bonus goes from ×1 to ×107.3T." After confirming: "1.4Qa points · ×107.3T"
    and the coop button "+107.3T eggs × Combo".

## TC-20-06 · A second prestige gives only the new points

- **Covers:** AC 2 · GDD §4.2 (new points = P_total − the points already taken)
- **Type:** Manual *(test state `prestige-twice`)*
- **Steps:**
  1. Look at the prestige line, the coop button and the prestige button.
  2. Press prestige, read the window and confirm.
- **Expected:**
  - Step 1: "10 points · ×1.75"; the coop button "+1.7K eggs × Combo" (1 Level 6 chicken, 1,024 × 1.75 = 1,792);
    "Prestige · +10 points". XP is 240M, 4 times E_min: ⌊10 × √4⌋ = 20 points in all, 10 of them already taken.
  - Step 2: the window says "You get +10 points. Your bonus goes from ×1.75 to ×2.5." After confirming: "20 points ·
    ×2.5", "Coop 1/50", the coop button "+2.5 eggs × Combo", "Prestige · +0 points" disabled.

## TC-20-07 · Prestige resets the round and keeps the rest

- **Covers:** AC 3 · GDD §4.3
- **Type:** Manual *(test state `prestige-reset`)*
- **Steps:**
  1. Note: the eggs, the coop and the clickers (rows and counts), the price on Buy ×1 of both tables, the Critical Hit
     chance row, the golden eggs, the player level and the XP.
  2. Press prestige and "Confirm prestige". Look at the same things again.
- **Expected:**
  - Step 1: 5K eggs; "Coop 5/50" (3 Level 1 and 2 Level 6); "Auto-clickers 4/25" (3 Level 1 and 1 Level 2); "Buy ×1 · 1.9M"
    (disabled) and "Buy clickers ×1 · 2.6K"; Critical Hit chance "Tier 1/10 · 6% → 7%"; "4K golden eggs"; player level 12;
    XP "60M / 177.1M"; "Prestige · +10 points".
  - Step 2:
    - Reset: 0 eggs; "Coop 1/50" (one Level 1 chicken and a locked "Lv 2 · ?"); "Auto-clickers 0/25"; the prices
      are back to "Buy ×1 · 5" and "Buy clickers ×1 · 45" (the purchase counters are reset).
    - Kept: Critical Hit chance still "Tier 1/10 · 6% → 7%"; "4K golden eggs"; player level 12 and XP "60M / 177.1M";
      "10 points · ×1.75".
    - The prestige button is "+0 points" and disabled until Level 6 is reached again.

## TC-20-08 · Unit, component and E2E tests of prestige

- **Covers:** AC 1–3
- **Type:** Automated:
  - `apps/web/src/engine/game.test.ts` › "prestige keeps XP, golden eggs and upgrades and resets the round (§4.3)",
    "refuses prestige below Level 6 or without points", "prestige stays possible when the Level 6 chicken is gone
    again (§4.2)", "a second prestige gives only the points above the ones already taken (§4.2)" and "previews the
    points and the bonus before and after for the confirmation window";
  - `apps/web/src/engine/prototype.test.ts` › "prepares the prestige test states of PBI-20";
  - `apps/web/src/prototype/Prototype.test.tsx` › "prestige confirmation (PBI-20, §1, §4.2, §4.3)";
  - `apps/web/e2e/smoke.spec.ts` › "TC-06-11 and -12 a prepared Level 5 state reaches the first prestige";
  - `packages/shared/tests` › the prestige point and multiplier tests of PBI-01.
- **Steps:**
  1. `npm run test` and `npm run test:e2e`.
- **Expected:** all pass. They check, among others:
  - the active feed ends with a prestige while its cooldown stays, and golden eggs, upgrades, XP, prestige points and
    the prestige count are kept (achievements have no screen yet and no data in the save);
  - the points are the new points only, 0 refused, and the multiplier counts all points taken;
  - the window shows the preview, closes with Cancel and Escape, and changes nothing until it is confirmed.

## TC-20-09 · The prestige rules come from packages/shared

- **Covers:** AC 2 · CLAUDE.md (every game formula in `packages/shared`)
- **Type:** Review
- **Steps:**
  1. Read `prestigePoints`, `prestigePreview` and `prestigeNow` in `apps/web/src/engine/game.ts` and
     `PrestigeDialog` in `apps/web/src/prototype/Prototype.tsx`.
- **Expected:**
  - The points and the multiplier come from `prestigeGain`, `prestige` and `prestigeMultiplier` in
    `packages/shared`; E_min and the bonus per point are `BALANCE` / shared constants.
  - `game.ts` only maps the save to the shared types, and `Prototype.tsx` only formats the preview and keeps the
    open or closed state of the window. No prestige arithmetic in `apps/web`.
  - The window's numbers and the button's number come from the same function.
