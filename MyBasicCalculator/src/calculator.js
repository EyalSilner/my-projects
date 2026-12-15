/**
 * Calculator core: pure functions only, no DOM access.
 *
 * The calculator is a small state machine. Every action function takes a
 * state object and returns a NEW state object (inputs are never mutated),
 * so the UI just renders whatever state comes back.
 *
 * Chained operations use IMMEDIATE EXECUTION, like a basic pocket calculator:
 * each operator is applied as soon as the next operator (or "=") is pressed,
 * so 2 + 3 × 4 = 20 (not 14).
 */

/** Most digits a typed number may have (sign and decimal point not counted). */
export const MAX_INPUT_DIGITS = 12;

/** Results are rounded to this many significant digits (hides float noise). */
const SIGNIFICANT_DIGITS = 10;

/** At or above this magnitude, results switch to exponential notation. */
const LARGE_THRESHOLD = 1e12;

/** Below this magnitude (but not zero), results switch to exponential notation. */
const SMALL_THRESHOLD = 1e-6;

/** How each operator is shown on screen. */
export const OPERATOR_SYMBOLS = { '+': '+', '-': '−', '*': '×', '/': '÷' };

// ---------------------------------------------------------------------------
// Arithmetic
// ---------------------------------------------------------------------------

export const add = (a, b) => a + b;
export const subtract = (a, b) => a - b;
export const multiply = (a, b) => a * b;

/** Divides a by b. Throws a RangeError on division by zero (instead of Infinity/NaN). */
export function divide(a, b) {
  if (b === 0) throw new RangeError('Division by zero');
  return a / b;
}

const OPERATIONS = { '+': add, '-': subtract, '*': multiply, '/': divide };

/** Rounds to 10 significant digits, so 0.1 + 0.2 gives 0.3. */
export function roundResult(value) {
  return Number(value.toPrecision(SIGNIFICANT_DIGITS));
}

/**
 * Applies an operator and rounds the result.
 * Throws a RangeError for division by zero or a result too large for a number.
 */
