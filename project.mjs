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
// A short-closed order has nothing inbound even if the supplier shipped less than ordered.
export const pending = order => order.closed ? 0 : order.qty - received(order);
const snapInteger = value => {
  if (!Number.isFinite(value)) return value;
  const nearest = Math.round(value);
  const tolerance = Number.EPSILON * Math.abs(value) * 4;
  return Math.abs(value - nearest) <= tolerance ? nearest : value;
};
const ceilUnits = value => Math.ceil(snapInteger(value));
const floorUnits = value => Math.floor(snapInteger(value));
export function plan(state, sku) {
  const inbound = state.orders.filter(order => order.sku === sku.id).reduce((sum, order) => sum + pending(order), 0);
  const leadDemand = ceilUnits(sku.demand * sku.lead);
  const trigger = ceilUnits(sku.demand * sku.lead + sku.safety);
  const available = sku.onHand + inbound;
  const purchase = available < trigger ? Math.ceil((trigger + 1 - available) / sku.pack) * sku.pack : 0;
  // Whole days the shelf lasts at the current rate; null when nothing sells.
  const cover = sku.demand > 0 ? floorUnits(sku.onHand / sku.demand) : null;
  // A stock-out before the lead time ends cannot be fixed by a new order alone.
  const atRisk = cover !== null && sku.onHand + inbound < leadDemand;
  return { inbound, trigger, available, purchase, cover, atRisk };
}
export function validate(state, action, input) {
  const errors = [];
  if (action === 'order') {
    let sku;
    try {
      sku = get(state.skus, input.id, 'SKU');
    } catch (error) {
      return [{ message: error.message }];
    }
    if (plan(state, sku).purchase <= 0) errors.push({ message: 'Current stock and inbound units already cover this SKU.' });
    return errors;
  }
  if (action !== 'receive' && action !== 'close') return [{ message: 'Choose an available action.' }];
  let order;
  try {
    order = get(state.orders, input.id, 'purchase order');
  } catch (error) {
    return [{ message: error.message }];
  }
  if (action === 'close') {
    if (pending(order) <= 0) errors.push({ message: `${order.id} has nothing outstanding to close.` });
    return errors;
  }
  let qty;
  try {
    qty = whole(input.qty, 'Receipt quantity');
  } catch (error) {
    return [{ field: 'qty', message: error.message }];
  }
  if (qty > pending(order)) {
    const outstanding = pending(order);
    errors.push({ field: 'qty', message: `This order has only ${outstanding} ${outstanding === 1 ? 'unit' : 'units'} outstanding.` });
  }
  return errors;
}

export function apply(state, action, input) {
  const [problem] = validate(state, action, input);
  requireThat(!problem, problem?.message);

  if (action === 'order') {
    const sku = get(state.skus, input.id, 'SKU');
    const qty = plan(state, sku).purchase;
    const id = serial('PO', state.next++);
    state.orders.unshift({ id, sku: sku.id, qty, receipts: [] });
    return `${id} created for ${qty} units of ${sku.name}.`;
  }
  const order = get(state.orders, input.id, 'purchase order');
  if (action === 'close') {
    const short = pending(order);
    order.closed = true;
    return `${order.id} short-closed. ${short} ${short === 1 ? 'unit' : 'units'} will not arrive and are no longer counted as inbound.`;
  }
  const qty = whole(input.qty, 'Receipt quantity');
  const sku = get(state.skus, order.sku, 'SKU');
  sku.onHand += qty;
  order.receipts.push(qty);
  return pending(order) ? `${qty} ${qty === 1 ? 'unit' : 'units'} received. ${pending(order)} still inbound.` : `${order.id} completely received.`;
}

export function view(state) {
  const plans = state.skus.map(sku=>[sku,plan(state,sku)]);
  const axisMax=Math.ceil(Math.max(1,...plans.map(([,row])=>Math.max(row.trigger,row.available)))/20)*20; // quarters land on whole units
  const percent = count => 100*count/axisMax;
  const open=state.orders.filter(order=>pending(order)>0);
  return `<header class="planning"><div><h1>Stock cover</h1><p>Compare on-hand and inbound units with lead-time demand and safety stock.</p></div><a href="#receiving">Go to receiving</a></header>
    <section class="coverage" aria-labelledby="cover-title"><header><h2 id="cover-title">Coverage by SKU</h2><div class="legend"><span>On hand</span><span>Inbound</span><span>Reorder trigger</span></div></header>
    <div class="axis" aria-hidden="true">${[0,.25,.5,.75,1].map(n=>`<span>${Math.round(n*axisMax)}</span>`).join('')}</div>
    <ul class="lanes">${plans.map(([sku,row])=>`<li class="sku-lane ${row.purchase?'short':''}">
      <div class="sku-name"><strong>${cell(sku.name)}</strong><small>${cell(sku.id)} · pack of ${cell(sku.pack)}</small></div>
      <div class="stock-plot"><div class="bar" role="img" aria-label="${cell(sku.onHand)} on hand, ${cell(row.inbound)} inbound, reorder trigger ${cell(row.trigger)}">
        <span class="onhand" style="width:${cell(percent(sku.onHand))}%"></span><span class="inbound" style="width:${cell(percent(row.inbound))}%"></span>
        <span class="trigger" style="left:${cell(percent(row.trigger))}%"></span></div>
      <small>${cell(sku.onHand)} on hand · ${cell(row.inbound)} inbound · trigger ${cell(row.trigger)} (${cell(sku.demand)} × ${cell(sku.lead)} ${sku.lead === 1 ? 'day' : 'days'} + ${cell(sku.safety)}) · ${row.cover === null ? 'no recent demand' : `${cell(row.cover)} ${row.cover === 1 ? 'day' : 'days'} of cover`}</small>${row.atRisk ? `<small class="risk">Stock-out expected before a ${cell(sku.lead)}-day order can arrive</small>` : ''}</div>
      <div class="reorder">${row.purchase?`<strong>Order ${cell(row.purchase)} units</strong>${button('order','Create PO',sku.id,'primary')}`:'<span>Covered</span>'}</div>
    </li>`).join('')}</ul></section>
    <section id="receiving" class="receiving" aria-labelledby="receiving-title"><header><div><h2 id="receiving-title">Receiving register</h2><p>${open.length} open ${open.length === 1 ? 'order' : 'orders'}</p></div>${button('export','Download open orders')}</header>
      ${table(['Order','SKU','Ordered','Received','Outstanding','Next action'],state.orders.map(order=>[
        cell(order.id),cell(get(state.skus,order.sku).name),cell(order.qty),cell(received(order)),cell(pending(order)),
        pending(order)?`<div class="po-actions">${form('receive',[field('qty','Receipt quantity',{type:'number',min:1,value:1})],'Receive units',order.id)}${button('close','Short-close',order.id)}</div>`:badge(order.closed?'Short-closed':'Received'),
      ]))}</section>`;
}

export function exportRows(state) {
  return { name: 'open-purchase-orders', rows: [['Purchase order', 'SKU', 'Ordered units', 'Received units', 'Inbound units'],
    ...state.orders.filter(order => pending(order) > 0).map(order => [order.id, order.sku, order.qty, received(order), pending(order)])] };
}
