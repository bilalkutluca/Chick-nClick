# PBI-31 · Test cases: Global leaderboard

PBI: #91 · Design doc: §5.1, §6.3 · API: [docs/api.md](../../api.md) · Written by: Bedirhan Kalkan, with Claude Code (#335) ·
Reviewed by: _(review task #336)_

**Scope:** `GET /api/leaderboard` and the leaderboard window of the game (PBI-31 acceptance criteria):
- it shows the player level and is sorted by total XP, in a single query (AC 1);
- guests and flagged accounts are not shown (AC 2);
- the endpoint, including the player's own rank, is covered by API tests (AC 3).

Not covered here: the friends leaderboard (PBI-32); the menu that will open the window (PBI-43).

**How to test:** on the staging site (https://chicknclick.onrender.com) in Chrome with the developer tools open.
- The leaderboard of staging is **shared with the team**: other players' accounts are on it, so ranks are compared with each
  other (above, below, equal) and not against fixed numbers. Delete the accounts you make when you are done (TC-33-06).
- Make the players in the **Console** of the page `https://chicknclick.onrender.com/?ui=sprites` (it makes no request, so the
  game does not answer for them). One browser **window per player** (a normal window, private windows, or Playwright contexts),
  because each player has its own cookie. Paste this helper in each window:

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
  return { status: res.status, body: json, cache: res.headers.get('cache-control') };
};
// start('register', 'Hen1abc', 5000000) makes a saved account with that XP; start('guest', null, 9000000) a guest
const start = async (kind, who, xp) => {
  if (kind === 'register') {
    await api('POST', '/api/auth/register', {
      email: who + '@example.com',
      username: who,
      password: 'correct horse battery',
    });
  } else await api('POST', '/api/auth/guest');
  const s = (await api('POST', '/api/session')).body;
  window.g = { sessionId: s.sessionId, version: s.version, save: s.save };
  g.put = async (change) => {
    const save = { ...g.save, ...change };
    const r = await api('PUT', '/api/save', { sessionId: g.sessionId, baseVersion: g.version, save });
    if (r.status === 200) {
      g.version = r.body.version;
      g.save = save;
    }
    return r;
  };
  return (await g.put({ xp })).body;
};
const board = async () => (await api('GET', '/api/leaderboard')).body;
```

- The first save with progress of an account is not judged by the plausibility check (ADR 0004), so `start(…, xp)` can give any XP;
  a **second** save that gains more than a few thousand XP is flagged (PBI-30). Pick a prefix of letters and digits for your players (for
  example `A` + a random suffix), 3 to 16 characters.
- The server allows 10 new guests an hour and 10 new password accounts an hour per address.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-31-01 | The list is sorted by total XP and shows the player level | Manual | AC 1 · §6.3 |
| TC-31-02 | Guests are not on the list, however much XP they have | Manual | AC 2 · §6.1-5 |
| TC-31-03 | A flagged account leaves the list | Manual | AC 2 · §6.2 |
| TC-31-04 | The player's own entry comes with its rank | Manual | AC 3 · §6.3 |
| TC-31-05 | Players with the same XP share a rank | Manual | AC 1 |
| TC-31-06 | A deleted account leaves the list | Manual | AC 2 · §6.5 |
| TC-31-07 | The leaderboard window of the game | Manual | AC 1 · §6.3 |
| TC-31-08 | The list is not kept by anything in between | Manual | AC 3 |
| TC-31-09 | A save with more XP moves a player up | Manual | AC 1 |
| TC-31-10 | A device key is needed | Manual | AC 3 |
| TC-31-11 | The list ends at 100, and a player below it still has a rank | Automated | AC 1, AC 3 |
| TC-31-12 | One query, on the index of XP | Automated | AC 1 |
| TC-31-13 | The window shows a long list and keeps its buttons on the screen | Automated | AC 1 |

## TC-31-01 · The list is sorted by total XP and shows the player level

- **Covers:** AC 1 · GDD §6.3
- **Type:** Manual
- **Steps:**
  1. Make five saved accounts, each in its own window, with these XP: **D** 1,000,000,000, **A** 5,000,000, **B** 3,000,000,
     **C** 3,000,000, **E** 1,000,000: `await start('register', 'D' + suffix, 1000000000)` and so on.
  2. In any of the windows run `(await board()).entries.filter((e) => e.username.endsWith(suffix))`.
- **Expected:** The five players are in the order **D, A, then B and C, then E**. Each entry has only `rank`, `username`, `level` and
  `xp`: D has level **14**, A **9**, B **9**, C **9**, E **8** (level 2 is reached at 1,000 XP, level 3 at 3,000, then three times
  more for each level). No email and no id is in the answer.

## TC-31-02 · Guests are not on the list, however much XP they have

- **Covers:** AC 2 · GDD §6.1-5, §6.3
- **Type:** Manual
- **Steps:**
  1. In a new window make a guest with more XP than any player: `await start('guest', null, 9000000000)`.
  2. In the same window run `await board()`.
  3. In the window of A run `(await board()).entries.some((e) => e.xp === 9000000000)`.
- **Expected:** Step 2: the guest **gets the list** (`entries` is not empty) and `me` is **`null`**; no entry has 9,000,000,000 XP.
  Step 3: **`false`**.

## TC-31-03 · A flagged account leaves the list

- **Covers:** AC 2 · GDD §6.2, §6.3
- **Type:** Manual
- **Preconditions:** D of TC-31-01 is on the list (its rank is 1 among these players).
- **Steps:**
  1. In the window of D run `(await g.put({ goldenEggs: 100000 })).body` (more golden eggs than 10⁹ XP has paid: 16,382).
  2. In the window of A run `(await board()).entries.some((e) => e.username === 'D' + suffix)`, and in the window of D `(await board()).me`.
- **Expected:** Step 1: `flagged` **true**. Step 2: **`false`**, and **`null`**: a flagged account is left out of the list and has no entry of its own.

## TC-31-04 · The player's own entry comes with its rank

- **Covers:** AC 3 · GDD §6.3
- **Type:** Manual
- **Steps:**
  1. In the window of A run `(await board()).me`, and in the window of B the same.
- **Expected:** For A: `{ rank, username: 'A' + suffix, level: 9, xp: 5000000 }` where `rank` is the rank of A in `entries`. For B: its own
  entry with the same rank as C (TC-31-05). `me` is the caller's own entry, never another player's. (A player below the first 100
  still gets its `me` with its rank: TC-31-11.)

## TC-31-05 · Players with the same XP share a rank

- **Covers:** AC 1
- **Type:** Manual
- **Steps:**
  1. As TC-31-01 step 2, read the `rank` of D, A, B, C and E.
- **Expected:** B and C have the **same** rank, D is above A, A above B, and E's rank is **at least two more** than B's: after two players share a
  rank the next rank skips (for example 1, 2, 3, 3, 5).

## TC-31-06 · A deleted account leaves the list

- **Covers:** AC 2 · GDD §6.5
- **Type:** Manual
- **Steps:**
  1. In the window of E run `(await api('DELETE', '/api/account')).status`.
  2. In the window of A run `(await board()).entries.some((e) => e.username === 'E' + suffix)`.
- **Expected:** Step 1: **204**. Step 2: **`false`**.

## TC-31-07 · The leaderboard window of the game

- **Covers:** AC 1 · GDD §6.3
- **Type:** Manual
- **Steps:**
  1. In the window of A open `https://chicknclick.onrender.com/` and click "Leaderboard" in the footer (on the game screen, `/?ui=game&popup=leaderboard`).
  2. Read the window, find the row of A, and click OK.
  3. In a new private window open the game (a new guest) and click "Leaderboard".
- **Expected:** Step 2: the window **"Leaderboard"** says "Sorted by total XP." and lists **Rank, Player, Level, XP** with the players in
  order; the row of A says "A… (you)" with its level 9 and "5M"; the row is marked; with a long list the list scrolls
  inside the window and **OK stays on the screen**; OK closes it. Step 3: the list is the same and under it "Guests are not on the
  leaderboard. Save your account to appear on it."

## TC-31-08 · The list is not kept by anything in between

- **Covers:** AC 3
- **Type:** Manual
- **Steps:**
  1. In the Console run `(await api('GET', '/api/leaderboard')).cache`, and look at the Network tab for a repeated request.
- **Expected:** `'no-store'`: the list changes with every save and `me` belongs to the caller, so a cache must not keep it.

## TC-31-09 · A save with more XP moves a player up

- **Covers:** AC 1
- **Type:** Manual
- **Preconditions:** B and C have the same XP and rank (TC-31-05).
- **Steps:**
  1. In the window of B run `(await g.put({ xp: 3005000 })).body`, then `(await board()).me` in B and in C.
- **Expected:** `flagged` **false** (5,000 XP in a moment is within what the rules allow). B's rank stays, C's rank is **one more**: B is
  above C now.

## TC-31-10 · A device key is needed

- **Covers:** AC 3
- **Type:** Manual
- **Steps:**
  1. In a new window on `/?ui=sprites`, with no account: `await api('GET', '/api/leaderboard')`.
- **Expected:** `status` **401**, `body.error.code` `UNAUTHENTICATED`.

## TC-31-11 · The list ends at 100, and a player below it still has a rank

- **Covers:** AC 1, AC 3
- **Type:** Automated (`apps/api/src/test/leaderboard-contract.ts`, memory and PostgreSQL)
- **Expected:** With 105 players the list has **100** entries, the best first; the player below it is not in `entries` but `me` has its `rank`
  **101**; equal XP does not push the list past 100 (the list is cut by position, the rank is shared).

## TC-31-12 · One query, on the index of XP

- **Covers:** AC 1
- **Type:** Automated (`apps/api/src/prisma-store.test.ts`, `apps/api/src/db.int.test.ts`)
- **Expected:** `leaderboard()` asks the database **once**, outside a transaction, with `RANK()` over `s.xp DESC`, `guest = false` and
  `flagged_at IS NULL`; the database has an index on `saves.xp` sorted highest first.

## TC-31-13 · The window shows a long list and keeps its buttons on the screen

- **Covers:** AC 1
- **Type:** Automated (`apps/web/e2e/leaderboard.spec.ts`, `apps/web/src/prototype/leaderboard.test.tsx`)
- **Expected:** With 100 players OK is inside the viewport (the list scrolls), the player's own row after the gap is reachable by scrolling,
  a guest and an account that is not listed get their notes, and a server that cannot be reached gets "Try again".
  The other API cases (order, level, ties, no email, guests, flagged, deleted, `no-store`) are in the contract of TC-31-11.
