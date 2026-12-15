# MyBasicCalculator

[![Calculator CI](https://github.com/EyalSilner/my-projects/actions/workflows/calculator-ci.yml/badge.svg)](https://github.com/EyalSilner/my-projects/actions/workflows/calculator-ci.yml)

A basic calculator website built with plain HTML, CSS and JavaScript: no framework and no build step.

**Live:** https://eyalsilner.github.io/my-projects/MyBasicCalculator/

<img src="docs/screenshot.png" alt="The calculator showing 0.1 + 0.2 = 0.3" width="320">

## Features

- Addition, subtraction, multiplication and division, with buttons for 0–9, `.`, `=`, `C` (clear) and `⌫` (backspace).
- A two-line display: the calculation so far above, the current number or result below.
- Keyboard support:

  | Key             | Action                          |
  | --------------- | ------------------------------- |
  | `0`–`9`, `.`    | type a number                   |
  | `+` `-` `*` `/` | add, subtract, multiply, divide |
  | `Enter` or `=`  | equals                          |
  | `Backspace`     | delete the last digit           |
  | `Escape`        | clear                           |

- Edge cases handled:
  - Division by zero shows **Error**; the next digit starts a new calculation.
  - Results are rounded to 10 significant digits, so `0.1 + 0.2` shows `0.3`.
  - Very large or very small results switch to exponential notation, e.g. `9.9999998e+15`.
  - Only one decimal point per number; numbers are capped at 12 digits.
  - Pressing an operator twice replaces the first one.
  - A `−` before any digit starts a negative number.
- **Chained operations run immediately**, like a basic pocket calculator: each operator is
  applied when the next one is pressed, so `2 + 3 × 4 =` gives **20** (not 14).
- Works on phones and desktops, and is accessible: real buttons with labels, a display that
  screen readers announce, visible focus rings and WCAG AA color contrast.

## Project layout

```
index.html            page markup
src/calculator.js     pure calculation logic and state machine (no DOM)
src/ui.js             DOM and keyboard wiring
src/styles.css        styles
tests/unit/           Vitest unit tests for calculator.js
tests/e2e/            Playwright end-to-end tests
docs/screenshot.png   screenshot used in this README
```

## Run it locally

Requires Node.js 20 or newer (LTS recommended). From this folder:

```bash
npm install
```

```bash
npm run serve
```

Then open http://localhost:8080. Because it's a static site, any static file server works.

## Tests and checks

| Command                 | What it does                                                     |
| ----------------------- | ---------------------------------------------------------------- |
| `npm test`              | unit tests                                                       |
| `npm run test:coverage` | unit tests with coverage; fails below 90% on `src/calculator.js` |
| `npm run test:e2e`      | Playwright end-to-end tests (desktop and mobile Chromium)        |
| `npm run lint`          | ESLint plus a Prettier formatting check                          |
| `npm run format`        | format all files with Prettier                                   |

Before the first E2E run, install the browser:

```bash
npx playwright install --with-deps chromium
```

## CI and deployment

- `.github/workflows/calculator-ci.yml` runs lint, unit tests with coverage and the E2E tests on
  every pull request and every push to `main` that touches this folder. When a test fails, the
  Playwright report is uploaded as an artifact.
- `.github/workflows/calculator-deploy.yml` publishes `index.html` and `src/` to GitHub Pages on
  every push to `main` that changes them, and can also be run by hand.

One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.
