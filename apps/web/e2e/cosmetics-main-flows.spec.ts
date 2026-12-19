import { expect, test } from '@playwright/test';
import {
  COSMETICS,
  cosmeticsOf,
  UPGRADE_IDS,
  UPGRADES,
  newSave,
  goldenEggCeiling,
  unlockAchievements,
} from '@chicken-farm/shared';
import { installFarm } from './fake-farm';
import { hidePage, openGame } from './game';

test('buys a decoration once, equips it on the actual coop and keeps it after cloud reload', async ({
  page,
}) => {
  const raw = {
    ...newSave(),
    xp: 1e24,
    upgrades: Object.fromEntries(UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier])),
  };
  const complete = unlockAchievements(raw).save;
  const farm = await installFarm(page, {
    save: { ...complete, goldenEggs: goldenEggCeiling(complete) },
  });
  await openGame(page);
  await page.getByRole('tab', { name: 'Upgrades', exact: true }).click();
  const row = page.getByTestId('cosmetic-meadow');
  await row.getByRole('button', { name: 'Buy Meadow Garland' }).click();
  await expect(row.getByRole('button', { name: 'Equip Meadow Garland' })).toBeEnabled();
  await expect(row.getByRole('button', { name: 'Buy Meadow Garland' })).toHaveCount(0);
  await row.getByRole('button', { name: 'Equip Meadow Garland' }).click();
  await expect(page.locator('.stage__coop')).toHaveAttribute('data-decoration', 'meadow');
  await expect(page.locator('.stage__coop')).toHaveCSS('position', 'relative');
  await page.screenshot({ path: test.info().outputPath('cosmetic-equipped.png') });
  await hidePage(page);
  await expect.poll(() => cosmeticsOf(farm.save()).equipped).toBe('meadow');
  expect(farm.save().goldenEggs).toBe(goldenEggCeiling(complete) - COSMETICS.meadow.price);
  await page.reload();
  await expect(page.locator('.stage__coop')).toHaveAttribute('data-decoration', 'meadow');
  await page.getByRole('tab', { name: 'Upgrades', exact: true }).click();
  await row.getByRole('button', { name: 'Unequip Meadow Garland' }).click();
  await expect(page.locator('.stage__coop')).not.toHaveAttribute('data-decoration');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('locked decorations still have accessible previews and cannot be bought', async ({ page }) => {
  await installFarm(page);
  await openGame(page);
  await page.getByRole('tab', { name: 'Upgrades', exact: true }).click();
  const shop = page.getByRole('region', { name: 'Coop decorations' });
  await expect(shop).toContainText('168 gameplay tiers remaining');
  await expect(shop.getByRole('img', { name: /preview/ })).toHaveCount(3);
  for (const button of await shop.getByRole('button').all()) await expect(button).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
