import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, exportRows, pending, plan, seed, validate, view } from './project.mjs';
import { prng } from './prng.mjs';

const sku = (overrides = {}) => ({ id: 'T-1', name: 'Test', onHand: 0, demand: 0, lead: 1, safety: 0, pack: 1, ...overrides });
const solo = s => ({ skus: [s], orders: [], next: 1 });

test('lead-time demand, zero demand, inbound coverage and case rounding', () => {
  const state = seed();
  assert.deepEqual(plan(state, state.skus[0]), { inbound: 0, trigger: 23, available: 8, purchase: 18, cover: 2, atRisk: true });
  assert.equal(plan(state, state.skus[3]).purchase, 0);
  assert.equal(plan(state, state.skus[3]).cover, null);
  assert.equal(plan(state, state.skus[2]).purchase, 0);
});

test('fractional demand rounds the trigger up, never down', () => {
  // 2.5/day x 7 days + 4 = 21.5 -> 22
  assert.equal(plan(seed(), seed().skus[2]).trigger, 22);
  assert.equal(plan(solo(sku({ demand: 0.1, lead: 1 })), sku({ demand: 0.1, lead: 1 })).trigger, 1);
});

test('decimal demand arithmetic is not shifted by floating-point drift', () => {
  const highTrigger = sku({ demand: 2.2, lead: 25, safety: 0 });
  assert.equal(plan(solo(highTrigger), highTrigger).trigger, 55);
  const lowTrigger = sku({ demand: 0.07, lead: 100, safety: 0 });
  assert.equal(plan(solo(lowTrigger), lowTrigger).trigger, 7);
  const covered = sku({ demand: 1.1, lead: 30, safety: 0, onHand: 33 });
  assert.equal(plan(solo(covered), covered).cover, 30);
  const exactLead = sku({ demand: 0.28, lead: 25, safety: 0, onHand: 7 });
  const exactRow = plan(solo(exactLead), exactLead);
  assert.equal(exactRow.trigger, 7);
  assert.equal(exactRow.cover, 25);
  assert.equal(exactRow.atRisk, false);
  const largeTrigger = sku({ demand: 1_000_000, lead: 1_000_000, safety: 0 });
  assert.equal(plan(solo(largeTrigger), largeTrigger).trigger, 1e12);
  const largeCover = sku({ demand: 1, lead: 1, onHand: 1e12 });
  assert.equal(plan(solo(largeCover), largeCover).cover, 1e12);
  const overflowing = sku({ demand: 1e308, lead: 1e308 });
  assert.equal(plan(solo(overflowing), overflowing).trigger, Infinity);
  const tiny = sku({ demand: 1e-16, lead: 1 });
  assert.equal(plan(solo(tiny), tiny).trigger, 1);
});

test('one-unit and one-day messages use the singular', () => {
  const day = sku({ onHand: 1, demand: 1, lead: 1 });
  const dayView = view(solo(day));
  assert.ok(dayView.includes('1 day of cover'));
  assert.ok(dayView.includes('(1 × 1 day + 0)'));
  assert.ok(!dayView.includes('1 days'));
  const state = seed();
  apply(state, 'receive', { id: 'PO-001', qty: 15 });
  assert.deepEqual(validate(state, 'receive', { id: 'PO-001', qty: '2' }), [
    { field: 'qty', message: 'This order has only 1 unit outstanding.' },
  ]);
  assert.match(apply(state, 'close', { id: 'PO-001' }), /1 unit will not arrive/);
});

test('the order is the smallest pack multiple that lifts availability above the trigger', () => {
  for (const [onHand, pack, expected] of [[8, 6, 18], [17, 6, 12], [22, 6, 6], [23, 6, 0], [0, 1, 24], [0, 25, 25]]) {
    const s = sku({ onHand, demand: 3, lead: 6, safety: 5, pack });
    const row = plan(solo(s), s);
    assert.equal(row.purchase, expected, `onHand ${onHand} pack ${pack}`);
    if (row.purchase) {
      assert.equal(row.purchase % pack, 0);
      assert.ok(onHand + row.purchase > row.trigger);
      assert.ok(onHand + row.purchase - pack <= row.trigger, 'one pack fewer would not clear the trigger');
    }
  }
});

test('partial receipt conserves coverage and rejects over-receipt', () => {
  const state = seed();
  apply(state, 'order', { id: 'HW-10' });
  assert.throws(() => apply(state, 'order', { id: 'HW-10' }), /already cover/);
  apply(state, 'receive', { id: 'PO-002', qty: 6 });
  assert.equal(plan(state, state.skus[0]).available, 26);
  assert.throws(() => apply(state, 'receive', { id: 'PO-002', qty: 13 }), /only 12/);
  apply(state, 'receive', { id: 'PO-002', qty: 12 });
  assert.deepEqual(plan(state, state.skus[0]), { inbound: 0, trigger: 23, available: 26, purchase: 0, cover: 8, atRisk: false });
  assert.throws(() => apply(state, 'receive', { id: 'PO-002', qty: 1 }), /only 0/);
});

