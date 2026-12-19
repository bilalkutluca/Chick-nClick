import { expect, test } from '@playwright/test';
import { installFarm, type Farm } from './fake-farm';
import { neverLucky, openGame, openMenu, tapCoop } from './game';

// The privacy policy, the KVKK notice and "Delete account" (PBI-33, GDD §6.5) against a small fake farm.
let farm: Farm;

test.beforeEach(async ({ page }) => {
  await neverLucky(page);
  farm = await installFarm(page);
});

test('PBI-33 the privacy policy and the KVKK notice are pages of the game and send nothing to the server', async ({
  page,
}) => {
  await page.goto('/?page=privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'What we store' })).toBeVisible();
  await page.getByRole('link', { name: /KVKK notice/ }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'KVKK Aydınlatma Metni' }),
  ).toBeVisible();
  await expect(page.locator('main')).toHaveAttribute('lang', 'tr');
  // Reading the texts opened no session: nothing was sent
  expect(farm.calls).toEqual([]);
  await page.getByRole('link', { name: 'Oyuna dön' }).click();
  await expect(page.getByTestId('game')).toBeVisible();
});

test('PBI-33 the game links to both documents from its settings and from the account form', async ({
  page,
}) => {
  await openGame(page);
  await openMenu(page, 'Settings');
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
    'href',
    '?page=privacy',
  );
  await expect(settings.getByRole('link', { name: /KVKK notice/ })).toHaveAttribute(
    'href',
    '?page=kvkk',
  );
  await settings.getByRole('button', { name: 'Save account' }).click();
  const form = page.getByRole('dialog', { name: 'Save your account' });
  await expect(form.getByRole('link', { name: 'Privacy policy' })).toBeVisible();
  await expect(form.getByRole('link', { name: /KVKK notice/ })).toBeVisible();
});

test('PBI-33 Delete account removes the account and the copy in the browser, and starts a new game', async ({
  page,
}) => {
  await openGame(page);
  await tapCoop(page, 6);
  await page.getByRole('button', { name: /Buy ×1/ }).click();
  await expect(page.getByTestId('panel-title')).toHaveText('Coop 2/50');

  const askToDelete = async () => {
    await openMenu(page, 'Account');
    await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  };
  await askToDelete();
  const dialog = page.getByRole('dialog', { name: 'Delete account' });
  await expect(dialog).toContainText('It cannot be undone');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(farm.calls.filter((call) => call.method === 'DELETE')).toEqual([]);

  await askToDelete();
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByTestId('account-deleted')).toBeVisible();
  expect(farm.calls.filter((call) => call.method === 'DELETE').map((call) => call.path)).toEqual([
    '/api/account',
  ]);
  // The copy in this browser is gone, and stays gone while the window is open
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => localStorage.getItem('chicknclick.save'))).toBeNull();

  const reopened = page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/guest') && response.status() === 201,
  );
  await page.getByRole('button', { name: 'Start a new game' }).click();
  await reopened;
  // A new player: the old game did not come back into the new account
  await expect(page.getByTestId('panel-title')).toHaveText('Coop 1/50');
  await expect(page.getByTestId('eggs')).toHaveText('0');
  expect(farm.save().units.chicken[0]).toBe(1);
  expect(farm.save().eggs).toBe(0);
});
