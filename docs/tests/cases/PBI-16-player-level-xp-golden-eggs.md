# PBI-16 · Test cases: Player level, XP and golden-egg rewards

PBI: #79 · Design doc: §2, §4.3, §5.1 · Written by: Keray535 (#272) · Reviewed by: Keray535 (#273)

**Scope:** the player level, the XP and its bar, and the golden eggs paid for each level (PBI-16 acceptance
criteria). Spending golden eggs (upgrades), achievement rewards and offline earnings computed by the server have
their own PBIs. There is no manual offline case until the server computes offline earnings (PBI-29); a frozen or
sleeping tab (a gap over 60 s) is covered by the automated TC-16-08.

**Test states:** cases marked *(test state)* open the game with `?state=<name>`; a test state is never saved.
- `xp-999`: a new round with 999 XP, one short of level 2
- `level-5`: 8 Level 5 chickens and XP = E_min = 60,000,000 (from the PBI-06 cases)
- `clickers-24`: 24 auto-clickers and 0 XP (from the PBI-14 cases)

**Numbers:** level L+1 needs 1,000 × 3^(L−1) XP in total, reaching level L pays 2^(L−1) golden eggs (§5.1): level 2
at 1,000 (+2), level 3 at 3,000 (+4), level 12 at 59,049,000 and level 13 at 177,147,000. The sum for levels 2…L is
2^L − 2. Amounts from 1,000 on are shown shortened (PBI-10). These are not balance values; they only change with
the design doc.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-16-01 | A new game shows level 1, an empty XP bar and 0 golden eggs | Manual | AC 1, 2 · §5.1 |
| TC-16-02 | Crossing 1,000 XP reaches level 2 and pays 2 golden eggs | Manual *(test state)* | AC 1, 2 · §5.1 |
| TC-16-03 | Clicks earn XP but never golden eggs | Manual | AC 3 · §2 |
| TC-16-04 | Spending eggs does not lower the XP | Manual | AC 1 · §2 |
| TC-16-05 | Auto-clicker eggs count as XP | Manual *(test state)* | AC 1 · §2 |
| TC-16-06 | A high level shows every reward paid | Manual *(test state)* | AC 1, 2 · §5.1 |
| TC-16-07 | Level, XP and golden eggs survive prestige | Manual *(test state)* | AC 3 · §4.3 |
| TC-16-08 | Offline time counts as XP and pays the rewards | Automated | AC 1, 2 · §5.2 |
| TC-16-09 | Level thresholds, rewards and the XP bar | Automated | AC 1, 2 · §5.1 |
| TC-16-10 | Golden eggs only come from level rewards | Review | AC 3 · §2 |

## TC-16-01 · A new game shows level 1, an empty XP bar and 0 golden eggs

- **Covers:** AC 1, 2 · GDD §5.1
- **Type:** Manual
- **Preconditions:** The game is opened in a private window, or after "Start over".
- **Steps:**
  1. Look at "Player level", "XP" and "Golden eggs".
- **Expected:** "Player level" 1; "XP" reads "0 / 1K" with an empty bar labelled "XP to level 2"; "Golden eggs" 0.

## TC-16-02 · Crossing 1,000 XP reaches level 2 and pays 2 golden eggs

- **Covers:** AC 1, 2 · GDD §5.1
- **Type:** Manual *(test state `xp-999`)*
- **Steps:**
  1. Look at the three values.
  2. Tap the coop once.
- **Expected:** Step 1: level 1, "XP" "999 / 1K" with an almost full bar, 0 golden eggs. Step 2: level 2, "XP" "1K / 3K"
  with an almost empty bar labelled "XP to level 3", 2 golden eggs. The XP is 1,000 to about 1,005 (a tap can be a
  critical hit or a double click); all of these show as "1K".

## TC-16-03 · Clicks earn XP but never golden eggs

- **Covers:** AC 3 · GDD §2 (golden eggs only from level and achievement rewards)
- **Type:** Manual
- **Preconditions:** A new game (TC-16-01).
- **Steps:**
  1. Tap the coop 30 times without buying anything.
- **Expected:** "XP" shows the same number as "Eggs" (every egg earned counts once); "Golden eggs" stays 0 and the
  level stays 1 (30 taps earn far less than 1,000 eggs).

