# PBI-23 · Test cases: Guest accounts and a single active session

PBI: #83 · Design doc: §6.1, §6.2 · API: [docs/api.md](../../api.md) · Written by: Keray535 (#242) · Reviewed by:
Keray535 (#243)

**Scope:** what the server does for a guest (PBI-23 acceptance criteria): the first visit creates an account and a
device key, opening the game replaces the session, the old session's save is rejected, and guests are kept out of the
friend routes. The game screen does not call these routes yet: the client connects to them with the cloud save
(PBI-24), the "opened on another device" notice with it. The leaderboard (PBI-31) and the friend routes (PBI-32) do
not exist yet; their own cases check that guests are not listed.

**How to test:** on the staging site (https://chicknclick.onrender.com) in Chrome, with the developer tools open.
The device key is an httpOnly cookie, so page scripts cannot read it, but the browser sends it with `fetch` from the
same site. Each case runs these lines in the **Console**; `api` prints the status and the body of a call:

```js
const api = async (method, path, body) => {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  console.log(method, path, res.status, text);
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // An HTML page while the free API wakes up: wait a minute and run the step again
  }
  return { status: res.status, body: json };
};
```

The free API sleeps after 15 idle minutes: the first call can take up to a minute. A new device is a new **private
window** (Ctrl+Shift+N). Chrome shares the cookies of all open private windows, so **close every private window
first**; a window only starts without cookies when no other one is open.

The API limits each network (IP) to 10 new guests an hour and 120 calls a minute (`429 RATE_LIMITED`). One run of
these cases needs 5 guests. A 429, for example when teammates test from the same network, is recorded as
**Blocked**, not Fail: wait and run the case again.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-23-01 | The first visit creates a guest and a device key cookie | Manual | AC 1 · §6.1-1 |
| TC-23-02 | The device key brings back the same account | Manual | AC 1 · §6.1-1 |
| TC-23-03 | Opening the game replaces the session; the old one cannot save | Manual | AC 2 · §6.2-1 |
| TC-23-04 | "Continue here" takes the session back with the latest save | Manual | AC 2 · §6.2-1 |
| TC-23-05 | A save on an old version is refused | Manual | AC 2 · §6.2-2 |
| TC-23-06 | Without a device key the routes answer 401 | Manual | AC 1 · API contract |
| TC-23-07 | Guests cannot use the friend routes | Manual | AC 3 · §6.1-5 |
| TC-23-08 | API tests against PostgreSQL | Automated | AC 1–3 |
| TC-23-09 | Guests are not listed on the leaderboard | Manual · Blocked until PBI-31 | AC 3 · §6.1-5 |

## TC-23-01 · The first visit creates a guest and a device key cookie

- **Covers:** AC 1 · GDD §6.1-1 (a real account from the first moment; that the game shows no login screen can only
  be seen once the client calls these routes, PBI-24)
- **Type:** Manual
- **Preconditions:** Every private window closed; a new one on the staging site; the `api` helper pasted in the
  Console.
- **Steps:**
  1. Run `await api('POST', '/api/auth/guest')`.
  2. Open Application → Cookies → the staging site.
- **Expected:** Step 1: status 201, body `{"user":{"id":"<uuid>","username":null,"guest":true}}`. Step 2: a cookie
  `device_key` with a 43-character value, Path `/api`, HttpOnly ✓, Secure ✓, SameSite `Lax`, expiring about 400 days
  from today. `document.cookie` in the Console does not show it.

## TC-23-02 · The device key brings back the same account

- **Covers:** AC 1 · GDD §6.1-1 (progress saved from the first moment)
- **Type:** Manual
- **Preconditions:** TC-23-01 done in this window.
- **Steps:**
  1. `const s = (await api('POST', '/api/session')).body`
  2. `await api('PUT', '/api/save', { sessionId: s.sessionId, baseVersion: s.version, save: { ...s.save, eggs: 123 } })`
  3. Reload the page, paste `api` again and run `(await api('POST', '/api/session')).body.save.eggs`.
- **Expected:** Step 1: status 200 with `version` 1, `save.eggs` 0, `offline` null and `flagged` false. Step 2: status
  200, `{"version":2,"savedAt":…,"flagged":false}` with `savedAt` a few seconds after `s.savedAt`: both are the
  server's clock, so they do not depend on the time set on the device (§5.2). Step 3: 123: the cookie found the same
  account and its cloud save.

## TC-23-03 · Opening the game replaces the session; the old one cannot save

- **Covers:** AC 2 · GDD §6.2-1
- **Type:** Manual
- **Preconditions:** A window with a guest (TC-23-01).
- **Steps:**
  1. `const a = (await api('POST', '/api/session')).body` (device A opens the game)
  2. `const b = (await api('POST', '/api/session')).body` (the same account opens it again: device B)
  3. `await api('PUT', '/api/save', { sessionId: a.sessionId, baseVersion: b.version, save: b.save })`
  4. `await api('PUT', '/api/save', { sessionId: b.sessionId, baseVersion: b.version, save: b.save })`
- **Expected:** Step 2 returns a different `sessionId` than step 1. Step 3: status 409,
  `{"error":{"code":"SESSION_REPLACED",…}}`, the answer the client turns into "Game opened on another device".
  Step 4: status 200 with `version` one higher than `b.version`.

## TC-23-04 · "Continue here" takes the session back with the latest save

- **Covers:** AC 2 · GDD §6.2-1 ("Continue here" loads the last cloud save)
- **Type:** Manual
- **Preconditions:** A window with a guest (TC-23-01).
- **Steps:**
  1. `const b = (await api('POST', '/api/session')).body` (device B plays)
  2. `const egg = { ...b.save, eggs: 777 }`, then
     `await api('PUT', '/api/save', { sessionId: b.sessionId, baseVersion: b.version, save: egg })`
  3. `const c = (await api('POST', '/api/session')).body` ("Continue here" on device A)
  4. `await api('PUT', '/api/save', { sessionId: b.sessionId, baseVersion: c.version, save: c.save })`
- **Expected:** Step 2: 200. Step 3: 200 with `save.eggs` 777, the latest cloud save. Step 4: 409 `SESSION_REPLACED`:
  now B is the old device.

## TC-23-05 · A save on an old version is refused

- **Covers:** AC 2 · GDD §6.2-2 (only a save on the latest version is accepted)
- **Type:** Manual
- **Preconditions:** A window with a guest.
- **Steps:**
  1. `const s = (await api('POST', '/api/session')).body`
  2. `await api('PUT', '/api/save', { sessionId: s.sessionId, baseVersion: s.version, save: s.save })`
  3. Run step 2 again unchanged.
- **Expected:** Step 2: 200. Step 3: 409 `{"error":{"code":"STALE_VERSION",…}}`: the same base version cannot be saved
  twice.

## TC-23-06 · Without a device key the routes answer 401

- **Covers:** AC 1 · API contract (401 UNAUTHENTICATED)
- **Type:** Manual
- **Preconditions:** Every private window closed, then a new one, without calling `/api/auth/guest` (or delete the
  `device_key` cookie in Application → Cookies).
- **Steps:**
  1. `await api('POST', '/api/session')`
  2. `await api('PUT', '/api/save', {})`
- **Expected:** Both 401 with `{"error":{"code":"UNAUTHENTICATED",…}}`. (The client then creates a guest, as in the
  "Opening the game" flow of docs/api.md.)

## TC-23-07 · Guests cannot use the friend routes

- **Covers:** AC 3 · GDD §6.1-5 (guests cannot add friends)
- **Type:** Manual
- **Preconditions:** A window with a guest (TC-23-01).
- **Steps:**
  1. `await api('POST', '/api/friends/requests', { username: 'someone' })`
  2. `await api('GET', '/api/friends')`
  3. `await api('GET', '/api/leaderboard/friends')`
- **Expected:** All three 403 with `{"error":{"code":"GUEST_NOT_ALLOWED",…}}`.

## TC-23-08 · API tests against PostgreSQL

- **Covers:** AC 1–3, the error answers, and saves sent at the same moment
- **Type:** Automated (`apps/api/src/account-routes.int.test.ts`, run by `npm run test:integration` in `ci`; unit tests
  in `account-routes.test.ts`, `review-fixes.test.ts`, `prisma-store.test.ts`)
- **Expected:** The tests pass in `ci`: among them, two saves on one version give one 200 and one `STALE_VERSION`, and
  the database stores only the SHA-256 of the device key.

## TC-23-09 · Guests are not listed on the leaderboard

- **Covers:** AC 3 · GDD §6.1-5 (guests do not appear on the leaderboard)
- **Type:** Manual · **Blocked until PBI-31** (there is no leaderboard yet)
- **Preconditions:** The global leaderboard of PBI-31 is on staging; a guest whose save has more XP than the lowest
  listed player.
- **Steps:**
  1. In the guest's window: `await api('GET', '/api/leaderboard')`.
- **Expected:** The guest's id is not among the entries and `me` is `null` (docs/api.md, Leaderboard). The server can
  tell a guest by the `guest` column of `users`, added by this PBI.
