import { badge, button, cell, field, form, get, requireThat, serial, table, whole } from './ui.mjs';

export const slug = 'reorder-planning-desk';
export function seed() {
  return {
    skus: [
      { id: 'HW-10', name: 'Oak tray', onHand: 8, demand: 3, lead: 6, safety: 5, pack: 6 },
      { id: 'HW-14', name: 'Linen cover', onHand: 42, demand: 2, lead: 7, safety: 8, pack: 8 },
      { id: 'HW-18', name: 'Ceramic carafe', onHand: 6, demand: 2.5, lead: 7, safety: 4, pack: 4 },
      { id: 'HW-21', name: 'Display stand', onHand: 0, demand: 0, lead: 10, safety: 0, pack: 5 },
    ],
    orders: [{ id: 'PO-001', sku: 'HW-18', qty: 16, receipts: [] }],
    next: 2,
  };
}
export const received = order => order.receipts.reduce((sum, qty) => sum + qty, 0);
export const pending = order => order.qty - received(order);
export function plan(state, sku) {
  const inbound = state.orders.filter(order => order.sku === sku.id).reduce((sum, order) => sum + pending(order), 0);
  const trigger = Math.ceil(sku.demand * sku.lead + sku.safety);
  const available = sku.onHand + inbound;
  const purchase = available < trigger ? Math.ceil((trigger + 1 - available) / sku.pack) * sku.pack : 0;
  return { inbound, trigger, available, purchase };
}
export function apply(state, action, input) {
  if (action === 'order') {
    const sku = get(state.skus, input.id, 'SKU');
    const qty = plan(state, sku).purchase;
    requireThat(qty > 0, 'Current stock and inbound units already cover this SKU.');
    const id = serial('PO', state.next++);
    state.orders.unshift({ id, sku: sku.id, qty, receipts: [] });
    return `${id} created for ${qty} units of ${sku.name}.`;
  }
  requireThat(action === 'receive', 'Choose an available action.');
  const order = get(state.orders, input.id, 'purchase order');
  const qty = whole(input.qty, 'Receipt quantity');
  requireThat(qty <= pending(order), `This order has only ${pending(order)} units outstanding.`);
  const sku = get(state.skus, order.sku, 'SKU');
  sku.onHand += qty;
  order.receipts.push(qty);
  return pending(order) ? `${qty} units received. ${pending(order)} still inbound.` : `${order.id} completely received.`;
}
export function view(state) {
  const plans = state.skus.map(sku => [sku, plan(state, sku)]);
  const open = state.orders.filter(order => pending(order) > 0);
  return {
    facts: [['SKUs below trigger', plans.filter(([, row]) => row.purchase).length],
      ['Open purchase orders', open.length], ['Units inbound', open.reduce((sum, order) => sum + pending(order), 0)]],
    panels: [
      { title: 'Replenishment worksheet', hint: 'Trigger = daily demand × lead time + safety stock, rounded up. Recommended orders clear the trigger in whole packs.',
        content: table(['SKU', 'Demand × days + safety', 'Trigger', 'On hand', 'Inbound', 'Recommendation'], plans.map(([sku, row]) => [
          `${cell(sku.name)}<small>${cell(sku.id)}</small>`, `${sku.demand} × ${sku.lead} + ${sku.safety}`, row.trigger, sku.onHand, row.inbound,
          row.purchase ? `${badge(row.purchase + ' units')}${button('order', 'Create PO', sku.id, 'primary')}` : 'Covered',
        ])) },
      { title: 'Purchase order receipts', hint: 'Receipts transfer units from inbound to on-hand stock.',
        content: table(['Order', 'SKU', 'Ordered', 'Received', 'Outstanding', 'Next action'], state.orders.map(order => [
          cell(order.id), cell(get(state.skus, order.sku).name), order.qty, received(order), pending(order),
          pending(order) ? form('receive', [field('qty', 'Receipt quantity', { type: 'number', min: 1, value: 1 })], 'Receive units', order.id) : badge('Received'),
        ])) + `<div class="toolbar">${button('export', 'Download open orders')}</div>` },
    ],
  };
}
export function exportRows(state) {
  return { name: 'open-purchase-orders', rows: [['Purchase order', 'SKU', 'Ordered units', 'Received units', 'Inbound units'],
    ...state.orders.filter(order => pending(order) > 0).map(order => [order.id, order.sku, order.qty, received(order), pending(order)])] };
}
