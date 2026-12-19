# PBI-29 · Test cases: Server-side offline earnings and return summary

PBI: #89 · Design doc: §5.2 · API: [docs/api.md](../../api.md) (POST /api/session) · Written by: Keray535 (#321) ·
Reviewed by: Keray535 (#322)

**Scope:** when the game is opened, `POST /api/session` adds what the auto-clickers earned while the player was away
and returns the "While you were away" summary `offline: { seconds, eggs, goldenEggs }`. The game is not connected to
the API yet (Epic 4), so the cases run in the DevTools Console on staging; the return screen itself is TC-29-09.

**How to test:** on the staging site (https://chicknclick.onrender.com) in Chrome with the developer tools open, one
new private window per case (reload before pasting the helpers again). Paste:

```js
const api = async (method, path, body) => {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  return { status: res.status, body: json };
};
const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
const open = async () => (await api('POST', '/api/session')).body;
// A new guest whose save has `clickers` Level 1 auto-clickers plus `change`; saved now
const guestWith = async (clickers, change = {}) => {
  await api('POST', '/api/auth/guest');
  const s = await open();
  const clicker = s.save.units.clicker.map((n, i) => (i === 0 ? clickers : n));
  const save = { ...s.save, units: { ...s.save.units, clicker }, ...change };
  return api('PUT', '/api/save', { sessionId: s.sessionId, baseVersion: s.version, save });
};
```

**Reference numbers** (one Level 1 chicken, so T = 1; base auto-clicker stats: 5% critical at 3x, 2% double click,
one click every 10 s): one Level 1 auto-clicker earns 0.1 × (1 + 0.05 × 2) × 1.02 = **0.1122 eggs a second**, so
**25 of them earn 2.805 a second** (168.3 eggs in 60 s). `seconds` in the summary is rounded down and the eggs are
not, so for 25 clickers `eggs / 2.805` is between `seconds` and `seconds + 1`.

The free API sleeps after 15 idle minutes: if `guestWith` throws `TypeError`, wait a minute and run it again. Limits
per network: 10 guests an hour; a run makes 9 guests, so a second run needs a new hour. A `429 RATE_LIMITED` is recorded
as **Blocked**, not Fail.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-29-01 | Auto-clickers earn while the player is away | Manual | AC 1 · §5.2 |
| TC-29-02 | Changing the device clock has no effect | Manual | AC 1 · §5.2 |
| TC-29-03 | Clicker upgrades and the prestige bonus raise the earnings | Manual | AC 1 · §5.2, §3.1 |
| TC-29-04 | The earnings stop at the 4-hour limit | Manual (long) | AC 2 · §5.2 |
| TC-29-05 | Feeds do not apply offline | Manual | AC 2 · §5.2, §3.8 |
| TC-29-06 | Offline eggs count as XP and pay level rewards | Manual | AC 2 · §5.2, §5.1 |
| TC-29-07 | The summary comes with the save, once | Manual | AC 3 · §5.2 |
| TC-29-08 | No auto-clicker, nothing to show | Manual | AC 3 · §5.2 |
| TC-29-09 | The game shows "While you were away" | Manual · Blocked (Epic 4) | AC 3 · §5.2 |
| TC-29-10 | Limit tiers, combo, capacity and concurrency (automated) | Automated | AC 1–3 |

## TC-29-01 · Auto-clickers earn while the player is away

- **Covers:** AC 1 · GDD §5.2 (T × (Σ clicker power / interval) × expected critical and double click × time)
- **Type:** Manual
- **Preconditions:** A new private window with the helpers pasted.
- **Steps:**
  1. `await guestWith(25)`, then `await wait(60)`.
  2. `const r = await open(); r.offline`
  3. `r.offline.eggs / 2.805`, `r.save.eggs`, `r.save.xp`
- **Expected:** Step 1: 200. Step 2: `{ seconds: 60 or a little more, eggs: about 168.3, goldenEggs: 0 }`. Step 3: a
  number between `seconds` and `seconds + 1`; `save.eggs` and `save.xp` both equal `offline.eggs`.

## TC-29-02 · Changing the device clock has no effect

- **Covers:** AC 1 · GDD §5.2 (time from the server timestamp of the last save)
- **Type:** Manual (optional: changing the system clock needs admin rights; the client sends no time at all, and the
  automated tests of TC-29-10 cover this too)
- **Preconditions:** A new private window with the helpers pasted.
- **Steps:**
  1. `await guestWith(25)`, then set the computer's clock 3 hours forward (Windows: Settings → Time & language →
     Date & time, turn off "Set time automatically", change the time).
  2. Wait 30 seconds (check that the clock still shows the changed time), then `(await open()).offline`.
  3. Set the clock back to automatic.
- **Expected:** Step 2: `seconds` is about 30 (not 10,800) and `eggs` about 84 (2.805 × 30): only the real time
  between the save and the session on the server counts.

## TC-29-03 · Clicker upgrades and the prestige bonus raise the earnings

- **Covers:** AC 1 · GDD §5.2, §3.1 (T includes the prestige multiplier), §3.7 (interval upgrade)
- **Type:** Manual
- **Preconditions:** Two new private windows with the helpers pasted.
- **Steps:**
  1. Window 1: `await guestWith(25, { upgrades: { clickerInterval: 10 } })`, `await wait(60)`,
     `const r = await open(); r.offline.eggs / r.offline.seconds`
  2. Window 2: `await guestWith(25, { prestigePointsTaken: 10 })`, `await wait(60)`,
     `const r = await open(); r.offline.eggs / r.offline.seconds`
- **Expected:** Step 1: about 5.61 eggs a second (the interval is 5 s, twice 2.805; 336.6 eggs in 60 s). Step 2: about
  4.91 eggs a second (prestige multiplier 1 + 0.075 × 10 = 1.75; 294.5 eggs in 60 s). Each ratio may be up to 2%
  higher because `seconds` is rounded down (5.61 to about 5.71, and 4.91 to about 5.0).

## TC-29-04 · The earnings stop at the 4-hour limit

- **Covers:** AC 2 · GDD §5.2 (4 hours, up to 12 with the upgrade)
- **Type:** Manual (long: at least 4 hours 5 minutes of waiting)
- **Preconditions:** A **normal (not private) window** of a separate Chrome profile with the helpers pasted. Chrome
  deletes the cookies of private windows when the last one closes, and the device key is such a cookie; a normal
  profile keeps it for 400 days. This replaces any guest that profile already had. Keep the computer awake if the
  window stays open.
- **Steps:**
  1. `await guestWith(25)`; note the time. The window may be closed.
  2. After at least 4 hours 5 minutes, open the site in the same profile, paste the helpers and run
     `(await open()).offline`.
- **Expected:** `{ seconds: 14400, eggs: 40392, goldenEggs: 30 }`: 4 hours exactly, not the real time away; the 30
  golden eggs are the rewards of levels 2 to 5 (2 + 4 + 8 + 16). The 12-hour limit of the full upgrade is checked by
  the automated tests (TC-29-10).

## TC-29-05 · Feeds do not apply offline

- **Covers:** AC 2 · GDD §5.2 (combo and feeds do not apply), §3.8
- **Type:** Manual
- **Preconditions:** A new private window with the helpers pasted.
- **Steps:**
  1. `const feed = { active: { id: 'worm', seed: 3, endsAt: Date.now() + 3600000 }, cooldownEndsAt: null }`, then
     `await guestWith(25, { feed })`
  2. `await wait(60)`, then `const r = await open(); r.offline.eggs / r.offline.seconds` and `r.save.feed.active`
- **Expected:** About 2.805 eggs a second (up to 2% higher, as in TC-29-03), the same as without a feed (TC-29-01);
  the feed is still in the save as sent. The combo has no state in the save, so it cannot apply; that it is ignored
  is checked in TC-29-10.

## TC-29-06 · Offline eggs count as XP and pay level rewards

- **Covers:** AC 2 · GDD §5.2, §5.1 (level L pays 2^(L−1) golden eggs)
- **Type:** Manual
- **Preconditions:** A new private window with the helpers pasted.
- **Steps:**
  1. `await guestWith(25, { xp: 990 })`, `await wait(60)`
  2. `const r = await open(); [r.offline, r.save.xp, r.save.goldenEggs]`
- **Expected:** `offline.goldenEggs` is 2 (level 2 is reached at 1,000 XP); `save.xp` is 990 + `offline.eggs` (about
  1,158); `save.goldenEggs` is 2.

## TC-29-07 · The summary comes with the save, once

- **Covers:** AC 3 · GDD §5.2 (return screen), docs/api.md (the earnings reach the server exactly once)
- **Type:** Manual
- **Preconditions:** A new private window with the helpers pasted.
- **Steps:**
  1. `await guestWith(25)`, `await wait(30)`
  2. `const first = await open(); [first.offline, first.save.eggs, first.version]`
  3. Right away: `const again = await open(); [again.offline, again.save.eggs, again.version]`
- **Expected:** Step 2: a summary with `seconds` about 30, and `save.eggs` equal to its `eggs`. Step 3: the 30
  seconds are not paid again: `offline` is `null` or `{ seconds: 0, eggs: under 3, goldenEggs: 0 }` (only the moment
  between the two calls, at 2.805 eggs a second), `save.eggs` is the eggs of step 2 plus that small amount, and
  `version` is one higher.

## TC-29-08 · No auto-clicker, nothing to show

- **Covers:** AC 3 · docs/api.md (`offline` is `null` when there was nothing to add)
- **Type:** Manual
- **Preconditions:** A new private window with the helpers pasted.
- **Steps:**
  1. `await guestWith(0)`, `await wait(30)`, then `const r = await open(); [r.offline, r.save.eggs]`
- **Expected:** `[null, 0]`: chickens alone earn nothing offline.

## TC-29-09 · The game shows "While you were away"

- **Covers:** AC 3 · GDD §5.2 (return screen)
- **Type:** Manual · **Blocked until the game loads its save from the API (Epic 4)**
- **Preconditions:** A player with auto-clickers who left the game a few minutes ago.
- **Steps:**
  1. Open the game.
- **Expected:** A "While you were away you earned X eggs" screen with the `eggs` of the summary, formatted the way
  the top bar shows amounts, and the golden eggs when there are any. No screen when `offline` is `null`.

## TC-29-10 · Limit tiers, combo, capacity and concurrency (automated)

- **Covers:** AC 1–3: the 4 / 7 / 12-hour limits, combo and manual upgrades ignored, the auto-clickers' own critical
  and double click stats, a coop over capacity (26 auto-clickers) earning nothing, two sessions at the same moment
  paying once, a save racing the session start, an older save format, and the device clock ignored
- **Type:** Automated (`packages/shared/tests/offline.test.ts`; `apps/api/src/offline-routes.test.ts`,
  `offline.test.ts`, `prisma-store.test.ts`; `apps/api/src/offline.int.test.ts` against PostgreSQL)
- **Expected:** The tests pass in `ci`.
