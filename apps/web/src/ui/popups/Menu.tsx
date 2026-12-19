// The menu and the settings (PBI-43, GDD §1): the screens the player rarely opens, so they take no tab in the panel.
// Design/06-ui/windows/mockups/menu.png and settings.png.
import { useState, type CSSProperties } from 'react';
import type { SaveGame } from '@chicken-farm/shared';
import {
  LOGGED_OUT,
  LOGOUT_BUTTON,
  LOGOUT_FAILED,
  LOGOUT_UNREACHABLE,
} from '../../content/account-texts';
import {
  ACCOUNT_LABEL,
  ACCOUNT_OFFLINE,
  ACCOUNT_SCREEN_TITLE,
  DELETE_ACCOUNT_BUTTON,
  GUEST_LABEL,
  LOGIN_MENU_BUTTON,
  MENU_ARROW_ICON,
  MENU_ITEMS,
  MENU_TITLE,
  SAVE_ACCOUNT_BUTTON,
  SETTINGS_TITLE,
  SETTING_ICONS,
  SETTING_LABELS,
  type MenuScreen,
} from '../../content/menu-texts';
import type { Cloud } from '../../prototype/useCloud';
import { LegalLinks } from './LegalLinks';
import { Window } from './Popups';
import './menu.css';

type Settings = SaveGame['settings'];
/** What an account button asks the screen around it to open */
export type AccountAction = 'save' | 'login' | 'delete';

const icon = (i: number) => ({ '--i': i }) as CSSProperties;

export function MenuWindow({
  onPick,
  onClose,
}: {
  onPick: (screen: MenuScreen) => void;
  onClose: () => void;
}) {
  return (
    <Window id="menu" title={MENU_TITLE} frame="neutral" onClose={onClose}>
      <nav className="pmenu" aria-label={MENU_TITLE}>
        {MENU_ITEMS.map((item, index) => (
          <button
            key={item.screen}
            type="button"
            className="pbtn pbtn--wide pbtn--neutral"
            onClick={() => onPick(item.screen)}
            data-autofocus={index === 0 ? true : undefined}
          >
            <span className="picon9" style={icon(item.icon)} aria-hidden="true" />
            {item.label}
            <span className="picon9 pbtn__end" style={icon(MENU_ARROW_ICON)} aria-hidden="true" />
          </button>
        ))}
      </nav>
    </Window>
  );
}

/**
 * Who plays (a guest or a username) and what can be done with the account (§1): save a guest's game as an account, log
 * in, log out (not a guest: its device key is its only way back), delete it. Log out happens here; the others open
 * their windows.
 */
export function AccountActions({
  cloud,
  onAction,
}: {
  cloud: Cloud;
  onAction: (action: AccountAction) => void;
}) {
  // What the last logout came to, for the line under the buttons
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const online = cloud.link === 'online';
  const guest = cloud.user?.guest ?? true;
  const logout = async () => {
    setBusy(true);
    setNote(null);
    const outcome = await cloud.logout();
    setBusy(false);
    setNote(
      outcome.kind === 'done'
        ? { ok: true, text: LOGGED_OUT }
        : { ok: false, text: outcome.kind === 'unreachable' ? LOGOUT_UNREACHABLE : LOGOUT_FAILED },
    );
  };
  return (
    <section className="paccount-actions" aria-label={ACCOUNT_LABEL}>
      <p className="paccount-actions__who">
        <span>{ACCOUNT_LABEL}</span>
        <span className={guest ? 't-gold' : 't-green'} data-testid="account-name">
          {guest ? GUEST_LABEL : (cloud.user?.username ?? '')}
        </span>
      </p>
      {!online && <p className="t-muted">{ACCOUNT_OFFLINE}</p>}
      {guest && (
        <button
          type="button"
          className="pbtn pbtn--primary pbtn--wide"
          disabled={!online}
          onClick={() => onAction('save')}
        >
          {SAVE_ACCOUNT_BUTTON}
        </button>
      )}
      <div className="paccount-actions__row">
        <button type="button" className="pbtn" disabled={!online} onClick={() => onAction('login')}>
          {LOGIN_MENU_BUTTON}
        </button>
        <button
          type="button"
          className="pbtn"
          disabled={!online || guest || busy}
          onClick={() => void logout()}
        >
          {LOGOUT_BUTTON}
        </button>
      </div>
      <button
        type="button"
        className="pbtn pbtn--danger pbtn--wide"
        disabled={!online}
        onClick={() => onAction('delete')}
      >
        {DELETE_ACCOUNT_BUTTON}
      </button>
      <p
        className={note?.ok ? 't-green' : 'paccount__error'}
        role={note?.ok ? 'status' : 'alert'}
        data-testid="logout-note"
      >
        {note?.text}
      </p>
    </section>
  );
}

export function AccountScreen({
  cloud,
  onAction,
  onClose,
}: {
  cloud: Cloud;
  onAction: (action: AccountAction) => void;
  onClose: () => void;
}) {
  return (
    <Window id="account-screen" title={ACCOUNT_SCREEN_TITLE} frame="neutral" onClose={onClose}>
      <AccountActions cloud={cloud} onAction={onAction} />
    </Window>
  );
}

/** The switches go straight into the save (§1: "Settings are stored in the save"), so they travel with the game */
export function SettingsWindow({
  settings,
  onChange,
  cloud,
  onAction,
  onClose,
}: {
  settings: Settings;
  onChange: (change: Partial<Settings>) => void;
  cloud: Cloud;
  onAction: (action: AccountAction) => void;
  onClose: () => void;
}) {
  const keys = Object.keys(SETTING_LABELS) as (keyof Settings)[];
  return (
    <Window id="settings" title={SETTINGS_TITLE} frame="neutral" onClose={onClose}>
      <ul className="psettings">
        {keys.map((key) => (
          <li key={key}>
            <label className="psettings__row">
              <span className="picon9" style={icon(SETTING_ICONS[key])} aria-hidden="true" />
              <span className="psettings__label">{SETTING_LABELS[key]}</span>
              <input
                type="checkbox"
                role="switch"
                className="ptoggle"
                checked={settings[key]}
                onChange={(e) => onChange({ [key]: e.target.checked })}
              />
            </label>
          </li>
        ))}
      </ul>
      <AccountActions cloud={cloud} onAction={onAction} />
      <LegalLinks />
    </Window>
  );
}
