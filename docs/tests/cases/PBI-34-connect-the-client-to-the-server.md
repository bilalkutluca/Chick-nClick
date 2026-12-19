# PBI-34 · Test cases: Connect the client to the server

PBI: #94 · Design doc: §6.1, §6.2 · [ADR 0003](../../decisions/0003-client-cloud-sync.md) · API: [docs/api.md](../../api.md) ·
Written by: Bedirhan Kalkan, with Claude Code (#359) · Reviewed by: _(review task #360)_

**Scope:** the game plays on the farm server (the prototype, and the game screen with `?ui=game`):
- the first visit makes a guest and its device key, and the cloud save is the game (AC 1);
- "Opened on another device – continue here", and saving a guest account with the choice of which game to keep when the
  email already has one (AC 2);
- the game stays playable when the server cannot be reached and sends what was played when it is back (AC 3).

Not covered here: the server's own rules, which have their cases already (offline earnings: PBI-29; plausibility
checks and the flag notice: PBI-30; accounts: PBI-23, PBI-25, PBI-28); Google sign-in in the form (PBI-43); a sign-in
screen for a returning device (not in this PBI). The flag notice and the other-device window can also be opened without a
server with `?popup=flag` and `?popup=device` (PBI-41).

**How to test:** on the staging site (https://chicknclick.onrender.com) in Chrome with the developer tools open on the
**Network** tab, filter **Fetch/XHR**.
- A **device** is a browser profile that has its own cookies: a normal window is one device, a private window is another
  (close every private window first, because private windows share cookies with each other). Two tabs of one window are
  **one** device, which is what TC-34-03 uses to open the game twice.
- The server allows **10 new guests an hour per address**. Each case that opens the game in a new device uses one.
  Run the cases in two sessions an hour apart, or reuse devices, and stop when `POST /api/auth/guest` answers `429`.
- To cut the connection: **Network → throttling → Offline**, or **⋮ → More tools → Network request blocking**, turn it on
  and add the pattern `*/api/*`.
- To look at "the cloud, not this browser", **Application → Local storage → delete `chicknclick.save`**, and open the game
  in a **new tab of the same window within 10 seconds** (the game writes the copy again every 15 seconds; if the key is
  back before the new tab has opened, repeat).
- The prototype shows the server's state in its footer: "Connecting to the farm server…", "Saved on the farm server as a
  guest." or "Saved on the farm server." The game screen shows only "Farm server offline" (a strip under the top bar).
- **One `401` in the console on the very first visit is expected**: it is the answer to `POST /api/session` that the
  game waits for before it makes a guest (docs/api.md, "Opening the game"). It is not an error of the game.
- Use a new email for each run, for example `tester34-4821@example.com`, and a new username (3–16 letters, digits or
  underscores). No email is sent.

| ID | Title | Type | Covers |
| --- | --- | --- | --- |
| TC-34-01 | The first visit makes a guest and a device key; the next visit only opens the session | Manual | AC 1 · §6.1-1 |
| TC-34-02 | The cloud save is the game, not the copy in the browser | Manual | AC 1 · §6.2 |
| TC-34-03 | Opened on another device: Continue here | Manual | AC 2 · §6.2-1 |
| TC-34-04 | A guest saves the account and keeps the game | Manual | AC 2 · §6.1-2 |
| TC-34-05 | The form says what is wrong, and the server's refusals | Manual | AC 2 · §6.1 |
| TC-34-06 | The email already has a game: keep this game | Manual | AC 2 · §6.1-3 |
| TC-34-07 | The email already has a game: use that game | Manual | AC 2 · §6.1-3 |
| TC-34-08 | The return summary comes from the server | Manual | AC 1 · §5.2 |
| TC-34-09 | The server goes away while playing | Manual | AC 3 · §6.2 |
| TC-34-10 | The server is away when the game opens | Manual | AC 3 · UC-1 |
| TC-34-11 | The sleeping server wakes up | Manual *(staging, idle time)* | AC 3 · ADR 0002 |
| TC-34-12 | Start over reaches the cloud | Manual | AC 1 |
| TC-34-13 | A prepared test state never talks to the server | Manual | AC 1 |
| TC-34-14 | The game screen plays on the server too | Manual | AC 1, AC 3 |
| TC-34-15 | Nothing but the game's own calls leaves the page | Automated (`apps/web/e2e/smoke.spec.ts`) | AC 1 |
| TC-34-16 | The rules of opening, saving, two devices and the form | Automated | AC 1–3 |

## TC-34-01 · The first visit makes a guest and a device key; the next visit only opens the session

- **Covers:** AC 1 · GDD §6.1-1 · docs/api.md "Opening the game"
- **Type:** Manual
- **Preconditions:** A device that has never opened the game: a new private window, with the Network tab open before
  the address is typed.
- **Steps:**
  1. Open the game.
  2. Look at the requests, then at the footer of the prototype.
  3. In **Application → Cookies**, look at `device_key`. In the Console, run `document.cookie`.
  4. Reload the page and look at the requests again.
- **Expected:** Step 2: three requests in this order: `session` **401**, `guest` **201**, `session` **200**; the footer
  says "Saved in this browser. Saved on the farm server as a guest." Step 3: the cookie `device_key` is **HttpOnly**,
  **Secure**, **SameSite Lax**, path `/api`; `document.cookie` does not contain it. Step 4: only `session` **200**, no
  new guest.

## TC-34-02 · The cloud save is the game, not the copy in the browser

- **Covers:** AC 1 · GDD §6.2 ("the cloud save replaces the local save loop")
- **Type:** Manual
- **Preconditions:** A device with a guest (TC-34-01).
- **Steps:**
  1. Tap until "Buy ×1" is enabled and buy two chickens: "Coop 3/50". Note the eggs.
  2. Wait until a `save` request (**PUT**) answers **200**; it comes within 15 seconds of a change.
  3. Delete `chicknclick.save` in **Application → Local storage**, and at once open the game in a **new tab** of the
     same window.
- **Expected:** Step 2: `save` **200**. Step 3: the new tab shows "Coop 3/50" and the eggs of the first tab, although the
  browser had no copy; the key `chicknclick.save` is there again, with `"dirty": false` in its `cloud` part.

## TC-34-03 · Opened on another device: Continue here

- **Covers:** AC 2 · GDD §6.2-1 · docs/api.md "Two devices"
- **Type:** Manual
- **Preconditions:** A device with a guest, with the game open in tab A.
- **Steps:**
  1. In tab A tap 8 times and wait for a `save` **200**. Note the eggs.
  2. Open the game in a second tab of the same window (tab B). Compare its eggs with A's.
  3. In tab A tap once. Wait up to 15 seconds.
  4. Press Escape, then click beside the window. Look for a close button.
  5. Click "Continue here".
  6. In tab B tap once and wait up to 15 seconds.
- **Expected:** Step 2: B shows A's eggs. Step 3: A shows the window **"Opened on another device"** (`save` answers
  **409**). Step 4: the window stays; it has no close button. Step 5: the window closes and A shows the **cloud** game:
  the eggs of step 1, without the tap of step 3 (that tap was never saved). Step 6: B now shows "Opened on another
  device".

