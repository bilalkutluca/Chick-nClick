import { expect, test, type Page } from '@playwright/test';
import { installFarm } from './fake-farm';
import { fillAccountForm, neverLucky, openAccountForm, openGame, openMenu } from './game';

// The global leaderboard (PBI-31, GDD §6.3) against a small fake farm.
test.beforeEach(async ({ page }) => {
  await neverLucky(page);
  await installFarm(page);
});

async function openBoard(page: Page) {
  await openGame(page);
  await openMenu(page, 'Leaderboard');
  return page.getByRole('dialog', { name: 'Leaderboard' });
}

test('PBI-31 a guest sees the list with ranks, levels and XP, and is told how to appear on it', async ({
  page,
}) => {
  const dialog = await openBoard(page);
  const rows = dialog.getByTestId('leaderboard').getByRole('row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toHaveText('1Rooster912.3M');
  await expect(rows.nth(2)).toHaveText('2Chick_2545K');
  await expect(dialog.getByTestId('leaderboard-note')).toHaveText(
    'Guests are not on the leaderboard. Save your account to appear on it.',
  );
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('PBI-31 a saved account sees its own place marked', async ({ page }) => {
  await openGame(page);
  await openAccountForm(page);
  await fillAccountForm(page, 'hen@example.com', 'Hen_31');
  await page.getByRole('button', { name: 'OK' }).click();

  await openMenu(page, 'Leaderboard');
  const dialog = page.getByRole('dialog', { name: 'Leaderboard' });
  const own = dialog.locator('tr[aria-current="true"]');
  await expect(own).toHaveText('3Hen_31 (you)1120');
  await expect(dialog.getByTestId('leaderboard-note')).toHaveCount(0);
});

test('PBI-31 a full list of 100 players scrolls inside the window and the buttons stay on the screen', async ({
  page,
}) => {
  // Found on staging with 38 players: the OK button was below the viewport and could not be reached
  const entries = Array.from({ length: 100 }, (_, i) => ({
    rank: i + 1,
    username: `Player_${i + 1}`,
    level: 9,
    xp: 9_000_000 - i * 1000,
  }));
  await page.route('**/api/leaderboard', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ entries, me: { rank: 101, username: 'Me_1', level: 2, xp: 1200 } }),
    }),
  );
  const dialog = await openBoard(page);
  await expect(dialog.getByTestId('leaderboard').getByRole('row')).toHaveCount(102);
  const ok = dialog.getByRole('button', { name: 'OK' });
  const box = await ok.boundingBox();
  const viewport = page.viewportSize()!;
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
  // The gap row is hidden from the tree: the header, 100 players and the player's own row are 102 rows. The player's own place is at the end of the scrolling list
  await dialog
    .getByRole('region', { name: 'Leaderboard list' })
    .evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(dialog.locator('tr[aria-current="true"]')).toBeInViewport();
  await ok.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
