# PBI-24 · Test cases: Versioned cloud save and load

PBI: #86 · Sprint 2 · Design doc: §6.2, §7.3 · Written by: Codex · Reviewed by: independent Codex agent (2026-11-17; agent review, not human approval)

Acceptance criteria:

1. Save and load endpoints follow the PBI-04 contract, and the server writes the save time.
2. Every save has a version number; a save that is not based on the latest version is rejected.
3. Saving every 15 seconds works for several players at once.

**References:** [PBI-04 API contract](../../api.md), [save storage ADR](../../decisions/0001-save-storage.md),
`packages/shared/src/api.ts`, `packages/shared/src/save.ts` and `AUTOSAVE_INTERVAL_MS` (15,000 ms).

**Setup for every case:** Use an isolated test deployment with PostgreSQL and an HTTP client that stores
cookies and can keep separate cookie jars (for example, separate API-client sessions). Send JSON with
`Content-Type: application/json`. Use HTTPS so the Secure `device_key` cookie is sent. Do not copy device
keys into the test report. Record the deployment/commit, browser or HTTP-client version, request times,
response status and redacted response bodies in a separate test run. Agent-operated HTTP execution must
be identified as such: it does not establish Chrome/Firefox browser execution. Repeat the browser-based requests
in Chrome and Firefox when running through developer tools.

Create a fresh account for each case with `POST /api/auth/guest` (no body): expect HTTP **201** and keep its
cookie jar. Its stored version is **0**. Do not open the game UI or let another process save on that account:
extra `POST /api/session` calls change the active session and increment the version. A full run needs nine
available guest creations; the staging default is ten per hour per IP. A second full run needs a separate
IP or an expired/reset creation-limit window. Record a quota-exhausted prerequisite as Blocked, not as a
save defect. Send requests directly
to the API; the prototype's local-storage timer is not evidence of a cloud save. These are manual API cases,
not a claim that browser cloud-autosave wiring is already implemented. Offline rewards and plausibility
flagging are covered by PBI-29 and PBI-30; use the initial save with zero clickers, zero upgrades and no feeds
so offline earnings do not change the expected document.

**Baseline document `S0`:** On the first `POST /api/session`, keep the entire returned `save` JSON as `S0`.
Check it against `newSave()` in `packages/shared` before using it. With the current schema its concrete values are:

```json
{
  "schemaVersion": 1,
  "eggs": 0,
  "units": { "chicken": [1, 0, 0, 0, 0, 0, 0, 0, 0, 0], "clicker": [0, 0, 0, 0, 0] },
  "bought": { "chicken": 0, "clicker": 0 },
  "runMaxLevel": { "chicken": 1, "clicker": 0 },
  "feed": { "active": null, "cooldownEndsAt": null },
  "xp": 0,
  "goldenEggs": 0,
  "upgrades": {},
  "prestigePointsTaken": 0,
  "prestigeCount": 0,
  "manualClicks": 0,
  "merges": 0,
  "maxChickenLevel": 1,
  "achievements": [],
  "hintsShown": [],
  "settings": { "sound": true, "music": true, "hints": true }
}
```

Use fresh copies of `S0` when editing requests. Counts and initial values come from `packages/shared`;
if the shared schema changes, update this fixture before execution. Never omit the unchanged save fields.
In the cases below, `sA` means the exact session ID returned by the server, not the literal string `sA`.
The `flagged` field must be a boolean; for these clean baseline/settings-only saves expect **false**.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-24-01 | Load, save and reload the complete document | Manual | AC 1, AC 2 · §6.2, §7.3 |
| TC-24-02 | The server chooses the timestamp | Manual | AC 1 · §6.2, §7.3 |
| TC-24-03 | Reject old, future and oversized base versions | Manual | AC 2 · §6.2-2 |
| TC-24-04 | Only one concurrent write can win a version | Manual | AC 2 · §6.2-2 |
| TC-24-05 | Authentication and schema failures do not write | Manual | AC 1 · §7.3, PBI-04 |
| TC-24-06 | A replaced session is rejected before its version | Manual | AC 1, AC 2 · §6.2-1, §6.2-2 |
| TC-24-07 | Three players save every 15 seconds without mixing data | Manual | AC 3 · §6.2 |

## TC-24-01 · Load, save and reload the complete document

- **Covers:** AC 1, AC 2 · GDD §6.2, §7.3 · PBI-04 session/save contract
- **Type:** Manual
- **Preconditions:** Fresh guest and its cookie jar; no other requests on the account.
- **Steps:**
  1. Send `POST /api/session` with no body. Record `sA`, `savedAt` and `S0`.
  2. Make `S1` by copying `S0` and setting `settings` to
     `{ "sound": false, "music": false, "hints": false }`.
  3. Send `PUT /api/save` with `{ "sessionId": sA, "baseVersion": 1, "save": S1 }`.
  4. Send `POST /api/session` again and record its response.
