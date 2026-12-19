# PBI-30 · Test cases: Plausibility checks, flagging and log

PBI: #90 · Design doc: §6.2 · [ADR 0004](../../decisions/0004-plausibility-checks.md) · API: [docs/api.md](../../api.md)
·
Written by: Bedirhan Kalkan, with Claude Code (#328) · Reviewed by: Keray535 (#329)

**Scope:** what `PUT /api/save` does with a save that looks wrong (PBI-30 acceptance criteria):
- the XP gained between two saves is compared with the most the rules allow, with a margin (AC 1);
- the golden egg balance and the prestige points are checked on the save alone (AC 2);
- a save above the limit is **accepted**; the account is flagged, the flag is logged, and the player is told in neutral
  words (AC 3).

Not covered here: the leaderboards that leave out a flagged account (PBI-31, its cases check it); deleting a flagged
account
and the log rows that stay without it (PBI-33, TC-33-xx); the formulas themselves, which have unit tests (TC-30-14).

**How to test:** on the staging site (https://chicknclick.onrender.com) in Chrome with the developer tools open. The
game
saves by itself every 15 seconds and would answer for these requests, so **do not use the page of the game**: open
`https://chicknclick.onrender.com/?ui=sprites` (a page of the site that makes no request), open the **Console** and
paste
this helper. Reload the page before pasting it again.

```js
const api = async (method, path, body) => {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  return { status: res.status, body: json };
};
// A new guest with its game: g.put({ ... }) sends the save with these fields changed and keeps the version
const newGame = async () => {
  await api('POST', '/api/auth/guest');
  const s = (await api('POST', '/api/session')).body;
  const g = { sessionId: s.sessionId, version: s.version, save: s.save };
  g.put = async (change, base = g.version) => {
    const save = { ...g.save, ...change };
    const r = await api('PUT', '/api/save', { sessionId: g.sessionId, baseVersion: base, save });
    if (r.status === 200) {
      g.version = r.body.version;
      g.save = save;
    }
    return r;
  };
  return g;
};
```

- A case that needs a new account starts with `const g = await newGame();`, in **a new private window** (a new device),
  because the flag belongs to the account. The server allows **10 new guests an hour per address**, shared with the
  cases
  of other PBIs, and 120 requests a minute: stop at `429` and record **Blocked**. To stay at 9 guests, some cases go on
  with the guest of another (their preconditions say which); run them in the order of the table, **TC-30-11 last**.
- A new game has 1 Level 1 chicken, no clickers and no upgrades: the most it can earn is **448.8 eggs a second** (20
  clicks × T 1 × combo 2 × critical and double click 1.122 × feed 10), so a save may gain at most
  `2 × 448.8 × (seconds since the last save + 10)` XP: **8,976** for two saves in the same moment, **22,440** for two
  saves 15 seconds apart.
- Over a **prestige** the coop of both saves can be far below the one the eggs came from, so the growth is compared
  with the fullest coop an honest player can build (50 Level 10 chickens, 25 Level 5 auto-clickers): about **1.0 × 10^11
  eggs a second**, so about **2.0 × 10^12** XP for two saves in the same moment (TC-30-15).
- The first save of an account with any XP is **not compared** (TC-30-04), so every case that needs "a save to compare
  with"
  begins with `await g.put({ xp: 100 })`.
- `flagged` is in every answer of `PUT /api/save` and of `POST /api/session`.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-30-01 | An honest save is not flagged | Manual | AC 1 · §6.2-3 |
| TC-30-02 | A save far above the limit is accepted, kept, and flags the account | Manual | AC 1, AC 3 · §6.2 |
| TC-30-03 | Two saves in the same moment get the grace, not an hour | Manual | AC 1 · ADR 0004 |
| TC-30-04 | The first save with progress is not compared, the next one is | Manual | AC 1 · ADR 0003, ADR 0004 |
| TC-30-05 | A lower XP is not flagged ("Start over") | Manual | AC 1 · ADR 0004 |
| TC-30-06 | Golden eggs above what the levels paid are flagged | Manual | AC 2 · §6.2-4 |
| TC-30-07 | Golden eggs the levels paid, and upgrades bought with them, are not flagged | Manual | AC 2 · §6.2-4 |
| TC-30-08 | Prestige points above what the XP gives are flagged | Manual | AC 2 · §6.2-4 |
| TC-30-09 | The flag stays: later saves and every opening say `flagged` | Manual | AC 3 · §6.2 |
| TC-30-10 | The flag is logged: once for a lasting wrong state, again for a new one | Manual *(Neon)* | AC 3 · §6.2 |
| TC-30-11 | The player gets a neutral notice with a way to write | Manual | AC 3 · §6.2 |
| TC-30-12 | A save that is turned away is not judged | Manual | AC 1 · docs/api.md |
| TC-30-13 | A flagged account is left out of both leaderboards | Manual *(after PBI-31)* | AC 3 · §6.2, §6.3 |
| TC-30-14 | The formulas, the store, the flag and the log | Automated | AC 1–3 |
| TC-30-15 | Over a prestige the growth is compared with the fullest coop | Manual | AC 1 · ADR 0004 |

## TC-30-01 · An honest save is not flagged

- **Covers:** AC 1 · GDD §6.2-3
- **Type:** Manual
- **Steps:**
  1. `const g = await newGame();`
  2. `await g.put({ xp: 100, eggs: 50 })`
  3. Wait 2 seconds, then `await g.put({ xp: 130, eggs: 80 })`
- **Expected:** Both answers have `status` 200 and `body.flagged` **false**; `body.version` rises by one each time.

## TC-30-02 · A save far above the limit is accepted, kept, and flags the account

- **Covers:** AC 1, AC 3 · GDD §6.2 ("the save is not rejected, it is accepted")
- **Type:** Manual
- **Steps:**
  1. `const g = await newGame(); await g.put({ xp: 100, eggs: 50 });`
  2. `await g.put({ xp: 5000000, eggs: 5000000 })`
  3. `(await api('POST', '/api/session')).body`
- **Expected:** Step 2: `status` **200** (not 409, not 400) and `body.flagged` **true**: 4,999,900 XP is far above the
  allowance of `897.6 × (10 + the seconds between the two saves)`, about 9,000 to 11,000. Step 3: `save.xp` is
  **5000000**, so the save was kept, and `flagged` is **true**. Keep this window: TC-30-09 and TC-30-11 go on with this
  guest.

## TC-30-03 · Two saves in the same moment get the grace, not an hour

- **Covers:** AC 1 · ADR 0004 (the time is the server's, plus a grace of 10 seconds)
- **Type:** Manual
- **Steps:**
  1. `const g = await newGame(); await g.put({ xp: 100 });`
  2. In **one line**, one after the other:
     `const a = await g.put({ xp: 8100 }); const b = await g.put({ xp: 20100 }); [a.body.flagged, b.body.flagged]`
- **Expected:** `[false, true]`: 8,000 XP in a moment is within the allowance of 8,976, 12,000 more is not. (Pasted as
  separate lines with more than about 3 seconds in between, b would get enough time to pass.)

## TC-30-04 · The first save with progress is not compared, the next one is

- **Covers:** AC 1 · ADR 0003, ADR 0004 (a game played before the account existed is sent once)
- **Type:** Manual
- **Steps:**
  1. `const g = await newGame();`
  2. `const a = await g.put({ xp: 5000000, eggs: 1000000 })`
  3. `const b = await g.put({ xp: 55000000 })`
- **Expected:** `a.body.flagged` **false** (the first save with XP is not compared); `b.body.flagged` **true**
  (50,000,000 XP
  more than the save before it).

## TC-30-05 · A lower XP is not flagged ("Start over")

- **Covers:** AC 1 · ADR 0004
- **Type:** Manual
- **Preconditions:** The window of TC-30-01 (an honest guest with 130 XP), after TC-30-12 has run in it.
- **Steps:**
  1. `await g.put({ xp: 100 });`
  2. `const r = await g.put({ xp: 0, eggs: 0 })`
- **Expected:** `r.status` 200 and `r.body.flagged` **false**: a new game starts over.

## TC-30-06 · Golden eggs above what the levels paid are flagged

- **Covers:** AC 2 · GDD §6.2-4
- **Type:** Manual
- **Steps:**
  1. `const g = await newGame(); await g.put({ xp: 100 });`
  2. `const r = await g.put({ goldenEggs: 5 })`
- **Expected:** `r.status` 200, `r.body.flagged` **true**: at 100 XP (level 1) no golden egg has been paid.

## TC-30-07 · Golden eggs the levels paid, and upgrades bought with them, are not flagged

- **Covers:** AC 2 · GDD §6.2-4 (level rewards − upgrades bought)
- **Type:** Manual
- **Steps:**
  1. `const g = await newGame(); await g.put({ xp: 100 });`
  2. `const a = await g.put({ xp: 1000, goldenEggs: 2 })` (level 2 pays 2)
  3. `const b = await g.put({ xp: 4000, goldenEggs: 0, upgrades: { comboCap: 2 } })` (level 3 pays 4 more, the combo cap
     tiers
     cost 2 and 4)
  4. `const c = await g.put({ goldenEggs: 1 })`
- **Expected:** `a.body.flagged` **false**, `b.body.flagged` **false**, `c.body.flagged` **true** (a golden egg that
  nothing paid).

## TC-30-08 · Prestige points above what the XP gives are flagged

- **Covers:** AC 2 · GDD §6.2-4
- **Type:** Manual
- **Steps:**
  1. `const g = await newGame(); await g.put({ xp: 100 });`
  2. `const r = await g.put({ prestigePointsTaken: 11 })`
- **Expected:** `r.status` 200, `r.body.flagged` **true**: 100 XP gives 0 points (the first 10 need 60,000,000).

## TC-30-09 · The flag stays: later saves and every opening say `flagged`

- **Covers:** AC 3 · ADR 0004
- **Type:** Manual
- **Steps:**
  1. In the window of TC-30-02 (that guest is flagged).
  2.
     `const s = (await api('POST', '/api/session')).body;`
     `g.sessionId = s.sessionId; g.version = s.version; g.save = s.save;`
  3. `const r = await g.put({ xp: 5000050 })` (an honest save)
- **Expected:** `s.flagged` **true**; `r.body.flagged` **true**. A flag does not go away by itself.

## TC-30-10 · The flag is logged: once for a wrong state that stays, again when something is new

- **Covers:** AC 3 · GDD §6.2 ("every flag is written to a log") · ADR 0004 (what a flag writes)
- **Type:** Manual *(needs the Neon console; without it **Blocked**, not failed)*
- **Steps:**
  1. In a new private window: `const g = await newGame(); await g.put({ xp: 100 });`, then note the user id and take the
     new session: `const s0 = (await api('POST', '/api/session')).body; const id = s0.user.id;`
     `g.sessionId = s0.sessionId; g.version = s0.version;`
  2. `const v2 = (await g.put({ goldenEggs: 1e9 })).body.version;` (golden eggs only)
  3. `await g.put({ goldenEggs: 1e9 + 1 });` (the same rule broken again)
  4. `await g.put({ xp: 120, goldenEggs: 0 });` (an honest save)
  5. `const v5 = (await g.put({ xp: 90000000, goldenEggs: 1e9 })).body.version;` (eggs grew and the balance is wrong)
  6. `const v6 = (await g.put({ prestigePointsTaken: 1000000 })).body.version;` (prestige points now too)
  7. In the Neon console, SQL editor, with the `id` of step 1:
     `SELECT save_version, reason, details FROM flag_logs WHERE user_id = '<id>' ORDER BY save_version, reason;` and
     `SELECT flagged_at FROM users WHERE id = '<id>';`
- **Expected:** Five rows:
  - version `v2`: `golden-eggs`, `details` `{"claimed": 1000000000, "allowed": 0, …}`;
  - version `v5`: `egg-growth` (`claimed` 89,999,880) and `golden-eggs`: a new egg growth is always logged, with the
    whole
    state of the save;
  - version `v6`: `golden-eggs` and `prestige-points` (`allowed` 12): a rule not in the last logged save.

  Steps 3 and 4 wrote nothing: a wrong state that stays is logged once. `flagged_at` is the time of step 2 and did not
  move with the later flags. The rows hold numbers only: no email, no save.

## TC-30-11 · The player gets a neutral notice with a way to write

- **Covers:** AC 3 · GDD §6.2 (words that blame nobody, a contact)
- **Type:** Manual
- **Preconditions:** The window of TC-30-02 (a flagged guest), the Console of the `?ui=sprites` page closed. **Run
  this case last**: the page of the game opens its own session (the Console's `g` then gets `409 SESSION_REPLACED`) and
  saves every 15 seconds.
- **Steps:**
  1. In the same window open `https://chicknclick.onrender.com/` and look at the first seconds.
  2. Click "Write to us". Close the window with OK.
- **Expected:** Step 1: a window **"About your account"** says "We noticed unusual progress on your account, so it is
  not
  shown on the leaderboards for now. If you think this is a mistake, write to us and we will look at it." and does not
  contain "cheat". Step 2: the link opens the issue tracker of the project; OK closes the window, and it does not come
  back
  until the game is opened again.

## TC-30-12 · A save that is turned away is not judged

- **Covers:** AC 1 · docs/api.md ("PUT /api/save runs its checks in this order")
- **Type:** Manual
- **Preconditions:** The window of TC-30-01 (an honest guest with 130 XP).
- **Steps:**
  1. `const stale = await api('PUT', '/api/save',`
     `{ sessionId: g.sessionId, baseVersion: g.version - 1, save: { ...g.save, xp: 9000000 } })`
  2. `const r = await g.put({ xp: 150 })`
- **Expected:** `stale.status` **409** with `error.code` `STALE_VERSION`; `r.body.flagged` **false**: the rejected save
  flagged nobody.

## TC-30-13 · A flagged account is left out of both leaderboards

- **Covers:** AC 3 · GDD §6.2, §6.3
- **Type:** Manual *(after PBI-31: the leaderboard cases check it; **Blocked** until the leaderboard exists)*
- **Expected:** A flagged account does not appear in `GET /api/leaderboard`, and its own `me` is `null`.

## TC-30-14 · The formulas, the store, the flag and the log

- **Covers:** AC 1–3
- **Type:** Automated
- **Expected:** These pass in `ci`:
  - `packages/shared/tests/plausibility.test.ts`: the most eggs a second (manual clicks, combo, critical and double
    clicks, auto-clickers, the interval upgrade, prestige multiplier, 10× feed), the margin and the grace, the golden
    egg
    ceiling with the achievement rewards, prestige points, the first save (golden eggs and prestige points still
    checked), a lower XP, an XP the formulas cannot take, the fullest coop over a prestige (`withFullCoop`) and the log
    rule (`shouldLogAgain`);
  - `apps/api/src/test/plausibility-contract.ts`, run against memory (`plausibility.test.ts`) and against PostgreSQL
    (`plausibility.int.test.ts`): the save is kept, the account is flagged once, one log row per rule with the numbers,
    a wrong state that stays is logged once and again with something new, a long gap with a prestige is not flagged, the
    flag stays, a stale save is not judged, a deleted account leaves its rows without it;
  - `apps/api/src/plausibility-failure.test.ts`: a failure inside the check keeps the save and flags nobody;
  - `apps/api/src/prisma-store.test.ts`: the flagging inside the transaction of the save.

## TC-30-15 · Over a prestige the growth is compared with the fullest coop

- **Covers:** AC 1 · ADR 0004 ("A save after a prestige")
- **Type:** Manual
- **Steps:**
  1. In a new private window: `const g = await newGame(); await g.put({ xp: 100 });`
  2. `const a = await g.put({ xp: 100000000000, prestigeCount: 1 })` (10^11 XP and one prestige)
  3. `const b = await g.put({ xp: 10000000000000, prestigeCount: 2 })` (10^13 XP and another prestige)
  4. In another new private window: `const h = await newGame(); await h.put({ xp: 100 });`, then
     `const c = await h.put({ xp: 1000000100 })` (10^9 more XP without a prestige)
- **Expected:** `a.body.flagged` **false**: an honest round played out of sight can gain that much before its prestige
  (the allowance is about 2.0 × 10^12). `b.body.flagged` **true**: 10^13 is beyond even the fullest coop, so a claimed
  prestige cannot hide an endless gain. `c.body.flagged` **true**: without a prestige the allowance is about 9,000.
