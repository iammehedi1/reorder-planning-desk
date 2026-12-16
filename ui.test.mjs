import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cents, csv, escape, money, requiredText, serial, table, whole } from './ui.mjs';

test('cents parses decimal strings without floating-point drift', () => {
  assert.equal(cents('0.29', 'Amount'), 29);
  assert.equal(cents('19.9', 'Amount'), 1990);
  assert.equal(cents('1234567.89', 'Amount'), 123456789);
  assert.equal(cents(' 7 ', 'Amount'), 700);
  for (const bad of ['', '1.234', '-1', '1e3', '12,50', 'abc', '.5', '12345678']) {
    assert.throws(() => cents(bad, 'Amount'), /two decimal places/, bad);
  }
  assert.throws(() => cents('0.00', 'Amount'), /at least \$0\.01/);
  assert.equal(cents('0', 'Amount', 0), 0);
});

test('cents round-trips every two-decimal value up to $100', () => {
  for (let value = 0; value <= 10000; value++) {
    const text = `${Math.floor(value / 100)}.${String(value % 100).padStart(2, '0')}`;
    assert.equal(cents(text, 'Amount', 0), value);
  }
});

test('whole accepts only safe integers inside the range', () => {
  assert.equal(whole('3', 'Qty'), 3);
  assert.equal(whole(' 3 ', 'Qty'), 3);
  assert.equal(whole('3.0', 'Qty'), 3);
  assert.equal(whole(99999, 'Qty'), 99999);
  for (const bad of ['', ' ', '0', '-2', '1.5', '2e2x', '1e2', '0x10', 'NaN', '100000', null, undefined, true, [3], {}]) {
    assert.throws(() => whole(bad, 'Qty'), /whole number/, String(bad));
  }
  assert.equal(whole('0', 'Qty', 0), 0);
});

test('requiredText trims and enforces length', () => {
  assert.equal(requiredText('  Ana  ', 'Name'), 'Ana');
  assert.throws(() => requiredText('   ', 'Name'), /Enter name/);
  assert.throws(() => requiredText('x'.repeat(141), 'Name'), /140/);
});

test('csv quotes every field, doubles quotes and neutralises spreadsheet formulas', () => {
  assert.equal(csv([['a', 'b "c"'], [1, -2]]), '"a","b ""c"""\r\n"1","-2"\r\n');
  assert.equal(csv([['=SUM(A1)', '+1', '-x', '@cmd', ' =1', 'ok=']]), `"'=SUM(A1)","'+1","'-x","'@cmd","' =1","ok="\r\n`);
  assert.equal(csv([[null, undefined, 0]]), '"","","0"\r\n');
});

test('escape and table keep user text out of the markup', () => {
  assert.equal(escape(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
  const html = table(['Name'], [[escape('<b>')]]);
  assert.ok(html.includes('&lt;b&gt;') && !html.includes('<b>'));
  assert.ok(table(['Name'], [], 'Nothing yet').includes('Nothing yet'));
});

test('money and serial format consistently', () => {
  assert.equal(money(123456), '$1,234.56');
  assert.equal(money(-5), '-$0.05');
  assert.equal(serial('WH', 7), 'WH-007');
  assert.equal(serial('WH', 1234), 'WH-1234');
});