## TC-34-04 · A guest saves the account and keeps the game

- **Covers:** AC 2 · GDD §6.1-2 · docs/api.md "Saving a guest account"
- **Type:** Manual
- **Preconditions:** A device with a guest, and an email and a username nobody has used.
- **Steps:**
  1. In the prototype click "Save your account" (in the footer). On the game screen, after the first prestige, click
     "Save account" on the guest strip, or open `/?ui=game&popup=account`.
  2. Fill in the email, the username and a password of at least 8 characters, and click "Save account".
  3. Click OK. Look at the footer and the button. Reload the page.
- **Expected:** Step 2: a `link` request answers **200**, and the window says "Saved. Your game now belongs to
  *username*." Step 3: the "Save your account" button is gone; the footer says "Saved on the farm server." (no "as a
  guest"), also after the reload. The game is the one from before. The password appears in no request but `link`.

## TC-34-05 · The form says what is wrong, and the server's refusals

- **Covers:** AC 2 · GDD §6.1
- **Type:** Manual
- **Preconditions:** A device with a guest; the account of TC-34-04 exists.
- **Steps:**
  1. Open the form and click "Save account" with the fields empty.
  2. Type a valid email, the username `fuck_you` and the password `short`, and click "Save account".
  3. Type the username of the account of TC-34-04 and a good password, and click "Save account".
  4. Type the **email of TC-34-04** with the username `Other_<number>` and a **wrong** password, and click "Save
     account".
