# Release notes

## v1.1.1 - 2026-12-17

Audit hardening, uncommitted pending review; not yet run in CI or against the published Pages URL.

### Checks run locally (macOS, Node 24.24.0)

- `npm test`: 29 tests pass.
- `npm run coverage`: 29 tests pass; line coverage project.mjs 100.00%, ui.mjs 95.06%.
- `npm run sample && git diff --exit-code docs/`: regenerated samples match the files in the repo.

### Not reverified in this pass

- Browser checks (Playwright Chromium, focus, touch targets, contrast) and `impeccable detect` were not rerun; no browser or design-lint tool is configured in this repo.
- Saved-state tests use a fake DOM in Node, not a real browser.

## v1.1.0 - 2026-12-16

- Tested commit: `94ff9d8`. The commit that adds this file only changes docs and the Pages artifact name; CI runs on it as well.
- CI run: https://github.com/iammehedi1/reorder-planning-desk/actions/runs/49786229881 (test: success, pages: success)
- Pages: https://iammehedi1.github.io/reorder-planning-desk/ (deployed from GitHub Actions; previously the legacy branch build)

### Checks run locally (macOS, Node 23)

- `npm run coverage`: 16 tests pass; line coverage project.mjs 100.00%, ui.mjs 95.00%.
- `npm run sample`: regenerates the files under `docs/sample-*`.
- Playwright Chromium against `npm start` (127.0.0.1:11703) at 1440x900 and 390x844: no console errors, no horizontal scroll, no interactive target under 44px, no text under WCAG AA contrast (computed per element), visible focus on every tab stop, and a scripted flow: stock-out risk flag shown, create PO for Oak tray, over-receipt blocked inline, partial receipt, short-close of PO-001 re-triggers a carafe reorder, reload persists, CSV download named open-purchase-orders.csv, reset.
- `impeccable detect` on the local page: clean.

### Checks run in CI (ubuntu-latest, Node 22)

- `npm run coverage`
- `npm run sample && git diff --exit-code docs/`
- Pages artifact contains only the app files (tests, scripts and docs are not published; `project.test.mjs` returns 404).

### Published URL verification

- `curl` 200 for the page, CSS, modules and fonts.
- The same Playwright checks and scripted flow against the published URL: all passed.
- `impeccable detect https://iammehedi1.github.io/reorder-planning-desk/`: clean.

### Not covered

- Browsers other than Chromium; no screen reader run (names and roles checked through the DOM only).
