import { describe, it, expect } from 'vitest';
import {
  add,
  subtract,
  multiply,
  divide,
  compute,
  roundResult,
  formatNumber,
  initialState,
  inputDigit,
  inputDecimal,
  chooseOperator,
  equals,
  clear,
  backspace,
  mapKey,
  press,
  MAX_INPUT_DIGITS,
} from '../../src/calculator.js';

/**
 * Feeds a sequence of keys (as typed on a keyboard) through the state machine
 * and returns the final state. "2+3*4=" etc.
 */
// Shorthand used in test strings: \b is Backspace and \u001b is Escape.
const SHORTHAND = { '\b': 'Backspace', '\u001b': 'Escape' };

function run(keys, state = initialState()) {
  for (const char of keys) {
    const key = SHORTHAND[char] ?? char;
    const action = mapKey(key);
    if (!action) throw new Error(`unmapped key in test: ${key}`);
    state = press(state, action);
  }
  return state;
}

/** Convenience: run the keys and return what the display shows. */
const display = (keys) => run(keys).display;

describe('basic operations (pure functions)', () => {
  it('adds', () => {
    expect(add(2, 3)).toBe(5);
    expect(add(-2, 3)).toBe(1);
  });

  it('subtracts', () => {
    expect(subtract(10, 4)).toBe(6);
    expect(subtract(4, 10)).toBe(-6);
  });

  it('multiplies', () => {
    expect(multiply(6, 7)).toBe(42);
    expect(multiply(-3, 4)).toBe(-12);
  });

  it('divides', () => {
    expect(divide(10, 4)).toBe(2.5);
    expect(divide(-9, 3)).toBe(-3);
  });

  it('compute dispatches on the operator symbol', () => {
    expect(compute(2, '+', 3)).toBe(5);
    expect(compute(2, '-', 3)).toBe(-1);
    expect(compute(2, '*', 3)).toBe(6);
    expect(compute(3, '/', 2)).toBe(1.5);
  });

  it('compute rejects unknown operators', () => {
    expect(() => compute(1, '%', 2)).toThrow(/Unknown operator/);
  });
});

describe('basic operations (through the state machine)', () => {
  it.each([
    ['12+7=', '19'],
    ['9-4=', '5'],
    ['6*7=', '42'],
    ['8/2=', '4'],
    ['7/2=', '3.5'],
  ])('%s shows %s', (keys, expected) => {
    expect(display(keys)).toBe(expected);
  });

  it('builds multi-digit numbers', () => {
    expect(display('1234')).toBe('1234');
  });

  it('starts at 0', () => {
    expect(initialState().display).toBe('0');
    expect(initialState().phase).toBe('ready');
  });
});

describe('decimals and precision', () => {
  it.each([
    ['.1+.2=', '0.3'],
    ['0.1+0.2=', '0.3'],
    ['1.1*3=', '3.3'],
    ['0.3-0.1=', '0.2'],
    ['1/3=', '0.3333333333'],
    ['2/3=', '0.6666666667'],
    ['1.5+1.5=', '3'],
  ])('%s shows %s', (keys, expected) => {
    expect(display(keys)).toBe(expected);
  });

  it('a leading decimal point becomes "0."', () => {
    expect(display('.')).toBe('0.');
    expect(display('.5')).toBe('0.5');
  });

  it('keeps trailing zeros while typing, but trims them in results', () => {
    expect(display('2.50')).toBe('2.50');
    expect(display('2.50+0=')).toBe('2.5');
  });

  it('roundResult keeps 10 significant digits', () => {
    expect(roundResult(0.1 + 0.2)).toBe(0.3);
    expect(roundResult(1 / 3)).toBe(0.3333333333);
  });
});

describe('division by zero', () => {
  it('shows Error instead of Infinity', () => {
    const state = run('5/0=');
    expect(state.display).toBe('Error');
    expect(state.phase).toBe('error');
  });

  it('0 / 0 shows Error instead of NaN', () => {
    expect(display('0/0=')).toBe('Error');
  });

  it('dividing by zero mid-chain shows Error', () => {
    expect(display('5/0+')).toBe('Error');
  });

  it('divide() throws a RangeError on zero', () => {
    expect(() => divide(1, 0)).toThrow(RangeError);
  });

  it('the next digit starts a fresh calculation', () => {
    const state = run('5/0=3');
    expect(state.display).toBe('3');
    expect(state.phase).toBe('entering');
    expect(run('+2=', state).display).toBe('5');
  });

  it('the next decimal point starts a fresh number', () => {
    expect(display('5/0=.')).toBe('0.');
  });

  it('ignores operators, equals and backspace while showing Error', () => {
    const error = run('5/0=');
    expect(run('+', error).display).toBe('Error');
    expect(run('=', error).display).toBe('Error');
    expect(press(error, { type: 'backspace' }).display).toBe('Error');
  });

  it('a result that overflows to Infinity shows Error', () => {
    // 1e308 × 10 is beyond the largest double. The keypad can't type 1e308,
    // so start from a state with that running total.
    const huge = {
      ...initialState(),
      phase: 'entering',
      display: '10',
      accumulator: 1e308,
      operator: '*',
    };
    expect(equals(huge).display).toBe('Error');
    expect(() => compute(1e308, '*', 10)).toThrow(RangeError);
  });
});