## TC-16-04 · Spending eggs does not lower the XP

- **Covers:** AC 1 · GDD §2 (XP is every egg ever earned)
- **Type:** Manual
- **Preconditions:** A new game (TC-16-01).
- **Steps:**
  1. Tap the coop until there are at least 5 eggs and note "Eggs" and "XP".
  2. Press "Buy ×1 · 5".
- **Expected:** "Eggs" drops by 5, "XP" stays at the noted value.

## TC-16-05 · Auto-clicker eggs count as XP

- **Covers:** AC 1 · GDD §2
- **Type:** Manual *(test state `clickers-24`: 24 auto-clickers, 0 XP)*
- **Preconditions:** Keep the tab in the foreground.
- **Steps:**
  1. Note "XP" right after the page opens.
  2. Without touching anything, read "XP" again after 30 seconds.
- **Expected:** Step 1: 0, or 1 to 2 (the clickers start at once). Step 2: at least 60, about 80 expected (24
  clickers click 2.4 times a second, critical hits and double clicks add about 12%). "Golden eggs" stays 0. (The
  eggs grow by the same amount, but at 38.8K the shortened display hides such small steps; TC-16-03 compares the
  two.)

## TC-16-06 · A high level shows every reward paid

- **Covers:** AC 1, 2 · GDD §5.1
- **Type:** Manual *(test state `level-5`: 60,000,000 XP)*
- **Steps:**
  1. Look at the three values.
- **Expected:** "Player level" 12 (59,049,000 ≤ 60,000,000 < 177,147,000); "XP" "60M / 177.1M" with a bar labelled
  "XP to level 13"; "Golden eggs" "4K" (2^12 − 2 = 4,094).

## TC-16-07 · Level, XP and golden eggs survive prestige

- **Covers:** AC 3 · GDD §4.3 (prestige keeps XP and golden eggs)
- **Type:** Manual *(test state `level-5`)*
- **Steps:**
  1. Press "Merge" in the "Lv 6 · ?" chicken row, then "Prestige · +10 points" and "Confirm prestige".
  2. Tap the coop once.
- **Expected:** Step 1: eggs 0 and "Coop 1/50" (the round was reset), "Prestige" shows 10 points, but "Player level"
  is still 12, "XP" still "60M / 177.1M" and "Golden eggs" still "4K". Step 2: the eggs show 1.7 or more (one
  chicken × the ×1.75 prestige bonus; the XP grows by the same, too little to change "60M"); level 12 and "4K"
  golden eggs stay.

## TC-16-08 · Offline time counts as XP and pays the rewards

- **Covers:** AC 1, 2 · GDD §5.2 (offline earnings count as XP)
- **Type:** Automated (`apps/web/src/engine/game.test.ts`: "offline time counts as XP and pays every level crossed
  while away (§5.2)")
- **Expected:** After a 4-hour gap with 25 Level 5 clickers (the path a frozen or sleeping tab takes), XP equals the
  eggs earned, about 10.3M: level 10 and 1,022 golden eggs (2^10 − 2). The test passes in `ci`. The server's offline earnings (PBI-29) add XP through the
  same shared `gainXp`.

## TC-16-09 · Level thresholds, rewards and the XP bar

- **Covers:** AC 1, 2 · GDD §5.1
- **Type:** Automated (`packages/shared/tests/progression.test.ts`: "XP and player levels (§5.1)" and "xpProgress:
  level display and XP bar (§5.1)"; `packages/shared/tests/player.test.ts`)
- **Expected:** The table of §5.1 (level 2 at 1,000 with 2, level 10 at 6,561,000 with 512 …) and the bar fractions
  at the thresholds pass in `ci`.

## TC-16-10 · Golden eggs only come from level rewards

- **Covers:** AC 3 · GDD §2
- **Type:** Review
- **Steps:**
  1. Search `apps/web/src` and `packages/shared/src` for code that sets `goldenEggs`.
- **Expected:** Golden eggs are only added in `gainXp` (`packages/shared/src/player.ts`) from
  `levelRewardsBetweenXp`; clicks, auto-clicks, merges and prestige never add any. Prestige copies them unchanged.
