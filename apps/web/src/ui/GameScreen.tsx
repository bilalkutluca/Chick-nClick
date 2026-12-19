// The game screen of Epic 4 (GDD §1): top bar, the coop with the ring and the combo bar, and the panel. It runs the
// same engine as the prototype (useGame). This is the screen of the game; App.tsx shows it unless the address asks for
// something else.
import { useCallback, useEffect, useState } from 'react';
import {
  autoIncomePerSecond,
  equippedCosmetic,
  slotCount,
  totalUnits,
  upgradeEffects,
  upgradeTiersOf,
} from '@chicken-farm/shared';
import { comboFillAt, comboOf, prestigePoints } from '../engine/game';
import { browserStorage, monotonicNow } from '../env';
import { useGame, type GameEnv } from '../prototype/useGame';
import { ComboBar } from './ComboBar';
import { CoopView, type CreateCoopGame } from './coop/CoopView';
import { FeedButton, FeedWindow } from './feed/Feed';
import { Panel, type PanelTab } from './panel/Panel';
import { AccountWindow } from './popups/AccountWindow';
import { DeleteAccountWindow } from './popups/DeleteAccountWindow';
import { useAchievementEvents } from '../prototype/useAchievementEvents';
import { createAudioPlayer, type AudioPlayer } from '../audio/player';
import { useGameSounds } from '../audio/useGameSounds';
import { activeHints } from '../engine/hints';
import { HINT_TAP_COOP } from '../content/hint-texts';
import tapHandImage from './assets/icons/tap_hand.png';
import { AchievementToast, AchievementsWindow } from './popups/Achievements';
import { FriendsWindow } from './popups/FriendsWindow';
import { LoginWindow } from './popups/LoginWindow';
import { AccountScreen, MenuWindow, SettingsWindow, type AccountAction } from './popups/Menu';
import { LeaderboardWindow } from './popups/LeaderboardWindow';
import { CloudNotices, ServerOfflineStrip } from './popups/CloudNotices';
import {
  AnotherDeviceWindow,
  FlagNotice,
  GoldenEggsWindow,
  GuestStrip,
  OfflineWindow,
  PrestigeWindow,
} from './popups/Popups';
import { popupFromSearch, type Popup } from './popups/popup-state';
import { TopBar } from './TopBar';
import { useLayout } from './useLayout';
import './kit/ui-tokens.css';
import './kit/buttons/buttons.css';
import './kit/windows/windows.css';
import './game-screen.css';
import './cosmetics.css';

export interface GameScreenProps extends Partial<GameEnv> {
  /** Starts the page again after the account was deleted (PBI-33); replaced in tests */
  reload?: () => void;
  /** The window whose size picks the layout */
  win?: Window;
  /** Creates the Phaser coop; replaced in tests, where there is no canvas */
  createCoop?: CreateCoopGame;
  /** Randomness of the wandering chickens, kept apart from the game's rolls so it never changes their results */
  sceneRandom?: () => number;
  /** The seed of a feed; apart from the click rolls, so buying a feed does not shift them */
  seedRandom?: () => number;
  /** Makes the sound player (PBI-45); replaced in tests, where there is no Web Audio */
  createAudio?: () => AudioPlayer;
}

