# ADR 0008 · Optional golden-egg coop decorations

Date: 2026-12-14 · Task #539 · Parent #518 · Timing validation #540. Status: first-release implementation for review.

First release: three static coop-border decorations, previewed in Upgrades and drawn around the live coop. Chicken skins, extra scene objects and public profile/leaderboard frames are deferred. Cosmetics are finite and optional: no stats, income, luck, XP, prestige points or gameplay unlocks.

| ID | Name | One-time golden-egg price |
| --- | --- | --- |
| meadow | Meadow Garland | 68,719,476,736 (2^36) |
| twilight | Twilight Lanterns | 274,877,906,944 (2^38) |
| royal | Royal Coop | 1,099,511,627,776 (2^40) |

All 168 gameplay tiers, including #538, unlock purchases. Preview is always available. Purchase owns an item without equipping it; repeat purchases are no-ops. One decoration may be equipped; switching/unequipping is free. Missing ownership means the free default appearance. All prices/unlocks/ownership rules live in packages/shared. Prices are a first catalogue, not measured collection-completion targets; timing/PO approval remains #540. Simulator gameplay completion is unchanged and does not buy cosmetics.

## Save/API compatibility

Retain schema version 1 and the existing upgrades dictionary. Namespaced keys cosmetic:meadow, cosmetic:twilight, cosmetic:royal represent permanent entitlements; shared constants define 1 = owned and 2 = equipped. These keys are not gameplay upgrade IDs and do not contribute to stat calculations, the 168-tier prerequisite or simulator completion. Old saves have no keys and load unchanged. The older client already preserves unknown dictionary keys through gameplay actions, and the older API accepts string IDs with positive integer values, so mixed-version rollout does not silently strip collection data. Older versions show the default coop and do not count cosmetic spending; their higher balance ceiling still accepts an honest lower balance. No new save field, database migration or endpoint is needed. Existing session/version checks protect cosmetic saves too.

The current server deducts each known entitlement's price once from the golden-egg ceiling. Unknown namespaced IDs, markers outside 1/2, multiple equipped markers and ownership without prerequisites are accepted but flagged as unreadable under GDD §6.2. Malformed non-integer markers get 400 INVALID_REQUEST. Invalid state renders the default coop. Unowned/unknown equips and duplicate purchases are rejected by pure transitions. Like existing upgrades, the API judges save state rather than trusting arbitrary client purchase commands.

## Artwork/accessibility

Original CSS border artwork is recorded in the asset licence manifest. Three static colors/styles require no downloads, extra canvas, filters or animation. Thumbnails reuse the team's Level-1 chicken. The overlay ignores pointer events and does not move units or hit targets. Text states (Owned, Equipped, Locked, Not enough golden eggs) and distinct border styles avoid reliance on color. Buttons support keyboard/touch; previews have accessible names. Human review and real phone/desktop staging validation remain required before closing #539.
