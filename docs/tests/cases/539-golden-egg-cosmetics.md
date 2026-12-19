# Task 539 · Test cases: Golden-egg cosmetics

Task #539 · GDD §4.4, §7.3 · Written by Codex, 2026-12-14 · Human review/staging: pending.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-539-01 | Preview/unlock | Manual + Automated | Catalogue, prerequisite, phone/desktop |
| TC-539-02 | Purchase/equip | Manual + Automated | Prices, affordability, ownership |
| TC-539-03 | Persistence | Manual + Automated | Old saves, prestige, local/cloud/device |
| TC-539-04 | No gameplay bonus | Automated | Pure transitions, unchanged production |
| TC-539-05 | Invalid state/API errors | Automated | Server validation, spending, unknown IDs |

## TC-539-01 · Preview/unlock

- **Covers:** Catalogue/unlock/UI · ADR 0008.
- **Type:** Manual desktop Chrome/Firefox and physical phone; shop/Playwright automated tests.
- **Preconditions:** Deployment contains #539. Normal new game and disposable /?state=cosmetics fixture (never saved).
- **Steps:** Open Upgrades, scroll to Coop decorations. Inspect new-game previews, then repeat on fixture.
- **Expected:** Three named previews: Meadow Garland, Twilight Lanterns, Royal Coop. New game: 168 gameplay tiers remaining, disabled purchases. Fixture: all 168 tiers, Meadow available for 68,719,476,736 golden eggs. Last-tier boundary is tested for every gameplay upgrade. No horizontal overflow or unreadable controls on phone.

## TC-539-02 · Purchase/equip

- **Covers:** Affordability, owned/equipped/locked states, repeat purchase.
- **Type:** Manual + automated cosmetics.test.ts, CosmeticsShop.test.tsx, cosmetics-main-flows.spec.ts.
- **Preconditions:** Disposable /?state=cosmetics fixture, balance 68,719,476,736.
- **Steps:** Buy Meadow, equip, unequip. Try another decoration. In the fully owned unit fixture switch Meadow to Royal.
- **Expected:** Buying leaves 0 and shows Owned/Equip, no Buy action. Equip changes live coop border and shows Equipped/Unequip. Unequip restores default. Switching leaves exactly one equipped; equip changes cost 0. Other purchases are disabled with Not enough golden eggs. Repeating Buy through shared code leaves balance and object unchanged. Preview never buys/equips. Prices: Meadow 68,719,476,736; Twilight 274,877,906,944; Royal 1,099,511,627,776.

## TC-539-03 · Persistence/old saves

- **Covers:** Prestige, local/cloud/device, schema compatibility.
- **Type:** Automated + manual authorized staging test account; prepared fixtures do not prove cloud persistence.
- **Preconditions:** Old schema-1 save, isolated funded account with all gameplay tiers.
- **Steps:** Load old save. Buy/equip Meadow on test account, wait for autosave, reload, open second authenticated device/session and prestige. Compare local round trip.
- **Expected:** Old document unchanged, default coop. upgrades['cosmetic:meadow'] = 1 after buy, 2 after equip; retained through reload/device/prestige. Charged once. Honest save: 200, flagged=false, no flag logs. No schema fields/migration. Older clients retain unknown keys during normal actions.

## TC-539-04 · No gameplay bonus

- **Covers:** No stat/progression bonus, shared pure logic.
- **Type:** Automated shared/engine tests.
- **Preconditions:** Same gameplay state with/without cosmetics; frozen caller inputs.
- **Steps:** Compare production/maximum income and gameplay tiers; buy/equip/unequip and prestige.
- **Expected:** Identical gameplay tiers and production; only entitlement markers and one-time balance charge differ. Frozen inputs unchanged. Gameplay completion still counts 168 tiers; cosmetics are separate.

## TC-539-05 · Invalid state/API errors

- **Covers:** Plausibility, unknown IDs, invalid ownership/equip, spending.
- **Type:** Supertest contract against memory/PostgreSQL and shared tests; isolated accounts only.
- **Preconditions:** Isolated test database.
- **Steps:** On separate accounts submit unknown cosmetic ID, marker 3, two equipped markers or locked ownership with other rules satisfied. Submit string marker. Exercise unknown/unowned equip, exact/one-short affordability, honest spending and ceiling+1.
- **Expected:** Structurally valid invalid state: 200, flagged=true, exact unreadable log, raw dictionary preserved. String marker: 400 INVALID_REQUEST. Invalid equips are no-ops. Each known cost counts once; arbitrary markers/IDs cannot inflate spending. Honest save unflagged; ceiling+1 yields golden-eggs finding.
