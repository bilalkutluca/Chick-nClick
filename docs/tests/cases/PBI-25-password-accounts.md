# PBI-25 · Test cases: Password sign-up and login

PBI: #84 · Design doc: §6.1 · API: [docs/api.md](../../api.md) · Written by: Keray535 (#256) · Reviewed by:
Keray535 (#257)

**Scope:** what the server does for a password account (PBI-25 acceptance criteria): sign-up with an email, a
username by the rules of §6.1 and a password stored only as a bcrypt hash, and login with the email or the username.
The game has no sign-up or login screen yet (Epic 4); linking a guest to a password is PBI-28 and the password
reset PBI-27.

**How to test:** like the PBI-23 cases: on the staging site (https://chicknclick.onrender.com) in Chrome, with the
developer tools open. Close every private window first and use a new one for each case, except TC-25-06, which
continues in the window of TC-25-05. Paste the `api` helper of
[PBI-23-guest-accounts.md](PBI-23-guest-accounts.md) into the Console, then these lines. `n('T_')` makes a name that
no earlier run used, the same one within a case; `mail('t')` makes an email the same way:

```js
const id = Math.random().toString(36).slice(2, 8);
const n = (prefix) => prefix + id;
const mail = (prefix) => `${prefix}${id}@example.com`;
const signUp = (email, username, password = 'correct horse') =>
  api('POST', '/api/auth/register', { email, username, password });
const logIn = (login, password = 'correct horse') => api('POST', '/api/auth/login', { login, password });
```

Limits per network (IP): 10 new accounts an hour (refused sign-ups do not count, #421), 20 logins per 15 minutes,
and 10 failed logins per account per 15 minutes. A full run creates 6 accounts and makes 9 logins. A
`429 RATE_LIMITED` is recorded as **Blocked**, not Fail: wait and run the case again. Rarely the random part
contains a word of the profanity list (for example `amk`); a 400 where 201 is expected is then not a bug: open a
new window and run the case again.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-25-01 | Sign-up creates a permanent account with a device key | Manual | AC 1 · §6.1 |
| TC-25-02 | Sign-up needs an email and a valid password | Manual | AC 1 · §6.1 |
| TC-25-03 | Usernames follow the rules and the profanity list | Manual | AC 2 · §6.1 |
| TC-25-04 | Usernames and emails are unique ignoring case | Manual | AC 2 · §6.1 |
| TC-25-05 | Login works with the email or the username, in any case | Manual | AC 3 · §6.1 |
| TC-25-06 | A wrong password or an unknown name gets the same answer | Manual | AC 3 · API contract |
| TC-25-07 | Logging in on a second device keeps the first logged in | Manual | AC 3 · docs/api.md |
| TC-25-08 | Passwords are stored only as bcrypt hashes | Automated | AC 1 · §6.1 |
| TC-25-09 | API tests against PostgreSQL | Automated | AC 1–3 |

## TC-25-01 · Sign-up creates a permanent account with a device key

- **Covers:** AC 1 · GDD §6.1
- **Type:** Manual
- **Preconditions:** A new private window with the helpers pasted.
- **Steps:**
  1. `await signUp(mail('t'), n('T_'))`
  2. Open Application → Cookies, then run `(await api('POST', '/api/session')).status`.
- **Expected:** Step 1: 201, `{"user":{"id":"<uuid>","username":"T_<id>","guest":false}}`. Step 2: a `device_key`
  cookie (HttpOnly, Secure, SameSite Lax, Path `/api`), and the session answers 200: the new account is logged in on
  this device without a separate login.

## TC-25-02 · Sign-up needs an email and a valid password

- **Covers:** AC 1 · GDD §6.1 (email required for password accounts)
- **Type:** Manual
- **Preconditions:** A window with the helpers pasted.
- **Steps:**
  1. `await api('POST', '/api/auth/register', { username: n('N_'), password: 'correct horse' })`
  2. `await signUp('not-an-email', n('N_'))`
  3. `await signUp(mail('n'), n('N_'), 'short')`
  4. `await signUp(mail('n'), n('N_'), 'ş'.repeat(40))`
  5. `await signUp(mail('n'), n('N_'), '12345678')`
- **Expected:** Steps 1–4: 400 `{"error":{"code":"INVALID_REQUEST",…}}` (no email; not an email; under 8 characters;
  40 characters but 80 bytes, more than the 72 bcrypt reads). Step 5: 201 with a password of exactly 8 characters:
  none of the refused tries created the account.

## TC-25-03 · Usernames follow the rules and the profanity list

- **Covers:** AC 2 · GDD §6.1 (3–16 characters of a–z, 0–9 and underscore; a simple profanity list)
- **Type:** Manual
- **Preconditions:** A window with the helpers pasted.
- **Steps:** run `await signUp(mail('u'), NAME)` with each NAME:
  1. `'ab'`
  2. `'a'.repeat(17)`
  3. `n('ö_')`
  4. `n('x y')`
  5. `n('Shit')`
  6. `n('orospu')`
  7. `id.slice(0, 3)` (exactly 3 characters)
  8. `n('Abc_').padEnd(16, '0')` (exactly 16 characters), with `mail('v')` as the email
- **Expected:** Steps 1–6: 400 `INVALID_REQUEST` (too short, too long, a Turkish letter, a space, an English and a
  Turkish word of the list, in any case). Steps 7 and 8: 201: 3 and 16 characters are allowed.

## TC-25-04 · Usernames and emails are unique ignoring case

- **Covers:** AC 2 · GDD §6.1 ("Ozan" and "ozan" are the same name)
- **Type:** Manual
- **Preconditions:** A window with the helpers pasted.
- **Steps:**
  1. `await signUp(mail('d'), n('Dup_'))`
  2. `await signUp(mail('other'), n('Dup_').toUpperCase())`
  3. `await signUp(mail('d').toUpperCase(), n('Other_'))`
- **Expected:** Step 1: 201. Step 2: 409 `{"error":{"code":"USERNAME_TAKEN",…}}`. Step 3: 409 `EMAIL_TAKEN`.

## TC-25-05 · Login works with the email or the username, in any case

- **Covers:** AC 3 · GDD §6.1
- **Type:** Manual
- **Preconditions:** A window with the helpers pasted; run `await signUp(mail('l'), n('Log_'))` and note the user id
  (the uuid in the answer).
- **Steps:**
  1. `await logIn(mail('l'))`
  2. `await logIn(mail('l').toUpperCase())`
  3. `await logIn(n('Log_'))`
  4. `await logIn(n('log_'))`
- **Expected:** All four 200 `{"user":{"id":"<the id of the sign-up>","username":"Log_<id>","guest":false}}`, each
  with a new `device_key` cookie.

## TC-25-06 · A wrong password or an unknown name gets the same answer

- **Covers:** AC 3 · API contract (401 INVALID_CREDENTIALS; the answer does not tell which names have an account)
- **Type:** Manual
- **Preconditions:** TC-25-05 done in this window.
- **Steps:**
  1. `await logIn(n('Log_'), 'wrong horse')`
  2. `await logIn(n('nobody_'))`
  3. `await logIn(mail('nobody'))`
  4. `await logIn('')`
- **Expected:** Steps 1–3: 401 with the same body
  `{"error":{"code":"INVALID_CREDENTIALS","message":"Wrong login or password."}}` and no `Set-Cookie` header in the
  Network tab. Step 4: 400 `INVALID_REQUEST` (an empty login).

## TC-25-07 · Logging in on a second device keeps the first logged in

- **Covers:** AC 3 · docs/api.md (each device has its own key)
- **Type:** Manual
- **Preconditions:** TC-25-01 done in a private window (device A), still open; note its username `T_<id>`.
- **Steps:**
  1. In Edge, Firefox or another Chrome profile (device B, with its own cookies; Chrome's private windows share
     cookies), open the staging site, paste `api` (Firefox first asks you to type `allow pasting`) and run
     `await api('POST', '/api/auth/login', { login: 'T_<id>', password: 'correct horse' })`.
  2. On B: `(await api('POST', '/api/session')).status`
  3. On A: `(await api('POST', '/api/session')).status`
- **Expected:** Step 1: 200. Steps 2 and 3: 200 each: logging in on B did not log out A.

## TC-25-08 · Passwords are stored only as bcrypt hashes

- **Covers:** AC 1 · GDD §6.1
- **Type:** Automated (`apps/api/src/password-routes.int.test.ts`: "stores the account with a bcrypt hash …")
- **Expected:** The `password_hash` column holds a `$2…$10$` bcrypt hash that `bcrypt.compare` accepts for the
  password and that does not contain it; the test passes in `ci`. (The database cannot be read from the browser.)

## TC-25-09 · API tests against PostgreSQL

- **Covers:** AC 1–3 and the error answers, including two sign-ups with the same name at the same moment
- **Type:** Automated (`apps/api/src/password-routes.int.test.ts` in `npm run test:integration`; unit tests in
  `password-routes.test.ts`, `password-review.test.ts`, `prisma-store.test.ts` and
  `packages/shared/tests/username.test.ts`)
- **Expected:** The tests pass in `ci`.
