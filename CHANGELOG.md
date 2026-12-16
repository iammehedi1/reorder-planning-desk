# Changelog

## 1.1.1 - 2026-12-17

- Trigger and days of cover use decimal-safe rounding without shifting large exact integers; 2.2/day over 25 days gives 55 (not 56), 33 units at 1.1/day gives 30 days of cover (not 29), and stock-out risk uses the same corrected lead-time demand.
- The generated view escapes every interpolated SKU and order value; saved browser state is validated before use, including integer packs, bounded SKU factors and non-colliding PO numbers, so malformed or tampered values fall back to the seed data instead of crashing, injecting markup or breaking later reloads.
- "Reset demo data" still resets when storage removal fails, overwriting saved state with the seed data or announcing when storage cannot be cleared.
- `whole` rejects exponent, hex, boolean and other non-decimal inputs. Remaining one-unit, one-day and lead-time day messages use the singular.
- Tests: 18 to 29, with regression tests for each fix above.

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
