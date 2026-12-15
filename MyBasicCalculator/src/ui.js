/**
 * DOM wiring only: turns clicks and key presses into calculator actions and
 * renders the resulting state. All calculation logic lives in calculator.js.
 */
import { initialState, mapKey, press } from './calculator.js';

const displayEl = document.querySelector('[data-testid="display"]');
const expressionEl = document.querySelector('[data-testid="expression"]');
const keysEl = document.querySelector('.keys');
const operatorButtons = keysEl.querySelectorAll('.op');

let state = initialState();

function render() {
  const text = state.display;
  displayEl.textContent = text;
  displayEl.classList.toggle('error', state.phase === 'error');
  // Shrink the font for long values so they never overflow the display.
  displayEl.classList.toggle('long', text.length > 10 && text.length <= 13);
  displayEl.classList.toggle('very-long', text.length > 13);
  expressionEl.textContent = state.expression;

  // Mark the operator that is waiting for the next number.
  for (const button of operatorButtons) {
    const pending = state.phase === 'operator' && button.dataset.key === state.operator;
    button.setAttribute('aria-pressed', String(pending));
  }
}

function handleKey(key) {
  const action = mapKey(key);
  if (!action) return false;
  state = press(state, action);
  render();
  return true;
}

keysEl.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-key]');
  if (button) handleKey(button.dataset.key);
});

document.addEventListener('keydown', (event) => {
  // Leave browser shortcuts (Ctrl+C, Cmd+R, ...) alone.
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  // Enter on a focused button should press that button, not "=".
  if (event.key === 'Enter' && event.target.closest?.('button')) return;
  // preventDefault stops "/" opening quick find in Firefox and Backspace navigating back.
  if (handleKey(event.key)) event.preventDefault();
});

render();
