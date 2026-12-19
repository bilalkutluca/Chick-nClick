// The popups of the game screen (GDD §1 "Açılır pencereler", PBI-41) in the team's window kit
// (Design/06-ui/windows/mockups): the return summary, the prestige confirmation, "Opened on another device" and the
// flag notice. The feed window is in ../feed. Every number comes from the engine and packages/shared.
import goldenEggImage from '../assets/effects/egg_golden.png';
import { GOLDEN_EGGS_BUTTON, GOLDEN_EGGS_TEXT, GOLDEN_EGGS_TITLE } from '../../content/hint-texts';
import { useRef, type CSSProperties, type ReactNode } from 'react';
import {
  BALANCE,
  formatAmount,
  formatMultiplier,
  type OfflineSummary,
  type SaveGame,
} from '@chicken-farm/shared';
import { GUEST_REMINDER } from '../../content/account-texts';
import {
  ANOTHER_DEVICE,
  CONTACT_URL,
  FLAG_NOTICE,
  PRESTIGE_EXPLAINED,
  PRESTIGE_KEEPS,
  PRESTIGE_LOSES,
} from '../../content/popup-texts';
import { formatDuration } from '../../duration';
import { prestigePreview } from '../../engine/game';
import { useDialog } from '../useDialog';
import './popups.css';

type Frame = 'gold' | 'royal' | 'danger' | 'neutral' | 'primary';

interface WindowProps {
  id: string;
  title: string;
  frame: Frame;
  onClose: () => void;
  /** Without it the window has no close button: the player has to choose */
  closable?: boolean;
  /** Extra class for a window that needs its own size */
  className?: string;
  children: ReactNode;
}

