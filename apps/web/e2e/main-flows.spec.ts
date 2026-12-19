import { expect, test, type Page } from '@playwright/test';
import { BALANCE, newSave } from '@chicken-farm/shared';
import { installFarm } from './fake-farm';
import { hidePage, neverLucky, openGame, tapCoop } from './game';

// The main flows of PBI-47 (GDD §8) against the fake farm server: they run on the desktop, the phone and in Firefox
// (playwright.config.ts). Every test also fails on an error in the console.

/** A round close to the first prestige: 8 Level 5 chickens, and the XP of the first 10 points (§4.2) */
function nearPrestige() {
  const save = newSave();
  const chicken = save.units.chicken.map((_, i) => (i === 4 ? 8 : 0));
  return {
    ...save,
    units: { ...save.units, chicken },
    bought: { ...save.bought, chicken: 8 * 81 - 1 },
    runMaxLevel: { ...save.runMaxLevel, chicken: 5 },
    maxChickenLevel: 5,
    xp: BALANCE.prestigeEMin,
  };
}

/** Errors in the console, but the 401 of the first opening, which the game waits for before it makes a guest */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    if (msg.location().url.endsWith('/api/session') && msg.text().includes('401')) return;
    errors.push(msg.text());
  });
  return errors;
}

const sessionOpened = (page: Page) =>
  page.waitForResponse((r) => r.url().endsWith('/api/session') && r.status() === 200);
const saved = (page: Page) =>
  page.waitForResponse((r) => r.url().endsWith('/api/save') && r.request().method() === 'PUT');

test.beforeEach(async ({ page }) => {
  await neverLucky(page);
});

test('PBI-47 a guest starts, taps, buys three chickens and merges them into Level 2', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const farm = await installFarm(page);
  await openGame(page);
  const title = page.getByTestId('panel-title');
  await expect(title).toHaveText('Coop 1/50');

  // Each Buy takes the eggs of the next price, so tap until it is active
  for (const count of [2, 3, 4]) {
    const buy = page.getByRole('button', { name: /^Buy ×1/ });
    while (await buy.isDisabled()) await tapCoop(page, 5);
    await buy.click();
    await expect(title).toHaveText(`Coop ${count}/50`);
  }
  // 4 Level 1 chickens: 3 of them make 1 Level 2
  await page.getByRole('button', { name: /Merge chickens into Level 2/ }).click();
  await expect(title).toHaveText('Coop 2/50');

  // The farm gets the game when the page is hidden
  const sent = saved(page);
  await hidePage(page);
  await sent;
  expect(farm.save().units.chicken.slice(0, 2)).toEqual([1, 1]);
  expect(errors).toEqual([]);
});

test('PBI-47 the first prestige is sent to the farm and kept after a reload', async ({ page }) => {
  const errors = watchErrors(page);
  const farm = await installFarm(page, { save: nearPrestige() });
  await openGame(page);

  await page.getByRole('button', { name: /Merge chickens into Level 6/ }).click();
  await page.getByRole('button', { name: 'Prestige: +10 points' }).click();
  const sent = saved(page);
  await page
    .getByRole('dialog', { name: 'Prestige' })
    .getByRole('button', { name: 'Prestige', exact: true })
    .click();
  await sent;
  expect(farm.save().prestigePointsTaken).toBe(10);
  await expect(page.getByTestId('panel-title')).toHaveText('Coop 1/50');

  // Without the copy in the browser the game comes back from the farm, still after the prestige
  await page.evaluate(() => localStorage.removeItem('chicknclick.save'));
  const opened = sessionOpened(page);
  await page.reload();
  await opened;
  await expect(page.getByTestId('panel-title')).toHaveText('Coop 1/50');
  await tapCoop(page);
  // 1 chicken × 1.75 prestige bonus × 1.05 combo of the first tap (§4.2, §3.2)
  await expect(page.getByTestId('eggs')).toHaveText('1.8');
  expect(errors).toEqual([]);
});

test('PBI-47 a game opened on another device stops saving here until Continue here', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const farm = await installFarm(page);
  await openGame(page);
  await tapCoop(page, 3);

  farm.openElsewhere();
  const refused = saved(page);
  await hidePage(page);
  expect((await refused).status()).toBe(409);
  const warning = page.getByRole('dialog', { name: 'Opened on another device' });
  await expect(warning).toBeVisible();

  // Continue here opens a new session: this device plays on and saves again
  const opened = sessionOpened(page);
  await warning.getByRole('button', { name: 'Continue here' }).click();
  await opened;
  await expect(warning).toHaveCount(0);
  await tapCoop(page);
  const sent = saved(page);
  await hidePage(page);
  expect((await sent).status()).toBe(200);
  // The 409 is an answer the game expects; the browser writes it to the console by itself
  expect(errors.filter((e) => !e.includes('409'))).toEqual([]);
});

test('PBI-47 a player who was away sees what the auto-clickers earned and collects it', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const farm = await installFarm(page);
  await openGame(page);
  await tapCoop(page, 3);
  const sent = saved(page);
  await hidePage(page);
  await sent;

  // Two hours later the server adds 1,234 eggs (§5.2)
  farm.awayFor(2 * 3600, 1_234);
  const opened = sessionOpened(page);
  await page.reload();
  await opened;
  const summary = page.getByRole('dialog', { name: 'Welcome back!' });
  await expect(summary).toContainText('Away for 2:00:00');
  await expect(summary.getByTestId('offline-eggs')).toContainText('1.2K');
  await summary.getByRole('button', { name: 'Collect' }).click();
  await expect(summary).toHaveCount(0);
  await expect(page.getByTestId('eggs')).toHaveText(/^1\.2K$/);
  expect(errors).toEqual([]);
});