export function GameScreen({
  search = window.location.search,
  storage = browserStorage(),
  now = monotonicNow,
  wall = Date.now,
  random = Math.random,
  cloudApi = null,
  reload = () => window.location.reload(),
  win = window,
  createCoop,
  sceneRandom = Math.random,
  seedRandom = Math.random,
  createAudio = createAudioPlayer,
}: GameScreenProps) {
  const { state, dispatch, cloud } = useGame({ search, storage, now, wall, random, cloudApi });
  // Effects and music, switched in the settings, silent until the first tap (PBI-45)
  useGameSounds(state.game, state.game.save.settings, createAudio);
  const layout = useLayout(win);
  const [tab, setTab] = useState<PanelTab>('chicken');
  const [feeding, setFeeding] = useState(false);
  // ?popup= opens the popups that come from the server for testing (popup-state.ts); the real ones are <CloudNotices>
  const [popup, setPopup] = useState<Popup | null>(() => popupFromSearch(search));
  const closePopup = () => setPopup(null);
  // The hints of §1 that are due now (PBI-44); each one goes once the player did what it points at
  const hints = activeHints(state.game.save);
  const openTab = (next: PanelTab) => {
    setTab(next);
    if (next === 'clicker' && hints.includes('clickers-tab'))
      dispatch({ type: 'hintSeen', id: 'clickers-tab' });
  };
  // The Clickers tab was open already when its moment came: it is seen
  const clickersDue = tab === 'clicker' && hints.includes('clickers-tab');
  useEffect(() => {
    if (clickersDue) dispatch({ type: 'hintSeen', id: 'clickers-tab' });
  }, [clickersDue, dispatch]);
  // The golden-egg window waits for every other window and for an achievement toast, so it is never under one
  const otherWindow =
    popup !== null ||
    feeding ||
    cloud.offline !== null ||
    cloud.link === 'replaced' ||
    cloud.flagged ||
    state.game.achievementsUnlocked.length > 0;
  const goldenEggsSeen = () => dispatch({ type: 'hintSeen', id: 'golden-eggs' });
  // The account buttons of the menu open their windows in its place
  const openAccountAction = (action: AccountAction) =>
    setPopup({ kind: action === 'save' ? 'account' : action });
  const onFriends = useAchievementEvents({ state, dispatch, cloud });
  const dismissAchievement = useCallback(
    (shown: number) => dispatch({ type: 'dismissAchievement', shown }),
    [dispatch],
  );
  // Before the server has said, the player is a guest, as when the game had no server at all
  const isGuest = cloud.user ? cloud.user.guest : true;
  const { save } = state.game;
  // The bar drains between taps; the game loop renders the screen again every tick
  const at = now();
  const click = () =>
    dispatch({ type: 'click', now: now(), rolls: [random(), random()], at: wall() });

  return (
    <div className="game pixel-ui" data-layout={layout} data-testid="game">
      <TopBar
        save={save}
        incomePerSecond={autoIncomePerSecond(save)}
        prestigePoints={prestigePoints(save)}
        onPrestige={() => setPopup({ kind: 'prestige' })}
        onMenu={() => setPopup({ kind: 'menu' })}
      />
      {/* §6.1-4: the game has no login yet, so its player is a guest, reminded from the first prestige on */}
      <div className="strips">
        {cloud.link === 'offline' && <ServerOfflineStrip />}
        {state.firstPrestigeAfterMs !== null && isGuest && (
          <GuestStrip
            onSave={cloud.link === 'online' ? () => setPopup({ kind: 'account' }) : undefined}
          />
        )}
      </div>
      <main className="stage">
        <ComboBar
          fill={comboFillAt(state.game, at)}
          multiplier={comboOf(state.game, at)}
          layout={layout}
        />
        <div
          className="stage__coop coop-decoration"
          data-decoration={equippedCosmetic(save) ?? undefined}
        >
          {/* Mouse and touch taps reach the click logic through Phaser; the clicker ring comes in PBI-38 */}
          <CoopView
            chickens={save.units.chicken}
            clickers={save.units.clicker}
            clickerIntervalMs={
              upgradeEffects(upgradeTiersOf(save.upgrades)).clickerIntervalSeconds * 1000
            }
            lastClick={state.game.lastManualClick}
            onTap={click}
            onClickerTap={() => openTab('clicker')}
            random={sceneRandom}
            create={createCoop}
          />
          {hints.includes('tap-coop') && (
            <p className="hint-tap" data-testid="hint-tap-coop">
              <img src={tapHandImage} alt="" className="hint-tap__hand" />
              <span>{HINT_TAP_COOP}</span>
            </p>
          )}
          {/* The keyboard and screen readers tap the coop with this button, shown when focused */}
          <button type="button" className="stage__coop-key" onClick={click}>
            Coop {totalUnits(save.units.chicken)}/{slotCount('chicken')}
          </button>
        </div>
        <FeedButton save={save} at={wall()} onOpen={() => setFeeding(true)} />
      </main>
      <Panel
        save={save}
        dispatch={dispatch}
        random={random}
        tab={tab}
        onTab={openTab}
        hints={hints}
      />
      {popup?.kind === 'prestige' && (
        <PrestigeWindow
          save={save}
          onCancel={closePopup}
          onConfirm={() => {
            dispatch({ type: 'prestige' });
            closePopup();
          }}
        />
      )}
      {popup?.kind === 'offline' && (
        <OfflineWindow summary={popup.summary} onCollect={closePopup} />
      )}
      {popup?.kind === 'device' && <AnotherDeviceWindow onContinue={closePopup} />}
      {popup?.kind === 'flag' && <FlagNotice onClose={closePopup} />}
      {popup?.kind === 'account' && <AccountWindow cloud={cloud} onClose={closePopup} />}
      {popup?.kind === 'friends' && (
        <FriendsWindow cloud={cloud} onClose={closePopup} onFriends={onFriends} />
      )}
      {popup?.kind === 'menu' && (
        <MenuWindow
          onPick={(screen) => setPopup({ kind: screen === 'account' ? 'account-screen' : screen })}
          onClose={closePopup}
        />
      )}
      {popup?.kind === 'settings' && (
        <SettingsWindow
          settings={save.settings}
          onChange={(settings) => dispatch({ type: 'settings', settings })}
          cloud={cloud}
          onAction={openAccountAction}
          onClose={closePopup}
        />
      )}
      {popup?.kind === 'account-screen' && (
        <AccountScreen cloud={cloud} onAction={openAccountAction} onClose={closePopup} />
      )}
      {popup?.kind === 'login' && (
        <LoginWindow
          cloud={cloud}
          onClose={closePopup}
          onCreateAccount={() => setPopup({ kind: 'account' })}
        />
      )}
      {popup?.kind === 'achievements' && (
        <AchievementsWindow unlocked={state.game.save.achievements} onClose={closePopup} />
      )}
      {hints.includes('golden-eggs') && !otherWindow && (
        <GoldenEggsWindow
          onUpgrades={() => {
            goldenEggsSeen();
            setTab('upgrades');
          }}
          onClose={goldenEggsSeen}
        />
      )}
      <AchievementToast queue={state.game.achievementsUnlocked} onDone={dismissAchievement} />
      {popup?.kind === 'leaderboard' && <LeaderboardWindow cloud={cloud} onClose={closePopup} />}
      {popup?.kind === 'delete' && (
        <DeleteAccountWindow cloud={cloud} onClose={closePopup} onRestart={reload} />
      )}
      <CloudNotices cloud={cloud} />
      {feeding && (
        <FeedWindow
          save={save}
          at={wall()}
          report={state.game.lastFeed}
          onBuy={(id) =>
            dispatch({ type: 'buyFeed', id, seed: Math.floor(seedRandom() * 2 ** 32), at: wall() })
          }
          onClose={() => setFeeding(false)}
        />
      )}
    </div>
  );
}
