# API contract

PBI: #64 · Design doc: §5.2, §6.1–§6.4, §7.3 · Agreed in: #145 · Written by: Keray535 (#148) · Reviewed by: 0xAtasoy (#149)

The client group (Epic 2) and the server group (Epic 3) build against this page. The body types live in
`packages/shared/src/api.ts` and the save document in `packages/shared/src/save.ts` (#146), so both sides import
the same definitions. How the save is stored: [ADR 0001](decisions/0001-save-storage.md).

**Changing the contract:** open a PR that updates this page and the shared types together. It needs one approval
from each group (GDD §7.3, #145).

## Conventions

- Every route starts with `/api`. Bodies are JSON.
- The game and the API share one origin: the static site forwards `/api/*` to the API service (`render.yaml`).
- **Device key:** the login. The server sets it as an httpOnly, Secure, `SameSite=Lax` cookie when an account is
  created or logged in, and the browser sends it with every request. Client code never reads it.
- The cookie has a `Max-Age` of 400 days (the most Chrome allows), and every `POST /api/session` sets it again. For
  a guest it is the only way back to the account (§6.1-1, §6.1-4), so it only runs out after 400 days without
  opening the game; the server removes the guest after 90 (§6.1-6). `logout` and `DELETE /api/account` clear it.
- **Active session:** `POST /api/session` starts a session each time the game opens and makes every older one
  invalid (§6.2-1). Its `sessionId` goes in the body of `PUT /api/save`; the other routes only need the device key.
- Times are numbers: milliseconds since the Unix epoch. The server only trusts its own clock (§5.2).
- Eggs, XP and golden eggs are JSON numbers and can pass 10^18 (§7.1).
- **Auth** column below: _none_ = no device key needed; _device_ = any account, guest included; _permanent_ =
  guests get `403 GUEST_NOT_ALLOWED` (§6.1-5).
- Any route can answer `429 RATE_LIMITED`, so the tables below leave it out.

### Errors

Every error has the same body (`ApiError`):

```json
{ "error": { "code": "STALE_VERSION", "message": "The save is older than the one on the server." } }
```

`message` is for logs and developers. The client picks its text from `code`.

| HTTP | `code` | When |
| --- | --- | --- |
| 400 | `INVALID_REQUEST` | The body or a parameter fails its schema, or the action makes no sense (e.g. a friend request to yourself) |
| 401 | `UNAUTHENTICATED` | No device key, or it is invalid (account deleted, guest removed after 90 days) |
| 401 | `INVALID_CREDENTIALS` | Wrong login or password, invalid Google token, expired password-reset token |
| 403 | `GUEST_NOT_ALLOWED` | A guest calls a _permanent_ route |
| 404 | `NOT_FOUND` | Unknown username, friend request or friend |
| 409 | `STALE_VERSION` | `baseVersion` is not the latest version on the server (§6.2-2) |
| 409 | `SESSION_REPLACED` | The game was opened on another device (§6.2-1) |
| 409 | `USERNAME_TAKEN` / `EMAIL_TAKEN` | Already used; usernames are compared ignoring case (§6.1) |
| 409 | `LINK_CONFLICT` | The account being linked already has a game (§6.1-3); the body also has `guestLevel` and `existingLevel` (`LinkConflictError`) |
| 422 | `FRIEND_LIMIT` | You or the other player already have 100 friends (§6.4) |
| 429 | `RATE_LIMITED` | Too many requests |
| 400 | `USERNAME_REQUIRED` | The first Google sign-in of a Google account needs a `username` (§6.1) |
| 503 | `GOOGLE_UNAVAILABLE` | Google sign-in is not set up on the server, or Google's keys cannot be reached |

A **flagged account is not an error.** Its saves are accepted and the responses carry `flagged: true` (§6.2).

## Endpoints

### Accounts (§6.1, §6.5)

| Method and path | Auth | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| `POST /api/auth/guest` | none | – | `201 AccountResponse` | – |
| `POST /api/auth/register` | none | `RegisterRequest` | `201 AccountResponse` | 400, 409 `USERNAME_TAKEN` / `EMAIL_TAKEN` |
| `POST /api/auth/login` | none | `LoginRequest` | `200 AccountResponse` | 400, 401 `INVALID_CREDENTIALS` |
| `POST /api/auth/google` | none | `GoogleLoginRequest` | `200 AccountResponse` (`201` for a new account) | 400, 400 `USERNAME_REQUIRED`, 401 `INVALID_CREDENTIALS`, 409 `USERNAME_TAKEN`, 503 `GOOGLE_UNAVAILABLE` |
| `POST /api/auth/link` | device (guest) | `LinkRequest` | `200 AccountResponse` | 400, 401, 409 `USERNAME_TAKEN` / `EMAIL_TAKEN` / `LINK_CONFLICT` |
| `POST /api/auth/logout` | permanent | – | `204` | 401, 403 |
| `POST /api/auth/password-reset` | none | `PasswordResetRequest` | `204` | 400 |
| `POST /api/auth/password-reset/confirm` | none | `PasswordResetConfirm` | `204` | 400, 401 `INVALID_CREDENTIALS` |
| `DELETE /api/account` | device | – | `204` | 401 |

- Every route that creates an account (`guest`, `register`, `google`) also creates its save with `newSave()` at
  version 0, so loading always returns a save (#145).
- `login` in `LoginRequest` is an email or a username.
- `logout` makes this device forget the account (PBI-43): its device key is deleted and the cookie cleared; the
  account's other devices stay logged in. A guest gets `403 GUEST_NOT_ALLOWED`, because its device key is the only way
  back to its game (§6.1-1); it saves the account instead.
- `google` checks the Google ID token and stores only the Google account ID (§6.5). The first sign-in of a Google
  account needs a `username` (§6.1): without one the answer is `400 USERNAME_REQUIRED`, and the client asks for a username
  and sends the same token again with it. Later sign-ins log in and ignore `username` (PBI-26).
- `link` keeps the account ID; only the account type changes (§6.1-2). After `LINK_CONFLICT` the client shows both
  levels and sends the same request again with `keep: "guest"` or `keep: "existing"`. The request must prove the
  existing account is the player's: the password of that email (otherwise `401 INVALID_CREDENTIALS`, nothing changes)
  or a valid Google token of that Google account. `keep: "existing"` logs this device in to the existing account (a
  new device key) and deletes the guest; `keep: "guest"` deletes the existing account and its game and gives the guest
  its email or Google account. Only a guest can link; a permanent account gets `400 INVALID_REQUEST` (PBI-28).
- `DELETE /api/account` (PBI-33, §6.5) deletes the account of the device key at once, a guest too: the account, its save,
  its device keys (every device of it is signed out), its place on the leaderboard and, when they exist, its friendships.
  The rows of the flag log stay and lose the account (`ON DELETE SET NULL`, [ADR 0004](decisions/0004-plausibility-checks.md)).
  It answers `204` and clears the `device_key` cookie with the attributes it was set with. There is no undo and no grace
  period: the confirmation is the client's ("Delete account" asks once, [ADR 0005](decisions/0005-privacy-and-account-deletion.md)).
  The same email, username and Google ID can be used for a new account right away.
- Guests whose game is not opened (`POST /api/session`) for 90 days are deleted by the API's cleanup job (§6.1-6).
- `password-reset` always answers `204`, also for an unknown email, so nobody can test which emails have an account.
- `DELETE /api/account` deletes the account, its save, its friendships and its leaderboard entry right away (§6.5).

### Session and save (§5.2, §6.2)

| Method and path | Auth | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| `POST /api/session` | device | – | `200 SessionResponse` | 401 |
| `PUT /api/save` | device | `PutSaveRequest` | `200 PutSaveResponse` | 400, 401, 409 `SESSION_REPLACED` / `STALE_VERSION` |

`POST /api/session` makes this the only active session and adds the offline earnings to the save (time measured
from the last `saved_at` on the server). It stores the result right away, the same way as a save: `version + 1` and
`saved_at = now()` ([ADR 0001](decisions/0001-save-storage.md)). Then it returns the stored save with its `version`
and `savedAt`, and the client sends that `version` as its first `baseVersion`. It also returns `user`
(`{ id, username, guest }`, the same as `AccountResponse`), so a device that only opens the game knows whether to
offer "Save your account" and which account its local copy belongs to (PBI-34). This way the earnings reach the
server exactly once: a reload before the first save measures from the new `saved_at`, so the return screen does
not show again, and the next plausibility check starts from this moment. `offline` is the return screen summary
("While you were away you earned X eggs"), or `null` when there was nothing to add.

The offline earnings (§5.2, `applyOfflineEarnings` in `packages/shared`) are T × (Σ clicker power / interval) × the
expected value of the auto-clickers' critical hit and double click × time. Time runs from the stored `saved_at` to the
server clock; nothing the client sends is read, so changing the device clock has no effect. It is at most 4 hours,
plus 1 hour per tier of the offline upgrade (12 hours at tier 8). Combo, feeds and the manual click upgrades do not
apply. The eggs are added to `eggs` and `xp`, and every player level crossed pays its golden eggs. The summary is
`{ seconds, eggs, goldenEggs }`: the seconds that counted (after the limit), the eggs and the golden eggs earned. A coop
over its capacity (more than 50 chickens or 25 auto-clickers) earns nothing offline. The plausibility checks of
PBI-30 start from the stored save, with the offline earnings already added.

`PUT /api/save` runs its checks in this order:

1. Device key → `401`
2. Body against `putSaveRequestSchema` → `400`
3. `sessionId` is the active session → otherwise `409 SESSION_REPLACED`
4. `baseVersion` equals the stored version → otherwise `409 STALE_VERSION`
5. Plausibility, golden eggs, prestige points and achievements (§6.2-3, §6.2-4, §6.3) → a failure flags the account and is written to
   the flag log, but does not stop the save ([ADR 0004](decisions/0004-plausibility-checks.md))
6. Store with `version + 1` and `saved_at = now`, answer `{ version, savedAt, flagged }`

The client sends the returned `version` as its next `baseVersion`. A prestige is a normal save (§7.3). The client
saves every 15 s, on tab close and on `visibilitychange` (§6.2).

**Flags (PBI-30).** `flagged` is `true` in the answers of `PUT /api/save` and `POST /api/session` for as long as the
account is flagged, not only for the save that flagged it; the client shows the notice once each time the game is opened
(§6.2). A flag is cleared by the team by hand after reading the flag log (ADR 0004, "Reviewing flags"). Once an account is
flagged, a save is logged again only when it says something new: an egg growth always, a golden-egg balance, prestige
points or an unreadable number that stay wrong only when one of them was not in the last logged save (ADR 0004).

### Leaderboard (§6.3)

| Method and path | Auth | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET /api/leaderboard` | device | – | `200 LeaderboardResponse` | 401 |
| `GET /api/leaderboard/friends` | permanent | – | `200 LeaderboardResponse` | 401, 403 |

Sorted by total XP; `level` is shown. Guests and flagged accounts are not listed, and their `me` is `null`.

- `GET /api/leaderboard` returns the top 100. `me` is the caller's own entry with its `rank`, also when it is outside
  the top 100. Players with the same XP share a rank (the one of the first of them); the list is cut at 100 players, ordered
  by XP and then by username. `level` is worked out from the XP with the shared formula, not stored. The answer says
  `Cache-Control: no-store`: the list changes with every save and `me` is the caller's. One query ranks everyone with a
  window function over the index on `saves.xp`, so a deleted account and a flagged one are gone from the next answer (PBI-31).
- `GET /api/leaderboard/friends` returns the caller and every friend, so at most 101 entries, ranked among them.

### Friends (§6.4)

| Method and path | Auth | Body | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET /api/friends` | permanent | – | `200 FriendsResponse` | 401, 403 |
| `POST /api/friends/requests` | permanent | `FriendRequestBody` | `201 FriendRequest` | 400, 401, 403, 404, 422 |
| `POST /api/friends/requests/:id/accept` | permanent | – | `200 PlayerProfile` | 401, 403, 404, 422 |
| `POST /api/friends/requests/:id/decline` | permanent | – | `204` | 401, 403, 404 |
| `DELETE /api/friends/:userId` | permanent | – | `204` | 401, 403, 404 |
| `GET /api/players/:username` | permanent | – | `200 PlayerProfile` | 401, 403, 404 |

Requests go by username (compared ignoring case). Sending one to yourself, to a friend, to someone you already asked or to
someone who has already asked you (accept their request instead) is `400`. An unknown name, or a guest (it has none), is `404`.
The limit is `422 FRIEND_LIMIT`: you or the other player have 100 friends, or you have 100 open requests of your own; it is
checked again when the request is accepted. Only the addressee can accept or decline (`404` for anyone else, and for a request
that is gone). A friendship is two-sided: either can remove it. Decisions and the tables are in [ADR 0006](decisions/0006-friends.md).

- `GET /api/friends` lists the friends as profiles (sorted by username), and the open requests: `incoming` with the name of
  who asked, `outgoing` with the name asked. `PlayerProfile` is `{ id, username, level, prestigeCount, maxChickenLevel,
  achievements }` (the number of achievements): nothing else of a player is shown to a friend, and there is no messaging.
- `GET /api/players/:username` gives the same profile of any saved account (404 for a guest or an unknown name), so a player can
  look before asking.
- `GET /api/leaderboard/friends` is the global list among the player and the friends: every entry (at most 101), ranked by XP
  with equal XP sharing a rank; guests and flagged accounts are left out, and the caller's own `me` is `null` when it is
  flagged. Like the global one it is `no-store`.
- Deleting an account removes its requests and friendships on both sides (§6.5).

### Health

`GET /api/health` → `200 HealthResponse` (`{ status: "ok", uptimeSeconds }`), used by Render's health check. It
does not touch the database.

`GET /api/health/db` → `200 DatabaseHealthResponse` (`{ status: "ok" }`) when the database answers a query, `503`
with `{ status: "unavailable" }` when it does not (PBI-22). For people and for the test run after a deploy; the
game does not call it. It is the only route whose error body is not an `ApiError`.

## Flows

**Opening the game**

1. `POST /api/session`.
2. If that returns `401` (no account on this device yet, or the account was removed), call `POST /api/auth/guest`
   and then `POST /api/session` again.
3. Show the return screen when `offline` is not `null`, and the flag notice when `flagged` is `true`.

What the client does with the answer, with its local copy, with several saves at once and while the server is
away is in [ADR 0003](decisions/0003-client-cloud-sync.md).

**Opened on another device (§6.2-1)**

1. Device B calls `POST /api/session`, so device A's session stops being active.
2. Device A's next `PUT /api/save` gets `409 SESSION_REPLACED`. A shows "Game opened on another device – continue
   here".
3. "Continue here" calls `POST /api/session` on A and loads the cloud save. Now B gets `SESSION_REPLACED`.

`STALE_VERSION` shows no message. The session is checked first, so on this device it most likely means the answer
to an earlier save got lost. The client quietly calls `POST /api/session` and continues from the cloud save.

**Saving a guest account (§6.1-2, §6.1-3)**

1. `POST /api/auth/link` with a password or a Google token and a username.
2. On `409 LINK_CONFLICT`, show `guestLevel` and `existingLevel` and send the request again with `keep`.

### Password recovery (PBI-27)

Requests return empty 204 regardless of account existence, email throttle or delivery failure. Invalid bodies return 400, IP throttling returns 429. Only password accounts receive mail. Email is normalized.

Confirmation returns 204 once; unknown, expired, replaced and consumed well-formed tokens return 401. Malformed bodies return 400. GET never consumes links. Tokens have 256 random bits; only SHA-256 digests are stored. Links expire after 30 minutes and new requests replace old links. Consumption, password change and session/device revocation are one transaction; saves remain unchanged. Passwords require 8 characters and at most 72 UTF-8 bytes.

### Late-game upgrade compatibility (#538)

Save schema version remains 1: the existing upgrades ID-to-positive-tier record accepts lateManualCritMultiplier, lateClickerCritMultiplier and lateComboCap. Missing IDs mean zero tiers; no new save fields or database migration are introduced. The first 17 original upgrades must all be capped before any late tier is valid.

PUT /api/save still accepts a structurally valid but impossible save and flags it (GDD §6.2). Known upgrade tiers outside their cap or late ownership before the prerequisite produce an unreadable finding. Unknown IDs retain forward compatibility. Production/offline normalisation removes locked late effects without deleting the persisted save. Golden-egg validation includes the shared cost of all legitimately purchased late tiers; devices never supply authoritative effects or prices.

### Cosmetic entitlements (#539)

Schema version 1 retains the existing upgrades dictionary: cosmetic:meadow, cosmetic:twilight and cosmetic:royal use shared markers 1 (owned) and 2 (equipped). Missing keys mean the default coop. No new endpoint/field/migration. The current server counts each known cosmetic's one-time cost in golden-egg spending. Unknown cosmetic keys, invalid markers, multiple equips or missing gameplay prerequisites return 200 with flagged=true and unreadable findings; the raw save is retained. Malformed non-integer markers return 400 INVALID_REQUEST. Older clients/servers preserve these unknown keys; gameplay effects/completion ignore them. See ADR 0008 for mixed-version compatibility.
