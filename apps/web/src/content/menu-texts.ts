// In-game words of the menu and the settings (GDD §1, PBI-43).

export type MenuScreen = 'leaderboard' | 'friends' | 'achievements' | 'account' | 'settings';

export const MENU_TITLE = 'Menu';
export const MENU_BUTTON = 'Menu';
/** The screens in the order of the design (Design/06-ui/windows/mockups/menu.png), with their 9×9 icons */
export const MENU_ITEMS: readonly { screen: MenuScreen; label: string; icon: number }[] = [
  { screen: 'leaderboard', label: 'Leaderboard', icon: 6 },
  { screen: 'friends', label: 'Friends', icon: 12 },
  { screen: 'achievements', label: 'Achievements', icon: 4 },
  { screen: 'account', label: 'Account', icon: 5 },
  { screen: 'settings', label: 'Settings', icon: 3 },
];
export const MENU_ARROW_ICON = 15;

export const SETTINGS_TITLE = 'Settings';
export const ACCOUNT_SCREEN_TITLE = 'Account';
/** The switches of the settings, stored in the save (§1, §7.3) */
export const SETTING_LABELS = { sound: 'Sound effects', music: 'Music', hints: 'Hints' } as const;
export const SETTING_ICONS = { sound: 22, music: 7, hints: 8 } as const;
export const ACCOUNT_LABEL = 'Account';
export const GUEST_LABEL = 'Guest';
export const SAVE_ACCOUNT_BUTTON = 'Save account';
export const LOGIN_MENU_BUTTON = 'Log in';
export const DELETE_ACCOUNT_BUTTON = 'Delete account';
/** Without the server the account actions cannot work; the game itself plays on (ADR 0003) */
export const ACCOUNT_OFFLINE =
  'The farm server cannot be reached, so the account cannot be changed now.';
