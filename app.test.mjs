import assert from 'node:assert/strict';
import { test } from 'node:test';

let activeElement = null;

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.attrs = {};
    this.children = [];
    this.parentElement = null;
    this.className = '';
    this.id = '';
    this.textContent = '';
    this.value = '';
    this.dataset = {};
    this.listeners = {};
  }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  getAttribute(name) { return Object.hasOwn(this.attrs, name) ? this.attrs[name] : null; }
  removeAttribute(name) { delete this.attrs[name]; }
  append(...nodes) { for (const node of nodes) { node.parentElement = this; this.children.push(node); } }
  prepend(...nodes) { for (const node of nodes) { node.parentElement = this; this.children.unshift(node); } }
  insertAdjacentElement(_position, node) {
    const parent = this.parentElement;
    const index = parent.children.indexOf(this);
    node.parentElement = parent;
    parent.children.splice(index + 1, 0, node);
  }
  addEventListener(type, handler) { (this.listeners[type] ??= []).push(handler); }
  remove() {
    if (!this.parentElement) return;
    const siblings = this.parentElement.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parentElement = null;
  }
  matches(selector) {
    if (selector.startsWith('.')) return this.className.split(/\s+/).includes(selector.slice(1));
    if (selector.startsWith('[')) return Object.hasOwn(this.attrs, selector.slice(1, -1));
    return this.tagName === selector.toUpperCase();
  }
  closest(selector) {
    let node = this;
    while (node) {
      if (node.matches(selector)) return node;
      node = node.parentElement;
    }
    return null;
  }
  querySelectorAll(selector) {
    const found = [];
    const walk = node => {
      for (const child of node.children) {
        if (child.matches(selector)) found.push(child);
        walk(child);
      }
    };
    walk(this);
    return found;
  }
  contains(node) {
    let current = node;
    while (current) {
      if (current === this) return true;
      current = current.parentElement;
    }
    return false;
  }
  focus() { activeElement = this; }
}

const main = new FakeElement('main');
const feedback = new FakeElement('p');
const document = {
  get activeElement() { return activeElement; },
  querySelector(selector) {
    if (selector === '#workspace') return main;
    if (selector === '#feedback') return feedback;
    return null;
  },
  createElement(tag) { return new FakeElement(tag); },
};
const store = new Map();
globalThis.document = document;
globalThis.localStorage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: key => store.delete(key),
};
globalThis.FormData = class {
  constructor(form) { this.form = form; }
  *[Symbol.iterator]() {
    for (const control of this.form.querySelectorAll('[name]')) {
      yield [control.getAttribute('name'), control.value];
    }
  }
};

await import('./app.mjs');

function field(tag, name, value = '') {
  const input = new FakeElement(tag);
  input.setAttribute('name', name);
  input.value = value;
  const label = new FakeElement('label');
  label.append(input);
  return { input, label };
}

function findById(root, id) {
  for (const child of root.children) {
    if (child.id === id) return child;
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
}

function submit(form) {
  for (const handler of main.listeners.submit) handler({ target: form, preventDefault() {} });
}

test('receiving errors mark only quantity and focus the summary', () => {
  const form = new FakeElement('form');
  form.dataset.action = 'receive';
  form.dataset.id = 'PO-001';
  const reference = field('input', 'reference', 'ABC');
  const qty = field('input', 'qty', '17');
  form.append(reference.label, qty.label);
  main.append(form);

  submit(form);

  assert.equal(qty.input.getAttribute('aria-invalid'), 'true');
  assert.equal(reference.input.getAttribute('aria-invalid'), null);
  const noteId = qty.input.getAttribute('aria-describedby');
  assert.ok(noteId);
  assert.match(findById(main, noteId).textContent, /only 16 units outstanding/);
  const summary = main.querySelectorAll('.error-summary')[0];
  assert.ok(summary);
  assert.equal(summary.parentElement, form);
  assert.equal(document.activeElement, summary);
  assert.equal(summary.getAttribute('role'), 'alert');
  assert.equal(summary.getAttribute('tabindex'), '-1');

  form.dataset.action = 'order';
  form.dataset.id = 'HW-14';
  submit(form);

  assert.equal(qty.input.getAttribute('aria-invalid'), null);
  assert.equal(qty.input.getAttribute('aria-describedby'), null);
  assert.equal(reference.input.getAttribute('aria-invalid'), null);
  assert.equal(findById(main, noteId), null);
  const nextSummary = main.querySelectorAll('.error-summary')[0];
  assert.ok(nextSummary);
  assert.equal(document.activeElement, nextSummary);
  assert.match(nextSummary.textContent, /already cover this SKU/);
});