- **Expected:** Step 1: three messages ("Enter a valid email address.", "Use 3 to 16 English letters, digits or
  underscores.", "Use at least 8 characters and at most 72 bytes.") and no `link` request. Step 2: "Choose another
  username." **and** the password message, and no `link` request. Step 3: `link` **409**, "That username is taken.
  Choose another one."; what was typed stays. Step 4: `link` **401**, "That email already has an account, and this is
  not its password. …"; no "You already have a game" window.

## TC-34-06 · The email already has a game: keep this game

- **Covers:** AC 2 · GDD §6.1-3
- **Type:** Manual
- **Preconditions:** Two devices at once: window A (normal) and window B (private).
- **Steps:**
  1. In A open the game, buy two chickens ("Coop 3/50"), wait for a `save` **200**, and save the account with the email
     E, a username and a password P (TC-34-04).
  2. In B open the game, tap 6 times ("Coop 1/50"; note the eggs), click "Save your account" and fill in the email E,
     **another** username and the password P.
  3. Read the window. Click "Keep this game (Level 1)".
  4. Click OK, then reload B.
  5. Reload A.
- **Expected:** Step 3: the window **"You already have a game"** says "The account E already has a game." and has the
  buttons "Use that game (Level 1)" with the line "The game on this device is deleted." and "Keep this game (Level 1)"
  with the line "The game of that account is deleted." and Cancel (the levels are the players' levels; both games are
  below 1,000 XP, so both are 1). The first request answered **409**. Step 4: `link` answers **200**; the window says
  "Saved. Your game now belongs to …"; B still shows "Coop 1/50" and the same eggs, with "Saved on the farm server."
  also after the reload. Step 5: A's account is gone, so A makes a **new guest** (`session` 401, `guest` 201, `session`
  200) and **keeps its game**: "Coop 3/50", "Saved on the farm server as a guest."

## TC-34-07 · The email already has a game: use that game

- **Covers:** AC 2 · GDD §6.1-3
- **Type:** Manual
- **Preconditions:** As TC-34-06, with new emails and usernames (a new account for A).
- **Steps:**
  1. As TC-34-06 step 1 and step 2.
  2. Click "Use that game (Level 1)".
  3. Click OK, then reload B.
  4. Reload A.
- **Expected:** Step 2: `link` answers **200** with the second request, and B opens a session again (`session` 200
  after `link`). Step 3: B shows A's game, "Coop 3/50", with "Saved on the farm server." (no "as a guest"), also after the
  reload. Step 4: A is unchanged: "Coop 3/50", its account, no new guest.

## TC-34-08 · The return summary comes from the server

- **Covers:** AC 1 · GDD §5.2 · PBI-29 (TC-29-09 could not be run before the game loaded its save from the API)
- **Type:** Manual
- **Preconditions:** A device with a guest.
- **Steps:**
  1. Tap until "Buy clickers ×1" is enabled and buy one auto-clicker: "Auto-clickers 1/25".
  2. Wait for a `save` **200**, then close the tab.
  3. Wait 75 seconds and open the game.
  4. Click Collect.
- **Expected:** Step 3: the window **"Welcome back!"** with "Away for 1:1x" and "While you were away you earned about 8
  eggs" (7.5 clicks of 1 egg with the average bonus of critical hits and double clicks; 8.4 was measured). Step 4: the
  window closes and the game has those eggs. Opening again within seconds may show a new summary of those few seconds:
  the server counts from the last save (PBI-29, TC-29-07).

## TC-34-09 · The server goes away while playing

- **Covers:** AC 3 · GDD §6.2 · ADR 0003 "When the server cannot be reached"
- **Type:** Manual
- **Preconditions:** A device with a guest, the game open and online.
- **Steps:**
  1. Tap 5 times and wait for a `save` **200**.
  2. Set Network to **Offline**. Tap 4 times and wait up to 15 seconds.
  3. Keep playing for 20 seconds: tap 6 more times. Note the eggs.
  4. Set Network back to **No throttling**. Wait until the notice goes away; it takes 15 seconds or a little more.
  5. Delete `chicknclick.save` and open the game in a **new tab** of the same window within 10 seconds.
- **Expected:** Step 2: the notice **"Farm server offline"** with "You can keep playing…" appears (a line above the footer
  in the prototype, a strip under the top bar on the game screen). Step 3: the coop and the buttons keep working. Step 4:
  the notice goes away by itself (the game tries again after 15 s, 30 s, then every 60 s), and the footer says "Saved on
  the farm server …". Step 5: the new tab shows the eggs of step 3: what was played offline is in the cloud.

## TC-34-10 · The server is away when the game opens

- **Covers:** AC 3 · UC-1 · ADR 0003
- **Type:** Manual
- **Preconditions:** A device that has never opened the game (a new private window), Network request blocking on with
  the pattern `*/api/*`.
- **Steps:**
  1. Open the game.
  2. Tap 8 times and buy one chicken ("Coop 2/50"). Note the eggs.
  3. Turn the request blocking off. Wait until the notice goes away.
  4. Delete `chicknclick.save` and open the game in a **new tab** of the same window within 10 seconds.
