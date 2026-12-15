import { test, expect } from '@playwright/test';
import { display } from './helpers.js';

// Runs in the "mobile-chromium" project (Pixel 7 viewport with touch).

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the calculator fits the screen without horizontal scrolling', async ({ page }) => {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
});

test('every button is visible and large enough to tap', async ({ page }) => {
  const buttons = page.getByRole('button');
  await expect(buttons).toHaveCount(18);
  for (const button of await buttons.all()) {
    await expect(button).toBeInViewport();
    const box = await button.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44); // common minimum touch target
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
});

test('tapping works: 8 ÷ 0 = shows Error, then 7 × 6 = 42', async ({ page }) => {
  for (const name of ['8', 'Divide', '0', 'Equals']) {
    await page.getByRole('button', { name, exact: true }).tap();
  }
  await expect(display(page)).toHaveText('Error');
  for (const name of ['7', 'Multiply', '6', 'Equals']) {
    await page.getByRole('button', { name, exact: true }).tap();
  }
  await expect(display(page)).toHaveText('42');
});
