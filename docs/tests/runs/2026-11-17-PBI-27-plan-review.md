# PBI-27 manual test plan review — 2026-11-17

Plan: [PBI-27-password-reset-by-email.md](../cases/PBI-27-password-reset-by-email.md) · PR #439 · Activities #306–#307.

Author: Codex at the user's request. Reviewer: a separate independent Codex AI reviewer, after authoring. This is not a human teammate sign-off and not staging test execution.

## Review checklist

| Check | Result |
| --- | --- |
| Repository template: stable IDs, coverage, type, preconditions, steps, expected results | Pass: 14 cases, TC-27-01 through TC-27-14 |
| AC 1: email, one-time link and expiry | Pass: manual TC-27-01, 04, 05, 06; automated/review TC-27-11, 12 |
| AC 2: password form and no signup verification | Pass: manual TC-27-02, 03, 09 |
| AC 3: IP/email limits and no account enumeration | Pass: manual TC-27-07, 08, 10 |
| Concrete policy values and API/UI expectations | Pass: shared-source policy table; statuses/codes, empty 204, exact messages, password-byte boundaries |
| Feasibility and isolation | Pass: controlled inboxes, quota windows, real networks, dedicated fault-injection environment, browser/profile helper setup |
| Evidence classification | Pass: automated assertions, source review and live execution clearly separated |
| Execution honesty | Pass: no manual case or staging result claimed as executed |

## Findings resolved before approval

1. New documents/profiles discard Console helpers. Plan now requires re-pasting them and retaining only local temporary token notes and non-secret save snapshots.
2. Token-digest/reset-generated bcrypt assertions were described as directly automated. TC-27-12 now separates source tracing from existing literal-fixture automated checks.
3. Inbox observation had no cutoff. TC-27-01 now uses a five-minute execution budget, explicitly not a product SLA, and distinguishes missing/outage infrastructure (Blocked) from a reproducible delivery defect (Fail).

## Outcome

Independent AI reviewer reread the corrected file and approved it with no remaining actionable plan issues. The plan is ready for manual execution. Task #308 still requires the feature deployed on staging, working provider credentials/inboxes, Chrome/Firefox and phone checks, a recorded per-case run, and bug issues for failures. Human teammate approval remains a separate requirement where the team requires it; this report does not impersonate one.