describe('negative numbers', () => {
  it('shows negative results', () => {
    expect(display('3-5=')).toBe('-2');
  });

  it('a minus at the start begins a negative number', () => {
    expect(display('-')).toBe('-');
    expect(display('-5')).toBe('-5');
    expect(display('-5+2=')).toBe('-3');
  });

  it('a negative decimal can be typed', () => {
    expect(display('-.5')).toBe('-0.5');
    expect(display('-.5*2=')).toBe('-1');
  });

  it('multiplies and divides with negatives', () => {
    expect(display('-2*3=')).toBe('-6');
    expect(display('-8/2=')).toBe('-4');
    expect(compute(-2, '*', -2)).toBe(4);
  });

  it('a negative result can be used in a chain', () => {
    expect(display('3-5=*4=')).toBe('-8');
  });

  it('never shows -0', () => {
    expect(display('-0')).toBe('-0'); // what the user typed
    expect(display('-0+0=')).toBe('0'); // the result
    expect(formatNumber(-0)).toBe('0');
  });

  it('a lone minus ignores other operators and equals', () => {
    expect(display('-+')).toBe('-');
    expect(display('--')).toBe('-');
    expect(display('-=')).toBe('-');
  });
});

describe('input validation', () => {
  it('blocks a second decimal point in the same number', () => {
    expect(display('1.2.3')).toBe('1.23');
    expect(display('..')).toBe('0.');
  });

  it('allows a decimal point in the second operand', () => {
    expect(display('1.5+2.5=')).toBe('4');
  });

  it('collapses leading zeros', () => {
    expect(display('007')).toBe('7');
    expect(display('000')).toBe('0');
    expect(display('-07')).toBe('-7');
  });

  it(`caps input at ${MAX_INPUT_DIGITS} digits`, () => {
    expect(display('1'.repeat(MAX_INPUT_DIGITS + 3))).toBe('1'.repeat(MAX_INPUT_DIGITS));
    expect(display('-' + '2'.repeat(MAX_INPUT_DIGITS + 1))).toBe(
      '-' + '2'.repeat(MAX_INPUT_DIGITS),
    );
    expect(display('1.' + '5'.repeat(MAX_INPUT_DIGITS))).toHaveLength(MAX_INPUT_DIGITS + 1);
  });

  it('a decimal point after the digit cap is still allowed', () => {
    expect(display('1'.repeat(MAX_INPUT_DIGITS) + '.')).toBe('1'.repeat(MAX_INPUT_DIGITS) + '.');
  });

  it('ignores unknown action types', () => {
    const state = run('12');
    expect(press(state, { type: 'nope' })).toBe(state);
  });

  it('state functions do not mutate their input', () => {
    const state = Object.freeze(run('12+3'));
    expect(() => equals(state)).not.toThrow();
    expect(state.display).toBe('3');
  });
});

describe('clear and backspace', () => {
  it('clear resets everything', () => {
    expect(clear()).toEqual(initialState());
    expect(run('12+3\u001b')).toEqual(initialState()); // \u001b = Escape
  });

  it('backspace deletes the last character', () => {
    expect(display('123\b')).toBe('12');
    expect(display('1.5\b')).toBe('1.');
  });

  it('backspace on a single digit returns to 0', () => {
    const state = run('7\b');
    expect(state.display).toBe('0');
    expect(state.phase).toBe('ready');
  });

  it('backspace on a lone minus or a single negative digit returns to 0', () => {
    expect(display('-\b')).toBe('0');
    expect(display('-5\b')).toBe('0');
  });

  it('backspace in the second operand keeps the pending operation', () => {
    const state = run('12+34\b\b');
    expect(state.display).toBe('0');
    expect(state.operator).toBe('+');
    expect(run('5=', state).display).toBe('17');
  });

  it('backspace does nothing on a result, on a pending operator, or at 0', () => {
    expect(display('2+3=\b')).toBe('5');
    expect(display('2+\b')).toBe('2');
    expect(display('\b')).toBe('0');
  });
});

