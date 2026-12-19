import { expect, test } from '@playwright/test';
import { installFarm, type Farm } from './fake-farm';
import { neverLucky, openGame, tapCanvas, tapCoop } from './game';

// The game plays on the farm server (PBI-34); the preview server has none, so every test gets a small fake one.
let farm: Farm;

// Keep smoke-test earnings deterministic now that manual clicks roll bonuses.
test.beforeEach(async ({ page }) => {
  await neverLucky(page);
  farm = await installFarm(page);
});

// The rules of the playable prototype (PBI-06) on the game screen; the test case ids refer to
// docs/tests/cases/PBI-06-prototype.md.

test('TC-06-14 the game plays without errors and only talks to its own server', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    // The first visit asks for the session before it has an account; the 401 is the answer the game waits for before
    // it makes a guest (docs/api.md, "Opening the game"), and the browser writes it to the console by itself
    if (msg.location().url.endsWith('/api/session') && msg.text().includes('401')) return;
    errors.push(msg.text());
  });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle("Chick'nClick");
  // A tap on the canvas counts once the coop is drawn
  await expect(async () => {
    await tapCanvas(page);
    await expect(page.getByTestId('eggs')).not.toHaveText('0', { timeout: 500 });
  }).toPass();
  // Enough for the second chicken (5 eggs)
  await tapCoop(page, 5);
  await page.getByRole('button', { name: /Buy ×1/ }).click();
  await expect(page.getByTestId('panel-title')).toHaveText('Coop 2/50');

  // Nothing leaves the page but the game's own calls to its own origin (ADR 0003): no other address, and under /api
  // only the guest, the session and the save
  const origin = new URL(page.url()).origin;
  const own = ['/api/auth/guest', '/api/session', '/api/save', '/api/auth/link'];
  const foreign = requests.filter((url) => {
    const { origin: from, pathname, protocol } = new URL(url);
    // A data: or blob: address is made by the page itself and goes nowhere
    if (protocol === 'data:' || protocol === 'blob:') return false;
    return from !== origin || (pathname.startsWith('/api/') && !own.includes(pathname));
  });
  expect(foreign).toEqual([]);
  expect(farm.calls.map((call) => `${call.method} ${call.path}`)).toEqual([
    'POST /api/session',
    'POST /api/auth/guest',
    'POST /api/session',
  ]);
  expect(errors).toEqual([]);
});

test('TC-06-11 and -12 a prepared Level 5 state reaches the first prestige', async ({ page }) => {
  await page.goto('/?state=level-5');

  await page.getByRole('button', { name: /Merge chickens into Level 6/ }).click();
  await page.getByRole('button', { name: 'Prestige: +10 points' }).click();
  const dialog = page.getByRole('dialog', { name: 'Prestige' });
  await expect(dialog).toContainText('×1.75');
  await dialog.getByRole('button', { name: 'Prestige', exact: true }).click();

  await expect(page.getByRole('dialog', { name: 'Prestige' })).toHaveCount(0);
  await expect(page.getByTestId('panel-title')).toHaveText('Coop 1/50');
  // The first prestige is when the guest is reminded to save the account (§6.1-4)
  await expect(page.getByTestId('guest-reminder')).toBeVisible();
  await tapCoop(page);
  // 1 chicken × (1 + 0.075 × 10) = 1.75, × 1.05 for the first tap's combo = 1.8375, shown with one decimal,
  // rounded down (PBI-10, PBI-12)
  await expect(page.getByTestId('eggs')).toHaveText('1.8');
});

test('TC-10-10 the egg counter goes from 999.9T to 1Qa, never 1000T', async ({ page }) => {
  await page.goto('/?state=big-numbers');

  const eggs = page.getByTestId('eggs');
  await expect(eggs).toHaveText('999.9T');
  await tapCoop(page);
  await expect(eggs).toHaveText('999.9T');
  await tapCoop(page);
  await expect(eggs).toHaveText('1Qa');
});

test('PBI-09 the game is saved in the browser when the page closes and loaded again', async ({
  page,
}) => {
  await page.goto('/');
  const eggs = page.getByTestId('eggs');
  await tapCoop(page, 7);
  // 7 taps earn 7.35 to 8.4 eggs with the combo bar (PBI-12)
  await expect(eggs).toHaveText(/^[78](\.\d)?$/);
  const before = await eggs.textContent();

  // Reloading fires pagehide, which saves
  await page.reload();
  await expect(eggs).toHaveText(before!);
});

test('PBI-09 the prototype can still start over, and the new game reaches the farm', async ({
  page,
}) => {
  await openGame(page, '/?ui=prototype');
  const eggs = page.getByTestId('eggs');
  const coop = page.getByRole('button', { name: /Tap the coop/ });
  for (let i = 0; i < 3; i++) await coop.click();
  await expect(eggs).not.toHaveText('0');
  // Reloading saves on the way out: now the farm holds this progress, and the session of the new page is open
  const reopened = page.waitForResponse(
    (response) => response.url().endsWith('/api/session') && response.status() === 200,
  );
  await page.reload();
  await reopened;
  await expect(eggs).not.toHaveText('0');

  // The new game reaches the farm before the page goes: otherwise the farm's game would come back
  const sentNewGame = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/save') && response.request().postDataJSON().save.eggs === 0,
  );
  await page.getByRole('button', { name: 'Start over' }).click();
  await sentNewGame;
  await page.reload();
  await expect(page.getByTestId('eggs')).toHaveText('0');
});

test('PBI-12 the combo bar fills while tapping and drains when the taps stop', async ({ page }) => {
  await page.goto('/');
  const combo = page.getByTestId('combo');
  const bar = page.getByRole('meter', { name: 'Combo' });
  await expect(combo).toHaveText('×1');

  await tapCoop(page, 10);
  await expect(combo).not.toHaveText('×1');
  expect(Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(0);

  // It loses 0.2 a second: 10 taps (at most 0.5) are gone within 2.5 s
  await expect(combo).toHaveText('×1', { timeout: 5_000 });
  await expect(bar).toHaveAttribute('aria-valuenow', '0');
});
