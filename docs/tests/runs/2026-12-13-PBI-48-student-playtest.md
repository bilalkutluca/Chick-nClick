# Student playtest findings · PBI-48 · 2026-12-13

- **PBI:** #108, Epic #59; GDD §7.2 and §8.
- **Evidence source:** User-reported play sessions and qualitative feedback collected in chat on 2026-12-13. The author did not directly observe the sessions. No names or account details are recorded.
- **Participants:** Five people reported. Whether all five are students outside the team is not yet confirmed.
- **Build and venue:** Play date, staging URL and deployed commit were not supplied. Do not retroactively attribute these sessions to the current main or a staging deployment.
- **Devices:** All five played on phones; OS, browser and screen sizes unknown.
- **First-prestige timing:** In a follow-up on 2026-12-13, the reporter supplied a first-prestige time of **61 minutes**, superseding the earlier statement that it was not measured. This reported result is within the GDD target of **60–90 minutes**. Participant attribution, exact build, timing method and active/idle split were not supplied; do not treat it as five measurements or a group average.
- **Activity status:** In Progress. This is a living report; further player feedback may be appended.

## Sessions as reported

Participant IDs follow the supplied duration order; individual comments and the 61-minute first-prestige result were not attributed to specific players.

| Participant | Approximate play duration | First prestige | Device |
| --- | --- | --- | --- |
| Player 1 | 5 minutes | Not individually recorded / attainment unknown | Phone |
| Player 2 | 30 minutes | Not measured / attainment unknown | Phone |
| Player 3 | 3–4 hours | Not measured / attainment unknown | Phone |
| Player 4 | 15 minutes | Not measured / attainment unknown | Phone |
| Player 5 | 5 minutes | Not measured / attainment unknown | Phone |

These are exposure durations, not measured retention or completion times. The separate reported 61-minute first-prestige result is not assigned to Player 3 merely because that session was longest. We do not infer why a session ended.

## Findings and tracking

| ID | User-reported observation | Classification and evidence limits | Follow-up |
| --- | --- | --- | --- |
| PT-48-01 | Clicker slots eventually fill, preventing some clickers from reaching the top level. Reporter suggests paying to upgrade directly. | Capacity-lock symptom; no state/save/build supplied for these sessions. Existing #526 describes this exact class of lock. | #526 was closed by merged PR #534 on 2026-12-12. Retest the tested build before treating the report as a remaining defect or declaring it fixed for these players. |
| PT-48-02 | Raising chicken levels at the beginning feels difficult and boring. | Qualitative early-game pacing/onboarding finding; price, merge discoverability and capacity causes not distinguished. | New investigation #536; PO priority pending. Capture first purchase/merge and 5-/10-minute progression on a fresh phone save. |
| PT-48-03 | Golden eggs stop being useful later; skins/decorations might give them a use. | Possible exhaustion of a finite upgrade list, not proof that golden-egg purchases malfunction. Cosmetic spending is a design suggestion. | Existing #525 already covers upgrade exhaustion and cosmetic sinks; PO/design decision required. |
| PT-48-04 | Game reportedly completes in roughly 5 hours and could last longer. | Approximate qualitative estimate. Meaning of completion, player/session, active/idle split and cumulative time were not specified; not substituted for Player 3's 3–4 hour session. | Existing #525 needs an explicit late-game longevity target and a completion definition. |
| PT-48-05 | After repeated prestiges, completion/round time reportedly drops to roughly 5 minutes. | Late-round estimate; prestige count, multiplier, upgrades and timer evidence unknown. Does not describe the first prestige. | Existing #525 covers very short late rounds; reproduce with a captured progression state before changing the prestige curve. |

## Design assessment and proposed direction

The current GDD deliberately speeds later runs up, so a short late round alone is not a confirmed rule violation. The report still indicates that meaningful goals may end too soon. Treat early boredom and late-game longevity as different problems: increasing every price or imposing a universal delay could worsen the reported early experience and jeopardize first prestige in 60–90 minutes.

For the capacity symptom, main already contains PR #534's purchase-and-merge rule: when full, a payable Level-1 purchase that immediately merges and frees space is allowed. Keep that capacity fix separate from a new paid direct-level-up mechanic. Verify the played deployment and retest before adding a second mechanism that changes the economy.

Suggested order, pending PO decisions:

1. Verify the capacity fix on the relevant phone build; reopen #526 only if the fixed build still reproduces it.
2. Observe fresh-save early play and improve the actual friction (unclear merge action, price wait or capacity), preserving the first-prestige target.
3. Define what completion means and choose a late-game duration target under #525. Cosmetics/decorations are a candidate optional golden-egg sink; they should not be recorded as an implemented feature or a confirmed bug fix.
4. Simulate and retest any approved economy changes. Gameplay rules/numbers belong in packages/shared with pure logic tests; none were changed by this documentation PR.

## Acceptance status for #108

| Acceptance criterion | Status | Evidence / remaining work |
| --- | --- | --- |
| At least five students outside the team play on staging and findings are written down | Partial | Five phone participants and findings documented. Confirm outside-team student status, actual staging URL, play date and build. |
| Bugs/balance issues become issues and Must ones are fixed | Partial | Existing #526/#525 linked; #536 opened for early progression. No new Must classification or fix is asserted. PO must rank findings and confirm fixes on staging. |
| First prestige measured against 60–90 minutes | Reported result within target | Reporter supplied 61 minutes: 60 ≤ 61 ≤ 90. One reported result, with participant/build/timing method and active/idle split not recorded; not an independently observed or five-player aggregate result. |

**Outcome:** Five-person qualitative feedback and a reported 61-minute first prestige recorded; PBI-48 remains In Progress and is not Done. No code or balance changes and no new play sessions were performed for this report. CI success on a documentation PR would not replace measured player/staging evidence.

## Minimal next run

Confirm recruitment/venue details for the five existing participants and, if available, identify which run produced the reported 61-minute result and how it was timed. For additional timing runs, use fresh saves and record start time, first-prestige eligibility/activation time and active/idle/background periods. Retain 61 minutes as the supplied observation; do not invent missing timer evidence or a group average. Append further feedback as it arrives; PO prioritization and any approved fixes/retests remain open.
