# ADR 0005 · Privacy texts, what the database stores, and deleting an account

Status: accepted · Date: 2026-11-21 · Decided in: #345 · PBI-33 (#93) · Design doc: §6.5 · [API contract](../api.md),
[ADR 0004](0004-plausibility-checks.md)

## Context

§6.5 asks for three things: store as little as possible, a privacy policy and a KVKK notice in plain language that can be
reached from the menu and from account creation, and a "Delete account" that removes everything at once. The menu and the
settings screen belong to PBI-43, and the texts need a review by the course advisor or the university's legal office that the
team has to get itself.

## Decision

### What is stored, and the test that keeps it true

Only the username, the email (password accounts), the Google account ID and the game data are **personal or game data**;
besides them the database holds what keeps the service running (the hash of the device key, the active session, times, the
flag status, the flag log, the hash of a password reset token). `apps/api/src/privacy-inventory.int.test.ts` lists **every
column** of the database with its kind: a new column fails the test until it is listed, and the only `personal` columns it
allows are the username, its lower-case copy, the email, the password hash and the Google ID. It also checks that the flag log
names an account only through a nullable key that goes null with the account, and that a field a client adds to a save
(an email, a real name) is dropped by the save schema and never stored.

### The two documents

They are data, in `apps/web/src/content/legal-texts.ts`, and pages of the game: `?page=privacy` (English, the language of the
game) and `?page=kvkk` (Turkish, because the notice of KVKK article 10 has to be understood by the people it concerns). Their
facts come from the code (the 90 days of guests are `GUEST_RETENTION_DAYS`), and a unit test checks that each stored item is
named in both documents, in both languages.

- **They are drafts until someone has reviewed them.** `LEGAL_REVIEW` is `null`, and then each page says in its first lines
  that the team wrote it and no lawyer or advisor has read it. The review cannot be done in the code: when it has happened, put
  the reviewer and the date in `LEGAL_REVIEW` and the line goes. The acceptance criterion about the review stays open until then.
- The **controller** is "the team that made the game" and the contact is the public issue tracker, as for the flag notice.
  A legal office may want a named controller and a private address; that is the part most likely to change in the review.
- Where the data goes is said as it is (Render and Neon in Frankfurt, Cloudflare in front of Render, Resend for the reset
  email, Google for its sign-in), including that some of them are outside Turkey.

### Where they can be reached

The prototype has both links in its footer, the account form (account creation) and the deletion window have them too. The
game screen has no menu yet: PBI-43 builds it and must link `LEGAL_LINKS` and open the deletion window from "Settings"
(`?popup=delete` opens the window until then, as `?popup=account` does for the form).

### Deleting an account

- `DELETE /api/account` deletes the account at once, **without a grace period**: §6.5 says "immediately". The device keys,
  the save and the password reset token go with it (`ON DELETE CASCADE`), the leaderboard has no row of its own (it reads the
  saves), and the flag log keeps its rows without the account (`ON DELETE SET NULL`), which is the anonymising §6.5 asks for.
  Friendships, when PBI-32 adds them, must be `ON DELETE CASCADE` too.
- A guest can delete its account as well, and so can any device of a saved account: the request needs only the device key,
  as every other route does. It does not ask for the password again; the window asks once, with the safe button focused.
- The client then removes the copy in the browser and **stops writing it**: a copy that was written after the deletion would be
  sent to a new guest account when the page opens again (ADR 0003, "the device had to create a guest"), and the game would be
  back. The page starts again as a new player.
- If the server cannot be reached, **nothing is deleted** here either, and the window says so: a half deletion would leave the
  player believing the account is gone.

## Consequences

- Every PBI that stores something about a player (friends, achievements, a profile) adds its columns to the inventory test and
  its words to the two documents, in the same PR.
- A deployed copy of the database (a backup) is not touched by the deletion. The documents do not promise anything about
  backups; Neon's free plan keeps only a short history.
- The texts are in the game's own bundle, so changing them is a deploy; that is fine for a student project.

## Alternatives that were rejected

- **A grace period** (delete after 7 days, with an undo): kinder to a mistake, but §6.5 says immediately and a deleted guest
  has nothing to come back to.
- **Writing the texts only in the repository** (`docs/`): the player cannot reach them from the game.
- **A Turkish privacy policy too:** the policy is for every player of an English game; the KVKK notice is the Turkish one the law
  asks for.
