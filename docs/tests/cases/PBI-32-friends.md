# PBI-32 · Test cases: Friends

PBI: #92 · Design doc: §6.4 · [ADR 0006](../../decisions/0006-friends.md) · API: [docs/api.md](../../api.md) · Written by: Bedirhan
Kalkan, with Claude Code (#342) · Reviewed by: _(review task #343)_

**Scope:** the friends routes of the API and the friends window of the game (PBI-32 acceptance criteria):
- friend requests by username can be accepted or declined, friends can be removed, a player has at most 100 friends, and there is no
  messaging (AC 1);
- a friend's profile shows username, player level, prestige count, highest chicken level and achievement count (AC 2);
- the friends leaderboard uses the global order, and flagged accounts are hidden (AC 3).

Not covered here: the menu that will open the windows (PBI-43); the global leaderboard (PBI-31, TC-31-xx).

**How to test:** on the staging site (https://chicknclick.onrender.com) in Chrome with the developer tools open.
- Make the players in the **Console** of the page `https://chicknclick.onrender.com/?ui=sprites` (it makes no request, so the game does
  not answer for them). One browser **window per player** (a normal window, private windows, or Playwright contexts), because each
  player has its own cookie. Paste this helper in each window:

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
  return { status: res.status, body: json, cache: res.headers.get('cache-control'), text };
};
// start('register', 'Hen1abc', 5000000) makes a saved account with that XP; start('guest') a guest. g.id is its id
const start = async (kind, who, xp) => {
  if (kind === 'register') {
    await api('POST', '/api/auth/register', {
      email: who + '@example.com',
      username: who,
      password: 'correct horse battery',
    });
  } else await api('POST', '/api/auth/guest');
  const s = (await api('POST', '/api/session')).body;
  window.g = { sessionId: s.sessionId, version: s.version, save: s.save, id: s.user.id };
  g.put = async (change) => {
    const save = { ...g.save, ...change };
    const r = await api('PUT', '/api/save', { sessionId: g.sessionId, baseVersion: g.version, save });
    if (r.status === 200) {
      g.version = r.body.version;
      g.save = save;
    }
    return r;
  };
  return xp === undefined ? g.id : (await g.put({ xp })).body;
};
const ask = (name) => api('POST', '/api/friends/requests', { username: name });
const accept = (id) => api('POST', `/api/friends/requests/${id}/accept`);
const decline = (id) => api('POST', `/api/friends/requests/${id}/decline`);
const remove = (userId) => api('DELETE', `/api/friends/${userId}`);
const friends = async () => (await api('GET', '/api/friends')).body;
const board = async () => (await api('GET', '/api/leaderboard/friends')).body;
```

- The players, with a prefix of letters and digits of your own (3 to 16 characters with the number, for example `A` + a random suffix; the
  same `suffix` for all of them): **A** 5,000,000 XP, **B** 3,000,000, **C** 3,000,000, **D** 1,000,000,000 and **E** 1,000,000 XP are saved
  accounts (`await start('register', 'A' + suffix, 5000000)` and so on in their windows); **F** and **H** are saved accounts with no XP
  (TC-32-14, TC-32-15); **G** is a guest. The first save with progress of an account is not judged by the plausibility check (ADR 0004), so
  `start(…, xp)` can give any XP; a **second** save that gains more than a few thousand XP is flagged (PBI-30).
- Each case says in which window to run what. The Network tab shows every refusal below (400, 401, 403, 404) as a red line:
  those are the cases asking for them, not faults of the game.
- The server allows 10 new guests an hour and 10 new password accounts an hour per address: the cases use 7 saved accounts and 2 guests (G and the guest of TC-32-16).
  Delete the accounts when you are done (the last step).

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-32-01 | A player is asked by username, in any letter case | Manual | AC 1 · §6.4 |
| TC-32-02 | The player asked accepts: both are friends | Manual | AC 1 · §6.4 |
| TC-32-03 | The player asked declines, and may be asked again | Manual | AC 1 · §6.4 |
| TC-32-04 | Either friend removes the friendship | Manual | AC 1 · §6.4 |
| TC-32-05 | What cannot be asked is refused | Manual | AC 1 · §6.4 |
| TC-32-06 | Only the player asked can answer a request | Manual | AC 1 |
| TC-32-07 | A guest has no friends | Manual | AC 1 · §6.1-5 |
| TC-32-08 | A friend's profile shows what it should, and nothing else | Manual | AC 2 · §6.4 |
| TC-32-09 | The friends leaderboard: the player and the friends, in the global order | Manual | AC 3 · §6.3, §6.4 |
| TC-32-10 | There is no messaging | Manual | AC 1 · §6.4 |
| TC-32-11 | A flagged account is hidden from the friends leaderboard | Manual | AC 3 · §6.2 |
| TC-32-12 | A deleted account leaves the friends | Manual | AC 1 · §6.5 |
| TC-32-13 | A device key is needed | Manual | AC 1 |
| TC-32-14 | The friends window of the game | Manual | AC 1, AC 2 · §6.4 |
| TC-32-15 | The Everyone and Friends tabs of the leaderboard window | Manual | AC 3 · §6.3 |
| TC-32-16 | A guest is not offered the friends | Manual | AC 1 · §6.1-5 |
| TC-32-17 | A player has at most 100 friends and 100 open requests | Automated | AC 1 |
| TC-32-18 | The limit holds when two requests arrive at the same moment | Automated | AC 1 |
| TC-32-19 | The window keeps its buttons on the screen with 100 friends | Automated | AC 1 |
| TC-32-20 | The friends tables are in the privacy inventory and go with the account | Automated | AC 1 · §6.5 |

## TC-32-01 · A player is asked by username, in any letter case

- **Covers:** AC 1 · GDD §6.4
- **Type:** Manual
- **Steps:**
  1. Make A and B (window of each). In the window of A run `await ask('b' + suffix)` (the name of B in lower case).
  2. In the window of B run `await friends()`, and in the window of A the same.
- **Expected:** Step 1: **201** with `{ id, username }` and the username spelled as B made it (`B…`). Step 2: B has the request under
  `incoming` as `{ id, username: 'A…' }` (the same `id`), A has it under `outgoing` as `{ id, username: 'B…' }`; `friends` is empty on
  both sides: asking does not make a friend.

## TC-32-02 · The player asked accepts: both are friends

- **Covers:** AC 1 · GDD §6.4
- **Type:** Manual
- **Preconditions:** TC-32-01: B has the request of A (`requestId`).
- **Steps:**
  1. In the window of B run `await accept(requestId)`.
  2. In the windows of A and B run `await friends()`.
  3. In the window of B run `await accept(requestId)` again.
- **Expected:** Step 1: **200** with the profile of A: `{ id, username, level: 9, prestigeCount: 0, maxChickenLevel: 1, achievements: 0 }` (6 fields;
  level 9 is 5,000,000 XP); no email. Step 2: each has the other under `friends`, and `incoming` and `outgoing` are empty. Step 3:
  **404** `NOT_FOUND`: the request is gone.

## TC-32-03 · The player asked declines, and may be asked again

- **Covers:** AC 1 · GDD §6.4
- **Type:** Manual
- **Steps:**
  1. Make C and D. In the window of C run `const r = await ask('d' + suffix)`.
  2. In the window of D run `await decline(r.body.id)`, then `await friends()` in the windows of C and D.
  3. In the window of C run `await ask('D' + suffix)` again.
- **Expected:** Step 2: **204**; no request is left on either side and nobody has a friend. Step 3: **201**: a decline does not block the player.
  Keep this request for TC-32-06.

## TC-32-04 · Either friend removes the friendship

- **Covers:** AC 1 · GDD §6.4
- **Type:** Manual
- **Preconditions:** A and B are friends (TC-32-02); the id of A is `g.id` in the window of A, the id of B in the window of B.
- **Steps:**
  1. In the window of B run `await remove(idOfA)`, then `await friends()` in the windows of A and B, then `await remove(idOfA)` again.
  2. In the window of A run `const q = await ask('B' + suffix)`; in the window of B `await accept(q.body.id)`; in the window of A `await remove(idOfB)`; in the
     window of B `await friends()`.
- **Expected:** Step 1: **204**, both lists empty, then **404** `NOT_FOUND` (not a friend). Step 2: after A removes B (the player who asked
  can remove too) the list of B has no friends: a friendship is two-sided.

## TC-32-05 · What cannot be asked is refused

- **Covers:** AC 1 · GDD §6.4
- **Type:** Manual
- **Steps:** In the window of A, run each of these and read `status` and `body.error.code`:
  1. `await ask('A' + suffix)` (yourself).
  2. `await ask('Nobody' + suffix)` (a name nobody has; a guest has no name to ask).
  3. `await ask('C' + suffix)` twice (someone you already asked).
  4. In the window of E run `await ask('A' + suffix)`; then in A `await ask('E' + suffix)` (someone who has asked you); then in A `await decline(…)` the request of E.
  5. `await ask('a b')`, `await ask('')`, `await ask('ab')`, `await ask('x'.repeat(17))`, and `await api('POST', '/api/friends/requests', {})`.
  6. Make A and B friends again (ask, accept), then `await ask('B' + suffix)` (a friend).
- **Expected:** Steps 1, 3 (the second), 4 (the second), 5 and 6: **400** `INVALID_REQUEST` (the message says why: "You cannot ask yourself", "You asked this
  player already", "This player asked you: accept their request", "You are friends already"). Step 2: **404** `NOT_FOUND`. The first ask of
  step 3 is **201**; E's ask in step 4 is **201**.

## TC-32-06 · Only the player asked can answer a request

- **Covers:** AC 1
- **Type:** Manual
- **Preconditions:** C has asked D (TC-32-03, `requestId` of that request).
- **Steps:**
  1. In the window of C (the sender) run `await accept(requestId)`; in the window of A (a third player) run `await accept(requestId)` and `await decline(requestId)`;
     in A run `await accept('not-an-id')`.
  2. In the window of D run `await friends()`, then `await accept(requestId)`.
- **Expected:** Step 1: **404** `NOT_FOUND` for every one of them (the answer does not say whether the request exists). Step 2: the request is still under
  `incoming` of D; accepting it is **200** with the profile of C (level 9).

## TC-32-07 · A guest has no friends

- **Covers:** AC 1 · GDD §6.1-5
- **Type:** Manual
- **Steps:**
  1. In a new window make a guest: `await start('guest')`.
  2. Run `await api('GET', '/api/friends')`, `ask('A' + suffix)`, `accept('x')`, `decline('x')`, `remove('x')`, `await api('GET', '/api/players/A' + suffix)`
     and `await api('GET', '/api/leaderboard/friends')`.
- **Expected:** All seven: **403** `GUEST_NOT_ALLOWED`. (A guest has no username, so nobody can ask it: TC-32-05 step 2.)

## TC-32-08 · A friend's profile shows what it should, and nothing else

- **Covers:** AC 2 · GDD §6.4
- **Type:** Manual
- **Preconditions:** A is a friend of B, C and D (ask and accept: B and C accept, D accepts the request of A; C and D are friends of A, but not of each other).
- **Steps:**
  1. In the window of A run `(await friends()).friends`.
  2. In the window of B run `await api('GET', '/api/players/a' + suffix)` and `await api('GET', '/api/players/Nobody' + suffix)`.
- **Expected:** Step 1: B, C and D, **sorted by username**; each is `{ id, username, level, prestigeCount, maxChickenLevel, achievements }` and nothing
  else (no email, no XP, no eggs): levels **9, 9 and 14**, prestige count 0, highest chicken level 1, 0 achievements. Step 2: the first is **200** with the profile of A in
  any letter case (any saved account can be looked up, so a player can look before asking), the second **404**.

## TC-32-09 · The friends leaderboard: the player and the friends, in the global order

- **Covers:** AC 3 · GDD §6.3, §6.4
- **Type:** Manual
- **Preconditions:** TC-32-08 (A is a friend of B, C and D); E is nobody's friend.
- **Steps:**
  1. In the window of A run `await board()`.
  2. In the window of B run `await board()`, and in the window of E the same.
  3. In the window of A run `(await api('GET', '/api/leaderboard')).entries.filter((e) => e.username.endsWith(suffix))`.
- **Expected:** Step 1: the entries are **D (rank 1), A (2), B (3), C (3)**: A, its three friends and nobody else (E is not on it), ranked **among them**; B and C
  have the same XP and **share a rank**. Each entry has only `rank`, `username`, `level` and `xp`; `me` is the entry of A with rank 2; the answer is `no-store`
  (`cache` in the helper). Step 2: B sees **A (1), B (2)** and `me` is B; E sees only itself with rank 1. Step 3: the global list has
  the same order (D, A, B, C), so the friends list is the global one reduced to the friends.

## TC-32-10 · There is no messaging

- **Covers:** AC 1 · GDD §6.4
- **Type:** Manual
- **Steps:**
  1. In the window of A run `await api('POST', '/api/friends/' + idOfB + '/messages', { text: 'hi' })` and `await api('POST', '/api/messages', { to: 'B' + suffix, text: 'hi' })`.
  2. Read the friends window (TC-32-14) for a field or a button that sends text.
- **Expected:** Step 1: **404** for both: there is no route. Step 2: there is none: only the username to ask, Accept, Decline and Remove.

## TC-32-11 · A flagged account is hidden from the friends leaderboard

- **Covers:** AC 3 · GDD §6.2
- **Type:** Manual
- **Preconditions:** TC-32-09; D is on the friends list of A.
- **Steps:**
  1. In the window of D run `(await g.put({ goldenEggs: 100000 })).body` (more golden eggs than 10⁹ XP has paid: 16,382).
  2. In the window of A run `(await board()).entries` and `names = (await friends()).friends`.
  3. In the window of D run `await board()`.
- **Expected:** Step 1: `flagged` **true**. Step 2: the entries are **A, B, C**: D is gone from the list; D is still a friend (the list of friends is not
  a leaderboard, and nothing tells A that D was flagged). Step 3: `me` is **`null`** and D is not on the entries.

## TC-32-12 · A deleted account leaves the friends

- **Covers:** AC 1 · GDD §6.5
- **Type:** Manual
- **Preconditions:** C is a friend of A.
- **Steps:**
  1. In the window of C run `(await api('DELETE', '/api/account')).status`.
  2. In the window of A run `(await friends()).friends`, `(await board()).entries` and `await api('GET', '/api/players/C' + suffix)`.
- **Expected:** Step 1: **204**. Step 2: C is not under `friends`, not on the leaderboard, and its profile is **404**. Requests of C, sent or received, are gone as well.

## TC-32-13 · A device key is needed

- **Covers:** AC 1
- **Type:** Manual
- **Steps:**
  1. In a new window on `/?ui=sprites`, with no account: `await api('GET', '/api/friends')`, `ask('A' + suffix)`, `await api('GET', '/api/leaderboard/friends')`,
     `await api('GET', '/api/players/A' + suffix)` and `remove('x')`.
- **Expected:** All of them **401** `UNAUTHENTICATED`.

## TC-32-14 · The friends window of the game

- **Covers:** AC 1, AC 2 · GDD §6.4
- **Type:** Manual
- **Preconditions:** F and H are saved accounts (no XP), each with the game open on `https://chicknclick.onrender.com/` in its window (it replaces the helper page; the
  helper can be pasted again).
