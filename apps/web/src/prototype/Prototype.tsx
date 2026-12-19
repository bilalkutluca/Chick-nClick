import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch } from 'react';
import {
  BALANCE,
  FEEDS,
  activeFeed,
  canBuyFeed,
  formatAmount,
  formatMultiplier,
  prestigeMultiplier,
  rollFeed,
  slotCount,
  totalUnits,
  unitPower,
  xpProgress,
  type FeedId,
  type SaveGame,
  type UnitKind,
} from '@chicken-farm/shared';
import type { PrototypeAction } from '../engine/prototype';
import { GUEST_REMINDER } from '../content/account-texts';
import {
  PRESTIGE_EXPLAINED,
  PRESTIGE_KEEPS,
  PRESTIGE_LOSES,
  SERVER_OFFLINE,
  SERVER_OFFLINE_HINT,
} from '../content/popup-texts';
import { FEED_NAMES, feedOdds, feedResult } from '../content/feed-texts';
import { AREA_NAMES, UPGRADE_TEXTS } from '../content/upgrade-texts';
import { AccountWindow } from '../ui/popups/AccountWindow';
import { DeleteAccountWindow } from '../ui/popups/DeleteAccountWindow';
import { AchievementToast, AchievementsWindow } from '../ui/popups/Achievements';
import { FriendsWindow } from '../ui/popups/FriendsWindow';
import { LoginWindow } from '../ui/popups/LoginWindow';
import { AccountScreen, MenuWindow, SettingsWindow, type AccountAction } from '../ui/popups/Menu';
import { MENU_BUTTON, type MenuScreen } from '../content/menu-texts';
import { LOGOUT_BUTTON, LOGOUT_FAILED } from '../content/account-texts';
import { useAchievementEvents } from './useAchievementEvents';
import { LeaderboardWindow } from '../ui/popups/LeaderboardWindow';
import { LegalLinks } from '../ui/popups/LegalLinks';
import { CloudNotices } from '../ui/popups/CloudNotices';
import {
  autoMergeOn,
  canBuy,
  canBuyFeedNow,
  canMergeInto,
  buyPrice,
  comboFillAt,
  comboOf,
  eggsPerClick,
  feedPriceList,
  maxBuy,
  panelRows,
  upgradeRows,
  prestigePoints,
  prestigePreview,
} from '../engine/game';
import type { FeedReport } from '../engine/game';
import { formatDuration } from '../duration';
import { browserStorage, monotonicNow } from '../env';
import { useGame, type GameEnv } from './useGame';

// Chickens and auto-clickers share the row layout.
const ROWS = {
  chicken: {
    heading: 'Coop',
    units: 'Chickens',
    power: 'Eggs per click each',
    name: '',
  },
  clicker: {
    heading: 'Auto-clickers',
    units: 'Clickers',
    power: 'Click power each',
    name: ' clickers',
  },
} as const;

export { formatDuration };

