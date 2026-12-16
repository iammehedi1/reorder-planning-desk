import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seed } from './project.mjs';

const storageKey = 'demo:reorder-planning-desk:v1';
let loadSerial = 0;

async function load(saved) {
  const main = { innerHTML: '', addEventListener() {} };
  const feedback = { textContent: '', dataset: {} };
  const reset = { handlers: {}, addEventListener(type, handler) { this.handlers[type] = handler; } };
  globalThis.document = {
    querySelector(selector) {
      if (selector === '#workspace') return main;
      if (selector === '#feedback') return feedback;
      if (selector === '#reset-demo') return reset;
      return null;
    },
  };
  const store = new Map();
  if (saved !== undefined) store.set(storageKey, JSON.stringify(saved));
  globalThis.localStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key),
  };
  await import(`./app.mjs?load=${++loadSerial}`);
  return { main, feedback, reset, store };
}

test('malformed saved state falls back to seed instead of crashing', async () => {
  const { main, feedback } = await load({ version: 1, data: { skus: null, orders: [], next: 2 } });
  assert.equal(feedback.dataset.tone, 'error');
  assert.match(feedback.textContent, /Saved demo data could not be read/);
  assert.match(main.innerHTML, /Stock cover/);
});

test('saved state with non-numeric SKU fields is rejected', async () => {
  const data = seed();
  data.skus[0].onHand = '"><img src=x onerror=alert(1)>';
  const { main, feedback } = await load({ version: 1, data });
  assert.match(feedback.textContent, /Saved demo data could not be read/);
  assert.ok(!main.innerHTML.includes('<img src=x'));
  assert.match(main.innerHTML, /Oak tray/);
});

test('saved state with a fractional pack is rejected', async () => {
  const data = seed();
  data.skus[0].pack = 0.3;
  const { main, feedback } = await load({ version: 1, data });
  assert.match(feedback.textContent, /Saved demo data could not be read/);
  assert.match(main.innerHTML, /Oak tray/);
});

test('saved state with out-of-range SKU factors is rejected', async () => {
  const data = seed();
  data.skus[0].demand = 1e6 + 1;
  const { main, feedback } = await load({ version: 1, data });
  assert.match(feedback.textContent, /Saved demo data could not be read/);
  assert.match(main.innerHTML, /Oak tray/);
});

test('saved state with colliding next order number is rejected', async () => {
  const data = seed();
  data.next = 1;
  const { main, feedback } = await load({ version: 1, data });
  assert.match(feedback.textContent, /Saved demo data could not be read/);
  assert.match(main.innerHTML, /Oak tray/);
});

test('valid saved state is restored without a warning', async () => {
  const data = seed();
  data.skus[0].name = 'Saved tray';
  const { main, feedback } = await load({ version: 1, data });
  assert.equal(feedback.textContent, '');
  assert.match(main.innerHTML, /Saved tray/);
});

test('reset restores seed state and overwrites saved data when removal fails', async () => {
  const { main, feedback, reset, store } = await load(undefined);
  globalThis.localStorage.removeItem = () => { throw new Error('storage blocked'); };
  assert.doesNotThrow(() => reset.handlers.click());
  assert.match(main.innerHTML, /Stock cover/);
  assert.equal(feedback.textContent, 'Demo data reset to the original synthetic records.');
  const saved = JSON.parse(store.get(storageKey));
  assert.equal(saved.version, 1);
  assert.equal(saved.data.skus[0].name, 'Oak tray');
});

test('reset reports when saved data cannot be cleared', async () => {
  const { main, feedback, reset } = await load(undefined);
  globalThis.localStorage.removeItem = () => { throw new Error('storage blocked'); };
  globalThis.localStorage.setItem = () => { throw new Error('storage blocked'); };
  assert.doesNotThrow(() => reset.handlers.click());
  assert.match(main.innerHTML, /Stock cover/);
  assert.match(feedback.textContent, /could not be cleared/);
});
