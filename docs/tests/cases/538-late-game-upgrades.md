# Task 538 · Test cases: Late-game upgrades

Task: #538 · GDD §4.1/§7.2 · Written by: Codex, 2026-12-13 · Human review and staging execution: pending.

The design is ADR 0007. Values come from packages/shared/src/data/upgrades.ts. Verify a deployment containing this PR before running manual cases. Prepared ?state= fixtures are disposable and never save; they verify UI, not actual cloud persistence. Real save/API behaviour is separately tested against PostgreSQL and must be rechecked on an authorized staging fixture.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-538-01 | Last original tier unlocks three branches | Manual | Prerequisite/UI |
| TC-538-02 | Cost, effect preview, affordability and cap | Manual + Automated | Purchase/UI |
| TC-538-03 | Existing saves and cloud round trip | Automated + Manual | Compatibility/persistence |
| TC-538-04 | Invalid ownership/caps flag without deleting save | Automated | Server validation |
| TC-538-05 | Prestige and offline effects | Automated | Shared effects |
| TC-538-06 | Expanded completion and early-game regression | Automated | Simulator |

## TC-538-01 · Last original tier unlocks branches

- **Covers:** #538 unlock/UI · GDD §4.1
- **Type:** Manual (Chrome desktop and phone; record real device/browser/build).
- **Preconditions:** Correct deployment; open /?state=late-upgrades-locked. No account is modified.
- **Steps:** Select Upgrades; inspect Late-game upgrades; buy the final Offline limit tier.
- **Expected:** Initially all three branches have no purchase button, show Locked, 1 original tier remaining and their starting prices. After the final original tier is bought, they show normal prices/effect previews and no Locked status. Prices are the shared values; if the final base purchase leaves less than 4,294,967,296 golden eggs, the manual-critical purchase is disabled for insufficient funds, not shown as MAX. No horizontal overflow at phone width.

## TC-538-02 · Purchase/cap

- **Covers:** #538 prices, effects, caps · GDD §4.1
- **Type:** Manual + Automated (LateUpgrades.test.tsx; late-upgrades.test.ts; late-upgrades-main-flows.spec.ts).
- **Preconditions:** Open /?state=late-upgrades and select Upgrades.
- **Steps:** Buy Masterful Critical Hits twice; inspect tiers, balance and next price. Inspect cap/affordability test results.
- **Expected:** Start at 12,884,901,888 golden eggs. Tier 1 costs 4,294,967,296, changes the manual critical multiplier from ×8 to ×8.5 and leaves 8,589,934,592; tier 2 costs that remaining balance and leaves 0, with multiplier ×9. Next purchase is disabled. Six tiers is the cap (×11); cap tests display MAX and no purchase action. Auto-critical uses +0.5/tier, combo +0.1/tier; both have six tiers and shared starting costs. Original prices/effects remain unchanged before late purchases.

## TC-538-03 · Compatibility/cloud persistence

- **Covers:** #538 save/load, old saves and account flows.
- **Type:** Automated (shared late-upgrade tests, API contract reused in late-upgrades.int.test.ts, Playwright cloud-reload test); Manual follow-up on authorized staging test account.
- **Preconditions:** PostgreSQL CI applies current migrations; a schema-1 save with missing late IDs and another legitimate save with original caps and late purchases.
- **Steps:** Load old save, purchase a legal late tier, save via PUT /api/save, open a new session and reload. For staging use actual owned progress or a designated admin-seeded test account, not an unapproved fabricated player save.
- **Expected:** Old missing IDs act as zero without resetting progress. New IDs/tiers and golden-egg spending round-trip unchanged; legitimate save returns 200 and flagged=false. No new save fields/database migration are required; version 1 remains valid. Prepared UI fixtures alone are not proof of persistence.

## TC-538-04 · Tampered states

- **Covers:** #538 server validation/plausibility.
- **Type:** Automated (late-upgrades-contract.ts in memory and PostgreSQL).
- **Preconditions:** Isolated test database, never another player's account.
- **Steps:** Submit a late tier before all original caps, then a tier above its cap on separate accounts.
- **Expected:** Structurally valid save returns 200 with flagged=true, remains loadable and is not erased. Locked effects are not applied by normalization. An honest all-capped original save with legal late spending returns flagged=false; golden-egg ceiling includes the actual shared tier costs.

## TC-538-05 · Prestige/offline

- **Covers:** #538 pure effects and retained progress.
- **Type:** Automated (packages/shared/tests/late-upgrades.test.ts).
- **Preconditions:** Original caps and a legal late auto-critical tier.
- **Steps:** Prestige and compute offline auto-clicker income; compare the same coop without the late tier; inspect frozen-input tests.
- **Expected:** Bought tiers survive prestige. Auto-critical tier increases offline income through the same shared effect. Each branch affects only its intended statistic; costs are charged once, caps/insufficient funds do not mutate inputs, and malformed imported ownership grants no locked benefit.

## TC-538-06 · Simulator

- **Covers:** #538 simulation completion reporting; final target approval remains #540.
- **Type:** Automated (completion.test.ts and reproducible run in ../runs/2026-12-13-538-late-upgrades.md).
- **Preconditions:** Shared build current; DEFAULT_CONFIG.
- **Steps:** Run seeds 1–3 with 28 rounds, --round-hours 24, --probe-hours 0 and --gain-ratio 1; inspect completion metrics and early-game regression test.
- **Expected:** Original and expanded completion are separate event timestamps, with 150 and 168 tiers. In recorded runs expanded completion is 15.17–15.29 hours in round 24, first prestige 71.5–72.3 minutes; first three round times match the baseline without late purchases. Uncompleted milestones are null, not success. Later round-26 timeouts and the absence of a casual-player/cosmetics model stay explicit; this is not universal #540 validation.
