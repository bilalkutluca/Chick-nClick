# PBI-28 · Test cases: Save a guest account, guest cleanup

PBI: #88 · Design doc: §6.1 (2, 3, 4, 6) · API: [docs/api.md](../../api.md) · Written by: Keray535 (#313) ·
Reviewed by: Keray535 (#314)

**Scope:** "Save account" (`POST /api/auth/link`): a guest gets an email and password, or a Google account, and a
username, on the same user ID and with the same game; a conflict with an email or Google account that already has a
game, where the player sees both levels and chooses; the reminder of the 90-day rule; and the cleanup that deletes
guests unseen for 90 days. The game has no "Save account" screen yet (Epic 4): the API cases run in the DevTools
Console, the reminder in the prototype.

**How to test:** on the staging site (https://chicknclick.onrender.com) in Chrome with the developer tools open.
Close every private window first; a new device is a new private window, or another browser for a second device at
the same time (Chrome's private windows share cookies). Pasting `const` lines twice in one window throws: reload the
page first. Paste these helpers into each window (the `api` helper of the PBI-23 cases plus a few lines):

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
const id = Math.random().toString(36).slice(2, 8);
// A new guest whose save has `xp` (1,500 XP is player level 2, 3,000 is level 3)
const guestWith = async (xp) => {
  await api('POST', '/api/auth/guest');
  const s = (await api('POST', '/api/session')).body;
  return api('PUT', '/api/save', { sessionId: s.sessionId, baseVersion: s.version, save: { ...s.save, xp } });
};
const link = (body) => api('POST', '/api/auth/link', body);
// "Save account" with email and password; `extra` adds e.g. { keep: 'guest' } or another password
const linkPw = (email, username, extra = {}) =>
  link({ method: 'password', email, username, password: 'correct horse', ...extra });
const signUp = (email, username) =>
  api('POST', '/api/auth/register', { email, username, password: 'correct horse' });
```

Limits per network (IP): 10 guests an hour, 10 new accounts an hour, 20 logins and links per 15 minutes, and 10
failed passwords per account per 15 minutes. A run makes 6 guests, 4 accounts, about 12 links and 3 logins, so a
second full run within the hour is blocked by the guest limit. A `429 RATE_LIMITED` is recorded as **Blocked**, not
Fail. The free API sleeps after 15 idle minutes: if `guestWith` throws `TypeError` on the first call, the API was
waking up (or answered 429): wait a minute and run it again.

**Two windows:** cases with A and B need two browsers at once (for example Chrome for A, Edge for B). Run
`console.log(id)` in A and paste it into B as `const idA = '<that value>'`; B builds A's email
`` `x${idA}@example.com` `` and name `` `X_${idA}` `` from it. Whether a request set a new `device_key` cookie is
seen in Application → Cookies: note the cookie value before and after the step (the Console cannot read it, it is
httpOnly).

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-28-01 | Saving with email and password keeps the user ID and the game | Manual | AC 1 · §6.1-2 |
| TC-28-02 | Saving with Google keeps the user ID and the game | Manual | AC 1 · §6.1-2 |
| TC-28-03 | Only a guest can save; usernames follow the rules | Manual | AC 1 · §6.1 |
| TC-28-04 | An email that already has a game shows both levels | Manual | AC 2 · §6.1-3 |
| TC-28-05 | Keeping the existing game logs this device in to it | Manual | AC 2 · §6.1-3 |
| TC-28-06 | Keeping the guest's game deletes the other account | Manual | AC 2 · §6.1-3 |
| TC-28-07 | The other account's password is required | Manual | AC 2 · API contract |
| TC-28-07a | The game shows both levels and lets the player choose | Manual · Blocked (Epic 4) | AC 2 · §6.1-3 |
| TC-28-08 | The prototype reminds a guest of the 90-day rule at the first prestige | Manual | AC 3 · §6.1-4 |
| TC-28-09 | Guests unseen for 90 days are deleted | Automated + Review | AC 3 · §6.1-6 |
| TC-28-10 | API tests against PostgreSQL | Automated | AC 1–3 |

## TC-28-01 · Saving with email and password keeps the user ID and the game

- **Covers:** AC 1 · GDD §6.1-2 (same ID, only the account type changes; no data copied)
- **Type:** Manual
- **Preconditions:** A new private window with the helpers pasted.
- **Steps:**
  1. `await guestWith(1500)`, then `const before = (await api('POST', '/api/session')).body` and note `before.save.xp`.
  2. `await linkPw('l' + id + '@example.com', 'L_' + id)`
  3. `(await api('POST', '/api/session')).body.save.xp`
  4. Run `console.log(id)`. In another browser (Edge or another profile), paste `api`, `const idA = '<that value>'`
     and `` await api('POST', '/api/auth/login', { login: `l${idA}@example.com`, password: 'correct horse' }) ``.
- **Expected:** Step 1: 1500. Step 2: 200 `{"user":{"id":"<the guest's id>","username":"L_<id>","guest":false}}`, and
  the `device_key` value in Application → Cookies is the same as before step 2 (the device stays logged in with its
  key). Step 3: 1500: the guest's own game, nothing was
  copied. Step 4: 200 with the same user id.

## TC-28-02 · Saving with Google keeps the user ID and the game

- **Covers:** AC 1 · GDD §6.1-2
- **Type:** Manual · **Blocked until Google sign-in is set up on staging (#432)**
- **Preconditions:** The setup of the PBI-26 cases (Google Identity Services in the Console, a fresh test Google
  account, `token` filled); a new private window with the helpers pasted.
- **Steps:**
  1. `await guestWith(1500)`
  2. `await link({ method: 'google', idToken: token, username: 'G_' + id })`
  3. `(await api('POST', '/api/session')).body.save.xp`, then in another browser `await api('POST',
     '/api/auth/google', { idToken: token })` with a new token of the same Google account.
- **Expected:** Step 2: 200 with the guest's id, `guest: false`. Step 3: 1500, and the Google sign-in answers 200 with
  the same user id.

## TC-28-03 · Only a guest can save; usernames follow the rules

- **Covers:** AC 1 · GDD §6.1 (username rules), docs/api.md (Auth "device (guest)")
- **Type:** Manual
- **Preconditions:** A new private window with the helpers pasted; `await guestWith(0)`.
- **Steps:**
  1. `await link({ method: 'password', email: 'r' + id + '@example.com', username: 'ab', password: 'correct horse' })`
  2. The same with `username: 'xShitx'`, then with `password: 'short'` and `username: 'R_' + id`.
  3. `await linkPw('r' + id + '@example.com', 'X_' + idA)` with the `idA` of an existing account (an earlier case, or
     `await signUp('t' + id + '@example.com', 'T_' + id)` in another browser, then `idA = id` there).
  4. The same with a free `username: 'R_' + id`: `await linkPw('r' + id + '@example.com', 'R_' + id)`.
  5. Run step 4 again with another email and name: `await linkPw('s' + id + '@example.com', 'S_' + id)`.
- **Expected:** Steps 1 and 2: 400 `INVALID_REQUEST` each (too short, a listed word, a short password). Step 3: 409
  `USERNAME_TAKEN` (also in another case), and the guest is still a guest. Step 4: 200. Step 5: 400 `INVALID_REQUEST`
  with the message "This account is already saved.": only guests can link.

## TC-28-04 · An email that already has a game shows both levels

- **Covers:** AC 2 · GDD §6.1-3 (the levels of both saves side by side)
- **Type:** Manual
- **Preconditions:** Browser A with the helpers: make the existing account with
  `await signUp('x' + id + '@example.com', 'X_' + id)`, then `const s = (await api('POST', '/api/session')).body` and
  `await api('PUT', '/api/save', { sessionId: s.sessionId, baseVersion: s.version, save: { ...s.save, xp: 3000 } })`;
  run `console.log(id)`. Browser B with the helpers, `const idA = '<A's id>'` and `await guestWith(1500)`.
- **Steps:**
  1. In B: `` await linkPw(`x${idA}@example.com`, 'B_' + id) ``
  2. In B: `(await api('POST', '/api/session')).body.save.xp`
- **Expected:** Step 1: 409 `{"error":{"code":"LINK_CONFLICT","message":…,"guestLevel":2,"existingLevel":3}}`. Step 2:
  1500: nothing changed yet.

## TC-28-05 · Keeping the existing game logs this device in to it

- **Covers:** AC 2 · GDD §6.1-3 (the player chooses which game to keep)
- **Type:** Manual
- **Preconditions:** TC-28-04 done (A and B open).
- **Steps:**
  1. In B: note the `device_key` value (Application → Cookies), then
     `` await linkPw(`x${idA}@example.com`, 'B_' + id, { keep: 'existing' }) ``
  2. In B: `(await api('POST', '/api/session')).body.save.xp`
- **Expected:** Step 1: 200 with A's user id and username `X_<idA>`, and the `device_key` value changed (a key of A's
  account). Step 2: 3000: B now
  plays A's game; the guest and its 1,500 XP are gone.

## TC-28-06 · Keeping the guest's game deletes the other account

- **Covers:** AC 2 · GDD §6.1-3
- **Type:** Manual
- **Preconditions:** A fresh pair as in TC-28-04 (reload both browsers, so A has a new `id`, and paste the new `idA`
  into B): A with 3,000 XP, B a guest with 1,500 XP.
- **Steps:**
  1. In B: `` await linkPw(`x${idA}@example.com`, `X_${idA}`, { keep: 'guest' }) ``
  2. In A: `(await api('POST', '/api/session')).status`
  3. In B: `(await api('POST', '/api/session')).body.save.xp`; then, in a third browser (not a Chrome window of A or
     B, which share cookies), log in with A's email and password.
- **Expected:** Step 1: 200 with B's user id, username `X_<idA>` (A's name is free again). Step 2: 401
  `UNAUTHENTICATED`: A's account and game are deleted. Step 3: 1500, and the login answers B's user id.

## TC-28-07 · The other account's password is required

- **Covers:** AC 2 · docs/api.md (the request must prove the existing account is the player's)
- **Type:** Manual
- **Preconditions:** A fresh pair as in TC-28-04.
- **Steps:**
  1. In B: `` await linkPw(`x${idA}@example.com`, `X_${idA}`, { keep: 'guest', password: 'wrong horse' }) ``
  2. In A: `(await api('POST', '/api/session')).status`; in B: `(await api('POST', '/api/session')).body.save.xp`
- **Expected:** Step 1: 401 `INVALID_CREDENTIALS`. Step 2: 200 in A (its account is untouched) and 1500 in B (still a
  guest). The per-account lock (10 wrong passwords, then 429) is covered by the automated tests (TC-28-10).

## TC-28-07a · The game shows both levels side by side and lets the player choose

- **Covers:** AC 2 · GDD §6.1-3 (the screen half of the criterion)
- **Type:** Manual · **Blocked until the "Save account" screen exists (Epic 4)**
- **Preconditions:** A pair as in TC-28-04, with the game screen instead of the Console.
- **Steps:**
  1. In B, open "Save account" and enter A's email and password and a username.
  2. Choose the existing game, then repeat with a fresh pair and choose the guest's game.
- **Expected:** Step 1: the screen shows both games side by side with their levels (2 and 3) and asks which to keep.
  Step 2: the results of TC-28-05 and TC-28-06.

## TC-28-08 · The prototype reminds a guest of the 90-day rule at the first prestige

- **Covers:** AC 3 · GDD §6.1-4 (reminders at good moments, e.g. the first prestige)
- **Type:** Manual
- **Preconditions:** The game opened with `?state=level-5` (the prototype has no login, so its player is a guest).
- **Steps:**
  1. Look for the reminder before prestige.
  2. Press "Merge" in the "Lv 6 · ?" row, then "Prestige · +10 points" and confirm.
- **Expected:** Step 1: no reminder. Step 2: under the prestige button the text "You are playing as a guest. Guest
  accounts that are not opened for 90 days are deleted. Save your account to keep your progress." appears.

## TC-28-09 · Guests unseen for 90 days are deleted

- **Covers:** AC 3 · GDD §6.1-6
- **Type:** Automated (`apps/api/src/link-routes.int.test.ts`: "AC 3: guests unseen for 90 days are deleted";
  `guest-cleanup.test.ts`; `packages/shared/tests/guests.test.ts`) and Review
- **Steps:**
  1. Check that the tests pass in `ci`.
  2. Read `apps/api/src/index.ts` and `guest-cleanup.ts`.
- **Expected:** A guest unseen for 91 days is deleted with its save and keys; one seen 89 days ago and a permanent
  account unseen for 91 days stay; exactly 90 days is not deleted; opening the game and saving count as seen. The API
  starts the cleanup at start and every 6 hours (Render's free plan has no cron jobs), using the shared 90-day rule.

## TC-28-10 · API tests against PostgreSQL

- **Covers:** AC 1–3 and the error answers, including two links of one guest at the same moment, a stale password
  proof, the per-account lock, and the Google conflict with both `keep` choices (only covered here while TC-28-02 is
  blocked)
- **Type:** Automated (`apps/api/src/link-routes.int.test.ts` in `npm run test:integration`; unit tests in
  `link-routes.test.ts`, `prisma-store-link.test.ts`, `guest-cleanup.test.ts`)
- **Expected:** The tests pass in `ci`.
