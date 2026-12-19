# ADR 0006 · Friends: two tables, the limit of 100 and what a friend sees

Status: accepted · Date: 2026-11-21 · Decided in: #338 · PBI-32 (#92) · Design doc: §6.4 · [API contract](../api.md),
[ADR 0005](0005-privacy-and-account-deletion.md)

## Context

§6.4 gives the rules: a request by username that the other side accepts or declines, removal, at most 100 friends, a profile with
five facts, a friends leaderboard on the global order, and no messaging. The contract (`docs/api.md`, #145) fixed the routes and
the shapes. What it leaves open is how to store it so that the limit holds when two requests arrive together, and how the
friendships go when an account is deleted (ADR 0005 asked for `ON DELETE CASCADE`).

## Decision

- **Two tables.** `friend_requests` (`id`, `from_user_id`, `to_user_id`, one open request for a pair of players in a direction) and
  `friendships` (`user_id`, `friend_id`): a friendship is **two rows, one for each side**. Listing a player's friends and
  counting them for the limit are then one lookup by `user_id`, and removing a friendship deletes both rows. Both tables
  cascade with either account, so deleting an account removes its friendships and requests on both sides (§6.5).
- **The limit of 100 is checked twice**, when asking and when accepting, and on both players. Two requests at the same time must not
  both pass it, so the two players are locked (`SELECT … FOR UPDATE`, in id order, so two transactions cannot wait for each other)
  before they are counted. A player also cannot have more than **100 open requests of their own**: without a cap one account could
  fill the list of every other player with requests (there is no messaging, but the list would still be spam). Both are
  `422 FRIEND_LIMIT`.
- **A request to someone who asked you is a 400**, not an automatic accept: the answer of an accept is the friend's profile, and
  that of a request is the new request, and the player should see what they accept.
- **Only the addressee answers.** The asker cannot cancel a request with the routes of the contract; it is declined or waits.
  (Withdrawing an own request is a small addition for later; it is not in §6.4.)
- **A profile is for any saved account**, by username: it shows the username, the player level (worked out from the XP), the
  prestige count, the highest chicken level and the number of achievements, read from the save document in the same query. These
  are the facts the leaderboard and the friends list already show; no email, no id of the account is hidden or shown beyond the
  `id` the routes need (`DELETE /friends/:userId`).
- **The friends leaderboard** is the global query on a smaller set: the player and the friends, flagged accounts and guests left out,
  ranks shared by equal XP, no limit needed (101 at most).
- **Friendships are personal data.** The privacy inventory test has a kind `social` for exactly the four columns of the two tables,
  and the two documents say what is stored, for how long, and what a friend sees.

## Consequences

- A flagged account stays a friend and can use every friends route; it only leaves the friends leaderboard (§6.2).
- Usernames can be tried to find out whether they exist (`404` or not). They are public on the leaderboard anyway.
- Withdrawing an own request, blocking a player and a list of suggestions are not in §6.4 and are not built.

## Alternatives that were rejected

- **One row per friendship with the two ids in a fixed order:** the limit and the list would need `OR` over two columns and a
  union; two rows make both a lookup.
- **No cap on open requests:** one account could ask every player.
- **Accepting at once when both have asked:** it would make the contract's answer of a request depend on who was first.
