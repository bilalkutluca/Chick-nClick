# PBI-21 · Test cases: Feeds (Corn, Worm, Mystery Feed)

PBI: #81 · Design doc: §3.8 · Written by: Bedirhan Kalkan, with Claude Code (#299) · Reviewed by: _(#300)_

**Scope:** buying the three feeds, what they do and when (PBI-21 acceptance criteria):
- the prices, the odds shown before buying and the outcomes of Corn, Worm and Mystery Feed;
- one feed at a time for 60 seconds, then a 3-minute cooldown on real time; no feed offline;
- the result comes from a seed that is saved before it is shown, so reloading cannot change it.

Not covered here:
- The "Combo Feed" and "Clicker Feed" (§3.8, if time is left) are not part of PBI-21.
- The feed picker window and the glow of the feed button when the cooldown is over come with the game screen. The
  prototype shows a table with one Buy button per feed.
- Cloud saves and the server's check of feeds are PBI-22 to PBI-26.

**Forcing a result (manual cases):** the seed of a purchase is `floor(Math.random() × 2³²)`. To get a result on
purpose, open the browser console (F12) and type one of these lines **before** pressing Buy, then press Enter:

| Line | Corn | Worm | Mystery Feed |
| --- | --- | --- | --- |
| `Math.random = () => 0.6` | ×2 | ×4 | ×10 |
| `Math.random = () => 0.62` | ×2 | nothing | nothing |
| `Math.random = () => 0.54` | ×2 | nothing | a chicken dies; the second draw is 0.79 |
| `Math.random = () => 0.51` | ×2 | nothing | a chicken dies; the second draw is 0.17 |

These values are above 0.05, so no tap is a critical hit or a double click while they are set. Reload the page to get
the real random numbers back.

**Test states:** cases marked *(test state)* open the game with `?state=<name>`; a test state is never saved (so a
reload starts it again, with no feed and no cooldown).
- `chicken-shop`: a new round with 1,103 eggs (from PBI-13): T = 1, so Corn costs 100, Worm 400 and Mystery Feed 1,050
- `clickers-24`: 24 Level 1 auto-clickers and 38,805 eggs (from PBI-14)
- `level-5`: 8 Level 5 chickens and no eggs (from PBI-06)
- `feeds`: 3 Level 1 chickens and 1 Level 6 chicken (T = 1,027), 5M eggs and XP = E_min, so a prestige is possible

**Numbers that depend on balance data:** R = T × (auto-click rate + 5), Corn 20 × R, Worm 80 × R, Mystery Feed 210 × R
(`FEED_PRICE_SECONDS`); the chances are Corn 100%, Worm 70/30, Mystery Feed 50/35/15 (`FEEDS` in
`packages/shared/src/data/feeds.ts`, a starting point of the simulation); 60 s of effect and a 3-minute cooldown. A tap
earns T × combo × feed: on an empty combo bar the combo is ×1.05, so with T = 1 a tap shows "+2.1 Eggs" under Corn, "+4.2
Eggs" under a Worm that worked and "+10.5 Eggs" under a Mystery Feed that worked.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-21-01 | The odds and the prices are shown before buying | Manual | AC 1 · §3.8 |
| TC-21-02 | The price follows the reference income R | Manual *(test state)* | AC 1 · §3.8 |
| TC-21-03 | Corn: ×2 for 60 s, then a cooldown of 3 minutes | Manual *(test state)* | AC 1, AC 2 · §3.8 |
| TC-21-04 | Worm: ×4 or nothing | Manual *(test state)* | AC 1 · §3.8 |
| TC-21-05 | Mystery Feed: ×10 or nothing | Manual *(test state)* | AC 1 · §3.8 |
| TC-21-06 | A death removes one chicken, once | Manual *(test state)* | AC 1 · §3.8 |
| TC-21-07 | The last chicken never dies | Manual *(test state)* | AC 1 · §3.8 |
| TC-21-08 | Reloading does not change the result | Manual | AC 3 · §3.8 |
| TC-21-09 | The cooldown runs while the page is closed | Manual | AC 2 · §3.8 |
| TC-21-10 | The feed also boosts the auto-clickers | Manual *(test state)* | AC 2 · §3.8 |
| TC-21-11 | Prestige ends the feed, the cooldown stays | Manual *(test state)* | AC 2 · §4.3 |
| TC-21-12 | Unit and component tests of the feeds | Automated | AC 1–3 |
| TC-21-13 | The feed rules come from packages/shared | Review | AC 1, AC 3 · CLAUDE.md |

