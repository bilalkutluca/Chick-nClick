# Chick'nClick 


## 1. Functional Requirements

- **FR-1 – Clicking and egg production:** Every click on the coop (by the player or an auto-clicker) gives eggs equal to the click value T, the sum of all chicken outputs times the prestige multiplier. Critical hits, double clicks and the combo multiplier are applied to the yield (3.1, 3.2).
- **FR-2 – Buying and merging:** The player buys only Level 1 chickens and auto-clickers with eggs (×1 and Max buttons). Three units of the same level are merged into one unit of the next level, by hand with the per-row Merge button or automatically once the auto-merge upgrade is bought (3.3–3.7).
- **FR-3 – Prestige:** After reaching a Level 6 chicken in the round, the player can prestige. The round resets (eggs, chickens, clickers, counters), and prestige points calculated from all-time XP give a permanent +10% click value per point (4.2, 4.3).
- **FR-4 – Golden eggs and permanent upgrades:** Golden eggs are earned only from player level and achievement rewards. They are spent on 17 permanent upgrades (crit, clicker interval, discounts, auto-merge, offline limit) that are kept after prestige (4.1, 5.1, 6.3).
- **FR-5 – Accounts and cloud save:** The player starts as a guest, can later link email/password or Google to the same ID, and has the progress saved to the cloud every 15 seconds. Offline earnings from auto-clickers are calculated by the server on return (5.2, 6.1, 6.2).

## 2. Non-Functional Requirements

- **NFR-1 – Cross-device usability:** The game runs in the browser and as a PWA on phones. The layout adapts automatically: side panel when width is greater than height, bottom panel otherwise. The 50 chickens must stay distinguishable at about 28–30 px on a phone (1, 6.1).
- **NFR-2 – Security and anti-cheat:** Only one active session is allowed, saves are versioned, and the server runs a plausibility check on egg gain, golden eggs and prestige points. Suspicious saves are accepted but flagged and removed from rankings. Passwords are stored hashed (6.1, 6.2).
- **NFR-3 – Data integrity and consistency:** Client, server and balance simulation use one shared TypeScript formula module so results match exactly. Refreshing the page cannot change a feed result, and an old save cannot overwrite a newer one (3.8, 6.2, 7).
- **NFR-4 – Privacy and legal compliance:** Only minimal data is collected (username, email for password accounts, Google ID, game data). A privacy policy is provided, account deletion is immediate after confirmation, and only freely licensed audio and images are used (6.5, 7).
- **NFR-5 – Balance and performance:** The first prestige should take 60–90 minutes of active play, and the coop must never deadlock. Large numbers (K, M, B, T, Qa…) must display correctly, and Max purchase must be calculated instantly (3.4, 3.6, 7.1, 7.2).

## 3. Use Cases

- **UC-1 – Start playing as guest** (Player): The player opens the game and plays right away with no login screen. The server creates a guest record and contextual hints guide the first steps.
- **UC-2 – Click the coop** (Player): The player taps the coop to earn eggs. Fast clicks fill the combo bar, and critical or double clicks give bonus eggs.
- **UC-3 – Buy chicken or auto-clicker** (Player): The player buys a Level 1 chicken or clicker with ×1 or Max. The price grows with the number of purchases in the round.
- **UC-4 – Merge units** (Player): The player presses the Merge button of a level row to turn 3 units of the level below into 1 unit. After the auto-merge upgrade, this happens automatically.
- **UC-5 – Buy a feed** (Player): The player pays eggs for Corn, Worm or Mystery Feed to get a 60-second boost with a chance of failure. A 3-minute cooldown follows.
- **UC-6 – Buy permanent upgrade** (Player): The player spends golden eggs in the Upgrades tab to improve clicking, clickers, purchasing, merging or the offline limit.
- **UC-7 – Prestige** (Player): After reaching Level 6, the player confirms prestige, resets the round and gains permanent prestige points and a higher multiplier.
- **UC-8 – Collect offline earnings** (Player, Server): When the player returns, the server calculates auto-clicker earnings for up to 4–12 hours and a summary window shows the eggs earned.
- **UC-9 – Save guest account** (Player, Server): The player links email/password or Google to the guest ID and chooses a username. If a save already exists, the player picks which one to keep.
- **UC-10 – View leaderboard and achievements** (Player, Server): The player opens the menu to see the global or friends ranking (by total XP) and unlocked achievements with golden egg rewards.
- **UC-11 – Manage friends** (Player): The player sends, accepts or declines friend requests by username, removes friends and views a friend's profile.
- **UC-12 – Resolve two-device conflict** (Player, Server): When the game is opened on another device, the old device is warned and can take the session back and load the latest cloud save.
- **UC-13 – Review flagged account** (Team, Server): The server flags a save that exceeds the plausibility limit and logs it. The team reviews the log and confirms the cheat or fixes the formula.
- **UC-14 – Delete account** (Player, Server): The player confirms deletion in settings. The account, saves, friendships and leaderboard entry are removed immediately.