export function compute(a, operator, b) {
  const operation = OPERATIONS[operator];
  if (!operation) throw new Error(`Unknown operator: ${operator}`);
  const result = operation(a, b);
  if (!Number.isFinite(result)) throw new RangeError('Result out of range');
  return roundResult(result);
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/** Removes trailing zeros from the mantissa of "1.2300e+15" → "1.23e+15". */
function trimExponential(text) {
  // toExponential(n) with n > 0 always gives a mantissa like "1.230000000".
  const [mantissa, exponent] = text.split('e');
  return `${mantissa.replace(/\.?0+$/, '')}e${exponent}`;
}

/**
 * Turns a number into display text: 10 significant digits, no trailing zeros,
 * never "-0", and exponential notation for very large or very small values.
 */
export function formatNumber(value) {
  const rounded = roundResult(value);
  if (rounded === 0) return '0'; // also turns -0 into "0"
  const magnitude = Math.abs(rounded);
  if (magnitude >= LARGE_THRESHOLD || magnitude < SMALL_THRESHOLD) {
    return trimExponential(rounded.toExponential(SIGNIFICANT_DIGITS - 1));
  }
  // In this range String() gives plain notation and no trailing zeros.
  return String(rounded);
}

// ---------------------------------------------------------------------------
// State machine
// ---------------------------------------------------------------------------

/**
 * phase is one of:
 *   'ready'    – showing 0, nothing typed yet
 *   'entering' – the user is typing a number (display holds the raw text)
 *   'operator' – an operator was just pressed; waiting for the next number
 *   'result'   – "=" was pressed and display shows the result
 *   'error'    – a calculation failed (e.g. division by zero); display is "Error"
 *
 * accumulator: the running total waiting for the next operand (or null)
 * operator:    the pending operator: '+', '-', '*' or '/' (or null)
 * expression:  the small line above the display, e.g. "12 +" or "0.1 + 0.2 ="
 */
export function initialState() {
  return { phase: 'ready', display: '0', accumulator: null, operator: null, expression: '' };
}

/** "C": back to the start. */
export function clear() {
  return initialState();
}

const countDigits = (text) => text.replace(/[^0-9]/g, '').length;

/** The pending part of the expression line, e.g. "12 +". */
const pendingExpression = (accumulator, operator) =>
  `${formatNumber(accumulator)} ${OPERATOR_SYMBOLS[operator]}`;

function errorState(expression) {
  return { ...initialState(), phase: 'error', display: 'Error', expression };
}

/** Starts a new number, keeping any pending operation. */
function startNumber(state, text) {
  return { ...state, phase: 'entering', display: text };
}

/** A fresh calculation that begins with the given typed text. */
function freshNumber(text) {
  return { ...initialState(), phase: 'entering', display: text };
}

export function inputDigit(state, digit) {
  switch (state.phase) {
    case 'error':
    case 'result':
      return freshNumber(digit);
    case 'ready':
    case 'operator':
      return startNumber(state, digit);
    default: {
      // 'entering'
      const { display } = state;
      if (display === '0') return { ...state, display: digit };
      if (display === '-0') return { ...state, display: `-${digit}` };
      if (countDigits(display) >= MAX_INPUT_DIGITS) return state;
      return { ...state, display: display + digit };
    }
  }
}

export function inputDecimal(state) {
  switch (state.phase) {
    case 'error':
    case 'result':
      return freshNumber('0.');
    case 'ready':
    case 'operator':
      return startNumber(state, '0.');
    default: {
      const { display } = state;
      if (display.includes('.')) return state; // one decimal point per number
      if (display === '-') return { ...state, display: '-0.' };
      return { ...state, display: `${display}.` };
    }
  }
}

/**
 * Runs the pending operation with the typed number. Returns
 * { value } on success or { error: true } on failure.
 */
function runPending(state) {
  const typed = Number(state.display);
  if (state.operator === null) return { value: typed };
  try {
    return { value: compute(state.accumulator, state.operator, typed) };
  } catch {
    return { error: true };
  }
}

export function chooseOperator(state, operator) {
  switch (state.phase) {
    case 'error':
      return state;

    case 'ready':
      // A minus before any digit starts a negative number.
      if (operator === '-') return { ...state, phase: 'entering', display: '-' };
      return {
        ...state,
        phase: 'operator',
        accumulator: 0,
        operator,
        expression: pendingExpression(0, operator),
      };

    case 'operator':
      // Pressing an operator twice replaces the previous one.
      return { ...state, operator, expression: pendingExpression(state.accumulator, operator) };

    case 'result': {
      const value = Number(state.display);
      return {
        ...state,
        phase: 'operator',
        accumulator: value,
        operator,
        expression: pendingExpression(value, operator),
      };
    }

    default: {
      // 'entering': a lone "-" is not a number yet, so ignore other operators.
      if (state.display === '-') return state;
      const outcome = runPending(state);
      if (outcome.error) {
        const typed = formatNumber(Number(state.display));
        return errorState(`${pendingExpression(state.accumulator, state.operator)} ${typed}`);
      }
      return {
        ...state,
        phase: 'operator',
        display: formatNumber(outcome.value),
        accumulator: outcome.value,
        operator,
        expression: pendingExpression(outcome.value, operator),
      };
    }
  }
}

export function equals(state) {
  // Only a number being typed can be evaluated. "=" right after an operator,
  // after a result (no repeat), at the start or on Error does nothing.
  if (state.phase !== 'entering' || state.display === '-') return state;

  const typed = formatNumber(Number(state.display));
  const expression =
    state.operator === null
      ? `${typed} =`
      : `${pendingExpression(state.accumulator, state.operator)} ${typed} =`;

  const outcome = runPending(state);
  if (outcome.error) return errorState(expression);
  return {
    ...initialState(),
    phase: 'result',
    display: formatNumber(outcome.value),
    expression,
  };
}

export function backspace(state) {
  if (state.phase !== 'entering') return state; // nothing typed to delete

  const shorter = state.display.slice(0, -1);
  if (shorter !== '' && shorter !== '-') return { ...state, display: shorter };

  // The number is now empty: show 0, keeping any pending operation.
  if (state.operator === null) return initialState();
  return { ...state, display: '0' };
}

// ---------------------------------------------------------------------------
// Input mapping
// ---------------------------------------------------------------------------

const KEY_ACTIONS = {
  '.': { type: 'decimal' },
  ',': { type: 'decimal' },
  '=': { type: 'equals' },
  Enter: { type: 'equals' },
  Backspace: { type: 'backspace' },
  Escape: { type: 'clear' },
  Delete: { type: 'clear' },
  c: { type: 'clear' },
  C: { type: 'clear' },
};

/**
 * Maps a KeyboardEvent.key value to an action, or null if the key is not used.
 * Buttons in the page use the same key names, so clicks and typing share one path.
 */
export function mapKey(key) {
  if (/^[0-9]$/.test(key)) return { type: 'digit', value: key };
  // Object.hasOwn so keys like "toString" don't match inherited properties.
  if (Object.hasOwn(OPERATIONS, key)) return { type: 'operator', value: key };
  return Object.hasOwn(KEY_ACTIONS, key) ? { ...KEY_ACTIONS[key] } : null;
}

/** Applies an action from mapKey() to a state. Unknown actions change nothing. */
export function press(state, action) {
  switch (action.type) {
    case 'digit':
      return inputDigit(state, action.value);
    case 'decimal':
      return inputDecimal(state);
    case 'operator':
      return chooseOperator(state, action.value);
    case 'equals':
      return equals(state);
    case 'backspace':
      return backspace(state);
    case 'clear':
      return clear();
    default:
      return state;
  }
}
