# Changelog

## 1.1.0 - 2026-12-16

- Short-close a purchase order: the remainder stops counting as inbound and the SKU can re-trigger a reorder.
- Days of cover per SKU and a stock-out risk flag when on-hand plus inbound cannot last the lead time.
- Axis ticks land on whole units; numeric register columns right-aligned; receive and short-close side by side.
- Errors appear next to the form that caused them with `aria-invalid`; "1 unit" grammar fixed.
- 44px touch targets, synthetic-data note, "Reset demo data" in the footer.
- Tests: 2 to 16, including pack-rounding tables, a seeded 300-session property test and shared `ui.mjs` tests.
- `scripts/sample.mjs` writes `docs/sample-session.txt` and `docs/sample-open-orders.csv`; CI fails if they drift.
- CI: one workflow with cancel-in-progress; Pages deployed from Actions with only the app files; artifact named per run attempt. MIT LICENSE added.

## 1.0.0 - 2026-12-09

- First public version: coverage plot, reorder trigger with pack rounding, purchase orders and partial receipts, open-order CSV.
