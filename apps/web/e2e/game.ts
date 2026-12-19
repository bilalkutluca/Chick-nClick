// How the browser tests use the game screen: open it, tap the coop, open the windows of the menu.
import type { Page } from '@playwright/test';

/** Opens the game and waits until the farm has answered with a session, so the account buttons work */
export async function openGame(page: Page, path = '/') {
  const session = page.waitForResponse(
    (response) => response.url().endsWith('/api/session') && response.status() === 200,
  );
  await page.goto(path);
  await session;
}

/**
 * Taps the coop with its keyboard button ("Coop 1/50", shown when focused). It counts at once, so a test of the rules
 * does not depend on how far the Phaser scene has loaded.
 */
export async function tapCoop(page: Page, times = 1) {
  const coop = page.getByRole('button', { name: /^Coop \d+\/50$/ });
  for (let i = 0; i < times; i++) await coop.press('Enter');
}

/** Taps the coop on its canvas, as a player does. A tap before the scene is ready is lost, so check what it did */
export async function tapCanvas(page: Page) {
  await page.getByTestId('coop-view').locator('canvas').click();
}

export type MenuItem = 'Leaderboard' | 'Friends' | 'Achievements' | 'Account' | 'Settings';

export async function openMenu(page: Page, item: MenuItem) {
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Menu', exact: true })
    .getByRole('button', { name: item, exact: true })
    .click();
}

/** The form that saves a guest's game as an account, through the menu */
export async function openAccountForm(page: Page) {
  await openMenu(page, 'Account');
  await page
    .getByRole('dialog', { name: 'Account', exact: true })
    .getByRole('button', { name: 'Save account', exact: true })
    .click();
}

export async function fillAccountForm(page: Page, email: string, username: string) {
  const form = page.getByRole('dialog', { name: 'Save your account' });
  await form.getByLabel('Email').fill(email);
  await form.getByLabel('Username').fill(username);
  await form.getByLabel('Password').fill('correct horse battery');
  await form.getByRole('button', { name: 'Save account' }).click();
}

/**
 * Rolls that are never lucky: no critical hit, no double click, no 2-for-1. The values still differ from each other,
 * because Phaser makes the keys of its textures from Math.random: with one constant every text of the coop would ask
 * for the same key.
 */
export async function neverLucky(page: Page) {
  await page.addInitScript(() => {
    let seed = 12345;
    Math.random = () => {
      seed = (seed * 48271) % 2147483647;
      return 0.5 + seed / 2147483647 / 2;
    };
  });
}

/** Hides the page as a switch to another tab does: the game saves on `visibilitychange` (§5.1) */
export async function hidePage(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}