test('short-closing a PO drops its remainder from inbound and can re-trigger a reorder', () => {
  const state = seed();
  apply(state, 'receive', { id: 'PO-001', qty: 4 }); // carafe: 16 ordered, 4 arrive
  assert.equal(plan(state, state.skus[2]).purchase, 0);
  assert.match(apply(state, 'close', { id: 'PO-001' }), /12 units will not arrive/);
  assert.equal(pending(state.orders[0]), 0);
  const row = plan(state, state.skus[2]);
  assert.deepEqual([row.inbound, row.available, row.purchase], [0, 10, 16]);
  assert.throws(() => apply(state, 'close', { id: 'PO-001' }), /nothing outstanding/);
  assert.throws(() => apply(state, 'receive', { id: 'PO-001', qty: 1 }), /only 0/);
  assert.ok(view(state).includes('Short-closed'));
});

test('stock-out risk flags SKUs whose stock and inbound cannot last the lead time', () => {
  const state = seed();
  assert.equal(plan(state, state.skus[0]).atRisk, true); // 8 units, 18 needed over 6 days
  assert.equal(plan(state, state.skus[2]).atRisk, false); // inbound PO covers the gap
  assert.ok(view(state).includes('Stock-out expected before a 6-day order can arrive'));
});

test('invalid receipts and unknown ids leave state unchanged', () => {
  const state = seed();
  for (const qty of [0, -1, 2.5, '', 'x']) assert.throws(() => apply(state, 'receive', { id: 'PO-001', qty }), /whole number/);
  assert.throws(() => apply(state, 'receive', { id: 'PO-999', qty: 1 }), /purchase order/);
  assert.throws(() => apply(state, 'order', { id: 'NOPE' }), /SKU/);
  assert.throws(() => apply(state, 'cancel', { id: 'PO-001' }), /available action/);
  assert.deepEqual(state, seed());
});

test('open-order export lists only orders with units still inbound', () => {
  const state = seed();
  apply(state, 'order', { id: 'HW-10' });
  apply(state, 'receive', { id: 'PO-001', qty: 16 });
  assert.deepEqual(exportRows(state).rows, [
    ['Purchase order', 'SKU', 'Ordered units', 'Received units', 'Inbound units'],
    ['PO-002', 'HW-10', 18, 0, 18],
  ]);
});

test('property: random orders, receipts and closes conserve units and never leave a reorder unmet', () => {
  for (let run = 1; run <= 300; run++) {
    const random = prng(run);
    const state = seed();
    const start = Object.fromEntries(state.skus.map(s => [s.id, s.onHand]));
    for (let step = 0; step < 30; step++) {
      const before = structuredClone(state);
      const roll = random();
      try {
        if (roll < 0.35) apply(state, 'order', { id: state.skus[Math.floor(random() * 4)].id });
        else if (roll < 0.85) apply(state, 'receive', { id: state.orders[Math.floor(random() * state.orders.length)].id, qty: 1 + Math.floor(random() * 10) });
        else apply(state, 'close', { id: state.orders[Math.floor(random() * state.orders.length)].id });
      } catch {
        assert.deepEqual(state, before, `run ${run} step ${step}`);
      }
    }
    for (const s of state.skus) {
      const orders = state.orders.filter(o => o.sku === s.id);
      const receivedUnits = orders.flatMap(o => o.receipts).reduce((a, b) => a + b, 0);
      assert.equal(s.onHand, start[s.id] + receivedUnits, `run ${run}: ${s.id} on-hand drift`);
      for (const o of orders) assert.ok(pending(o) >= 0 && pending(o) <= o.qty);
      const row = plan(state, s);
      if (row.purchase) assert.ok(row.available + row.purchase > row.trigger && row.purchase % s.pack === 0, `run ${run}: ${s.id} reorder too small`);
      else assert.ok(row.available >= row.trigger, `run ${run}: ${s.id} uncovered but no reorder`);
    }
  }
});

test('validation reports the receipt field and form-level errors', () => {
  const state = seed();
  assert.deepEqual(validate(state, 'receive', { id: 'PO-001', qty: '17' }), [{ field: 'qty', message: 'This order has only 16 units outstanding.' }]);
  assert.deepEqual(validate(state, 'receive', { id: 'PO-001', qty: '4' }), []);
  assert.deepEqual(validate(state, 'order', { id: 'HW-14' }), [{ message: 'Current stock and inbound units already cover this SKU.' }]);
});

test('view escapes stored SKU and order fields before interpolating them', () => {
  const nameAttack = '"><img src=name onerror=alert(1)>';
  const idAttack = 'id"><svg onload=alert(2)>';
  const orderIdAttack = 'order"><img src=id onerror=alert(3)>';
  const numberAttack = '"><img src=num onerror=alert(4)>';
  const state = {
    skus: [sku({ id: idAttack, name: nameAttack, onHand: numberAttack, demand: 1, lead: 1, safety: 0, pack: numberAttack })],
    orders: [{ id: orderIdAttack, sku: idAttack, qty: numberAttack, receipts: [] }],
    next: 2,
  };
  const html = view(state);
  assert.ok(!html.includes('<img'));
  assert.ok(!html.includes('<svg'));
  assert.ok(html.includes('&lt;img src=name'));
  assert.ok(html.includes('&lt;svg onload=alert(2)'));
  assert.ok(html.includes('&lt;img src=id'));
});