- **Expected:** Step 1 returns HTTP **200**, a nonempty `sessionId`, `version: 1`, `save: S0`,
  `offline: null`, `flagged: false` and numeric Unix-millisecond `savedAt`. Step 3 returns HTTP **200**
  with exactly `{ "version": 2, "savedAt": <server milliseconds>, "flagged": false }`.
  Step 4 returns HTTP **200**, a different session ID, `version: 3`, `offline: null`, `flagged: false`
  and a save deeply equal to `S1`: all three settings are **false**, eggs/XP/golden eggs remain **0**,
  chickens remain **[1,0,0,0,0,0,0,0,0,0]**, and clickers remain **[0,0,0,0,0]**.
  The load itself accounts for the increment from **2** to **3**; it is not a duplicate write bug.

## TC-24-02 · The server chooses the timestamp

- **Covers:** AC 1 · GDD §6.2, §7.3 · PBI-04 server time convention
- **Type:** Manual
- **Preconditions:** Fresh guest; open its first session (`sA`, version **1**, save `S0`). The test server
  clock is correct. Capture its HTTP `Date` headers and have read-only access to the test database.
  Use an idle deployment and requests that complete in less than **2 seconds**.
- **Steps:**
  1. Wait **2 seconds**, then PUT `S0` on `sA`, `baseVersion: 1`, adding top-level metadata
     `"savedAt": 1` and `"version": 999` to the request. Record the response and its `Date` header.
  2. Inspect the account's row in `saves` using its user ID from the guest response. Compare `saved_at`
     converted to Unix milliseconds with the returned `savedAt`.
  3. Wait another **2 seconds** and PUT `S0` with `baseVersion: 2`. Record the second response.
- **Expected:** Both writes return HTTP **200**; their versions are **2** and **3**, never **999**.
  The first `savedAt` is neither **1** nor a value from the payload. It is an integer within **5,000 ms**
  of the server's HTTP `Date` (the tolerance allows second precision in that header and request latency).
  The database has `version: 2` after step 2, `data: S0`, `xp: 0`, and `saved_at` exactly matches the
  first returned `savedAt` to the millisecond. The second `savedAt` is strictly greater than the first
  and within **5,000 ms** of its own server `Date`. The extra fields are stripped by the shared request
  schema; they do not become stored metadata. If latency exceeds the precondition, rerun this case
  rather than treating a clock comparison with an invalid timing window as a failure.

## TC-24-03 · Reject old, future and oversized base versions

- **Covers:** AC 2 · GDD §6.2-2
- **Type:** Manual
- **Preconditions:** Fresh guest; first session `sA`, version **1**, save `S0`; read-only staging database
  access for step 3. Without that access record API observations separately and mark this case Blocked.
- **Steps:**
  1. Save a copy of `S0` with `settings.sound: false`, using `baseVersion: 1`. Record its timestamp `T2`.
  2. With the same active `sA`, send three PUTs with the unchanged `S0` and base versions **1**, **3**
     and **2147483648**, respectively. Do not start a new session between them.
  3. Inspect the stored version, timestamp and document using read-only database access.
  4. Save the accepted document again with `sA`, `baseVersion: 2`.
- **Expected:** Step 1 is HTTP **200**, `version: 2`. Every step-2 request returns HTTP **409** and
  `{ "error": { "code": "STALE_VERSION", "message": <nonempty string> } }`, including the value
  above the PostgreSQL signed-integer range; none returns **500**. After step 3 the row is still
  version **2**, timestamp **T2**, `settings.sound: false`, and otherwise equal to `S0`.
  Step 4 succeeds with HTTP **200**, `version: 3`; rejected attempts consumed **0** versions.

## TC-24-04 · Only one concurrent write can win a version

- **Covers:** AC 2 · GDD §6.2-2
- **Type:** Manual
- **Preconditions:** Fresh guest; first session `sA`, version **1**, save `S0`. Two request tabs share
  this account's cookie jar. Do not start a separate session from either tab.
- **Steps:**
  1. Prepare request A with `sA`, `baseVersion: 1`, and `S0` except `settings.sound: false`.
     Prepare request B with the same `sA` and base version, and `S0` except `settings.music: false`.
  2. Use the HTTP client's parallel-send facility, or two testers releasing prepared requests together,
     to send both PUTs concurrently. Retain both responses and identify the accepted payload.
  3. POST `/api/session` to load the winner.