- **Steps:**
  1. In the window of F click "Friends" in the footer (on the game screen, `/?ui=game&popup=friends`). Type `  h…  ` (the name of H in lower case, with spaces around
     it) and click "Send request".
  2. Type a name nobody has and click "Send request". Type `a b` and click it.
  3. Click OK. In the window of H click "Friends": read "Asked you", click "Accept F…".
  4. In the window of H click OK. Click "Friends" again, click "Remove F… from your friends", click "Keep", click Remove again and then the "Remove F…" that appears.
  5. Run `await friends()` in the window of F.
- **Expected:** Step 1: under the form "Asked H…. They can accept now." and H under **You asked** with "Waiting for an answer"; the field is empty. Step 2: "No player has that
  username. Guests have none." with the name still in the field; for `a b` "Use 3 to 16 English letters, digits or underscores." and **nothing is sent** (no request in the Network tab).
  Step 3: **Asked you** shows F with Accept and Decline; after Accept "You and F… are friends now." and **Your friends** lists F as
  `Level 1 · 0 prestiges · best chicken Level 1 · 0 achievements`: the profile line and nothing else (no email, no XP). Step 4: the first press only asks (Keep: F stays, nothing is
  sent); the second removes: "F… is not your friend any more." and "No friends yet." Step 5: F has no friends either. A request that
  cannot be answered (server asleep, no network) says "The farm server cannot be reached…" with a Try again button, and a window of a guest: TC-32-16.

