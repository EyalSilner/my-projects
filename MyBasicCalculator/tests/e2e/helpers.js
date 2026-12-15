/** Shared helpers for the end-to-end tests. */

/** Button labels as shown on screen, mapped to their accessible names. */
const NAMES = {
  '+': 'Add',
  '-': 'Subtract',
  '*': 'Multiply',
  '/': 'Divide',
  '=': 'Equals',
  '.': 'Decimal point',
  C: 'Clear',
  '<': 'Backspace',
};

/** Clicks the button for each character, e.g. clickKeys(page, '12+7='). "<" is backspace. */
export async function clickKeys(page, keys) {
  for (const key of keys) {
    const name = NAMES[key] ?? key;
    await page.getByRole('button', { name, exact: true }).click();
  }
}

export const display = (page) => page.getByTestId('display');
export const expression = (page) => page.getByTestId('expression');
