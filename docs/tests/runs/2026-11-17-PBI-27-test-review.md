# PBI-27 backend test review — 2026-11-17

Reviewer: Codex at the user’s request. Scope: PR #439, base test commit 469db46 plus this review’s strengthened assertions. This is an automated backend review, not staging execution.

## Findings corrected

1. Save preservation checked only newSave(), so resetting progress could go unnoticed. The HTTP contract now writes non-default eggs, XP and settings through PUT /api/save and compares the recovered save with that snapshot.
2. The guest/Google-only check used an unrelated unknown email. A PostgreSQL API test now creates real email-bearing passwordless accounts and verifies no mail and no reset row.

## Controlled rule violations

Each mutation was applied alone, backend password-reset tests were run, and the original source bytes were restored in finally. All 17 selected violations caused assertion failures. These probes used the memory/API suite; PostgreSQL behavior is verified separately in integration CI. This is targeted sensitivity testing, not an exhaustive score for every possible mutation.

| Broken rule | Result | Failing tests | Example test |
| --- | --- | --- | --- |
| single-use | Detected | 2 | PBI-27 acceptance criteria and API error contract AC1/AC2: sends a Resend link, changes the password once, preserves saves and revokes sessions |
| expiry | Detected | 2 | PBI-27 acceptance criteria and API error contract AC1: replaces the previous link and expires exactly at shared TTL |
| replacement | Detected | 2 | PBI-27 acceptance criteria and API error contract AC1: replaces the previous link and expires exactly at shared TTL |
| password-change | Detected | 5 | PBI-27 acceptance criteria and API error contract AC1/AC2: sends a Resend link, changes the password once, preserves saves and revokes sessions |
| save-preservation | Detected | 1 | PBI-27 acceptance criteria and API error contract AC1/AC2: sends a Resend link, changes the password once, preserves saves and revokes sessions |
| device-revocation | Detected | 3 | PBI-27 acceptance criteria and API error contract AC1/AC2: sends a Resend link, changes the password once, preserves saves and revokes sessions |
| email-limit | Detected | 2 | PBI-27 acceptance criteria and API error contract AC3: unknown and email-throttled addresses have identical 204 responses across IPs |
| request-ip-limit | Detected | 2 | PBI-27 acceptance criteria and API error contract AC3: request IP limit returns 429 RATE_LIMITED and resets at the boundary |
| confirm-ip-limit | Detected | 1 | PBI-27 acceptance criteria and API error contract confirmation IP limit counts malformed attempts and resets at the boundary |
| enumeration | Detected | 2 | PBI-27 acceptance criteria and API error contract AC3: unknown and email-throttled addresses have identical 204 responses across IPs |
| 400-error-code | Detected | 4 | PBI-27 acceptance criteria and API error contract 400 INVALID_REQUEST for malformed reset body {} |
| 401-error-code | Detected | 3 | PBI-27 acceptance criteria and API error contract AC1/AC2: sends a Resend link, changes the password once, preserves saves and revokes sessions |
| resend-endpoint | Detected | 2 | PBI-27 acceptance criteria and API error contract AC1/AC2: sends a Resend link, changes the password once, preserves saves and revokes sessions |
| provider-errors | Detected | 2 | PBI-27 acceptance criteria and API error contract delivery failures stay private and never change the account password |
| login-race | Detected | 1 | rejects an old-password login paused across successful recovery without issuing a cookie |
| input-immutability | Detected | 1 | keeps the caller-owned password account unchanged during recovery |
| signup-verification | Detected | 9 | PBI-27 acceptance criteria and API error contract AC1/AC2: sends a Resend link, changes the password once, preserves saves and revokes sessions |

## Coverage reviewed

Resend delivery, no signup verification, one-time/concurrent use, replacement, expiry boundaries, new-password login, old-device revocation, non-default save preservation, enumeration protection and per-IP/email limits are covered. API error checks cover 400 INVALID_REQUEST, 401 INVALID_CREDENTIALS, 429 RATE_LIMITED, GET 404 NOT_FOUND, revoked-device 401 UNAUTHENTICATED and bare unexpected 500. Password UTF-8 boundaries, malformed bodies/JSON, input immutability and stale-login races are covered.

## Remaining scope

Live inbox delivery and staging/browser/mobile execution are not completed here. Manual planning and its teammate review (#306–#307) and staging execution (#308) remain open. Parent #87 remains open pending merge and remaining delivery checks. Implementation, code review, backend tests and backend test review (#302–#305) can be marked Done after final CI succeeds.
