import { expect, test, type Page } from '@playwright/test';
import { installFarm } from './fake-farm';
import { neverLucky, openGame, tapCoop } from './game';

// The number under the combo bar changes its length all the time while the bar fills and drains ("×1", "×1.05",
// "×1.121"). Nothing around it may move: not the coop, and not the combo bar itself (GDD §1, §3.2; issue #527).
test.beforeEach(async ({ page }) => {
  await neverLucky(page);
  await installFarm(page);
});

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Sample {
  text: string;
  coop: Box;
  bar: Box;
}

const sampleNow = (page: Page): Promise<Sample> =>
  page.evaluate(() => {
    const box = (element: Element | null) => {
      if (!element) throw new Error('the game screen is not drawn yet');
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    return {
      text: document.querySelector('[data-testid="combo"]')?.textContent ?? '',
      coop: box(document.querySelector('[data-testid="coop-view"] canvas')),
      bar: box(document.querySelector('[data-testid="combo-bar"]')),
    };
  });

/** Taps like a player, then lets the bar drain, and records where the coop and the bar are the whole time */
async function recordWhileTheNumberChanges(page: Page): Promise<Sample[]> {
  await expect(page.getByTestId('coop-view').locator('canvas')).toBeVisible();
  const samples = [await sampleNow(page)];
  for (let tap = 0; tap < 16; tap++) {
    await tapCoop(page);
    samples.push(await sampleNow(page));
    await page.waitForTimeout(120);
  }
  for (let wait = 0; wait < 30; wait++) {
    await page.waitForTimeout(80);
    samples.push(await sampleNow(page));
  }
  return samples;
}

/** How far a value wandered over all samples */
const spread = (samples: Sample[], value: (sample: Sample) => number) => {
  const values = samples.map(value);
  return Math.max(...values) - Math.min(...values);
};

const windows = [
  { name: 'a desktop window', viewport: { width: 1280, height: 720 }, side: true },
  { name: 'a narrow desktop window', viewport: { width: 1024, height: 768 }, side: true },
  { name: 'a phone', viewport: { width: 375, height: 812 }, side: false },
] as const;

for (const { name, viewport, side } of windows) {
  test(`the coop and the combo bar stay still while the number changes, on ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openGame(page);
    const samples = await recordWhileTheNumberChanges(page);

    // The test means something only when the text really changed its length. Two lengths are enough to show a column
    // that follows its text; on a loaded machine the taps and the drain may pass only two ("×1" and "×1.05")
    expect(new Set(samples.map((sample) => sample.text.length)).size).toBeGreaterThan(1);

    for (const value of [
      (s: Sample) => s.coop.x,
      (s: Sample) => s.coop.y,
      (s: Sample) => s.coop.width,
      (s: Sample) => s.coop.height,
      (s: Sample) => s.bar.x,
      (s: Sample) => s.bar.width,
      (s: Sample) => s.bar.height,
    ]) {
      expect(spread(samples, value)).toBeLessThan(0.5);
    }

    // In the side layout the combo bar stands at the left edge of the stage, not next to the coop
    if (side) expect(samples[0]?.bar.x).toBeLessThan(20);
  });
}
