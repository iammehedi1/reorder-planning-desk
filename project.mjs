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
  const plans = state.skus.map(sku=>[sku,plan(state,sku)]);
  const axisMax=Math.ceil(Math.max(1,...plans.map(([,row])=>Math.max(row.trigger,row.available)))/10)*10;
  const percent = count => 100*count/axisMax;
  const open=state.orders.filter(order=>pending(order)>0);
  return `<header class="planning"><div><h1>Stock cover</h1><p>Compare on-hand and inbound units with lead-time demand and safety stock.</p></div><a href="#receiving">Go to receiving</a></header>
    <section class="coverage" aria-labelledby="cover-title"><header><h2 id="cover-title">Coverage by SKU</h2><div class="legend"><span>On hand</span><span>Inbound</span><span>Reorder trigger</span></div></header>
    <div class="axis" aria-hidden="true">${[0,.25,.5,.75,1].map(n=>`<span>${Math.round(n*axisMax)}</span>`).join('')}</div>
    <ul class="lanes">${plans.map(([sku,row])=>`<li class="sku-lane ${row.purchase?'short':''}">
      <div class="sku-name"><strong>${cell(sku.name)}</strong><small>${cell(sku.id)} · pack of ${sku.pack}</small></div>
      <div class="stock-plot"><div class="bar" role="img" aria-label="${sku.onHand} on hand, ${row.inbound} inbound, reorder trigger ${row.trigger}">
        <span class="onhand" style="width:${percent(sku.onHand)}%"></span><span class="inbound" style="width:${percent(row.inbound)}%"></span>
        <span class="trigger" style="left:${percent(row.trigger)}%"></span></div>
      <small>${sku.onHand} on hand · ${row.inbound} inbound · trigger ${row.trigger} (${sku.demand} × ${sku.lead} days + ${sku.safety})</small></div>
      <div class="reorder">${row.purchase?`<strong>Order ${row.purchase} units</strong>${button('order','Create PO',sku.id,'primary')}`:'<span>Covered</span>'}</div>
    </li>`).join('')}</ul></section>
    <section id="receiving" class="receiving" aria-labelledby="receiving-title"><header><div><h2 id="receiving-title">Receiving register</h2><p>${open.length} open orders</p></div>${button('export','Download open orders')}</header>
      ${table(['Order','SKU','Ordered','Received','Outstanding','Next action'],state.orders.map(order=>[
        cell(order.id),cell(get(state.skus,order.sku).name),order.qty,received(order),pending(order),
        pending(order)?form('receive',[field('qty','Receipt quantity',{type:'number',min:1,value:1})],'Receive units',order.id):badge('Received'),
      ]))}</section>`;
}

export function exportRows(state) {
  return { name: 'open-purchase-orders', rows: [['Purchase order', 'SKU', 'Ordered units', 'Received units', 'Inbound units'],
    ...state.orders.filter(order => pending(order) > 0).map(order => [order.id, order.sku, order.qty, received(order), pending(order)])] };
}
