# ADR 0003 · How the game uses the server: opening, saving, two devices and the server being away

Status: accepted · Date: 2026-11-21 · Decided in: #355 · PBI-34 (#94) · Design doc: §5.2, §6.1, §6.2 ·
[API contract](../api.md), [ADR 0001](0001-save-storage.md)

## Context

The API has had the guest, the session and the save since PBI-23, but the game still plays on a local save (PBI-09).
PBI-34 connects them. The contract says what each route does; it does not say what the client does when things go
wrong. These decisions are about that, because they decide whether a player loses progress:

- The free API sleeps and wakes in up to a minute; the game must stay playable meanwhile (UC-1, ADR 0002).
- `POST /api/session` raises the version by one **every time** the game opens, with or without offline earnings
  (ADR 0001), so a version the client remembers is never the one it finds after opening.
- Saves can start together: the 15 s timer, the tab being hidden, closing, buying a feed and a prestige. Two saves
  with the same `baseVersion` give `STALE_VERSION`, and by the contract the client then continues from the cloud,
  which would throw away the progress of the second one.
- The save document has no field that says which of two saves is newer. XP cannot: purchases, merges, upgrades,
  feeds and prestige do not change it.

## Decision

### The contract gets the account

`SessionResponse` gets `user: { id, username, guest }`. Without it a device that only opens the game cannot tell
whether to offer "Save your account", and cannot tie its local copy to an account (after a link with
`keep: "existing"` the account is a different one). This is a change of the contract page; the client and the
server group both approve it in the PR.

### Opening the game

1. Prepared test states (`?state=…`) never talk to the server: `big-numbers` would put 1.23 × 10³⁶ XP into a real
   account.
2. `POST /api/session`. On `401` (no account on this device yet, or it was removed): `POST /api/auth/guest`, then
   `POST /api/session` again.
3. **Which save is played: the local copy or the cloud's.** The local copy is a cache of
   `{ save, version, dirty, userId, playedMs, firstPrestigeAfterMs }`. The **local copy wins** only when it holds
   progress the cloud does not have:
   - `dirty`, the same `userId`, and `session.version === cache.version + 1`: only this device's own opening has
     raised the version since the last answer, so nobody else saved in between; or
   - `dirty`, no `userId` (it was played before there was an account, or while the server was away at the very
     first visit), and the account is brand new (`session.version === 1`); or
   - the device had to **create a guest** in step 2 (its device key is gone, so the account the copy belonged to
     cannot be reached any more, and the new one is empty): the copy wins whatever its mark says.

   The client then sends it with `PUT /api/save` and `baseVersion = session.version`. In every other case **the
   cloud save wins** and replaces the local copy.
4. The **return summary** ("While you were away you earned X eggs") is shown only when the cloud save is adopted. When
   the local copy wins, the cloud's offline earnings are overwritten and were never received.
5. The **flag notice** is shown when `flagged` is `true`, in the answers of `POST /api/session` and `PUT /api/save`.

### Saving

- **One `PUT /api/save` at a time.** If a save is running, the next request only marks "pending"; when the answer
  comes, the newest state is sent with the returned `version`. Several triggers in a row are one save.
- **Triggers:** every 15 s while the state has changed, when the tab becomes hidden, on `pagehide` (with
  `fetch(…, { keepalive: true })`, so the browser finishes it while the page closes), and **at once after a feed
  purchase and after a prestige** (§3.8 saves before showing the result; §7.3 sends a prestige as a save).
- The local cache is written on the same triggers as before and after every answer, with `dirty: false` once the
  cloud has the state. If the page closes before the cloud answers, the next opening finds `dirty: true` and the
  version rule of "Opening the game" decides. A lost answer ends in "the cloud wins", and then the cloud already
  holds the same save.
- "Start over" in the prototype sends a new save too; otherwise the cloud save comes back when the page loads.

### When the server cannot be reached

**Unreachable** means: the request fails (network), takes longer than its timeout (75 s for opening, because Render
takes up to a minute to wake; 20 s for a save), the answer is a `5xx`, the answer is not JSON or not an `ApiError`
(a proxy page while the API wakes), or `429` (try later; a form that gets `RATE_LIMITED` says "too many tries" instead). The game **keeps playing** from the local copy, shows
"Farm server offline", marks the state `dirty` and tries again with a growing pause (15 s, 30 s, 60 s, then every
60 s), never faster than the autosave. When the server answers, opening starts over at step 2, which reconciles as
above and sends what is pending.

### Two devices

- `SESSION_REPLACED` on a save: the client stops saving and shows "Opened on another device". **Continue here** calls
  `POST /api/session` and loads the cloud save, which replaces the game on this device.
- `STALE_VERSION`: no message. The client calls `POST /api/session` and continues from the cloud save (§6.2, API
  contract).

### Saving a guest account

`POST /api/auth/link` with a password (a Google token comes with the menu, PBI-43) and a username, checked in the
form with `linkRequestSchema`, `usernameSchema` and `isUsernameAllowed` from `packages/shared`; nothing is sent while a
field is wrong.

- **Where:** the guest strip (after the first prestige, as before) gets a "Save account" button while the server
  answers. The prototype has the button at any time, so a tester does not have to reach a prestige first.
  `?popup=account` opens the form on the game screen for testing. Both go away when the account is saved.
- The game sends its current state first (`PUT /api/save`), so the account that is kept has the game as it is now.
- `409 LINK_CONFLICT` opens a window with `guestLevel` and `existingLevel` and two buttons. Each says plainly that the
  **other game is deleted**, because the server does that irreversibly. The server only reaches this answer after the
  password of that email has been proved.
- After `keep: "existing"` the guest's session is dead: the client calls `POST /api/session` at once, loads that
  account's save and its cache takes that account's id and version. After `keep: "guest"` or no conflict the account
  keeps its id and the session goes on.
- The password lives in the form only: it is sent once and cleared.

## Consequences

- The game talks to its own origin only: `/api/session`, `/api/auth/guest`, `/api/save`, `/api/auth/link`. The
  statement of PBI-06 and TC-06-14 that the prototype "sends nothing to a server" is retired on purpose; the test now
  says that nothing but these calls leaves the page.
- A player who plays offline, closes the page and opens it on **another** device loses that offline progress: the
  other device's cloud save is the only one it can see. Nothing can fix this without a server.
- The plausibility checks of PBI-30 will see a first save that jumps from a new account's save to a played local
  copy (the rule "no `userId`, brand new account" above). They must allow the first save of an account, or flag
  nobody for it.
- Per-IP limits count the player's address since #415: 10 new guests an hour, so a test run with many fresh browser
  contexts has to stay below that or reuse its contexts.

## Alternatives that were rejected

- **The save with more XP wins:** XP does not change with most of what a player does, so a player who only spent
  eggs would lose it.
- **Remember the version and compare it with the one after opening:** the opening itself raises it; only "exactly
  one more" is meaningful, which is what the rule above uses.
- **Ask the player which save to keep:** two saves of the same account are not two games; the player cannot tell
  them apart and the wrong answer loses progress.
- **Send a save for every change:** at 20 taps a second this is far more than the API's per-IP limit allows.