- **Expected:** Exactly **one** PUT returns HTTP **200**, `version: 2`; exactly **one** returns HTTP
  **409**, `error.code: STALE_VERSION`. The winner may be A or B. The load returns HTTP **200**,
  `version: 3`, and the entire winner's document. If A wins, settings are
  **sound=false, music=true, hints=true**; if B wins, they are
  **sound=true, music=false, hints=true**. A merged result with both false is a failure.
  Two successes, two failures or a loaded version of **4** are failures.

## TC-24-05 · Authentication and schema failures do not write

- **Covers:** AC 1 · GDD §7.3 · PBI-04 error format and check order
- **Type:** Manual
- **Preconditions:** Fresh guest; first session `sA`, version **1**, save `S0`. Keep a separate empty
  cookie jar. Make sure no background save is running.
- **Steps:**
  1. With the empty jar, POST `/api/session`, then PUT `/api/save` with body `{}`.
  2. With the valid jar, PUT `{ "sessionId": "made-up", "baseVersion": 1, "save": S0 }`,
     changing `save.eggs` to **-1** in this request only.
  3. With the valid jar, send another PUT with `sA`, `baseVersion: 1.5`, `save: S0`.
  4. With the valid jar, send a valid PUT with `sA`, `baseVersion: 1`, `save: S0`.
- **Expected:** Both step-1 responses are HTTP **401**, `error.code: UNAUTHENTICATED`; the empty
  PUT is not reported as a schema error before authentication. Steps 2 and 3 are HTTP **400**,
  `error.code: INVALID_REQUEST`; step 2 does not return `SESSION_REPLACED` because schema validation
  comes first. Every error body has `error.code` and a nonempty string `error.message`.
  Step 4 returns HTTP **200**, `version: 2`, proving the rejected requests changed **0** versions.

## TC-24-06 · A replaced session is rejected before its version

- **Covers:** AC 1, AC 2 · GDD §6.2-1, §6.2-2 · PBI-04 check order
- **Type:** Manual
- **Preconditions:** Fresh guest; first session `sA`, version **1**, save `S0`.
- **Steps:**
  1. POST `/api/session` again with the same cookie jar; keep the returned `sB` and version.
  2. PUT `S0` with old `sA`, first with `baseVersion: 1`, then with **2147483648**.
  3. PUT a copy of `S0` with `settings.hints: false`, using `sB` and `baseVersion: 2`.
  4. POST `/api/session` and inspect the loaded document.
- **Expected:** Step 1 is HTTP **200**, `version: 2`, and `sB` differs from `sA`.
  Both old-session PUTs return HTTP **409**, `error.code: SESSION_REPLACED`, including the
  oversized base version; neither returns `STALE_VERSION` or **500**. Step 3 returns HTTP **200**,
  `version: 3`. Step 4 returns HTTP **200**, `version: 4`, and **hints=false**, **sound=true**,
  **music=true**, with every other field equal to `S0`.

## TC-24-07 · Three players save every 15 seconds without mixing data

- **Covers:** AC 3 · GDD §6.2 (15-second saves); AC 2 version isolation
- **Type:** Manual
- **Preconditions:** Three fresh guests A, B and C with **separate cookie jars**, behind the same IP.
  Open exactly one session per player: each starts at version **1** with its own session ID and `S0`.
  No other requests use these accounts. Keep a stopwatch and three prepared HTTP-client request tabs;
  use parallel send or one tester per player. Use an idle deployment, recording actual send times.
- **Steps:**
  1. Prepare fixed payloads: A copies `S0` with **sound=false**; B copies `S0` with **music=false**;
     C copies `S0` with **hints=false**. Leave the other two settings true for each player.
  2. Start the stopwatch after all sessions are ready. At elapsed **15**, **30**, **45** and **60 seconds**,
     send one PUT for each player concurrently, using that player's session ID, payload and latest
     successful response version as `baseVersion`. Allow **±1 second** for manual release and record
     deviations. The four request base versions per player must be **1, 2, 3, 4**.
  3. After all four rounds finish, POST `/api/session` once per player to reload each cloud save.
- **Expected:** All **12** PUTs return HTTP **200**; **0** responses are `409`, `429` or `500`.
  Each player independently receives versions **2, 3, 4, 5** and `flagged: false`. Consecutive server
  `savedAt` values are increasing and approximately **15,000 ms** apart; use **12,000–18,000 ms** as the
  manual timing window on the idle test deployment, and retain actual request timings if it is missed.
  Every round finishes before the next scheduled round. Each final load returns HTTP **200**,
  `version: 6`, eggs **0**, XP **0**, and its own settings: A **false/true/true**, B **true/false/true**,
  C **true/true/false** in sound/music/hints order. No player's cookie, session ID or payload is used
  for another player, and no response contains another player's settings.
  The case sends actual requests for a real **60 seconds**; advancing a simulated clock is not a manual pass.
