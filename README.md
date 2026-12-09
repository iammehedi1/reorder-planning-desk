# Harbor Stock

A replenishment worksheet and purchase-order receipt desk. The demand figures are synthetic and editable operations persist in this browser.

[Open the demo](https://iammehedi1.github.io/reorder-planning-desk/) · [CI runs](https://github.com/iammehedi1/reorder-planning-desk/actions)

Oak trays have 8 units on hand and a trigger of 23 units (3 per day across 6 lead-time days, plus 5 safety units). Create the recommended 18-unit order, then receive 6 and 12. Stock plus inbound stays at 26 as receipts arrive. Export open orders from the worksheet.

Run `npm test` and use `npm start` with Python 3 at `http://localhost:8000`. The planning rule rounds the trigger up and orders the smallest whole supplier pack multiple that clears it. Receipts are bounded by the order's outstanding quantity.
