import { expect, test, type Locator, type Page } from '@playwright/test';
import { installFarm } from './fake-farm';
import { fillAccountForm, neverLucky, openAccountForm, openGame, openMenu } from './game';

// On desktop all four columns of the leaderboard fit in its window: no horizontal scrollbar, the Level and XP
// columns in sight, also with the longest usernames and amounts (issue #522).
test.beforeEach(async ({ page }) => {
  await neverLucky(page);
  await installFarm(page);
});

/** 16 characters is the longest username (packages/shared/src/username.ts); W is the widest letter of the font */
const longest = (i: number) => `W${String(i).padStart(2, '0')}`.padEnd(16, 'W');

const entries = Array.from({ length: 100 }, (_, i) => ({
  rank: i + 1,
  username: longest(i + 1),
  level: 99,
  xp: 999.9e33 - i,
}));

/** The board as the farm answers it, with the caller's own row far down so it is shown with "(you)" */
const board = (me: string) =>
  JSON.stringify({ entries, me: { rank: 1000, username: me, level: 99, xp: 9.9e30 } });

/** What the list needs and what it has, in px */
const widths = (scroll: Locator) =>
  scroll.evaluate((element) => ({ needs: element.scrollWidth, has: element.clientWidth }));

async function expectAllColumnsInSight(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Leaderboard' });
  const scroll = dialog.locator('.pboard__scroll');
  await expect(dialog.getByTestId('leaderboard').getByRole('row')).not.toHaveCount(0);
  const { needs, has } = await widths(scroll);
  expect(needs).toBeLessThanOrEqual(has);
  // The XP column ends inside the list box
  const box = await scroll.boundingBox();
  const xp = await dialog.getByRole('columnheader', { name: 'XP' }).boundingBox();
  expect(xp && box && xp.x + xp.width).toBeLessThanOrEqual((box?.x ?? 0) + (box?.width ?? 0) + 0.5);
  // The OK button stays on the screen
  await expect(dialog.getByRole('button', { name: 'OK' })).toBeInViewport();
}

for (const viewport of [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
]) {
  test(`the leaderboard shows every column without a horizontal scrollbar at ${viewport.width} × ${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.route('**/api/leaderboard', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: board('Me_1') }),
    );
    await openGame(page);
    await openMenu(page, 'Leaderboard');
    await expectAllColumnsInSight(page);
  });
}

test('the Friends tab shows every column too, with a 16-character username of your own', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route('**/api/leaderboard/friends', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: board(longest(0)) }),
  );
  await openGame(page);
  await openAccountForm(page);
  await fillAccountForm(page, 'hen@example.com', longest(0));
  await page.getByRole('button', { name: 'OK' }).click();
  await openMenu(page, 'Leaderboard');
  await page.getByRole('button', { name: 'Friends', exact: true }).click();
  await expectAllColumnsInSight(page);
});

test('on a phone the window stays on the screen and the list may scroll sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route('**/api/leaderboard', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: board('Me_1') }),
  );
  await openGame(page);
  await openMenu(page, 'Leaderboard');
  const dialog = page.getByRole('dialog', { name: 'Leaderboard' });
  await expect(dialog.getByTestId('leaderboard').getByRole('row')).not.toHaveCount(0);
  const window = await dialog.boundingBox();
  expect(window && window.x).toBeGreaterThanOrEqual(0);
  expect(window && window.x + window.width).toBeLessThanOrEqual(375);
  await expect(dialog.getByRole('button', { name: 'OK' })).toBeInViewport();
});
