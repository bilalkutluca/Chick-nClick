import { expect, test, type Page } from '@playwright/test';

// In Pixelify Sans the 0 is the same glyph as the letter O and the 5 differs from the S in one pixel. The digits
// come from PixelifySans-Digits.ttf now (issue #519). Drawn on a canvas like the Phaser texts of the coop.

/** How many pixels differ when the two texts are drawn in the game font */
const differentPixels = (page: Page, a: string, b: string) =>
  page.evaluate(
    async ([first, second]) => {
      await document.fonts.load("28px 'Pixelify Sans'", '0123456789OS');
      const draw = (text: string) => {
        const canvas = document.createElement('canvas');
        canvas.width = 40;
        canvas.height = 40;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('no canvas');
        context.font = "28px 'Pixelify Sans'";
        context.fillText(text, 4, 32);
        return context.getImageData(0, 0, 40, 40).data;
      };
      const x = draw(first);
      const y = draw(second);
      let count = 0;
      for (let i = 3; i < x.length; i += 4) if (Math.abs(x[i]! - y[i]!) > 128) count++;
      return count;
    },
    [a, b],
  );

test('the digits 0 and 5 do not look like the letters O and S', async ({ page }) => {
  await page.goto('/?state=chicken-shop');
  // Measured with the old font: 0 and O the same (0 pixels), 5 and S 34 pixels apart. With the new digits: 22 and 72
  expect(await differentPixels(page, '0', 'O')).toBeGreaterThan(10);
  expect(await differentPixels(page, '5', 'S')).toBeGreaterThan(60);
});
