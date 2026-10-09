import { expect, test } from '@playwright/test';

// The game is rebuilt for the new design (docs/game-design.md); until then this checks the placeholder page.
test("the placeholder page shows Chick'nClick without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');

  await expect(page).toHaveTitle("Chick'nClick");
  await expect(page.getByRole('heading', { name: "Chick'nClick" })).toBeVisible();
  const chicken = page.getByRole('img', { name: 'Chicken' });
  await expect(chicken).toHaveCSS('image-rendering', 'pixelated');
  await expect.poll(() => chicken.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(32);
  await expect(page.getByRole('status')).toHaveText(/Farm server (online|offline)/);
  expect(errors).toEqual([]);
});
