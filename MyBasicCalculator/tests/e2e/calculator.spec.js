import { test, expect } from '@playwright/test';
import { clickKeys, display, expression } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test.describe('click flow', () => {
  test('starts at 0', async ({ page }) => {
    await expect(display(page)).toHaveText('0');
    await expect(expression(page)).toHaveText('');
  });

  test('12 + 7 = 19', async ({ page }) => {
    await clickKeys(page, '12+7');
    await expect(display(page)).toHaveText('7');
    await expect(expression(page)).toHaveText('12 +');
    await clickKeys(page, '=');
    await expect(display(page)).toHaveText('19');
    await expect(expression(page)).toHaveText('12 + 7 =');
  });

  test('all four operations', async ({ page }) => {
    for (const [keys, result] of [
      ['9-4=', '5'],
      ['6*7=', '42'],
      ['7/2=', '3.5'],
      ['3-5=', '-2'],
    ]) {
      await clickKeys(page, 'C' + keys);
      await expect(display(page)).toHaveText(result);
    }
  });

  test('0.1 + 0.2 shows 0.3', async ({ page }) => {
    await clickKeys(page, '.1+.2=');
    await expect(display(page)).toHaveText('0.3');
  });

  test('chained operations run immediately: 2 + 3 × 4 = 20', async ({ page }) => {
    await clickKeys(page, '2+3*');
    await expect(display(page)).toHaveText('5');
    await clickKeys(page, '4=');
    await expect(display(page)).toHaveText('20');
  });

  test('a second decimal point is ignored', async ({ page }) => {
    await clickKeys(page, '1.2.3');
    await expect(display(page)).toHaveText('1.23');
  });

  test('pressing an operator twice replaces it and highlights the new one', async ({ page }) => {
    await clickKeys(page, '5+');
    const add = page.getByRole('button', { name: 'Add' });
    const subtract = page.getByRole('button', { name: 'Subtract' });
    await expect(add).toHaveAttribute('aria-pressed', 'true');
    await clickKeys(page, '-');
    await expect(add).toHaveAttribute('aria-pressed', 'false');
    await expect(subtract).toHaveAttribute('aria-pressed', 'true');
    await clickKeys(page, '3=');
    await expect(display(page)).toHaveText('2');
    await expect(subtract).toHaveAttribute('aria-pressed', 'false');
  });

  test('very large results switch to exponential notation and fit the display', async ({
    page,
  }) => {
    await clickKeys(page, '99999999*99999999=');
    await expect(display(page)).toHaveText('9.9999998e+15');
    const fits = await display(page).evaluate((el) => {
      const box = el.parentElement.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().width <= box.width;
    });
    expect(fits).toBe(true);
  });
});

test.describe('keyboard flow', () => {
  test('9 * 8 Enter / 2 = gives 36', async ({ page }) => {
    await page.keyboard.type('9*8');
    await page.keyboard.press('Enter');
    await expect(display(page)).toHaveText('72');
    await page.keyboard.type('/2=');
    await expect(display(page)).toHaveText('36');
  });

  test('Escape clears and Backspace deletes', async ({ page }) => {
    await page.keyboard.type('1234');
    await page.keyboard.press('Backspace');
    await expect(display(page)).toHaveText('123');
    await page.keyboard.press('Escape');
    await expect(display(page)).toHaveText('0');
    await expect(expression(page)).toHaveText('');
  });

  test('Enter on a focused button presses that button, not equals', async ({ page }) => {
    await page.getByRole('button', { name: '7', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(display(page)).toHaveText('7');
  });

  test('unrelated keys do nothing', async ({ page }) => {
    await page.keyboard.type('5a');
    await page.keyboard.press('Tab');
    await expect(display(page)).toHaveText('5');
  });
});

test.describe('error recovery', () => {
  test('division by zero shows Error, then the next digit starts over', async ({ page }) => {
    await clickKeys(page, '5/0=');
    await expect(display(page)).toHaveText('Error');
    await expect(display(page)).toHaveClass(/error/);
    await expect(expression(page)).toHaveText('5 ÷ 0 =');

    await clickKeys(page, '+='); // ignored while showing Error
    await expect(display(page)).toHaveText('Error');

    await clickKeys(page, '3');
    await expect(display(page)).toHaveText('3');
    await expect(display(page)).not.toHaveClass(/error/);
    await clickKeys(page, '+2=');
    await expect(display(page)).toHaveText('5');
  });

  test('Clear also recovers from Error', async ({ page }) => {
    await page.keyboard.type('8/0=');
    await expect(display(page)).toHaveText('Error');
    await page.keyboard.press('Escape');
    await expect(display(page)).toHaveText('0');
  });
});

test.describe('clear and backspace buttons', () => {
  test('backspace removes digits one at a time, down to 0', async ({ page }) => {
    await clickKeys(page, '42<');
    await expect(display(page)).toHaveText('4');
    await clickKeys(page, '<');
    await expect(display(page)).toHaveText('0');
  });

  test('clear resets a calculation in progress', async ({ page }) => {
    await clickKeys(page, '12+3C');
    await expect(display(page)).toHaveText('0');
    await expect(expression(page)).toHaveText('');
    await clickKeys(page, '4=');
    await expect(display(page)).toHaveText('4');
  });
});

test.describe('accessibility basics', () => {
  test('the display announces changes and buttons have names', async ({ page }) => {
    await expect(display(page)).toHaveAttribute('aria-live', 'polite');
    for (const name of ['Add', 'Subtract', 'Multiply', 'Divide', 'Equals', 'Clear', 'Backspace']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('button')).toHaveCount(18);
  });

  test('buttons show a focus ring when reached with Tab', async ({ page }) => {
    await page.keyboard.press('Tab');
    const outline = await page.evaluate(
      () => getComputedStyle(document.activeElement).outlineStyle,
    );
    expect(outline).toBe('solid');
  });
});
