# ADR 0004 · The plausibility checks: what is compared, what is not, and what a flag does

Status: accepted · Date: 2026-11-21 · Decided in: #324 · PBI-30 (#90) · Design doc: §6.2 · [API contract](../api.md),
[ADR 0003](0003-client-cloud-sync.md)

## Context

The game is single player, so cheating only hurts the leaderboards (§6.2). The design doc asks the server to judge every
save by the same formulas the client uses, to **accept** a save that is over the limit, to flag the account, to hide it
from the leaderboards, to tell the player in neutral words and to log the flag. Several things in the doc cannot be read
one way only:

- "Egg growth between two saves" – eggs are spent and prestige resets them, so a drop or a rise says nothing. XP is every
  egg ever earned and only grows (§5.1).
- "The most a player can earn" – the player can buy, merge and prestige between two saves, and the saves are not
  evenly spaced (the page can close, the answer of a save can be slow, ADR 0003).
- Several flows send a save that has no honest predecessor: the first save of an account that was played locally
  (ADR 0003), and "Start over".

## Decision

### What is compared (`packages/shared/src/plausibility.ts`)

One pure function, `checkSave(previous, next, elapsedSeconds)`, used by the server and the tests; the numbers are in
`data/plausibility.ts`.

1. **Egg growth is checked on XP.** The XP gained since the previous save must be at most
   `margin × rate × (seconds + grace)`. The `rate` is the best the rules allow for the faster of the two states: 20
   manual clicks a second at the full combo (with the combo cap of the upgrades), each worth T with the expected
   critical hit and double click, plus the auto-clickers, all under the best feed (10×). T already holds the prestige
   multiplier, which is not applied again (§3.1). `margin` is 2, as the doc suggests. `seconds` is the **server's**
   time since the previous save; the device clock is never read.
2. **A grace of 10 seconds** is added to the time, because requests arrive late and close together: a slow first answer
   and a fast second one make 15 seconds of play look like 5. Without it a flaky network would flag honest players.
3. **The golden egg balance** may be at most the level rewards of the XP, plus the rewards of the achievements, minus
   the golden eggs the upgrades cost. **Prestige points taken** may be at most the points the XP gives (E_min). Both are
   checked on the save alone.
4. **Achievements** (PBI-42, §6.3): an achievement whose condition the save keeps (merges, taps of the coop, prestiges,
   the highest chicken level, the player level) must be met by the save, or it is an `achievements` finding and pays
   nothing towards the golden-egg ceiling. Those values only grow, so an honest save always meets them. An achievement
   of a one-off event (the combo bar full, a jackpot, saving the account …) is the client's word: its worst effect is
   the 440 golden eggs of the whole list.
5. **A number the formulas cannot take** (an XP beyond what they can compute) is a finding of its own, `unreadable`: a
   save that cannot be judged is not plausible, and the flag log shows it if the formula is at fault.

### What is not compared

- **A lower XP** is not a finding: "Start over" begins a new game, and the next save is compared with that one.
- **The first save with progress** of an account (the previous save has no XP) is not compared for growth: a game played
  before the account existed is sent once (ADR 0003), and there is nothing honest to compare it with. Its golden eggs
  and prestige points are still checked. The price: someone can make one account's first save as large as they like.
  They cannot make the second one, and a brand-new account at the top of the leaderboard (PBI-31) is easy for the team to
  look at by hand. This is accepted because the doc prefers a cheat that gets through
  to an honest player who is flagged.
- **A save after a prestige** is compared for growth with the fullest coop an honest player can build before
  prestiging: every place a Level 10 chicken and every slot a Level 5 auto-clicker, with the save's upgrades and prestige
  points (#325, #327). The prestige reset the coop, so after a long gap of local play (ADR 0003) the T of both saves can
  be far below the T the eggs were earned with; skipping the check instead would let a cheater raise `prestigeCount` to
  get around it.
- A save that is **rejected** (`STALE_VERSION`, `SESSION_REPLACED`) is never judged.

### What a flag does

- The save is **written all the same** (§6.2).
- `users.flagged_at` is set the first time (it does not move when a later save is flagged too), and **one row per broken
  rule** goes to `flag_logs` (`reason`, `claimed`, `allowed`, the seconds, the version), in the same transaction as the
  save. The log holds numbers only: no save, no personal data.
- Once the account is flagged, a save is logged again only when it says something new (#325, `shouldLogAgain`): an egg
  growth is a new event and always is; a golden-egg balance, prestige points or an unreadable number that stay wrong are
  logged again only when one of them was not in the account's last logged save. When a save is logged, all its
  findings are, so each logged save shows its whole state. A balance that stays too high is one row instead of one
  every 15 seconds.
- `flagged: true` is in the answers of `PUT /api/save` and `POST /api/session` **for as long as the account is flagged**,
  and the client shows the notice once each time the game is opened (a flag that the player saw only once would be
  missed; one that came with every save would be a nag).
- Flagged accounts are left out of both leaderboards (PBI-31 reads `flagged_at IS NULL`).
- If the check **itself fails** (a bug, not a number), the error is logged and the save is accepted without a flag.

### Account deletion

`flag_logs.user_id` is `ON DELETE SET NULL`: deleting an account (PBI-33) leaves its flag rows and takes the account away
from them, which is the "anonymise the flag log" of the design doc without a separate step.

### Reviewing flags

The team reads the log in the Neon console (or `psql`) and clears a false flag by hand. Nothing in the game or the API
clears a flag.

```sql
-- The latest flags, with the numbers
SELECT created_at, user_id, reason, details FROM flag_logs ORDER BY created_at DESC LIMIT 50;
-- An account that was flagged by mistake (a formula bug): clear it, and fix the formula
UPDATE users SET flagged_at = NULL WHERE id = '<user id>';
```

## Consequences

- `ACHIEVEMENT_REWARDS` is built from the list of achievements (`packages/shared/src/data/achievements.ts`, PBI-42), so
  a new achievement is counted by the server without a second change.
- The rate is generous, not tight: for a new game it is about 450 eggs a second. A player who is far below it and a cheat
  that is just below it look the same. The doc asks for exactly this ("only obvious cheats").
- The balance simulation (PBI-03) and the checks must stay in step: a new way to earn eggs has to be in
  `maxEggsPerSecond`, or honest players will be flagged by it.

## Alternatives that were rejected

- **Reject a save over the limit:** a mistake in a formula would delete an honest player's progress; the doc rules it
  out.
- **Compare eggs, not XP:** eggs fall when the player spends them or prestiges, so the rate cannot be checked on them.
- **Use the time between the device's own timestamps:** the device clock is the thing a cheat changes.
- **Flag only the save that broke a rule:** the player would see the notice once and never again, and the leaderboard
  would have to remember it separately.
