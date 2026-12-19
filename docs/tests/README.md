# Tests

| Kind | Where | Runs |
| --- | --- | --- |
| Unit tests | `*.test.ts(x)` next to the code or in a package's `tests/` folder (Vitest) | Every PR, in `ci` |
| API tests | `apps/api` (Vitest + Supertest, PostgreSQL) | Every PR, in `ci` |
| End-to-end tests | `apps/web/e2e` (Playwright) | Every merge to `main`, in `ci` |
| **Manual tests** | **This folder** | By a teammate, when a PBI is ready to test |

Manual tests are written down here so that every run can be repeated and checked later.

## Folders

```text
docs/tests/
  cases/   test cases, one file per PBI (e.g. PBI-06-prototype.md)
  runs/    one file per test run (e.g. 2026-10-16-PBI-06.md)
```

Start a new file from `cases/_template.md` or `runs/_template.md`.

## Test cases

- **ID:** `TC-<PBI number>-<nn>`, e.g. `TC-06-03`. IDs never change and are never reused; a case that is no
  longer needed is marked *Retired* instead of being deleted.
- Every case names the acceptance criterion (AC) and the design doc section it checks.
- **Type:**
  - **Manual:** a person follows the steps.
  - **Automated:** a unit, API or E2E test covers it; the case names the test.
  - **Review:** checked by reading the code.
- The expected result is concrete: a number, a state of a button, a text on screen. Values come from the design
  doc; when a value depends on the balance data (e.g. the chicken base price), the case says so.

## Test runs

- A run records who tested, when, which commit or staging deploy, which browser and device, and the result of
  every case: **Pass**, **Fail**, **Blocked** (could not be tested, say why) or **Skipped** (say why).
- Every **Fail** gets a bug issue (Bug template) whose title is `[Issue]` followed by the case ID, e.g.
  `[Issue] TC-06-07: merge takes two triples`. The run lists the issue number. Add the bug as a sub-issue of
  [PBI-53](../../CONTRIBUTING.md#bugs-and-ideas-pbi-53-and-pbi-54) so it shows on the board.
- After a run, link the run file in a comment on the PBI's *Test Execution* task.

## How this fits the task activities

| Task activity | What you do here |
| --- | --- |
| Test Planning | Write or update `cases/PBI-nn-….md` in a PR |
| Test Planning Review | Review that PR |
| Test Execution | Run the cases, add `runs/<date>-PBI-nn.md` in a PR, open bugs for failures |

Test on the staging site (see the [README](../../README.md#staging)) in Chrome and Firefox. Add a phone check
when the PBI changes something on screen.