## TC-32-15 · The Everyone and Friends tabs of the leaderboard window

- **Covers:** AC 3 · GDD §6.3
- **Type:** Manual
- **Preconditions:** F and H are friends (TC-32-14 up to step 3).
- **Steps:**
  1. In the window of H click "Leaderboard" in the footer (`/?ui=game&popup=leaderboard`). Read which tab is pressed; click "Friends".
  2. Click "Everyone".
  3. In a window of a player with no friends (E) open the leaderboard, click "Friends".
- **Expected:** Step 1: the window opens on **Everyone** (the global list, TC-31-07); **Friends** lists H "(you)" and F only, both with the same rank (equal XP). Step 2: the
  global list is shown again, without the note of step 3. Step 3: the list has E "(you)" alone, and under it "Add friends to compare your progress with theirs." (an empty list
  says the same: a flagged player with no friends).

## TC-32-16 · A guest is not offered the friends

- **Covers:** AC 1 · GDD §6.1-5
- **Type:** Manual
- **Steps:**
  1. In a new private window open `https://chicknclick.onrender.com/` (a new guest). Look at the footer; click "Leaderboard" and look at the top of the window.
  2. Open `https://chicknclick.onrender.com/?ui=game&popup=friends`.
- **Expected:** Step 1: **no "Friends" button** in the footer, and the leaderboard has **no Everyone / Friends tabs**. Step 2: the window "Friends" says "Guests have no friends. Save your
  account to add some." with an OK button, and the Network tab shows **no** call to `/api/friends`.

