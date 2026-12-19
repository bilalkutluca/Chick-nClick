import { expect, test, type Locator, type Page } from '@playwright/test';
import { installFarm } from './fake-farm';
import { neverLucky, openGame, tapCoop } from './game';

// The fill of a bar must be as wide as the progress. jsdom draws no layout, so only a browser sees a fill that
// stays 0 × 0 while aria-valuenow says 99 (issue #523).
test.beforeEach(async ({ page }) => {
  await neverLucky(page);
  await installFarm(page);
});

/** How much of the bar's inner width the fill takes, from 0 to 1 */
const filled = (bar: Locator) =>
  bar.evaluate((element) => {
    const fill = element.querySelector('.pbar__fill');
    if (!fill) throw new Error('the bar has no fill');
    return fill.getBoundingClientRect().width / element.clientWidth;
  });

const xpBar = (page: Page) => page.getByRole('progressbar', { name: /^XP to level/ });

const windows = [
  { name: 'a desktop window', viewport: { width: 1024, height: 768 } },
  { name: 'a phone', viewport: { width: 375, height: 812 } },
] as const;

for (const { name, viewport } of windows) {
  test(`the XP bar is nearly full at 999 of 1,000 XP, on ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    // A prepared state plays without a session
    await page.goto('/?state=xp-999');
    await expect(xpBar(page)).toHaveAttribute('aria-valuenow', '99');
    // The fill has a short width transition
    await expect.poll(() => filled(xpBar(page))).toBeGreaterThan(0.95);
  });
}

test('the XP bar is empty in a new game', async ({ page }) => {
  await openGame(page);
  await expect(xpBar(page)).toHaveAttribute('aria-valuenow', '0');
  expect(await filled(xpBar(page))).toBe(0);
});

test('the combo bar under the coop fills on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openGame(page);
  await tapCoop(page, 3);
  const bar = page.getByTestId('combo-bar');
  await expect(bar).toHaveAttribute('aria-orientation', 'horizontal');
  await expect.poll(() => filled(bar)).toBeGreaterThan(0);
});
