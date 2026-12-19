# PBI-26 · Test cases: Google sign-in

PBI: #85 · Design doc: §6.1, §6.5 · API: [docs/api.md](../../api.md) · Setup:
[README, Google sign-in](../../../README.md) · Written by: Keray535 (#263) · Reviewed by: Keray535 (#264)

**Scope:** what the server does for Google sign-in (PBI-26 acceptance criteria): the OAuth client of the game is set up,
the first sign-in of a Google account creates an account with a chosen username, later sign-ins log in, and only the
Google account ID is stored. The game has no sign-in screen yet (Epic 4); these cases get the Google ID token in the
browser with Google Identity Services, the same library the screen will use.

**Precondition for TC-26-02 to -06:** the setup of the README section "Google sign-in" is done for staging: an OAuth
client with `https://chicknclick.onrender.com` as an authorized origin, and its Client ID in `GOOGLE_CLIENT_ID` on
Render. TC-26-01 shows whether it is. Without it these cases are **Blocked**. The tester needs a Google account that
has never signed in to the game; while the consent screen is in **Testing**, it must be listed as a test user. Accounts
cannot be deleted before PBI-33, so a Google account can create a game account only once: **every new run needs a
fresh test Google account** (or a maintainer removes the row).

**Order:** TC-26-01, TC-26-05 (its steps create no account), TC-26-02, -03, -04, -06. A `429 RATE_LIMITED` (new
accounts share 10 an hour per network with guests and sign-ups; 20 logins per 15 minutes) is recorded as **Blocked**,
not Fail, as in the PBI-23 cases.

**How to test:** on the staging site in Chrome with the developer tools open, in a new private window (close every
other private window first). Pasting `const` lines twice in one window throws: reload the page first. Paste the `api`
helper of [PBI-23-guest-accounts.md](PBI-23-guest-accounts.md), then
these lines with the Client ID of the README setup (it is not a secret) in `CLIENT_ID`:

```js
const CLIENT_ID = '<the Client ID>.apps.googleusercontent.com';
await new Promise((ok) => {
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.onload = ok;
  s.onerror = () => console.error('The Google script could not load: is it blocked?');
  document.head.append(s);
});
// Shows Google's "Sign in with Google" button at the top of the page; signing in fills `token`
let token;
const box = Object.assign(document.createElement('div'), { style: 'position:fixed;top:8px;left:8px;z-index:99999' });
document.body.append(box);
google.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r) => (token = r.credential) });
google.accounts.id.renderButton(box, { type: 'standard' });
const id = Math.random().toString(36).slice(2, 8);
```

Press the Google button, sign in, then check that `token` holds a long text with two dots (an ID token). It is valid for
one hour; run the steps within that time. If Google shows **Error 400: origin_mismatch**, the staging address is not an
authorized origin of the client (or was added minutes ago and is still spreading): TC-26-01 fails. **Access blocked**
or `access_denied` means the Google account is not a test user: record the cases as Blocked.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-26-01 | Google sign-in is set up on staging (production: Blocked) | Manual | AC 1 · README |
| TC-26-02 | The first sign-in asks for a username, then creates the account | Manual | AC 2 · §6.1 |
| TC-26-03 | A later sign-in logs in to the same account | Manual | AC 2 · §6.1 |
| TC-26-04 | Signing in on a second device keeps the first logged in | Manual | AC 2 · docs/api.md |
| TC-26-05 | Usernames at the first sign-in follow the rules | Manual | AC 2 · §6.1 |
| TC-26-06 | A forged token is refused | Manual | AC 2 · API contract |
| TC-26-07 | Only the Google account ID is stored | Automated | AC 3 · §6.5 |
| TC-26-08 | The token check and the API tests | Automated | AC 1–3 |

## TC-26-01 · Google sign-in is set up on staging (production: Blocked)

- **Covers:** AC 1 · README "Google sign-in" (OAuth client, authorized origin, `GOOGLE_CLIENT_ID`)
- **Type:** Manual. The production domain does not exist yet (#150): that half is **Blocked** until it does.
- **Preconditions:** A window with `api` pasted.
- **Steps:**
  1. `await api('POST', '/api/auth/google', { idToken: 'not-a-token' })`
  2. In the Google Cloud console of the team: APIs & Services → Credentials → the web client of the game, then OAuth
     consent screen.
- **Expected:** Step 1: 401 `INVALID_CREDENTIALS`: the server has a Client ID and checks tokens. (503
  `GOOGLE_UNAVAILABLE` means `GOOGLE_CLIENT_ID` is not set on Render: record this case as Fail and the next ones as
  Blocked.) Step 2: the authorized JavaScript origins list `https://chicknclick.onrender.com` (and the production
  domain once it exists); the consent screen asks only for `openid` and is published (**In production**) before real
  players use it; while it is in **Testing** only test users can sign in.

## TC-26-02 · The first sign-in asks for a username, then creates the account

- **Covers:** AC 2 · GDD §6.1
- **Type:** Manual
- **Preconditions:** TC-26-01 passed; `token` filled by a Google account that has never signed in to the game.
- **Steps:**
  1. `await api('POST', '/api/auth/google', { idToken: token })`
  2. `await api('POST', '/api/auth/google', { idToken: token, username: 'G_' + id })`
  3. `(await api('POST', '/api/session')).status`
- **Expected:** Step 1: 400 `USERNAME_REQUIRED`, no `device_key` cookie. Step 2: 201
  `{"user":{"id":"<uuid>","username":"G_<id>","guest":false}}` and a `device_key` cookie (Application → Cookies).
  Step 3: 200.

## TC-26-03 · A later sign-in logs in to the same account

- **Covers:** AC 2 · GDD §6.1 (later sign-ins log in)
- **Type:** Manual
- **Preconditions:** TC-26-02 done in this window.
- **Steps:**
  1. `await api('POST', '/api/auth/google', { idToken: token })`
  2. `await api('POST', '/api/auth/google', { idToken: token, username: 'Someone_else' })`
- **Expected:** Both 200 with the same `id` and `"username":"G_<id>"` as in TC-26-02: an existing account logs in and
  keeps its name.

## TC-26-04 · Signing in on a second device keeps the first logged in

- **Covers:** AC 2 · docs/api.md (each device has its own key)
- **Type:** Manual
- **Preconditions:** TC-26-02 done in a private window (device A), still open.
- **Steps:**
  1. In Edge or another Chrome profile (device B), repeat the setup of "How to test" and sign in with the same Google
     account, then `await api('POST', '/api/auth/google', { idToken: token })`.
  2. On B and on A: `(await api('POST', '/api/session')).status`
- **Expected:** Step 1: 200 with the same user id, and B gets its own `device_key` cookie (Application → Cookies).
  Step 2: 200 on both devices: each device's key still logs it in (`/api/session` starts a new session for whoever
  calls it, so the one called last is the active one).

## TC-26-05 · Usernames at the first sign-in follow the rules

- **Covers:** AC 2 · GDD §6.1 (3–16 of a–z, 0–9, _; unique ignoring case; the profanity list)
- **Type:** Manual
- **Preconditions:** Run right after TC-26-01, before TC-26-02, with the `token` of the new test Google account: none
  of these steps creates an account, so the same Google account can be used for TC-26-02 next. One password account
  made in the Console with
  `const taken = { email: 'p' + id + '@example.com', username: 'Taken_' + id, password: 'correct horse' }` and
  `await api('POST', '/api/auth/register', taken)`.
- **Steps:** run `await api('POST', '/api/auth/google', { idToken: token, username: NAME })` with each NAME:
  1. `'ab'`
  2. `'xShitx'`
  3. `('Taken_' + id).toUpperCase()`
- **Expected:** Steps 1 and 2: 400 `INVALID_REQUEST`. Step 3: 409 `USERNAME_TAKEN`: Google and password accounts share
  one set of usernames, ignoring case. None of them created an account: TC-26-02 step 1 still answers
  `USERNAME_REQUIRED`.

## TC-26-06 · A forged token is refused

- **Covers:** AC 2 · API contract (401 INVALID_CREDENTIALS)
- **Type:** Manual
- **Preconditions:** TC-26-01 passed; `token` filled.
- **Steps:**
  1. `await api('POST', '/api/auth/google', { idToken: token.slice(0, -4) + 'AAAA', username: 'Forged_' + id })`
  2. `await api('POST', '/api/auth/google', { idToken: 'eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.' })`
  3. `await api('POST', '/api/auth/google', {})`
- **Expected:** Steps 1 and 2: 401 `INVALID_CREDENTIALS` and no cookie: a changed signature and an unsigned token
  (`alg: none`) are not accepted. Step 3: 400 `INVALID_REQUEST`.

## TC-26-07 · Only the Google account ID is stored

- **Covers:** AC 3 · GDD §6.5 (data kept to a minimum)
- **Type:** Automated (`apps/api/src/google-routes.int.test.ts`: "stores no email, name, picture or password for a
  Google account")
- **Expected:** A Google account's row has `google_id` and the username, `email` and `password_hash` are null, and the
  `users` table has no other Google column; the test passes in `ci`.

## TC-26-08 · The token check and the API tests

- **Covers:** AC 1–3, including a token for another client, another issuer, an expired one, one without an expiry,
  Google's keys unreachable (503), and the first sign-in sent twice at the same moment
- **Type:** Automated (`apps/api/src/google.test.ts`, `google-routes.test.ts`, `google-routes.int.test.ts` in
  `npm run test:integration`)
- **Expected:** The tests pass in `ci`.
