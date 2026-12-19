# PBI-27 · Test cases: Password reset by email

PBI: #87 · Tasks: #306 (planning), #307 (plan review), #308 (execution) · Design doc: [§6.1](../../game-design.md#61-hesaplar-ve-giriş) · API: [docs/api.md](../../api.md)

Written by: Codex at the user's request, 2026-11-17 · Reviewed by: independent AI reviewer (Codex sub-agent), 2026-11-17; three findings addressed and final plan approved. Human teammate approval is not claimed. This document is a plan; no manual staging case is marked Pass here.

## Acceptance criteria

- **AC 1:** A request sends a one-time, expiring reset link through a free-tier-capable email provider (Resend in this implementation).
- **AC 2:** The link allows a new password; signup has no separate email verification.
- **AC 3:** Requests are rate limited and do not reveal whether an email has an account.

## Environment and concrete policy

Run on the staging deployment containing PR #439's tested commit. The normal staging URL is https://chicknclick.onrender.com; record the actual URL and deployed commit before execution. An unmerged branch is not automatically on staging. Confirm GET /api/health/db returns 200 with {"status":"ok"}. Allow the free API to wake before starting timed cases.

The API needs RESEND_API_KEY, PASSWORD_RESET_FROM (verified sender), and PASSWORD_RESET_URL (this deployment's HTTPS web root without query/fragment). Use dedicated test inboxes you control and the Resend delivery log; disable click tracking. Record only whether configuration exists, never key values. Without a feature deployment, working provider configuration or inbox access, affected cases are **Blocked**, not Pass. Do not run quota or fault-injection cases against production or other players' accounts.

Current values come from packages/shared/src/password-reset.ts, not new design decisions in this plan:

| Policy | Current expected value |
| --- | --- |
| Token | 32 random bytes, 43 base64url characters; only SHA-256 digest stored |
| Link lifetime | 1,800,000 ms = 30 minutes; invalid at expiry |
| Request IP limit | 10 requests per IP per 3,600,000 ms = 1 hour; request 11 returns 429 |
| Email delivery limit | 3 per normalized email per hour, across IPs; further requests still return 204 |
| Confirmation IP limit | 20 attempts per IP per hour; attempt 21 returns 429 |
| Password | At least 8 characters, at most 72 UTF-8 bytes; bcrypt cost 10 |

Compare these values with the shared file at the recorded commit. If they change, update the expected values before executing. HTTP status codes and English UI text below come from docs/api.md and the implementation; the 31-minute wait in TC-27-06 is a test margin beyond the 30-minute rule.

Use Chrome and Firefox private windows on desktop for TC-27-01–TC-27-10. Repeat the new-password form flow TC-27-02 and TC-27-09 on a phone, recording browser/OS and screen size. TC-27-11–TC-27-14 are automated/review evidence, not invented manual passes.

### Isolation, helpers and evidence

Each manual case starts with a fresh fixture and unused controlled inbox, except where its steps explicitly reuse the same account/token. Clearing cookies or opening a private window does **not** reset IP/email counters. Cases TC-27-01–TC-27-10 must run with fresh server-side quota windows: wait an hour since the preceding window or have the owner restart only an isolated test API instance to clear its in-memory counters. Do not change the device clock. For email-limit tests use the same running API instance and two genuine client networks; do not spoof forwarded headers on public staging. Repeat browser cases in separate quota windows.

The production UI does not yet provide signup/login/reset-request screens. Use the Console helper below for these API actions; follow the real emailed link for the new-password UI. Define email as a real controlled inbox/alias and missingEmail as an address verified absent from the test database. Choose a unique allowed username (3–16 ASCII letters/digits/underscore, no filtered word). Use only disposable test passwords. Re-paste the helpers and fixture values in each new document, private profile or browser; Console bindings do not survive navigation. Before opening a link, retain its token only in local temporary notes and save any non-secret save snapshot locally for comparison. Do not register an existing fixture again when re-establishing helpers.

~~~js
const email = 'REPLACE_WITH_CONTROLLED_TEST_INBOX';
const missingEmail = 'REPLACE_WITH_ABSENT_TEST_ADDRESS';
const username = 'REPLACE_WITH_UNIQUE_NAME';
const oldPassword = 'Farm-old-123';
const newPassword = 'Farm-new-456';
async function api(method, path, body) {
  const response = await fetch(path, {
    method, credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, text, data: text ? JSON.parse(text) : null,
    cacheControl: response.headers.get('cache-control') };
}
const register = () => api('POST', '/api/auth/register', { email, username, password: oldPassword });
const login = (password) => api('POST', '/api/auth/login', { login: email, password });
const reset = (address = email) => api('POST', '/api/auth/password-reset', { email: address });
const confirm = (token, password = newPassword) => api('POST', '/api/auth/password-reset/confirm', { token, password });
~~~

Unless a case says otherwise, register the fixture once (201, user.guest=false) and save its user ID locally for cleanup. Keep the emailed URL/token only in local test notes while needed: it is a credential. Never paste tokens, cookies, passwords or API keys into screenshots, commits, issue comments or the run report. Redact links and Network payloads in evidence. Record HTTP statuses, error codes, delivery message IDs and server timestamps instead. Remove disposable accounts through the test database owner's approved cleanup process; account deletion is outside this PBI.

An empty success means status 204, empty text, no new Set-Cookie, and Cache-Control: no-store. Check cookies in Network headers, since JavaScript cannot read Set-Cookie. Errors have {"error":{"code":"…","message":"…"}}; compare status/code, not unspecified message wording. Unexpected pre-existing quota or external outage is Blocked; a reproducible feature mismatch is Fail and needs a TC-prefixed bug issue per ../README.md. Record results in docs/tests/runs/<date>-PBI-27.md using the run template, including URL/commit, browser/device, tester and each case's Pass/Fail/Blocked/Skipped result.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-27-01 | Request sends a trusted reset email | Manual | AC 1, AC 3 · §6.1 |
| TC-27-02 | Emailed form changes password and preserves progress | Manual | AC 2 · §6.1 |
| TC-27-03 | Signup works without email verification | Manual | AC 2 · §6.1 |
| TC-27-04 | A link works once only | Manual | AC 1 · §6.1 |
| TC-27-05 | New request invalidates the previous link | Manual | AC 1 · §6.1 |
| TC-27-06 | Expired link is refused | Manual | AC 1 · §6.1 |
| TC-27-07 | Known/unknown addresses and email limits look identical | Manual | AC 3 · §6.1 |
| TC-27-08 | Request and confirmation IP limits | Manual | AC 3 · API contract |
| TC-27-09 | Password validation and API error answers | Manual | AC 2 · API contract |
| TC-27-10 | Delivery failure does not disclose an account | Manual | AC 1, AC 3 · API contract |
| TC-27-11 | Exact time boundaries and concurrency | Automated | AC 1, AC 3 · shared policy |
| TC-27-12 | Stored credentials and passwordless accounts | Automated + Review | AC 1, AC 2 · §6.1 |
| TC-27-13 | Rules have one shared source and no input mutation | Review | AC 1–3 · §6.1 |
| TC-27-14 | Test sensitivity and complete error-code coverage | Review | AC 1–3 · API contract |

## TC-27-01 · Request sends a trusted reset email

- **Covers:** AC 1, AC 3 · GDD §6.1
- **Type:** Manual
- **Preconditions:** Registered fixture, configured Resend, inbox/log access, fresh quotas.
- **Steps:**
  1. Record request time; run await reset(email.toUpperCase()).
  2. Inspect the Network response, Resend delivery log and inbox/spam folder. Record the message ID and delivery timestamp.
  3. Inspect the message subject, sender and destination URL without consuming the link.
- **Expected:** Empty 204. Exactly one reset message is submitted for the normalized email. Subject is "Reset your Chicken Farm password"; sender equals PASSWORD_RESET_FROM. Link origin/path equals PASSWORD_RESET_URL, with #resetToken=<43 base64url characters>. No token appears in the URL query. Message says the link expires in 30 minutes and works once. Resend reports delivery and the controlled inbox receives the message; provider acceptance alone is not an inbox-delivery Pass. Observe for up to 5 minutes after the request (an execution budget, not a product SLA). Missing deployment/configuration/inbox access or a documented provider outage is Blocked. With prerequisites verified and no known outage, a reproducible missing delivery at the observation cutoff is Fail; record message status/timestamps and investigate via a TC-prefixed bug rather than silently waiting or passing.

## TC-27-02 · Emailed form changes password and preserves progress

- **Covers:** AC 2 · GDD §6.1
- **Type:** Manual (repeat on phone)
- **Preconditions:** Fresh fixture and quotas; use one desktop tab as the original authenticated device.
- **Steps:**
  1. Run const opened = await api('POST', '/api/session'); then const saved = { ...opened.data.save, eggs: 123, xp: 456, settings: { sound: false, music: false, hints: true } }; submit await api('PUT', '/api/save', { sessionId: opened.data.sessionId, baseVersion: opened.data.version, save: saved }).
  2. Save the non-secret saved snapshot locally for later comparison. Request one reset email; keep the token only in temporary local notes and open its actual link in a separate private browser/profile. Use newPassword in "New password" and press "Set new password".
  3. Inspect the URL, confirmation Network response and success view. On the original device call POST /api/session before logging in again.
  4. In each target document/profile, re-paste the helpers with the same fixture email and passwords (do not re-register). Run await login(oldPassword), then await login(newPassword), then POST /api/session on the successfully logged-in device.
- **Expected:** Step 1: both APIs return 200. Link opens "Reset password" form and removes the fragment from the visible URL/history entry before confirmation. Submission returns empty 204; status reads "Password changed. Sign in again with your new password." Input disappears; "Return to Chicken Farm" points to /. Original device returns 401 UNAUTHENTICATED. Old password returns 401 INVALID_CREDENTIALS; new password returns 200 with the same user ID. Loaded save equals saved, including eggs=123, xp=456 and the three settings. On phone the labelled password field, submit button and status are usable without horizontal clipping.

## TC-27-03 · Signup works without email verification

- **Covers:** AC 2 · GDD §6.1
- **Type:** Manual
- **Preconditions:** New controlled email/username; no prior messages; fresh signup/login quotas. Do not call reset in this case.
- **Steps:**
  1. Run register(); immediately call POST /api/session.
  2. In a separate private window use the same email and oldPassword with POST /api/auth/login.
  3. Inspect provider logs filtered to the fixture email and this case's timestamps.
- **Expected:** Signup returns 201 with guest=false and a device_key cookie. Session and separate-device login both return 200 without clicking any email or supplying verification data. No verification/reset message is submitted by signup. No pending-verification state blocks either API.

## TC-27-04 · A link works once only

- **Covers:** AC 1 · GDD §6.1
- **Type:** Manual
- **Preconditions:** Fresh fixture; one delivered link younger than 30 minutes. Preserve its token locally before opening; do not attach it to evidence.
- **Steps:**
  1. Complete the form successfully once with newPassword.
  2. Reopen the same original email link; submit another valid test password.
  3. Confirm login with newPassword still succeeds and the second proposed password fails.
- **Expected:** First confirmation: empty 204. Replay: 401 INVALID_CREDENTIALS and UI text "This link has expired or was already used. Request a new one." First new password returns 200 at login; second proposed password returns 401 INVALID_CREDENTIALS.

## TC-27-05 · New request invalidates the previous link

- **Covers:** AC 1 · GDD §6.1
- **Type:** Manual
- **Preconditions:** Fresh fixture; no earlier email requests in its hourly window.
- **Steps:**
  1. Request and receive link A. Without using it, request and receive link B for the same email.
  2. Call confirm(tokenA), then confirm(tokenB) before B expires.
- **Expected:** Both requests return empty 204; provider submits two messages. A and B differ. A returns 401 INVALID_CREDENTIALS; B returns empty 204 and newPassword can log in with 200. A's failed attempt does not consume B.

## TC-27-06 · Expired link is refused

- **Covers:** AC 1 · GDD §6.1
- **Type:** Manual
- **Preconditions:** Fresh fixture; delivered unused token; record server/request timestamp. Keep the API clock unchanged.
- **Steps:**
  1. Wait at least 31 real minutes after the completed request; allow the API to wake if needed.
  2. Open the original email link and submit newPassword; inspect confirmation response.
  3. Try login with oldPassword.
- **Expected:** Confirmation returns 401 INVALID_CREDENTIALS and UI displays "This link has expired or was already used. Request a new one." Old password still returns 200. Exact 30-minute and just-before-expiry boundaries are separately checked in TC-27-11; browser clock changes do not substitute for waiting.

## TC-27-07 · Known/unknown addresses and email limits look identical

- **Covers:** AC 3 · GDD §6.1
- **Type:** Manual
- **Preconditions:** Fresh quotas, registered fixture, missingEmail confirmed absent. Same running API instance, two real networks A/B; no restarts during the case.
- **Steps:**
  1. From network A request the fixture email, its uppercase spelling, and missingEmail; wait for the two fixture messages to be observed in provider logs.
  2. From network B request the fixture email once (third delivery), then its uppercase spelling again (fourth request). Inspect provider logs after all requests settle.
  3. From network B request missingEmail again. After the hourly windows have elapsed, make one more fixture request.
- **Expected:** Every request returns the same empty 204/no cookie/no-store response; none says account found/missing/throttled. The first three fixture requests generate exactly three provider submissions; the fourth generates none even from a different network and different email case. missingEmail generates none. The request after the hour generates one additional reset email. Do not claim timing equality from a few manual samples; backend response ordering is checked by code review.

## TC-27-08 · Request and confirmation IP limits

- **Covers:** AC 3 · docs/api.md
- **Type:** Manual
- **Preconditions:** Fresh isolated test API instance or genuine unused server-side quota windows. One fixed public client IP; no concurrent testers. Use only an absent email. Request and confirmation counters are separate.
- **Steps:**
  1. Send 10 reset requests for missingEmail, recording each response; send request 11.
  2. Send 20 confirmations with { token: 'bad', password: newPassword }; send attempt 21.
  3. After at least one real hour from each window's first attempt, retry once on each endpoint without changing the client IP.
- **Expected:** Requests 1–10: empty 204; request 11: 429 RATE_LIMITED. Confirmation attempts 1–20: 400 INVALID_REQUEST; attempt 21: 429 RATE_LIMITED. After the hour: request is empty 204; malformed confirmation is 400 INVALID_REQUEST again. No emails are submitted for missingEmail. Opening another tab/private window alone does not lift a limit.

## TC-27-09 · Password validation and API error answers

- **Covers:** AC 2 · docs/api.md
- **Type:** Manual (repeat the form check on phone)
- **Preconditions:** Fresh fixture/quotas, valid unused delivered token. Keep confirmation attempts below 20. Helpers use the staging origin.
- **Steps:**
  1. Request reset with {}, then { email: 'not-an-email' }.
  2. Confirm with {}; with a 43-character token of exclamation marks and newPassword; with 'a'.repeat(43) and newPassword.
  3. Using the real token, try 'x'.repeat(7), 'x'.repeat(73), then '😀'.repeat(19) through confirm().
  4. Keep the token in temporary local notes before opening the email link. Submit the 7-character password via the form. Re-paste the helpers with the same fixture values in this document, then submit '😀'.repeat(18) through confirm() using that retained token.
  5. For each reset endpoint, send malformed JSON using fetch with Content-Type application/json and body '{'. Request GET /api/auth/password-reset/confirm with no credentials.
- **Expected:** Step 1: 400 INVALID_REQUEST twice. Step 2: 400 INVALID_REQUEST for missing fields and illegal token, 401 INVALID_CREDENTIALS for a well-formed unknown token. Step 3: 400 INVALID_REQUEST for 7 characters, 73 ASCII bytes and 76 UTF-8 bytes. Step 4: form displays "Use at least 8 characters and at most 72 UTF-8 bytes." and sends no confirmation; 18 emoji = 72 UTF-8 bytes is accepted with empty 204. Earlier invalid attempts did not consume the token. Step 5: malformed JSON returns 400 INVALID_REQUEST; GET returns 404 NOT_FOUND and never changes a password. No error response sets a new device cookie.

## TC-27-10 · Delivery failure does not disclose an account

- **Covers:** AC 1, AC 3 · docs/api.md
- **Type:** Manual
- **Preconditions:** Dedicated isolated test deployment only; owner can temporarily configure a non-working test Resend key and restore it. No real players or active mail tasks. Fresh registered fixture/quotas and missingEmail. Record configuration validity only, not the key.
- **Steps:**
  1. With the intentionally failing provider configuration, request the fixture email and missingEmail.
  2. Inspect responses, sanitized API logs and login using oldPassword.
  3. Owner restores the valid test provider configuration; on fresh quotas request a new link and verify inbox delivery.
- **Expected:** Both requests return identical empty 204 without provider/database/account details. Known-account delivery failure logs only "Password reset delivery failed."; no raw token or email is in that log entry. oldPassword login returns 200 because requesting a reset never changes the password. After restoration, a new request again delivers a usable email. If controlled fault injection is unavailable, mark Blocked and attach the automated provider-failure test result; do not corrupt shared staging credentials.

## TC-27-11 · Exact time boundaries and concurrency

- **Covers:** AC 1, AC 3 · shared policy, API contract
- **Type:** Automated (apps/api/src/password-reset.test.ts; apps/api/src/test/password-reset-contract.ts; apps/api/src/password-reset.int.test.ts; apps/api/src/password-reset-review.test.ts)
- **Preconditions:** CI test PostgreSQL, migrations applied; provider fetch intercepted.
- **Steps:** Run unit/coverage and API integration suites on the recorded commit; inspect the named PBI-27 tests.
- **Expected:** At TTL minus 1 ms, confirmation succeeds with 204; at TTL it returns 401 INVALID_CREDENTIALS. Two concurrent confirmations yield exactly one 204 and one 401. Counters accept requests again exactly at the shared hourly boundary. A login paused across successful recovery returns 401 and no new device cookie. All named tests pass; CI failure is not a manual Pass.

## TC-27-12 · Stored credentials and passwordless accounts

- **Covers:** AC 1, AC 2 · GDD §6.1
- **Type:** Automated (apps/api/src/password-reset-store.test.ts; apps/api/src/password-reset.int.test.ts; apps/api/src/password-routes.int.test.ts) plus source Review for reset-generated token/password hashing
- **Preconditions:** Isolated CI PostgreSQL with migration/schema checks.
- **Steps:** Run store query assertions and PostgreSQL tests, including email-bearing guest/Google-only users, atomic consumption and stale-hash device admission. Separately trace password-reset-routes.ts: raw random token goes to mailer, hashDeviceKey(token) goes to issuePasswordReset, and bcrypt.hash(password, PASSWORD_RULES.bcryptCost) supplies consumePasswordReset. Inspect prisma-store.ts and schema.prisma to confirm only tokenHash/passwordHash are persisted.
- **Expected:** Review portion: the source trace stores SHA-256 token digests and bcrypt password hashes, never raw token/plaintext. Do not describe this as a direct runtime comparison of the emailed token and stored reset-generated hash: existing store tests use literal hash fixtures. Automated portion: Guest/Google-only rows with no password receive no mail and no reset row even when email is present. Consuming the token deletes its row and old device keys, clears activeSessionId and preserves the save; stale password hashes cannot create a new device key.

## TC-27-13 · Shared rules and input immutability

- **Covers:** AC 1–3 · GDD §6.1
- **Type:** Review
- **Preconditions:** PR diff, shared policy and docs/api.md at the recorded commit.
- **Steps:** Trace TTL/token sizes/limits/password constraints to packages/shared. Inspect new shared functions, store input handling, signup flow, trusted email URL and request response ordering.
- **Expected:** Shared helpers take values/time as arguments and have no I/O/randomness/input mutation. Password account inputs are copied before storage. Signup has no verification gate. Reset uses the fixed configured HTTPS origin, not caller Host headers; the token is a fragment removed on load. The generic request response is sent before account lookup/provider delivery. Single-instance in-memory limiter and best-effort delivery limitations are documented.

## TC-27-14 · Test sensitivity and error-code coverage

- **Covers:** AC 1–3 · docs/api.md
- **Type:** Review (evidence: ../runs/2026-11-17-PBI-27-test-review.md)
- **Preconditions:** Tests, review evidence and current green CI/SonarQube.
- **Steps:** Map each criterion/error to tests; inspect controlled rule-violation results and the strengthened non-default-save/passwordless-account checks. Confirm source mutations were restored.
- **Expected:** Each AC has positive/negative evidence. Error assertions check both HTTP status and code for 400 INVALID_REQUEST, 401 INVALID_CREDENTIALS and 429 RATE_LIMITED; extra guards cover GET 404, revoked-device 401 and bare unexpected 500. All 17 selected rule violations caused assertion failures; no deliberate mutation remains in source. This is targeted sensitivity evidence, not a claim to prove every possible defect absent. Real provider/staging/browser execution remains an independent requirement in #308.
