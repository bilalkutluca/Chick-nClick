import { expect, test } from '@playwright/test';
import { BASE_UPGRADE_IDS, UPGRADES, newSave } from '@chicken-farm/shared';
import { installFarm } from './fake-farm';
import { hidePage, openGame } from './game';
test('late upgrade unlock, purchase, cloud persistence and phone layout', async ({ page }) => {
  const id = 'lateManualCritMultiplier';
  const upgrades = Object.fromEntries(BASE_UPGRADE_IDS.map((key) => [key, UPGRADES[key].maxTier]));
  const farm = await installFarm(page, {
    save: { ...newSave(), upgrades, goldenEggs: UPGRADES[id].baseCost },
  });
  await openGame(page);
  await page.getByRole('tab', { name: 'Upgrades', exact: true }).click();
  const row = page.getByTestId('upgrade-' + id);
  await expect(row.getByRole('button')).toBeEnabled();
  await row.getByRole('button').click();
  await expect(row.getByLabel('Tier 1 of ' + UPGRADES[id].maxTier)).toBeVisible();
  await expect(row.getByRole('button')).toBeDisabled();
  await hidePage(page);
  await expect.poll(() => farm.save().upgrades[id]).toBe(1);
  await page.reload();
  await page.getByRole('tab', { name: 'Upgrades', exact: true }).click();
  await expect(
    page.getByTestId('upgrade-' + id).getByLabel('Tier 1 of ' + UPGRADES[id].maxTier),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
test('locked branches explain prerequisites and cannot be bought', async ({ page }) => {
  await installFarm(page);
  await openGame(page);
  await page.getByRole('tab', { name: 'Upgrades', exact: true }).click();
  const row = page.getByTestId('upgrade-lateComboCap');
  await expect(row).toContainText('150 original tiers remaining');
  await expect(row.getByRole('button')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