describe('chaining (immediate execution, like a basic calculator)', () => {
  it('2 + 3 × 4 = 20, not 14', () => {
    expect(display('2+3*4=')).toBe('20');
  });

  it('shows the running total when the next operator is pressed', () => {
    const state = run('2+3*');
    expect(state.display).toBe('5');
    expect(state.expression).toBe('5 ×');
  });

  it('runs long chains left to right', () => {
    expect(display('10-2/4*3=')).toBe('6');
  });

  it('pressing an operator twice replaces the previous one', () => {
    expect(display('5+-3=')).toBe('2');
    expect(display('6*/+2=')).toBe('8');
    expect(run('5+*').expression).toBe('5 ×');
  });

  it('an operator right after a result continues from the result', () => {
    expect(display('2+3=*4=')).toBe('20');
  });

  it('a digit right after a result starts a new calculation', () => {
    const state = run('2+3=7');
    expect(state.display).toBe('7');
    expect(state.accumulator).toBeNull();
    expect(run('=', state).display).toBe('7');
  });

  it('equals with no operator just shows the number', () => {
    const state = run('5.=');
    expect(state.display).toBe('5');
    expect(state.expression).toBe('5 =');
  });

  it('equals right after an operator is ignored', () => {
    expect(display('5+=')).toBe('5');
  });

  it('pressing equals again does not repeat the operation', () => {
    expect(display('2+3==')).toBe('5');
  });

  it('an operator first uses 0 as the first operand', () => {
    expect(display('*5=')).toBe('0');
    expect(display('+5=')).toBe('5');
  });

  it('a decimal point after an operator starts the second operand at 0.', () => {
    expect(display('3+.5=')).toBe('3.5');
  });
});

describe('expression line', () => {
  it('shows the pending operation while typing', () => {
    expect(run('12+7').expression).toBe('12 +');
  });

  it('shows the full calculation after equals', () => {
    expect(run('0.1+0.2=').expression).toBe('0.1 + 0.2 =');
    expect(run('8/2=').expression).toBe('8 ÷ 2 =');
    expect(run('9-4=').expression).toBe('9 − 4 =');
  });

  it('keeps the failed calculation on Error', () => {
    expect(run('5/0=').expression).toBe('5 ÷ 0 =');
    expect(run('5/0+').expression).toBe('5 ÷ 0');
  });

  it('is empty at the start and after clear', () => {
    expect(initialState().expression).toBe('');
    expect(run('1+2\u001b').expression).toBe('');
  });
});

describe('formatting', () => {
  it.each([
    [0, '0'],
    [42, '42'],
    [-7.5, '-7.5'],
    [0.30000000000000004, '0.3'],
    [123456789012, '123456789000'],
    [999999999999, '1e+12'],
    [0.000001, '0.000001'],
  ])('formatNumber(%s) is %s', (value, expected) => {
    expect(formatNumber(value)).toBe(expected);
  });

  it('uses exponential notation for very large numbers', () => {
    expect(formatNumber(1e15)).toBe('1e+15');
    expect(formatNumber(1234567890123456)).toBe('1.23456789e+15');
    expect(formatNumber(-2.5e20)).toBe('-2.5e+20');
  });

  it('uses exponential notation for very small numbers', () => {
    expect(formatNumber(0.0000001)).toBe('1e-7');
    expect(formatNumber(1.23456789e-9)).toBe('1.23456789e-9');
    expect(formatNumber(-3e-8)).toBe('-3e-8');
  });

  it('large results from the keypad switch to exponential', () => {
    expect(display('99999999*99999999=')).toBe('9.9999998e+15');
  });

  it('small results from the keypad switch to exponential', () => {
    expect(display('1/3000000000=')).toBe('3.333333333e-10');
  });

  it('keeps 10 significant digits', () => {
    expect(formatNumber(Math.PI)).toBe('3.141592654');
    expect(formatNumber(2 / 3)).toBe('0.6666666667');
  });
});

describe('keyboard mapping', () => {
  it.each([
    ['0', { type: 'digit', value: '0' }],
    ['9', { type: 'digit', value: '9' }],
    ['.', { type: 'decimal' }],
    [',', { type: 'decimal' }],
    ['+', { type: 'operator', value: '+' }],
    ['-', { type: 'operator', value: '-' }],
    ['*', { type: 'operator', value: '*' }],
    ['/', { type: 'operator', value: '/' }],
    ['=', { type: 'equals' }],
    ['Enter', { type: 'equals' }],
    ['Backspace', { type: 'backspace' }],
    ['Escape', { type: 'clear' }],
    ['Delete', { type: 'clear' }],
    ['c', { type: 'clear' }],
    ['C', { type: 'clear' }],
  ])('maps %j', (key, action) => {
    expect(mapKey(key)).toEqual(action);
  });

  it.each(['a', 'Tab', ' ', 'F5', 'ArrowLeft', '%', 'toString', 'constructor'])(
    'ignores %j',
    (key) => {
      expect(mapKey(key)).toBeNull();
    },
  );
});

describe('direct state functions', () => {
  it('inputDigit, inputDecimal, chooseOperator, equals and backspace compose', () => {
    let s = initialState();
    s = inputDigit(s, '4');
    s = inputDecimal(s);
    s = inputDigit(s, '5');
    s = chooseOperator(s, '*');
    s = inputDigit(s, '2');
    s = backspace(s);
    s = inputDigit(s, '3');
    s = equals(s);
    expect(s.display).toBe('13.5');
    expect(s.phase).toBe('result');
  });
});
