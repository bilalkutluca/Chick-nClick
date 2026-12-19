import { expect, test, type Page } from '@playwright/test';
import { EXISTING_EMAIL, installFarm, type Farm } from './fake-farm';
import { fillAccountForm, neverLucky, openAccountForm, openGame, openMenu } from './game';

// Saving a guest account (PBI-34, ADR 0003, GDD §6.1-2 and §6.1-3) against a small fake farm.
let farm: Farm;

test.beforeEach(async ({ page }) => {
  await neverLucky(page);
  farm = await installFarm(page);
});

async function openForm(page: Page) {
  await openGame(page);
  await openAccountForm(page);
  await expect(page.getByRole('dialog', { name: 'Save your account' })).toBeVisible();
}

const fillIn = fillAccountForm;

test('PBI-34 a guest saves the account and keeps the game', async ({ page }) => {
  await openForm(page);
  await fillIn(page, 'hen@example.com', 'Hen_1');

  await expect(page.getByTestId('account-saved')).toHaveText(
    'Saved. Your game now belongs to Hen_1.',
  );
  await page.getByRole('button', { name: 'OK' }).click();
  // The account screen shows the name now, and has nothing left to save
  await openMenu(page, 'Account');
  const account = page.getByRole('dialog', { name: 'Account', exact: true });
  await expect(account.getByTestId('account-name')).toHaveText('Hen_1');
  await expect(account.getByRole('button', { name: 'Save account' })).toHaveCount(0);

  // The password goes to /api/auth/link and nowhere else
  const withPassword = farm.calls.filter((call) =>
    JSON.stringify(call.body).includes('correct horse'),
  );
  expect(withPassword.map((call) => call.path)).toEqual(['/api/auth/link']);
});

test('PBI-34 a taken username keeps the form open with a message', async ({ page }) => {
  await openForm(page);
  await fillIn(page, 'hen@example.com', 'Taken_1');
  await expect(page.getByRole('alert')).toHaveText('That username is taken. Choose another one.');
  await expect(page.getByLabel('Username')).toHaveValue('Taken_1');
});

test('PBI-34 an email that has a game asks which game to keep, and joining it plays that game', async ({
  page,
}) => {
  await openForm(page);
  await fillIn(page, EXISTING_EMAIL, 'Rooster');

  const choice = page.getByRole('dialog', { name: 'You already have a game' });
  await expect(choice).toContainText('The game of that account is deleted.');
  await expect(choice).toContainText('The game on this device is deleted.');
  await choice.getByRole('button', { name: 'Use that game (Level 9)' }).click();
  await expect(page.getByTestId('account-saved')).toBeVisible();
  await page.getByRole('button', { name: 'OK' }).click();

  // That account's game is played now
  await expect(page.getByTestId('eggs')).toHaveText('777');
  expect(
    farm.calls.filter((call) => call.path === '/api/auth/link').map((call) => call.body),
  ).toEqual([
    expect.not.objectContaining({ keep: expect.anything() }),
    expect.objectContaining({ keep: 'existing' }),
  ]);
});
