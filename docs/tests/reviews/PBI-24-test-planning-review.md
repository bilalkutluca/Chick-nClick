# PBI-24 · Test planning review · 2026-11-17

PBI: #86 · Review task: #250 · Design doc: §6.2, §7.3

- **Reviewer:** independent Codex review agent, separate from the author/execution agent.
  This records an agent review; it does not claim human teammate or GitHub approval.
- **Reviewed:** [seven manual cases](../cases/PBI-24-versioned-cloud-save-and-load.md),
  the case template, tests README, PBI-04 API contract, ADR 0001 and the current shared save schema.
- **Verdict:** all acceptance criteria are covered and every expected outcome is concrete.
  Two execution-prerequisite omissions were identified and corrected before recording the run.

| Acceptance criterion | Cases | Concrete checks |
| --- | --- | --- |
| AC 1: contract and server time | TC-24-01, 02, 05, 06 | HTTP 200/400/401/409; response fields; full S0/S1 round trip; forged timestamp 1/version 999 ignored; timestamp within 5,000 ms of server Date; database equality |
| AC 2: versioned saves and stale rejection | TC-24-01, 03, 04, 06 | Versions 1→2→3; bases 1/3/2147483648 rejected on stored version 2; exactly one concurrent winner; SESSION_REPLACED before version checks |
| AC 3: simultaneous 15-second saves | TC-24-07 | Three players, four real timed rounds, 12 successful writes, versions 2/3/4/5, final version 6, distinct settings and explicit timing tolerances |

Findings and disposition:

1. **P2 — Guest quota:** one full execution creates nine guests, while staging defaults to ten creations
   per hour per IP. Added the nine-slot prerequisite and instructions for repeated/browser runs; an
   exhausted prerequisite is Blocked, not a cloud-save failure.
2. **P2 — Missing database prerequisite in TC-24-03:** added read-only staging database access to its
   preconditions. TC-24-02 already required this access. API-only evidence cannot establish a full Pass
   for either case's direct database checks.
3. **P3 — Execution attribution:** clarified that an agent-operated HTTP client supplies API evidence,
   not Chrome/Firefox execution or a human test run.

The baseline S0 matches `newSave()`. All seven IDs are stable, every case has preconditions, steps,
AC/GDD references and expected results. Timing tolerances are test-environment allowances rather than
new game rules. Offline earnings, plausibility flags and cloud wiring of the prototype remain separate scope.

The same independent agent also reviewed the implementation diff of PR #434 and reported no actionable
correctness findings: locked session-before-version ordering, conditional writes, server timestamps,
memory document isolation, shared cadence and meaningful concurrent-save regression tests were checked.
The merge used normal GitHub rules with green CI/Sonar, without an administrator bypass or a fabricated approval.
