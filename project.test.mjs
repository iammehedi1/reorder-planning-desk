import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, plan, seed } from './project.mjs';

test('lead-time demand, zero demand, inbound coverage and case rounding', () => {
  const state = seed();
  assert.deepEqual(plan(state, state.skus[0]), { inbound: 0, trigger: 23, available: 8, purchase: 18 });
  assert.equal(plan(state, state.skus[3]).purchase, 0);
  assert.equal(plan(state, state.skus[2]).purchase, 0);
});
test('partial receipt conserves coverage and rejects over-receipt', () => {
  const state = seed();
  apply(state, 'order', { id: 'HW-10' });
  assert.throws(() => apply(state, 'order', { id: 'HW-10' }), /already cover/);
  apply(state, 'receive', { id: 'PO-002', qty: 6 });
  assert.deepEqual(plan(state, state.skus[0]), { inbound: 12, trigger: 23, available: 26, purchase: 0 });
  assert.throws(() => apply(state, 'receive', { id: 'PO-002', qty: 13 }), /only 12/);
  apply(state, 'receive', { id: 'PO-002', qty: 12 });
  assert.deepEqual(plan(state, state.skus[0]), { inbound: 0, trigger: 23, available: 26, purchase: 0 });
});