/** A modal window of the kit: overlay, framed window with its ribbon title, keyboard handled by useDialog */
export function Window({
  id,
  title,
  frame,
  onClose,
  closable = true,
  className,
  children,
}: WindowProps) {
  const box = useRef<HTMLDivElement>(null);
  // The focus starts on the button marked data-autofocus: the safe choice of each window
  const onKeyDown = useDialog(box, closable ? onClose : () => undefined, (dialog) =>
    dialog.querySelector<HTMLElement>('[data-autofocus]'),
  );
  return (
    <div
      className="poverlay"
      onClick={(e) => closable && e.target === e.currentTarget && onClose()}
    >
      <div
        ref={box}
        className={`pwin pwin--${frame} popup pixel-ui${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        lang="en"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        data-testid={`popup-${id}`}
      >
        <h2 className="pwin__ribbon" id={`${id}-title`}>
          {title}
        </h2>
        {closable && (
          <button
            type="button"
            className="pwin__close pbtn pbtn--square pbtn--danger"
            aria-label="Close"
            onClick={onClose}
          >
            <span className="picon" style={{ '--i': 9 } as CSSProperties} aria-hidden="true" />
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

/** "While you were away you earned X eggs" (§5.2), with the golden eggs of the levels reached and Collect */
export function OfflineWindow({
  summary,
  onCollect,
}: {
  summary: OfflineSummary;
  onCollect: () => void;
}) {
  return (
    <Window id="offline" title="Welcome back!" frame="gold" onClose={onCollect}>
      <p className="pwin__lead">Away for {formatDuration(summary.seconds * 1000)}</p>
      <p className="popup__big" data-testid="offline-eggs">
        While you were away you earned <span className="t-gold">{formatAmount(summary.eggs)}</span>{' '}
        eggs
      </p>
      {summary.goldenEggs > 0 && (
        <p data-testid="offline-golden-eggs">
          and <span className="t-gold">{formatAmount(summary.goldenEggs)}</span> golden eggs from
          new levels
        </p>
      )}
      <div className="pwin__actions">
        <button type="button" className="pbtn pbtn--gold" data-autofocus onClick={onCollect}>
          Collect
        </button>
      </div>
    </Window>
  );
}

/** The prestige confirmation (§4.2, §4.3): the points to gain, what resets and what stays, and what prestige is */
export function PrestigeWindow({
  save,
  onConfirm,
  onCancel,
}: {
  save: SaveGame;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { points, bonusNow, bonusAfter } = prestigePreview(save);
  return (
    <Window id="prestige" title="Prestige" frame="royal" onClose={onCancel}>
      <p>{PRESTIGE_EXPLAINED}</p>
      {points > 0 ? (
        <p className="popup__big" data-testid="prestige-gain">
          +{formatAmount(points)} points · bonus ×{formatMultiplier(bonusNow)} → ×
          {formatMultiplier(bonusAfter)}
        </p>
      ) : (
        <p className="t-muted" id="prestige-why" data-testid="prestige-gain">
          Reach a Level {BALANCE.prestigeChickenLevel} chicken this round to prestige.
        </p>
      )}
      <div className="popup__columns">
        <section aria-label="You lose">
          <h3 className="t-red">You lose</h3>
          <ul>
            {PRESTIGE_LOSES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
        <section aria-label="You keep">
          <h3 className="t-green">You keep</h3>
          <ul>
            {PRESTIGE_KEEPS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>
      <div className="pwin__actions">
        <button type="button" className="pbtn" data-autofocus onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="pbtn pbtn--royal"
          disabled={points === 0}
          aria-describedby={points === 0 ? 'prestige-why' : undefined}
          onClick={onConfirm}
        >
          Prestige
        </button>
      </div>
    </Window>
  );
}

/**
 * §6.2-1: only one device plays; this one may take the game back. "Continue here" opens the session again and loads
 * the cloud save (ADR 0003).
 */
export function AnotherDeviceWindow({ onContinue }: { onContinue: () => void }) {
  return (
    <Window
      id="device"
      title="Opened on another device"
      frame="danger"
      onClose={onContinue}
      closable={false}
    >
      <p>{ANOTHER_DEVICE}</p>
      <div className="pwin__actions">
        <button type="button" className="pbtn pbtn--danger" data-autofocus onClick={onContinue}>
          Continue here
        </button>
      </div>
    </Window>
  );
}

/** §6.2: a flagged save is kept; the player is told in words that blame nobody and gets a way to write */
export function FlagNotice({ onClose }: { onClose: () => void }) {
  return (
    <Window id="flag" title="About your account" frame="neutral" onClose={onClose}>
      <p>{FLAG_NOTICE}</p>
      <p>
        <a className="t-link" href={CONTACT_URL} target="_blank" rel="noreferrer">
          Write to us
        </a>
      </p>
      <div className="pwin__actions">
        <button type="button" className="pbtn" data-autofocus onClick={onClose}>
          OK
        </button>
      </div>
    </Window>
  );
}

/** §6.1-4: the guest reminder, a thin strip under the top bar; "Save account" opens the form when the server is there */
export function GuestStrip({ onSave }: { onSave?: () => void }) {
  return (
    <p className="pstrip guest-strip" role="status" lang="en" data-testid="guest-reminder">
      {GUEST_REMINDER}
      {onSave && (
        <button type="button" className="pbtn" onClick={onSave}>
          Save account
        </button>
      )}
    </p>
  );
}

/** The first golden egg of a level (GDD §1 hint 5, PBI-44): what golden eggs are for, and the way to the upgrades */
export function GoldenEggsWindow({
  onUpgrades,
  onClose,
}: {
  onUpgrades: () => void;
  onClose: () => void;
}) {
  return (
    <Window id="golden-eggs" title={GOLDEN_EGGS_TITLE} frame="gold" onClose={onClose}>
      <img className="popup__egg" src={goldenEggImage} alt="" width={48} height={48} />
      <p className="popup__center">{GOLDEN_EGGS_TEXT}</p>
      <div className="pwin__actions">
        <button type="button" className="pbtn pbtn--gold" data-autofocus onClick={onUpgrades}>
          {GOLDEN_EGGS_BUTTON}
        </button>
      </div>
    </Window>
  );
}
