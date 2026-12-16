import { escape, csv } from './ui.mjs';
import * as project from './project.mjs';

const main = document.querySelector('#workspace');
const feedback = document.querySelector('#feedback');
const storageKey = 'demo:' + project.slug + ':v1';
const messageForUnreadableState = 'Saved demo data could not be read. The example data has been loaded.';
const MAX_SKU_FACTOR = 1_000_000;
let state = readState();

function validSavedState(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (!Array.isArray(data.skus) || !Array.isArray(data.orders)) return false;
  if (!Number.isSafeInteger(data.next) || data.next < 1) return false;
  const skuIds = new Set();
  for (const sku of data.skus) {
    if (!sku || typeof sku !== 'object' || Array.isArray(sku)) return false;
    if (typeof sku.id !== 'string' || !sku.id || typeof sku.name !== 'string') return false;
    if (skuIds.has(sku.id)) return false;
    if (!Number.isSafeInteger(sku.onHand) || sku.onHand < 0) return false;
    for (const key of ['demand', 'lead', 'safety']) {
      if (typeof sku[key] !== 'number' || !Number.isFinite(sku[key]) || sku[key] < 0 || sku[key] > MAX_SKU_FACTOR) return false;
    }
    if (!Number.isSafeInteger(sku.pack) || sku.pack < 1 || sku.pack > MAX_SKU_FACTOR) return false;
    skuIds.add(sku.id);
  }
  const orderIds = new Set();
  for (const order of data.orders) {
    if (!order || typeof order !== 'object' || Array.isArray(order)) return false;
    if (typeof order.id !== 'string' || !order.id || orderIds.has(order.id)) return false;
    const match = /^PO-(\d+)$/.exec(order.id);
    if (!match) return false;
    const ordinal = Number(match[1]);
    if (!Number.isSafeInteger(ordinal) || ordinal < 1 || ordinal >= data.next) return false;
    if (typeof order.sku !== 'string' || !skuIds.has(order.sku)) return false;
    if (!Number.isSafeInteger(order.qty) || order.qty < 1) return false;
    if (!Array.isArray(order.receipts) || !order.receipts.every(qty => Number.isSafeInteger(qty) && qty > 0)) return false;
    if (order.receipts.reduce((sum, qty) => sum + qty, 0) > order.qty) return false;
    if (order.closed !== undefined && typeof order.closed !== 'boolean') return false;
    orderIds.add(order.id);
  }
  return true;
}

function readState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && saved.version === 1) {
      if (validSavedState(saved.data)) return saved.data;
      announce(messageForUnreadableState, 'error');
    }
  } catch {
    announce(messageForUnreadableState, 'error');
  }
  return project.seed();
}

function announce(message, tone = 'notice') {
  feedback.textContent = message;
  feedback.dataset.tone = tone;
}

let errorSerial = 0;

function clearErrors() {
  main.querySelectorAll('.inline-error').forEach(node => node.remove());
  main.querySelectorAll('[aria-invalid]').forEach(node => node.removeAttribute('aria-invalid'));
  main.querySelectorAll('[aria-describedby]').forEach(node => {
    const keep = node.getAttribute('aria-describedby').split(/\s+/)
      .filter(id => id && !id.startsWith('field-error-'));
    if (keep.length) node.setAttribute('aria-describedby', keep.join(' '));
    else node.removeAttribute('aria-describedby');
  });
}

// Each invalid field is marked with its own message; the summary receives focus.
function showErrors(source, action, values, message) {
  clearErrors();
  const host = source?.closest('form') ?? source?.parentElement;
  if (!host || !main.contains(host)) return;
  const problems = ['export', 'print'].includes(action) ? [] : project.validate(state, action, values);
  const serial = ++errorSerial;
  const controls = [...host.querySelectorAll('[name]')];
  const messages = [];
  for (const problem of problems.filter(problem => problem.field)) {
    const control = controls.find(node => node.getAttribute('name') === problem.field);
    if (!control) {
      messages.push(problem.message);
      continue;
    }
    const note = document.createElement('span');
    note.className = 'inline-error';
    note.id = `field-error-${serial}-${problem.field}`;
    note.textContent = problem.message;
    const label = control.closest('label');
    if (label) label.append(note);
    else control.insertAdjacentElement('afterend', note);
    control.setAttribute('aria-invalid', 'true');
    control.setAttribute('aria-describedby', note.id);
    messages.push(problem.message);
  }
  for (const problem of problems.filter(problem => !problem.field)) messages.push(problem.message);
  messages.push(message);
  const summary = document.createElement('div');
  summary.className = 'inline-error error-summary';
  summary.id = `error-summary-${serial}`;
  summary.setAttribute('role', 'alert');
  summary.setAttribute('tabindex', '-1');
  summary.textContent = [...new Set(messages)].join(' ');
  host.prepend(summary);
  summary.focus();
}

function draw() {
  main.innerHTML = project.view(state);
}

function perform(action, values, source) {
  try {
    if (action === 'export') {
      const output = project.exportRows(state, values);
      const url = URL.createObjectURL(new Blob([csv(output.rows)], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = output.name + '.csv';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      announce('CSV downloaded.');
      return;
    }
    const candidate = structuredClone(state);
    const message = project.apply(candidate, action, values);
    localStorage.setItem(storageKey, JSON.stringify({ version: 1, data: candidate }));
    state = candidate;
    draw();
    const target = [...main.querySelectorAll('[data-action]')].find(element =>
      element.tagName === source.tagName && element.dataset.action === action && element.dataset.id === source.dataset.id);
    if (target) (target.matches('form') ? target.querySelector('button') : target).focus({ preventScroll: true });
    else feedback.focus({ preventScroll: true });
    announce(message);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The change could not be saved.';
    showErrors(source, action, values, message);
    announce(message, 'error');
  }
}

main.addEventListener('click', event => {
  const trigger = event.target.closest('button[data-action]');
  if (trigger) perform(trigger.dataset.action, { id: trigger.dataset.id }, trigger);
});
main.addEventListener('submit', event => {
  const source = event.target;
  event.preventDefault();
  perform(source.dataset.action, { id: source.dataset.id, ...Object.fromEntries(new FormData(source)) }, source);
});
document.querySelector('#reset-demo')?.addEventListener('click', () => {
  const fresh = project.seed();
  state = fresh;
  draw();
  let cleared = false;
  try {
    localStorage.removeItem(storageKey);
    cleared = true;
  } catch {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ version: 1, data: fresh }));
      cleared = true;
    } catch {}
  }
  announce(cleared
    ? 'Demo data reset to the original synthetic records.'
    : 'Demo data reset for this session; saved browser data could not be cleared.');
});
draw();
