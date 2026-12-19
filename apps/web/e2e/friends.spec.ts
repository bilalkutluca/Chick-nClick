import { expect, test, type Page } from '@playwright/test';
import { installFarm } from './fake-farm';
import { fillAccountForm, neverLucky, openAccountForm, openGame, openMenu } from './game';

// The friends (PBI-32, GDD §6.4) against a small fake farm.
test.beforeEach(async ({ page }) => {
  await neverLucky(page);
  await installFarm(page);
});

async function saveAccount(page: Page, username: string) {
  await openGame(page);
  await openAccountForm(page);
  await fillAccountForm(page, `${username.toLowerCase()}@example.com`, username);
  await page.getByRole('button', { name: 'OK' }).click();
}

test('PBI-32 a guest who opens the friends is told why there are none', async ({ page }) => {
  await openGame(page);
  await openMenu(page, 'Friends');
  const dialog = page.getByRole('dialog', { name: 'Friends' });
  await expect(dialog.getByTestId('friends-guest')).toHaveText(
    'Guests have no friends. Save your account to add some.',
  );
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('PBI-32 a saved account asks a player by username, answers a request, and sees what a friend may see', async ({
  page,
}) => {
  await saveAccount(page, 'Hen_32');
  await openMenu(page, 'Friends');
  const dialog = page.getByRole('dialog', { name: 'Friends' });
  await expect(dialog.getByTestId('friends-empty')).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Asked you' })).toContainText('Hen_5');

  // A name that is not a player: the refusal is told, the name stays to fix
  await dialog.getByLabel('Username').fill('Nobody_1');
  await dialog.getByRole('button', { name: 'Send request' }).click();
  await expect(dialog.getByTestId('friends-notice')).toContainText('No player has that username');
  await expect(dialog.getByLabel('Username')).toHaveValue('Nobody_1');

  // A player: the request waits for an answer, in either letter case
  await dialog.getByLabel('Username').fill('rooster');
  await dialog.getByRole('button', { name: 'Send request' }).click();
  await expect(dialog.getByTestId('friends-notice')).toHaveText(
    'Asked Rooster. They can accept now.',
  );
  await expect(dialog.getByRole('region', { name: 'You asked' })).toContainText('Rooster');

  // A request that came: accept it
  await dialog.getByRole('button', { name: 'Accept Hen_5' }).click();
  await expect(dialog.getByTestId('friends-notice')).toHaveText('You and Hen_5 are friends now.');
  await expect(dialog.getByRole('region', { name: 'Asked you' })).toHaveCount(0);
  await expect(dialog.getByTestId('friends-list')).toContainText(
    'Hen_5Level 4 · 1 prestige · best chicken Level 6 · 2 achievements',
  );
});

test('PBI-32 a friend is removed after a second press, and the friends leaderboard lists the player and the friends', async ({
  page,
}) => {
  await saveAccount(page, 'Hen_33');
  await openMenu(page, 'Friends');
  const dialog = page.getByRole('dialog', { name: 'Friends' });
  await dialog.getByRole('button', { name: 'Accept Hen_5' }).click();
  await expect(dialog.getByTestId('friends-list')).toContainText('Hen_5');
  await dialog.getByRole('button', { name: 'OK' }).click();

  await openMenu(page, 'Leaderboard');
  const board = page.getByRole('dialog', { name: 'Leaderboard' });
  await board.getByRole('button', { name: 'Friends' }).click();
  const rows = board.getByTestId('leaderboard').getByRole('row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toHaveText('1Hen_545K');
  await expect(rows.nth(2)).toHaveText('2Hen_33 (you)1120');
  await board.getByRole('button', { name: 'OK' }).click();

  await openMenu(page, 'Friends');
  await dialog.getByRole('button', { name: 'Remove Hen_5 from your friends' }).click();
  // The first press only asks: the friend is still there until the second
  await expect(dialog.getByTestId('friends-list')).toContainText('Hen_5');
  await dialog.getByRole('button', { name: 'Remove Hen_5', exact: true }).click();
  await expect(dialog.getByTestId('friends-notice')).toHaveText(
    'Hen_5 is not your friend any more.',
  );
  await expect(dialog.getByTestId('friends-empty')).toBeVisible();
});

// The window has the form on top, so a short screen is the tight case: found with 1280 × 720 (OK was 12 px below it)
for (const [label, viewport] of [
  ['a phone', { width: 375, height: 667 }],
  ['a laptop', { width: 1280, height: 720 }],
] as const) {
  test.describe(label, () => {
    test.use({ viewport });

    test('PBI-32 a long list of friends scrolls inside the window and the buttons stay on the screen', async ({
      page,
    }) => {
      const friends = Array.from({ length: 100 }, (_, i) => ({
        id: `id-${i}`,
        username: `Friend_${i + 1}`,
        level: 9,
        prestigeCount: 3,
        maxChickenLevel: 8,
        achievements: 12,
      }));
      await page.route('**/api/friends', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ friends, incoming: [], outgoing: [] }),
        }),
      );
      await saveAccount(page, 'Hen_34');
      await openMenu(page, 'Friends');
      const dialog = page.getByRole('dialog', { name: 'Friends' });
      await expect(dialog.getByTestId('friends-list').getByRole('listitem')).toHaveCount(100);
      const ok = dialog.getByRole('button', { name: 'OK' });
      const box = await ok.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
      await ok.click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  });
}
