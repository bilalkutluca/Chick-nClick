# PBI-33 · Test cases: Privacy policy, KVKK notice and account deletion

PBI: #93 · Design doc: §6.5 · [ADR 0005](../../decisions/0005-privacy-and-account-deletion.md) · API: [docs/api.md](../../api.md) ·
Written by: Bedirhan Kalkan, with Claude Code (#349) · Reviewed by: _(review task #350)_

**Scope:** what a player can read about their data and what they can delete (PBI-33 acceptance criteria):
- a privacy policy and a KVKK notice in plain language, reachable from the game and from account creation, **and reviewed by
  the course advisor or the university's legal office** (AC 1);
- "Delete account": after a confirmation the account, its save, its friendships and its leaderboard entry are removed at
  once, and the flag log is anonymised (AC 2);
- only the username, the email (password accounts), the Google ID and the game data are stored (AC 3).

Not covered here: the friendships and the leaderboard, which do not exist yet (PBI-32, PBI-31: their cases check that a deleted
account is gone from them); the menu of the game screen that will hold the links and the button (PBI-43); Google sign-in.

**How to test:** on the staging site (https://chicknclick.onrender.com) in Chrome with the developer tools open on the
**Network** tab (filter Fetch/XHR).
- A **device** is a browser profile with its own cookies: a normal window is one, a private window another (close every
  private window first, because private windows share cookies with each other).
- The server allows **10 new guests an hour per address**. Each case that opens the game in a new device uses one.
- The prototype is the page `/`. Its footer has "Start over", "Delete account" (while the server answers) and the two links.
  On the game screen (`/?ui=game`) the menu does not exist yet: `/?ui=game&popup=delete` opens the same window.
- The deletion needs the **same-origin** site: run these cases on staging, not on a copy of the page.
- One `401` in the console on the very first visit is expected (docs/api.md, "Opening the game").
- The two documents are drafts until someone has reviewed them: each page says so at the top (TC-33-04).

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-33-01 | The privacy policy is a page of the game, reachable from its footer | Manual | AC 1 · §6.5 |
| TC-33-02 | The KVKK notice is a page in Turkish, with the rights of article 11 | Manual | AC 1 · §6.5 |
| TC-33-03 | Both documents are reachable from account creation and from the deletion window | Manual | AC 1 · §6.5 |
| TC-33-04 | The documents have been reviewed by the course advisor or the legal office | Review *(a person)* | AC 1 · §6.5 |
| TC-33-05 | "Delete account" says what goes and deletes nothing until confirmed | Manual | AC 2 · §6.5 |
| TC-33-06 | Deleting a guest removes the account, the key and the copy in the browser, and starts a new game | Manual | AC 2 · §6.5 |
| TC-33-07 | Deleting a saved account frees its email and username, and its other devices are signed out | Manual | AC 2 · §6.5 |
| TC-33-08 | Nothing is deleted when the server cannot be reached | Manual | AC 2 |
| TC-33-09 | The rows of the flag log stay without the account | Manual *(Neon console access)* | AC 2 · §6.5 |
| TC-33-10 | Only the username, email, Google ID and game data are stored | Manual *(Neon console access)* and Automated | AC 3 · §6.5 |
| TC-33-11 | Nothing is written about a player after the account is deleted | Manual | AC 2 |
| TC-33-12 | The deletion, the pages and the inventory of the database | Automated | AC 1–3 |

## TC-33-01 · The privacy policy is a page of the game, reachable from its footer

- **Covers:** AC 1 · GDD §6.5
- **Type:** Manual
- **Preconditions:** A device with a guest (the game open, footer "Saved on the farm server as a guest.").
- **Steps:**
  1. In the footer click "Privacy policy" (it opens in a new tab).
  2. Read the page: the headings and the list "What we store".
  3. Look at the Network tab of the new tab.
- **Expected:** Step 1: the address ends with `?page=privacy`, the title is **Privacy policy**, "Last updated" has a date.
  Step 2: the headings are "Who we are", "What we store", "What we do not do", "Why we use it", "Guest accounts", "Where it is
  stored, and who handles it", "The cookie", "How long we keep it", "Delete your account", "Your rights", "Changes". "What we
  store" lists the username, the email (password accounts only), a hash of the password, the Google account ID, the game data,
  the device key and the flag log, and says nothing else from Google is stored. The page has a link back to the game and one to
  the KVKK notice. Step 3: the page makes **no request** to `/api`.

## TC-33-02 · The KVKK notice is a page in Turkish, with the rights of article 11

- **Covers:** AC 1 · GDD §6.5
- **Type:** Manual
- **Steps:**
  1. Open `https://chicknclick.onrender.com/?page=kvkk`.
  2. Read the headings, and count the rights under "Haklarınız (KVKK m. 11)".
  3. In the Console run `document.querySelector('main').lang`.
- **Expected:** Step 1: the title is **KVKK Aydınlatma Metni**, the text is in Turkish and the link back says "Oyuna dön".
  Step 2: the headings include "Veri sorumlusu", "İşlenen kişisel veriler", "Verilerin aktarıldığı taraflar ve yurt dışına
  aktarım", "Saklama süresi", "Hesabınızı silme", "Başvuru"; the rights are **8** items. Step 3: `'tr'`.

## TC-33-03 · Both documents are reachable from account creation and from the deletion window

- **Covers:** AC 1 · GDD §6.5 ("from the menu and from account creation")
- **Type:** Manual
- **Preconditions:** A device with a guest.
- **Steps:**
  1. Click "Save your account" (the account form). Look under the first paragraph.
  2. Close the form, click "Delete account". Look in the window.
  3. Click each link.
- **Expected:** Step 1 and 2: both windows show the links **Privacy policy** and **KVKK notice (Turkish)**. Step 3: each opens its
  page in a new tab (`?page=privacy`, `?page=kvkk`); the form or the window stays open in the first tab. The game screen has no
  menu yet; PBI-43 adds the links there.

## TC-33-04 · The documents have been reviewed by the course advisor or the legal office

- **Covers:** AC 1 · GDD §6.5 ("the course advisor or the university's legal office should give an opinion")
- **Type:** Review *(a person outside the team)*
- **Steps:**
  1. Give the two pages to the course advisor or the legal office.
  2. When they have read them, put their name and the date in `LEGAL_REVIEW` (`apps/web/src/content/legal-texts.ts`).
- **Expected:** Until then each page shows, at the top, "This text was written by the team and has not been reviewed by a lawyer or by
  our course advisor yet." (Turkish: "Bu metni ekip yazdı; henüz bir hukukçu ya da ders danışmanımız tarafından incelenmedi.").
  After the review the line says who reviewed it and when. **This case stays Blocked until a reviewer has been recorded.**

## TC-33-05 · "Delete account" says what goes and deletes nothing until confirmed

- **Covers:** AC 2 · GDD §6.5
- **Type:** Manual
- **Preconditions:** A device with a guest that has a game: buy one chicken ("Coop 2/50").
- **Steps:**
  1. Click "Delete account" in the footer.
  2. Read the window, and see which button has the focus.
  3. Click Cancel. Look at the Network tab and reload the page.
- **Expected:** Step 2: the window **"Delete account"** says "This deletes your account and your game at once. It cannot be
  undone." and lists: your account and your game; your device keys (every device you are signed in on is signed out); your
  place on the leaderboard, and your friendships if you have any; and says that notes about unusual saves stay without anything
  that points to you. **Cancel** has the focus. Step 3: the window closes, **no `DELETE` request** was sent, and after the
  reload the game is still "Coop 2/50".

## TC-33-06 · Deleting a guest removes the account, the key and the copy in the browser, and starts a new game

- **Covers:** AC 2 · GDD §6.5
- **Type:** Manual
- **Preconditions:** As TC-33-05 (a guest with "Coop 2/50"). In **Application → Local storage** the key `chicknclick.save`
  exists, and in **Cookies** `device_key`.
- **Steps:**
  1. Click "Delete account", then "Delete my account".
  2. Look at the window, the Network tab, **Application → Local storage** and **Cookies**. Wait 20 seconds with the window open.
  3. Click "Start a new game".
- **Expected:** Step 1/2: `DELETE /api/account` answers **204**; the window **"Account deleted"** says "Your account and your game were
  deleted. Nothing about you is stored on the farm server any more." and has no close button (Escape does nothing). The cookie
  `device_key` is gone, `chicknclick.save` is gone **and does not come back** after 20 seconds, and no `save` request is sent.
  Step 3: the page reloads: `session` **401**, `guest` **201**, `session` 200; the footer says "Saved on the farm server as a
  guest."; the game is **"Coop 1/50"** with 0 eggs: the old game did not come back into the new account.

## TC-33-07 · Deleting a saved account frees its email and username, and its other devices are signed out

- **Covers:** AC 2 · GDD §6.5
- **Type:** Manual
- **Preconditions:** Two devices: window A (normal) and window B (private). In A save the account (email E, username U, a
  password P). In B open the game page `/?ui=sprites` and in its Console run
  `await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'E', password: 'P' }) }).then((r) => r.status)`
  (with the real email and password): it answers **200**, so B is signed in to the same account.
- **Steps:**
  1. In A delete the account (TC-33-06 step 1).
  2. In B run `await fetch('/api/session', { method: 'POST' }).then((r) => r.status)`.
  3. In B run the login of the preconditions again.
  4. In A, after "Start a new game", save an account with the **same** email E and username U.
- **Expected:** Step 2: **401** (B was signed out with the account). Step 3: **401** (`INVALID_CREDENTIALS`): the account cannot be
  logged in to. Step 4: `link` answers **200**: the email and the username are free again.

## TC-33-08 · Nothing is deleted when the server cannot be reached

- **Covers:** AC 2
- **Type:** Manual
- **Preconditions:** A device with a guest that has a game ("Coop 2/50").
- **Steps:**
  1. Set Network to **Offline**. Click "Delete account", then "Delete my account".
  2. Set Network back to **No throttling**. Click "Delete my account" again.
- **Expected:** Step 1: the window stays and says "The farm server cannot be reached, so nothing was deleted. Try again in a
  moment."; the game and `chicknclick.save` are untouched. Step 2: `DELETE /api/account` answers 204 and the window "Account
  deleted" appears.

## TC-33-09 · The rows of the flag log stay without the account

- **Covers:** AC 2 · GDD §6.5 ("the flag log is anonymised")
- **Type:** Manual *(needs the Neon console; without it **Blocked**, not failed)*
- **Preconditions:** A flagged guest (PBI-30, TC-30-02) whose user id is known; the rows exist:
  `SELECT reason, user_id FROM flag_logs WHERE user_id = '<id>';`
- **Steps:**
  1. Delete that account (TC-33-06).
  2. `SELECT count(*) FROM flag_logs WHERE user_id = '<id>';`
  3. `SELECT reason, details FROM flag_logs WHERE user_id IS NULL ORDER BY created_at DESC LIMIT 5;`
- **Expected:** Step 2: **0**. Step 3: the rows of the account are there, with `user_id` empty and the same `reason` and `details`
  (numbers only: no email, no save).

## TC-33-10 · Only the username, email, Google ID and game data are stored

- **Covers:** AC 3 · GDD §6.5
- **Type:** Manual *(Neon console access)* and Automated (TC-33-12)
- **Steps:**
  1. In the Neon console run:
     `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name <> '_prisma_migrations' ORDER BY table_name, ordinal_position;`
  2. Compare with the list "What we store" of the privacy policy.
- **Expected:** The tables are `users`, `device_keys`, `saves`, `password_resets`, `flag_logs` and nothing else. The columns that are about the person
  are `users.username`, `users.username_key`, `users.email`, `users.password_hash` and `users.google_id`; the game is `saves.data`
  and `saves.xp`; everything else is technical (ids, times, versions, the hash of a device key, the active session, the flag
  status and the numbers of the flag log). There is no column for a real name, a date of birth, a picture or an IP address.

## TC-33-11 · Nothing is written about a player after the account is deleted

- **Covers:** AC 2 · ADR 0005
- **Type:** Manual
- **Steps:**
  1. Delete a guest account with a game (TC-33-06 step 1) and leave the window open for 30 seconds.
  2. In the Console run `localStorage.getItem('chicknclick.save')`.
  3. Close the tab without pressing "Start a new game", and open the game again in a new tab.
- **Expected:** Step 2: `null`. Step 3: a **new** game: "Coop 1/50" and 0 eggs, a new guest (`guest` 201). The deleted game does not
  come back through a copy the browser wrote after the deletion.

## TC-33-12 · The deletion, the pages and the inventory of the database

- **Covers:** AC 1–3
- **Type:** Automated
- **Expected:** These pass in `ci`:
  - `apps/api/src/test/account-delete-contract.ts`, run against memory (`account-delete.test.ts`) and PostgreSQL
    (`account-delete.int.test.ts`): a device is needed, 204 and the cookie cleared with its attributes, the second call is 401, other
    accounts are untouched, a password account with its other devices, its email and username freed, a Google account, the flag log
    rows without the account;
  - `apps/api/src/privacy-inventory.int.test.ts`: every column of the database by kind, the personal columns are only the five
    named in TC-33-10, the flag log's key goes null with the account, and a field a client adds to a save is not stored;
  - `apps/web/src/ui/LegalPage.test.tsx`: every stored item is named in both documents in both languages, the retention of guests
    is the number the server uses, the draft line, the pages, the 8 rights;
  - `apps/web/src/prototype/delete.test.tsx`: the window, nothing sent before the confirmation, nothing written after the
    deletion, the server unreachable;
  - `apps/web/e2e/privacy.spec.ts`: the pages, the links and the whole deletion in a browser.
