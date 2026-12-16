# reorder-planning-desk

Harbor Stock: a browser-only replenishment desk that compares on-hand and inbound stock with lead-time demand, recommends a purchase order in whole supplier packs, and tracks partial receipts and short-closed orders. All data is synthetic.

[![CI](https://github.com/iammehedi1/reorder-planning-desk/actions/workflows/ci.yml/badge.svg)](https://github.com/iammehedi1/reorder-planning-desk/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/release/iammehedi1/reorder-planning-desk)](https://github.com/iammehedi1/reorder-planning-desk/releases) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Live demo:** https://iammehedi1.github.io/reorder-planning-desk/

![Coverage plot for four SKUs with on-hand, inbound and reorder-trigger marks, above a receiving register with two partly received purchase orders](docs/screenshot.webp)

## Why it exists

Reordering fails quietly: the trigger ignores stock already on order and the buyer double-orders, the quantity is not a whole supplier pack, a supplier ships short and the missing units stay "inbound" forever, or a SKU will run out before any new order can arrive and nobody notices. This demo puts the reorder-point rule, pack rounding, receiving and short-close in one tested module the page runs unchanged.

## Quick start

```sh
git clone https://github.com/iammehedi1/reorder-planning-desk.git
cd reorder-planning-desk
npm test          # 18 tests, no dependencies to install
npm start         # serves on http://127.0.0.1:11703
```

Node 22+ for the tests, Python 3 for the static server.

## Example output

`npm run sample` replays a fixed session through `project.mjs` and writes [`docs/sample-session.txt`](docs/sample-session.txt) and [`docs/sample-open-orders.csv`](docs/sample-open-orders.csv). CI regenerates both and fails on any difference.

```text
Plan at start
SKU    Name            OnHand Inbound Trigger Order  Cover  Risk
HW-10  Oak tray             8       0      23    18      2  stock-out before lead time
HW-18  Ceramic carafe       6      16      22     0      2

ok    order   {"id":"HW-10"}               PO-002 created for 18 units of Oak tray.
error order   {"id":"HW-10"}               Current stock and inbound units already cover this SKU.
error receive {"id":"PO-002","qty":13}     This order has only 12 units outstanding.
ok    receive {"id":"PO-001","qty":4}      4 units received. 12 still inbound.
ok    close   {"id":"PO-001"}              PO-001 short-closed. 12 units will not arrive and are no longer counted as inbound.
ok    order   {"id":"HW-18"}               PO-003 created for 16 units of Ceramic carafe.
```

## How it works

```mermaid
flowchart LR
  SKU[SKU: on hand, demand/day, lead days, safety, pack] --> T[trigger = ceil demand x lead + safety]
  PO[Open POs: ordered - received, unless short-closed] --> A[available = on hand + inbound]
  T --> D{available < trigger?}
  A --> D
  D -- yes --> Q[order = smallest pack multiple with available + order > trigger]
  D -- no --> C[Covered]
  Q --> R[Receive partial or full / short-close remainder] --> PO
```

- `project.mjs` holds the rules; the page (`app.mjs`), the tests and `scripts/sample.mjs` import it.
- **Inbound counts.** Open purchase orders are added to on-hand stock before comparing with the trigger, so a second click on "Create PO" is refused instead of doubling the order.
- **Round up, then to packs.** Fractional demand rounds the trigger up, and the order is the smallest whole-pack quantity that clears it.
- **Short-close.** When a supplier will not ship the rest, closing the PO removes the remainder from inbound, which can immediately re-trigger a reorder.
- **Stock-out risk.** Days of cover is `floor(on hand / demand)`. A SKU is flagged when on-hand plus inbound is below lead-time demand: a new order cannot arrive in time.

## Business rules

| Rule | Behaviour | Test |
|---|---|---|
| Trigger | `ceil(demand x lead days + safety stock)` | `lead-time demand...`, `fractional demand rounds the trigger up...` |
| Order size | Smallest supplier-pack multiple that lifts availability above the trigger; one pack fewer would not | `the order is the smallest pack multiple...` |
| Duplicate orders | Refused while stock plus inbound covers the trigger | `partial receipt conserves coverage...` |
| Receiving | Partial receipts allowed; never more than outstanding | same |
| Short-close | Remainder leaves inbound; closed POs cannot be received or closed again | `short-closing a PO...` |
| Risk flag | On hand + inbound below lead-time demand | `stock-out risk flags...` |
| Property | 300 seeded random sessions: on hand = start + receipts, outstanding within 0..ordered, every recommendation is a whole pack that clears the trigger, failed actions change nothing | `property: random orders, receipts and closes...` |

## Tests and compatibility

| Check | Where | Version |
|---|---|---|
| `npm run coverage` (node:test, 18 tests incl. shared `ui.mjs` parser/CSV tests and error-display tests) | local and CI | Node 22 (CI), Node 24 (local) |
| `npm run sample` + `git diff --exit-code docs/` | CI | Node 22 |
| Browser: 1440x900 and 390x844, tab order, focus ring, 44px targets, contrast, order and receiving flow | local and published Pages URL | Playwright Chromium |
| `impeccable detect` design lint | local and published Pages URL | |

## Compared with real tools

Inventory planners in ERPs (NetSuite, Odoo, Cin7, inFlow) forecast demand from sales history, handle multiple warehouses and suppliers, minimum order values and seasonality. This demo uses a fixed demand rate and one supplier per SKU. It shows the reorder-point arithmetic and receiving rules in one file you can read and test.

## Limits

- Demand is a fixed daily rate, not a forecast; there is no review period or economic order quantity.
- One location, one supplier per SKU, one browser (`localStorage`). No PO is sent anywhere.
- Inbound stock is assumed to arrive within the lead time when judging stock-out risk.

## Related demos

- [wholesale-order-desk](https://github.com/iammehedi1/wholesale-order-desk): the selling side, with case packs and stock reservation.
- [vendor-bid-comparison](https://github.com/iammehedi1/vendor-bid-comparison): comparing supplier bids before raising a purchase order.
- [batch-lot-traceability](https://github.com/iammehedi1/batch-lot-traceability): tracing received lots into finished goods.

## License

MIT. Fonts are under the SIL Open Font License; see `fonts/`.