## TC-32-17 · A player has at most 100 friends and 100 open requests

- **Covers:** AC 1
- **Type:** Automated (`apps/api/src/test/friends-contract.ts`, memory and PostgreSQL)
- **Expected:** With 100 players asked by one player: the **101st request is 422 `FRIEND_LIMIT`**; after 99 accept, a request **to** that player is allowed, and when the
  100th accepts the player has 100 friends; the request waiting is then **422** when accepted (the limit is checked again when accepting), and a new request from or to the
  player is **422**. One friend removed, and the waiting request is accepted: 100 friends again.

## TC-32-18 · The limit holds when two requests arrive at the same moment

- **Covers:** AC 1
- **Type:** Automated (`apps/api/src/test/friends-contract.ts`, memory and PostgreSQL; `apps/api/src/prisma-store-friends.test.ts`)
- **Expected:** With 99 open requests, two more at the same moment give **one 201 and one 422** (not 101 requests); with 99 friends, two accepts at the same moment
  give **one 200 and one 422** (not 101 friends). The PostgreSQL store locks both players `FOR UPDATE` in the order of their ids before it counts (without the lock the
  first test fails with two 201); the unit tests check the lock query and the order of the questions of every refusal.

## TC-32-19 · The window keeps its buttons on the screen with 100 friends

- **Covers:** AC 1
- **Type:** Automated (`apps/web/e2e/friends.spec.ts`, `apps/web/src/prototype/friends.test.tsx`)
- **Expected:** With 100 friends the lists scroll **inside** the window and OK is inside the viewport on a 375 × 667 phone and on a 1280 × 720 laptop (found while testing: OK was
  12 px below the screen). The component tests cover asking, the refusals by code, accept, decline, remove with its confirmation, Try again, and the window of a guest.

## TC-32-20 · The friends tables are in the privacy inventory and go with the account

- **Covers:** AC 1 · GDD §6.5
- **Type:** Automated (`apps/api/src/privacy-inventory.int.test.ts`, `apps/api/src/test/friends-contract.ts`)
- **Expected:** `friend_requests` and `friendships` are listed with kind `social` (who is a friend of whom, named in the privacy policy); deleting an account removes its requests and
  friendships on **both** sides (`ON DELETE CASCADE`), so the other player's list no longer has it (TC-32-12 by hand).

## After the cases

Delete the accounts you made: in the window of each player run `(await api('DELETE', '/api/account')).status` (**204**), for A, B, D, E, F, H, G and the guest of TC-32-16 (C was deleted in TC-32-12).