- **Expected:** Step 1: the game is playable at once and says **"Farm server offline"**. Step 3: within about 15 seconds
  the requests are `session` 401, `guest` 201, `session` 200, `save` 200 (the first game of this device is sent to its
  new account), and the notice goes away. Step 4: the new tab shows "Coop 2/50" and the eggs of step 2.

## TC-34-11 · The sleeping server wakes up

- **Covers:** AC 3 · ADR 0002 (the free API sleeps after 15 minutes without traffic and wakes in up to a minute)
- **Type:** Manual *(staging; needs 20 minutes without any request to the API)*
- **Preconditions:** Nobody has used the staging site for 20 minutes; a new private window.
- **Steps:**
  1. Open the game and tap at once, as a player would.
  2. Watch the footer and the Network tab until the first `session` request is answered.
- **Expected:** The game is playable from the first second. While the API wakes (up to about a minute) the footer says
  "Connecting to the farm server…" or the notice "Farm server offline" shows; then the footer says "Saved on the farm
  server as a guest." and the taps of step 1 are still in the game (the local copy won: a game played before the
  account existed is sent to it).

## TC-34-12 · Start over reaches the cloud

- **Covers:** AC 1 · ADR 0003 ("Start over" sends a new save)
- **Type:** Manual
- **Preconditions:** A device with a guest, with a game that has moved on (buy a chicken: "Coop 2/50").
- **Steps:**
  1. Click "Start over". Look at the requests.
  2. Reload the page.
- **Expected:** Step 1: "Coop 1/50", 0 eggs, and a `save` **200** at once. Step 2: still "Coop 1/50" and 0 eggs: the old
  game of the cloud did not come back.

## TC-34-13 · A prepared test state never talks to the server

- **Covers:** AC 1 · ADR 0003 (`big-numbers` would put 1.23 × 10³⁶ XP into a real account)
- **Type:** Manual
- **Preconditions:** A device with a guest and a game.
- **Steps:**
  1. Open `/?state=big-numbers` with the Network tab open. Wait 20 seconds.
  2. Open `/` again.
- **Expected:** Step 1: 999.9T eggs, the footer says "Test state: nothing is saved." and there is **no request to
  `/api`**. Step 2: the game of before, unchanged.

## TC-34-14 · The game screen plays on the server too

- **Covers:** AC 1, AC 3
- **Type:** Manual
- **Preconditions:** A new private window.
- **Steps:**
  1. Open `/?ui=game`. Click the coop in the middle.
  2. Wait up to 15 seconds.
  3. Set Network to Offline, click the coop twice, wait up to 15 seconds.
- **Expected:** Step 1: `session` 401, `guest` 201, `session` 200. Step 2: `save` **200**. Step 3: a strip "Farm server
  offline" appears under the top bar, and the coop keeps working.

## TC-34-15 · Nothing but the game's own calls leaves the page

- **Covers:** AC 1 · retires "nothing is sent to a server" of PBI-06 (TC-06-14), by ADR 0003
- **Type:** Automated (`apps/web/e2e/smoke.spec.ts`, `apps/web/src/App.test.tsx`)
- **Expected:** After the page has loaded and the game has been played, the only requests are to the page's own address,
  and under `/api` only `session`, `guest`, `save` and `link`; the console has no error but the first-visit `401`.

## TC-34-16 · The rules of opening, saving, two devices and the form

- **Covers:** AC 1–3
- **Type:** Automated
- **Expected:** These pass in `ci`:
  - `apps/web/src/services/cloud-sync.test.ts`: which save is played (every row of the rule of ADR 0003), the guest made
    just now, one save at a time with the newest state behind it, every refusal, the pause 15/30/60 s;
  - `apps/web/src/services/cloud-api.test.ts`: what is sent, what counts as "unreachable";
  - `apps/web/src/services/local-save.test.ts`: the cloud mark of the copy in the browser, old copies;
  - `apps/web/src/prototype/cloud.test.tsx`: the whole prototype against a fake server (opening, autosave, pagehide,
    prestige and feed at once, Start over, server away, two devices, stale version, test states);
  - `apps/web/src/prototype/account.test.tsx`, `apps/web/src/ui/popups/Popups.test.tsx`,
    `apps/web/src/ui/GameScreen.test.tsx`: the form, the conflict window, the guest strip, the strip "Farm server
    offline";
  - `apps/web/e2e/account.spec.ts`: saving the account, a taken username, joining the other game;
  - `apps/api/src/session-user.test.ts`: the user in the answer of `POST /api/session`.