/** Rows for chickens and auto-clickers. */
function UnitRows({
  kind,
  save,
  dispatch,
  random,
}: {
  kind: UnitKind;
  save: SaveGame;
  dispatch: Dispatch<PrototypeAction>;
  /** Decides the chances of 2 units from a purchase or a merge (§4.1) */
  random: () => number;
}) {
  const text = ROWS[kind];
  // With auto-merge this is a loop over every purchase, so it only runs again when the save changes
  const maxCount = useMemo(() => maxBuy(save, kind), [save, kind]);
  const auto = autoMergeOn(save, kind);

  return (
    <section>
      <h2>
        {text.heading} {totalUnits(save.units[kind])}/{slotCount(kind)}
        {/* The Merge buttons of this tab are gone and the rows only show counts (§1, §3.5) */}
        {auto && <small> · Auto-Merge on</small>}
      </h2>

      <table className="rows">
        <thead>
          <tr>
            <th>Level</th>
            <th>{text.units}</th>
            <th>{text.power}</th>
            <th />
          </tr>
        </thead>

        <tbody>
          {panelRows(save, kind).map(({ level, locked }) => (
            <tr key={level} className={locked ? 'locked' : undefined}>
              <td>{locked ? `Lv ${level} · ?` : `Lv ${level}`}</td>
              <td>{locked ? '' : formatAmount(save.units[kind][level - 1] ?? 0)}</td>
              <td>{locked ? '' : formatAmount(unitPower(kind, level))}</td>
              <td>
                {level === 1 ? (
                  <>
                    <button
                      type="button"
                      disabled={!canBuy(save, kind)}
                      onClick={() => dispatch({ type: 'buy', kind, rng: random })}
                    >
                      Buy{text.name} ×1 · {formatAmount(buyPrice(save, kind))}
                    </button>{' '}
                    <button
                      type="button"
                      disabled={maxCount === 0}
                      onClick={() => dispatch({ type: 'buyMax', kind, rng: random })}
                    >
                      Max{text.name} · {formatAmount(maxCount)}
                    </button>
                  </>
                ) : (
                  !auto && (
                    <button
                      type="button"
                      aria-label={`Merge${text.name} into Level ${level}`}
                      disabled={!canMergeInto(save, level, kind)}
                      onClick={() => dispatch({ type: 'merge', level, kind, rng: random })}
                    >
                      Merge
                    </button>
                  )
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * The feeds (§3.8): one row each with the odds, which are shown before buying. One feed works at a time for 60 s, then
 * a cooldown; both run on the wall clock `at`.
 */
function Feeds({
  save,
  at,
  report,
  onBuy,
}: {
  save: SaveGame;
  at: number;
  report: FeedReport | null;
  onBuy: (id: FeedId) => void;
}) {
  const prices = feedPriceList(save);
  const active = activeFeed(save.feed, at);
  const outcome = active ? rollFeed(active.id, active.seed) : null;
  const cooldown = save.feed.cooldownEndsAt;
  // Rounded up, so the line never says 0:00 while the feed is still working
  const left = (until: number) => formatDuration(Math.ceil((until - at) / 1000) * 1000);
  return (
    <section>
      <h2>Feeds</h2>
      <table className="rows">
        <thead>
          <tr>
            <th scope="col">Feed</th>
            <th scope="col">Odds</th>
            <th scope="col">Price</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(FEEDS) as FeedId[]).map((id) => (
            <tr key={id}>
              <td>{FEED_NAMES[id]}</td>
              <td>{feedOdds(id)}</td>
              <td>
                <button
                  type="button"
                  aria-label={`Buy · ${formatAmount(prices[id])} eggs: ${FEED_NAMES[id]}`}
                  disabled={!canBuyFeedNow(save, id, at)}
                  onClick={() => onBuy(id)}
                >
                  Buy · {formatAmount(prices[id])}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p data-testid="feed-status" aria-live="polite">
        {active && outcome
          ? `${FEED_NAMES[active.id]} · ${feedResult(
              outcome.kind,
              outcome.kind === 'boost' ? outcome.multiplier : null,
              report?.id === active.id ? report : null,
            )} · ${left(active.endsAt)} left`
          : cooldown !== null && !canBuyFeed(save.feed, at)
            ? `Next feed in ${left(cooldown)}`
            : 'No feed working.'}
      </p>
    </section>
  );
}

/** The Upgrades list (§1, §4.1): golden eggs on top, the 17 upgrades grouped by area. */
function Upgrades({
  save,
  dispatch,
  random,
}: {
  save: SaveGame;
  dispatch: Dispatch<PrototypeAction>;
  random: () => number;
}) {
  const rows = upgradeRows(save);
  const areas = [...new Set(rows.map((row) => row.area))];
  return (
    <section className="upgrades">
      <h2>Upgrades</h2>
      <p data-testid="upgrade-golden-eggs">{formatAmount(save.goldenEggs)} golden eggs</p>
      {areas.map((area) => (
        <table key={area} className="rows">
          <caption>{AREA_NAMES[area]}</caption>
          <thead>
            <tr>
              <th scope="col">Upgrade</th>
              <th scope="col">Tier</th>
              <th scope="col">Value</th>
              <th scope="col">Price</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((row) => row.area === area)
              .map((row) => {
                const text = UPGRADE_TEXTS[row.id];
                return (
                  <tr key={row.id}>
                    <td>{text.name}</td>
                    <td>
                      Tier {row.tier}/{row.maxTier}
                    </td>
                    <td data-testid={`upgrade-value-${row.id}`}>
                      {text.value(row.effects)}
                      {row.nextEffects && ` → ${text.value(row.nextEffects)}`}
                    </td>
                    <td>
                      <button
                        type="button"
                        // The name starts with the visible text (WCAG 2.5.3)
                        aria-label={
                          row.locked
                            ? `Locked: ${text.name}`
                            : row.cost === null
                              ? `Max tier: ${text.name}`
                              : `Buy · ${formatAmount(row.cost)} golden eggs: ${text.name}`
                        }
                        disabled={!row.affordable}
                        onClick={() => dispatch({ type: 'upgrade', id: row.id, rng: random })}
                      >
                        {row.locked
                          ? `Locked · ${row.remainingBaseTiers} original tiers remaining`
                          : row.cost === null
                            ? 'Max tier'
                            : `Buy · ${formatAmount(row.cost)}`}
                      </button>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      ))}
    </section>
  );
}

/**
 * The prestige confirmation (§1 pop-ups, §4.2, §4.3): what prestige is, the points it gives, the bonus before and
 * after, and what is lost and what stays. Escape and Cancel close it without doing anything.
 */
function PrestigeDialog({
  save,
  onConfirm,
  onCancel,
}: {
  save: SaveGame;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { points, bonusNow, bonusAfter } = prestigePreview(save);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="backdrop">
      <div role="dialog" aria-modal="true" aria-labelledby="prestige-title" className="dialog">
        <h2 id="prestige-title">Prestige</h2>
        <p>{PRESTIGE_EXPLAINED}</p>
        <p data-testid="prestige-gain">
          You get +{formatAmount(points)} points. Your bonus goes from ×{formatMultiplier(bonusNow)}{' '}
          to ×{formatMultiplier(bonusAfter)}.
        </p>
        <h3>You lose</h3>
        <ul>
          {PRESTIGE_LOSES.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <h3>You keep</h3>
        <ul>
          {PRESTIGE_KEEPS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <div className="actions">
          <button type="button" ref={cancel} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" disabled={points === 0} onClick={onConfirm}>
            Confirm prestige
          </button>
        </div>
      </div>
    </div>
  );
}

/** Playable Chicken Farm prototype. */
export function Prototype({
  search = window.location.search,
  storage = browserStorage(),
  now = monotonicNow,
  wall = Date.now,
  random = Math.random,
  cloudApi = null,
  reload = () => window.location.reload(),
}: Partial<GameEnv> & {
  /** Starts the page again after the account was deleted (PBI-33); replaced in tests */
  reload?: () => void;
}) {
  const { state, dispatch, reset, saved, test, cloud } = useGame({
    search,
    storage,
    now,
    wall,
    random,
    cloudApi,
  });

  const { save } = state.game;
  const [confirming, setConfirming] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  /** The menu (PBI-43) and the two screens it has of its own; the others are the windows below */
  const [menu, setMenu] = useState<'menu' | 'settings' | 'account' | null>(null);
  const pickFromMenu = (screen: MenuScreen) => {
    setMenu(screen === 'settings' || screen === 'account' ? screen : null);
    if (screen === 'leaderboard') setShowingLeaderboard(true);
    if (screen === 'friends') setShowingFriends(true);
    if (screen === 'achievements') setShowingAchievements(true);
  };
  const openAccountAction = (action: AccountAction) => {
    setMenu(null);
    if (action === 'save') setSavingAccount(true);
    if (action === 'login') setLoggingIn(true);
    if (action === 'delete') setDeletingAccount(true);
  };
  const [logoutFailed, setLogoutFailed] = useState(false);
  const logout = async () => {
    setLogoutFailed(false);
    setLogoutFailed((await cloud.logout()).kind !== 'done');
  };
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showingLeaderboard, setShowingLeaderboard] = useState(false);
  const [showingFriends, setShowingFriends] = useState(false);
  const [showingAchievements, setShowingAchievements] = useState(false);
  const onFriends = useAchievementEvents({ state, dispatch, cloud });
  const dismissAchievement = useCallback(
    (shown: number) => dispatch({ type: 'dismissAchievement', shown }),
    [dispatch],
  );
  // Before the server has said, the player is a guest, as when the game had no server at all
  const isGuest = cloud.user ? cloud.user.guest : true;
  const prestigeButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  // The keyboard goes back to the prestige button when the window closes
  useEffect(() => {
    if (wasConfirming.current && !confirming) prestigeButton.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);
  // The feeds and their cooldown run on the wall clock; the screen reads it again every tick
  const wallAt = wall();
  // The bar drains between taps; the game loop renders it again every tick
  const at = now();
  const comboFill = comboFillAt(state.game, at);
  const combo = formatMultiplier(comboOf(state.game, at));
  const points = prestigePoints(save);
  const xp = xpProgress(save.xp);

  return (
    <>
      <main className="prototype" inert={confirming}>
        <h1>
          Chick&apos;nClick <small>prototype</small>
        </h1>

        <dl className="stats">
          <div>
            <dt>Eggs</dt>
            <dd data-testid="eggs">{formatAmount(save.eggs)}</dd>
          </div>

          <div>
            <dt>Player level</dt>
            <dd data-testid="player-level">{xp.level}</dd>
          </div>

          {/* PBI-16: lifetime XP and the bar to the next player level (§5.1) */}
          <div>
            <dt>XP</dt>
            <dd>
              <span data-testid="xp">
                {formatAmount(save.xp)} / {formatAmount(xp.nextLevelXp)}
              </span>
              <progress
                className="xp-bar"
                aria-label={`XP to level ${xp.level + 1}`}
                aria-valuetext={`${formatAmount(save.xp)} of ${formatAmount(xp.nextLevelXp)} XP`}
                value={xp.fraction}
                max={1}
              />
            </dd>
          </div>

          <div>
            <dt>Golden eggs</dt>
            <dd data-testid="golden-eggs">{formatAmount(save.goldenEggs)}</dd>
          </div>

          <div>
            <dt>Prestige</dt>
            <dd data-testid="prestige-points">
              {formatAmount(save.prestigePointsTaken)} points · ×
              {formatMultiplier(prestigeMultiplier(save.prestigePointsTaken))}
            </dd>
          </div>

          <div>
            <dt>Time played</dt>
            <dd data-testid="time-played">{formatDuration(state.playedMs)}</dd>
          </div>

          <div>
            <dt>First prestige after</dt>
            <dd data-testid="first-prestige">
              {state.firstPrestigeAfterMs === null
                ? '—'
                : formatDuration(state.firstPrestigeAfterMs)}
            </dd>
          </div>
        </dl>

        {/* PBI-11: Manual clicking with independent rolls. */}
        <button
          type="button"
          className="coop"
          style={{ touchAction: 'manipulation' }}
          onClick={() =>
            dispatch({
              type: 'click',
              now: now(),
              rolls: [random(), random()],
              at: wall(),
            })
          }
        >
          {/* The base value: every tap earns it × the combo below (§3.2) */}
          Tap the coop · +{formatAmount(eggsPerClick(save))} eggs × Combo
        </button>

        {/* PBI-12: the combo bar next to the coop (§1, §3.2); it fills with each tap and drains without taps */}
        <div className="combo">
          <progress
            className="combo-bar"
            aria-label="Combo"
            aria-valuetext={`Combo ×${combo}`}
            value={comboFill}
            max={1}
          />
          <span data-testid="combo">Combo ×{combo}</span>
        </div>

        {/* PBI-11: Critical hit and double-click feedback. */}
        {state.game.lastManualClick && (
          <p aria-live="polite">
            +{formatAmount(state.game.lastManualClick.eggs)} Eggs
            {state.game.lastManualClick.critical ? ' · Critical Hit' : ''}
            {state.game.lastManualClick.double ? ' · Double Click' : ''}
          </p>
        )}

        {/* Chicken purchase and merging system. */}
        <UnitRows kind="chicken" save={save} dispatch={dispatch} random={random} />

        {/* Auto-clicker purchase and merging system. */}
        <UnitRows kind="clicker" save={save} dispatch={dispatch} random={random} />
        <Feeds
          save={save}
          at={wallAt}
          report={state.game.lastFeed}
          onBuy={(id) =>
            dispatch({ type: 'buyFeed', id, seed: Math.floor(random() * 2 ** 32), at: wall() })
          }
        />
        <Upgrades save={save} dispatch={dispatch} random={random} />

        <button
          type="button"
          className="prestige"
          ref={prestigeButton}
          disabled={points === 0}
          onClick={() => setConfirming(true)}
        >
          Prestige · +{formatAmount(points)} points
        </button>

        {save.runMaxLevel.chicken < BALANCE.prestigeChickenLevel && (
          <p className="hint">Reach a Level {BALANCE.prestigeChickenLevel} chicken to prestige.</p>
        )}

        {/* PBI-28: the prototype has no login, so its player is a guest; reminded from the first prestige on */}
        {state.firstPrestigeAfterMs !== null && isGuest && (
          <p className="hint" role="status" data-testid="guest-reminder">
            {GUEST_REMINDER}
          </p>
        )}

        {/* UC-1: the game stays playable while the server is away, and says so */}
        {cloud.link === 'offline' && (
          <p className="hint" role="status" data-testid="server-offline">
            <strong>{SERVER_OFFLINE}.</strong> {SERVER_OFFLINE_HINT}
          </p>
        )}

        <footer className="hint">
          {test && 'Test state: nothing is saved.'}
          {!test && (saved ? 'Saved in this browser.' : 'This browser does not allow saving.')}{' '}
          {/* PBI-34: whether the farm server has the game (it is the only place a game survives clearing the browser) */}
          {cloud.link === 'connecting' && (
            <span data-testid="server-status">Connecting to the farm server… </span>
          )}
          {cloud.link === 'online' && (
            <span data-testid="server-status">
              Saved on the farm server{cloud.user?.guest ? ' as a guest' : ''}.{' '}
            </span>
          )}
          {/* PBI-34: a guest on the farm server can save the account at any time, not only after the first prestige */}
          {cloud.link === 'online' && isGuest && (
            <>
              <button type="button" onClick={() => setSavingAccount(true)}>
                Save your account
              </button>{' '}
            </>
          )}
          <button type="button" onClick={reset}>
            Start over
          </button>{' '}
          <button type="button" onClick={() => setShowingAchievements(true)}>
            Achievements
          </button>{' '}
          <button type="button" onClick={() => setMenu('menu')}>
            {MENU_BUTTON}
          </button>
          {/* PBI-31, PBI-33: the menu with the settings comes with PBI-43; until then the prototype has the actions here */}
          {cloud.link === 'online' && cloud.user && !cloud.user.guest && (
            <>
              {' '}
              <button type="button" onClick={() => setShowingFriends(true)}>
                Friends
              </button>
            </>
          )}
          {cloud.link === 'online' && (
            <>
              {' '}
              <button type="button" onClick={() => setShowingLeaderboard(true)}>
                Leaderboard
              </button>
            </>
          )}
          {cloud.link === 'online' && (
            <>
              {' '}
              <button type="button" onClick={() => setLoggingIn(true)}>
                Log in
              </button>
              {cloud.user && !cloud.user.guest && (
                <>
                  {' '}
                  <button type="button" onClick={() => void logout()}>
                    {LOGOUT_BUTTON}
                  </button>
                </>
              )}{' '}
              <button type="button" onClick={() => setDeletingAccount(true)}>
                Delete account
              </button>
              {logoutFailed && (
                <span className="hint" role="alert">
                  {' '}
                  {LOGOUT_FAILED}
                </span>
              )}
            </>
          )}
          <LegalLinks className="hint" />
        </footer>
      </main>
      {confirming && (
        <PrestigeDialog
          save={save}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            dispatch({ type: 'prestige' });
            setConfirming(false);
          }}
        />
      )}
      {menu === 'menu' && (
        <div className="pixel-ui">
          <MenuWindow onPick={pickFromMenu} onClose={() => setMenu(null)} />
        </div>
      )}
      {menu === 'settings' && (
        <div className="pixel-ui">
          <SettingsWindow
            settings={state.game.save.settings}
            onChange={(settings) => dispatch({ type: 'settings', settings })}
            cloud={cloud}
            onAction={openAccountAction}
            onClose={() => setMenu(null)}
          />
        </div>
      )}
      {menu === 'account' && (
        <div className="pixel-ui">
          <AccountScreen cloud={cloud} onAction={openAccountAction} onClose={() => setMenu(null)} />
        </div>
      )}
      {loggingIn && (
        <div className="pixel-ui">
          <LoginWindow
            cloud={cloud}
            onClose={() => setLoggingIn(false)}
            onCreateAccount={() => {
              setLoggingIn(false);
              setSavingAccount(true);
            }}
          />
        </div>
      )}
      {savingAccount && (
        <div className="pixel-ui">
          <AccountWindow cloud={cloud} onClose={() => setSavingAccount(false)} />
        </div>
      )}
      {showingFriends && (
        <div className="pixel-ui">
          <FriendsWindow
            cloud={cloud}
            onClose={() => setShowingFriends(false)}
            onFriends={onFriends}
          />
        </div>
      )}
      {showingLeaderboard && (
        <div className="pixel-ui">
          <LeaderboardWindow cloud={cloud} onClose={() => setShowingLeaderboard(false)} />
        </div>
      )}
      {deletingAccount && (
        <div className="pixel-ui">
          <DeleteAccountWindow
            cloud={cloud}
            onClose={() => setDeletingAccount(false)}
            onRestart={reload}
          />
        </div>
      )}
      {showingAchievements && (
        <div className="pixel-ui">
          <AchievementsWindow
            unlocked={state.game.save.achievements}
            onClose={() => setShowingAchievements(false)}
          />
        </div>
      )}
      <AchievementToast queue={state.game.achievementsUnlocked} onDone={dismissAchievement} />
      <CloudNotices cloud={cloud} />
    </>
  );
}