## TC-21-01 · The odds and the prices are shown before buying

- **Covers:** AC 1 · GDD §3.8 ("the odds are shown to the player before buying")
- **Type:** Manual
- **Preconditions:** A new game, no test state.
- **Steps:**
  1. Scroll to "Feeds" and read the table and the line under it.
- **Expected:**
  - Three rows with the in-game names:
    - "Corn": "100% ×2 for 60 s", price 100;
    - "Worm": "70% ×4 for 60 s · 30% nothing", price 400;
    - "Mystery Feed": "50% ×10 for 60 s · 35% nothing · 15% a random chicken dies (never the last)", price "1K" (1,050).
  - The three Buy buttons are disabled (0 eggs) and the line says "No feed working.".

## TC-21-02 · The price follows the reference income R

- **Covers:** AC 1 · GDD §3.8 (R = T × (auto-click rate + 5): 20, 80 and 210 seconds of it)
- **Type:** Manual *(test states `clickers-24` and `level-5`)*
- **Steps:**
  1. Open `?state=clickers-24` and read the three prices and the buttons.
  2. Open `?state=level-5` and read them again.
- **Expected:**
  - Step 1: 24 Level 1 clickers click 2.4 times a second, so R = 1 × (2.4 + 5) = 7.4: Corn 148, Worm 592, Mystery Feed
    "1.5K" (1,554). The buttons are enabled (38.8K eggs).
  - Step 2: 8 Level 5 chickens give T = 2,048 and no clickers, so R = 10,240: Corn "204.8K", Worm "819.2K", Mystery Feed
    "2.1M" (2,150,400). The buttons are disabled (0 eggs).

## TC-21-03 · Corn: ×2 for 60 s, then a cooldown of 3 minutes

- **Covers:** AC 1, AC 2 · GDD §3.8 (one feed at a time; 60 s; a cooldown of 3 minutes)
- **Type:** Manual *(test state `chicken-shop`)*
- **Steps:**
  1. Press "Buy · 100" in the Corn row and start a stopwatch. Read the eggs and the line under the table.
  2. Tap the coop once, then wait one second and tap once more.
  3. Look at the three Buy buttons at about 30 s, at 65 s and at 3:59 on the stopwatch.
  4. Look at the line and the buttons at 4:01.
- **Expected:**
  - Step 1: 1,003 eggs (shown "1K"); the line "Corn · ×2 · 1:00 left" counts down.
  - Step 2: each tap shows "+2.1 Eggs": T = 1 × combo 1.05 × 2.
  - Step 3: all three buttons are disabled the whole time: while the feed works (one feed at a time) and during the
    cooldown. At 65 s the line reads "Next feed in 2:5x" (the 3 minutes started when the minute ended) and counts down.
  - Step 4: "No feed working.", and the Worm button is enabled (1,003 eggs ≥ 400).

## TC-21-04 · Worm: ×4 or nothing

- **Covers:** AC 1 · GDD §3.8 (Worm: ×4 70%, nothing 30%)
- **Type:** Manual *(test state `chicken-shop`, forced result)*
- **Steps:**
  1. Open the console and type `Math.random = () => 0.6`. Press "Buy · 400" in the Worm row and tap the coop once.
  2. Reload the page, type `Math.random = () => 0.62`, press "Buy · 400" again and tap the coop once.
- **Expected:**
  - Step 1: the line reads "Worm · ×4 · 1:00 left"; 703 eggs (1,103 − 400) before the tap; the tap shows "+4.2 Eggs".
  - Step 2: "Worm · nothing happened · 1:00 left"; 703 eggs; the tap shows "+1 Eggs" (1.05, without a boost). The eggs are spent
    anyway, and the buttons are disabled for the minute and the 3 minutes after it, as in TC-21-03.

## TC-21-05 · Mystery Feed: ×10 or nothing

