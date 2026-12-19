# Late-game upgrades validation · task #538 · 2026-12-13

Three branches selected by the user: manual critical multiplier, auto-critical multiplier, combo cap. Design and compatibility: ADR 0007; all rules/costs in packages/shared. Original 150 tiers unchanged; each new branch has six capped tiers, for 168 total. No save fields added: schemaVersion 1 and the existing upgrades record remain compatible; old missing IDs are zero.

## Simulation

Reference player: DEFAULT_CONFIG (five manual clicks/s, one merge press/s, shared upgrade priority), gain ratio 1, no probes. Run each seed with:

~~~sh
npm run sim -w @chicken-farm/balance-sim -- --seed 1 --rounds 28 --round-hours 24 --probe-hours 0 --gain-ratio 1 --json
~~~

Repeat with seeds 2 and 3. Structured measurements: [simulation JSON](2026-12-13-538-simulation.json). Completion metrics use actual purchase-event times, not round end.

| Seed | First prestige (min) | Original tiers (h) | Expanded tiers (h) | Expanded completion round |
| --- | --- | --- | --- | --- |
| 1 | 71.80 | 2.705 | 15.218 | 24 |
| 2 | 72.33 | 2.739 | 15.173 | 24 |
| 3 | 71.52 | 2.745 | 15.290 | 24 |

First three round times are unchanged relative to a run without late purchases; a regression test compares them. The expanded tree fits the proposed 12–20 active-hour ideal-player range for these seeds. This is not casual-player or live-player validation. Runs subsequently time out in round 26 at the per-round 24-hour budget; that old late-round slowdown remains visible and belongs to #540, not a claim that all longevity goals now pass. Cosmetic spending is not modelled (#539/#540).

## Automated coverage

- Shared unit tests: exact last-original-tier unlock; affordability; every tier/cap; immutable inputs; bounded effects; illegal ownership/caps; golden-egg ceiling; prestige retention; offline auto-critical income; old schema-1 and new ID round trips; malformed imports yield no locked benefits.
- Supertest contract runs in memory and PostgreSQL CI: legitimate late purchase persistence without false flags, and accepted-but-flagged invalid ownership/caps with saves preserved.
- UI tests: locked versus maxed, starting price/prerequisites, effect preview, exact-affordability purchase and capped state.
- Simulator tests: original/expanded completion timestamps/counts, duplicate events, incomplete runs and unchanged early progression.
- Playwright: purchase, cloud save/reload, prerequisite state and horizontal overflow at desktop and Pixel 7 dimensions. Backend is intercepted for these browser tests; they do not replace PostgreSQL API tests.

The repository browser executables were unavailable and their official downloads timed out. Installed Chrome was used for desktop and Pixel 7 emulation (four tests passed on the final implementation using installed Chrome). Firefox remains unverified locally. Physical-phone/staging verification and human teammate approval are not claimed. Local validation: 1,489 unit tests with coverage passed (97.4% total line coverage), lint/typecheck/build passed; final CI/PostgreSQL results are recorded in the PR.
