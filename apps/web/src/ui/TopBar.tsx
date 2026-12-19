import { formatAmount, xpProgress, type SaveGame } from '@chicken-farm/shared';
import prestigeIcon from './assets/icons/prestige_icon.png';
import prestigeGlow from './assets/icons/prestige_icon_glow.png';

/** Positions in the kit's icons_7x7.png strip (Design/06-ui/buttons/README.md) */
export const ICON = {
  egg: 0,
  goldenEgg: 1,
  plus: 2,
  merge: 3,
  lock: 4,
  menu: 6,
  star: 11,
} as const;

export function Icon({ index, label }: { index: number; label?: string }) {
  return (
    <span
      className="picon"
      style={{ '--i': index } as React.CSSProperties}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}

export interface TopBarProps {
  save: SaveGame;
  /** Expected eggs a second of the auto-clickers */
  incomePerSecond: number;
  /** Points a prestige would give now; above 0 the prestige icon is highlighted */
  prestigePoints: number;
  /** Without a handler the button is marked unavailable */
  onPrestige?: () => void;
  onMenu?: () => void;
}

/**
 * Eggs and income per second, golden eggs, player level with its XP bar, prestige and menu (GDD §1). The bottom
 * layout puts the level and XP bar on a second line through CSS.
 */
export function TopBar({ save, incomePerSecond, prestigePoints, onPrestige, onMenu }: TopBarProps) {
  const xp = xpProgress(save.xp);
  const ready = prestigePoints > 0;
  return (
    <header className="topbar" lang="en">
      <span className="topbar__eggs" data-testid="eggs">
        <Icon index={ICON.egg} label="Eggs" />
        {formatAmount(save.eggs)}
      </span>
      <span className="topbar__income t-green" data-testid="income">
        +{formatAmount(incomePerSecond)}/s
      </span>
      <span className="topbar__golden t-gold" data-testid="golden-eggs">
        <Icon index={ICON.goldenEgg} label="Golden eggs" />
        {formatAmount(save.goldenEggs)}
      </span>
      <span className="topbar__level" data-testid="player-level">
        Lv {xp.level}
      </span>
      <span
        className="topbar__xp pbar"
        role="progressbar"
        aria-label={`XP to level ${xp.level + 1}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(xp.fraction * 100)}
        aria-valuetext={`${formatAmount(save.xp)} of ${formatAmount(xp.nextLevelXp)} XP`}
      >
        <span className="pbar__fill" style={{ '--value': xp.fraction } as React.CSSProperties} />
      </span>
      <button
        type="button"
        className={`topbar__prestige pbtn ${ready ? 'pbtn--royal is-glow' : 'pbtn--neutral'}`}
        aria-label={ready ? `Prestige: +${formatAmount(prestigePoints)} points` : 'Prestige'}
        data-ready={ready}
        aria-disabled={onPrestige ? undefined : true}
        onClick={onPrestige}
      >
        <img src={ready ? prestigeGlow : prestigeIcon} alt="" className="topbar__prestige-icon" />
        {ready && <span>+{formatAmount(prestigePoints)}</span>}
      </button>
      <button
        type="button"
        className="topbar__menu pbtn pbtn--square"
        aria-label="Menu"
        aria-disabled={onMenu ? undefined : true}
        onClick={onMenu}
      >
        <Icon index={ICON.menu} />
      </button>
    </header>
  );
}