- **Covers:** AC 1 · GDD §3.8 (Mystery Feed: ×10 50%, nothing 35%, a chicken dies 15%)
- **Type:** Manual *(test state `chicken-shop`, forced result)*
- **Steps:**
  1. Type `Math.random = () => 0.6`, press "Buy · 1K" in the Mystery Feed row and tap the coop once.
  2. Reload, type `Math.random = () => 0.62`, press "Buy · 1K" again and tap the coop once.
- **Expected:**
  - Step 1: "Mystery Feed · ×10 · 1:00 left"; 53 eggs (1,103 − 1,050) before the tap; the tap shows "+10.5 Eggs".
  - Step 2: "Mystery Feed · nothing happened · 1:00 left"; 53 eggs; the tap shows "+1 Eggs".

## TC-21-06 · A death removes one chicken, once

- **Covers:** AC 1 · GDD §3.8 (a random chicken dies), §3.6 (a dead chicken does not lower n), §4.2
- **Type:** Manual *(test state `feeds`, forced result)*
- **Steps:**
  1. Note: "Coop 4/50", the eggs (5M), the coop button, the price on Buy ×1 and the prestige button.
  2. Type `Math.random = () => 0.54`, press "Buy · 1M" in the Mystery Feed row and read the line, the coop, the eggs, the
     coop button, the price on Buy ×1 and the prestige button.
  3. Wait 5 seconds and look at the coop again.
- **Expected:**
  - Step 1: "Coop 4/50" (3 Level 1 and 1 Level 6); "Tap the coop · +1K eggs × Combo" (1,027); "Buy ×1 · 472.2K"; "Prestige ·
    +10 points".
  - Step 2:
    - The line reads "Mystery Feed · a Level 6 chicken died · 1:00 left": the second draw 0.79 picks the Level 6 chicken
      of the four.
    - "Coop 3/50", 3.9M eggs (5,000,000 − 1,078,350), the coop button "+3 eggs × Combo".
    - The price on Buy ×1 is still "472.2K": a dead chicken does not lower the purchase counter.
    - "Prestige · +10 points" is still enabled: a Level 6 chicken was reached this round, even though it is gone.
  - Step 3: still "Coop 3/50": the chicken died once and nobody else dies.
  - With `Math.random = () => 0.51` on a fresh page instead, "a Level 1 chicken died", "Coop 3/50" and the coop button "+1K
    eggs × Combo" (1,026).

## TC-21-07 · The last chicken never dies

- **Covers:** AC 1 · GDD §3.8 ("the last chicken in the coop does not die")
- **Type:** Manual *(test state `chicken-shop`, forced result)*
- **Steps:**
  1. Type `Math.random = () => 0.54`, press "Buy · 1K" in the Mystery Feed row. Read the line, the coop and the eggs.
  2. Wait 65 seconds and read the line.
- **Expected:**
  - Step 1: "Mystery Feed · your last chicken is spared · 1:00 left"; "Coop 1/50"; 53 eggs. The feed is paid anyway.
  - Step 2: "Next feed in 2:5x": the cooldown runs although nothing happened.

## TC-21-08 · Reloading does not change the result

- **Covers:** AC 3 · GDD §3.8 ("the result comes from a seed saved before it is shown")
- **Type:** Manual
- **Preconditions:** A new game, no test state; tap until the Worm button ("Buy · 400") is enabled (400 eggs).
- **Steps:**
  1. Type `Math.random = () => 0.62`, press "Buy · 400" and, **at once** (within a second, long before the 15-second
     autosave), reload the page (F5).
  2. Read the line, the eggs and the buttons. Reload again after about 30 seconds and read them again.
  3. Repeat on a fresh game with `Math.random = () => 0.6`.
- **Expected:**
  - Step 2: the same line as before the reload, "Worm · nothing happened", with the time left going down (about 0:5x
    after the first reload); the eggs have not come back (at least 400 fewer than before the purchase, not more); all
    three buttons are disabled; no second feed can be bought by reloading.
  - Step 3: "Worm · ×4" before and after the reloads; the boost goes on until 1:00 is over.

## TC-21-09 · The cooldown runs while the page is closed

- **Covers:** AC 2 · GDD §3.8 ("the cooldown runs on real time; it runs offline too")
- **Type:** Manual
- **Preconditions:** A new game, no test state; tap until the Corn button ("Buy · 100") is enabled.
- **Steps:**
  1. Press "Buy · 100" in the Corn row. Close the tab.
  2. After 4 minutes and 5 seconds, open the game again.
- **Expected:** The line reads "No feed working." (the minute is over and so is the 3-minute cooldown, which ran while the
  page was closed) and the Corn button is enabled again if the eggs are enough. The boost did not count for the time the
  page was closed: the eggs are the same as at closing.

## TC-21-10 · The feed also boosts the auto-clickers

- **Covers:** AC 2 · GDD §3.8 ("the feed multiplier applies to manual and auto-clicks"), §3.2 (no combo for auto-clicks)
- **Type:** Manual *(test state `clickers-24`)*
- **Steps:**
  1. Do not tap. Note the XP, wait 20 seconds and note it again: the rise is the first number.
  2. Press "Buy · 148" in the Corn row. Note the XP, wait 20 seconds and note it again: the rise is the second number.
- **Expected:** The first rise is about 54 (at least 48): 24 clickers click twice each in 20 s with T = 1. The second is
  about twice as much, about 108 (at least 96), because every auto-click earns ×2. The XP rise from buying the feed is 0: a
  feed spends eggs and earns none.

## TC-21-11 · Prestige ends the feed, the cooldown stays

- **Covers:** AC 2 · GDD §4.3 (the active feed ends; the cooldown stays)
- **Type:** Manual *(test state `feeds`, forced result)*
- **Steps:**
  1. Type `Math.random = () => 0.6`, press "Buy · 102.7K" in the Corn row. Read the line.
  2. Press "Prestige · +10 points" and "Confirm prestige". Read the line, the coop button and the three Buy buttons.
- **Expected:**
  - Step 1: "Corn · ×2 · 1:00 left".
  - Step 2: "Coop 1/50", the coop button "+1.7 eggs × Combo" (no feed; T = 1 × 1.75) and a line "Next feed in 3:5x" (the cooldown
    of the feed bought a few seconds ago goes on). All three Buy buttons are disabled: 0 eggs, and the cooldown.

## TC-21-12 · Unit and component tests of the feeds

- **Covers:** AC 1–3
- **Type:** Automated:
  - `packages/shared/tests/feeds.test.ts`;
  - `apps/web/src/engine/game.test.ts` › "feeds (PBI-21, §3.8)";
  - `apps/web/src/engine/prototype.test.ts` › "feeds has the eggs for every feed and a Level 6 chicken that can die";
  - `apps/web/src/prototype/Prototype.test.tsx` › "feeds (PBI-21, §3.8)".
- **Steps:**
  1. `npm run test`.
- **Expected:** all pass. They check, among others:
  - the data against the design doc, and the shares of Worm (70/30) and Mystery Feed (50/35/15) over 20,000 seeds;
  - the result depends on the feed and the seed alone, also after a save and load;
  - a death is uniform over the individual chickens, happens once, keeps the purchase counter and the highest level
    reached, and never kills the last chicken (which is still paid for);
  - the prices (R with clickers and with prestige), the boost for manual and auto-clicks, none after the feed or without
    a clock, none offline, and no auto-merge after a feed;
  - one feed at a time, the cooldown at its boundaries, also after a long gap;
  - the save is written before the result is shown: the save is read from storage right after buying, and the game opened
    again shows the same feed and the same dead chicken.

## TC-21-13 · The feed rules come from packages/shared

- **Covers:** AC 1, AC 3 · CLAUDE.md (every game formula in `packages/shared`; no `Math.random()` or `Date.now()` in game logic)
- **Type:** Review
- **Steps:**
  1. Read `packages/shared/src/feeds.ts` and `data/feeds.ts`, `buyFeed`, `feedFactor` and `feedPriceList` in
     `apps/web/src/engine/game.ts`, and where the seed and the clock are made in `Prototype.tsx`.
- **Expected:**
  - The outcomes, the seeded generator, the death, the timeline and the prices are in `packages/shared`; the chances
    and durations are data.
  - `game.ts` takes the seed and the wall clock as arguments and calls the shared functions. `Math.random()` and
    `Date.now()` are only used as the defaults of `random` and `wall` in the component, not in game logic.
  - The save schema is unchanged: the result is recomputed from the saved id and seed.
