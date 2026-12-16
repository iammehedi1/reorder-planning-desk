export function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
export const cell = escape;

export function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

export function whole(value, label, min = 1, max = 99999) {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  const parsed = /^\+?\d+(?:\.0+)?$/.test(text) ? Number(text) : NaN;
  requireThat(Number.isSafeInteger(parsed) && parsed >= min && parsed <= max,
    `${label} must be a whole number from ${min} to ${max}.`);
  return parsed;
}

export function cents(value, label, min = 1) {
  const str = String(value ?? '').trim();
  requireThat(/^\d{1,7}(\.\d{1,2})?$/.test(str), `Enter ${label.toLowerCase()} with up to two decimal places.`);
  const [dollars, fraction = ''] = str.split('.');
  const amount = Number(dollars) * 100 + Number(fraction.padEnd(2, '0'));
  requireThat(amount >= min, `${label} must be at least ${money(min)}.`);
  return amount;
}

export function requiredText(value, label, max = 140) {
  const text = String(value ?? '').trim();
  requireThat(text.length > 0 && text.length <= max, `Enter ${label.toLowerCase()} (up to ${max} characters).`);
  return text;
}

export function get(items, id, label = 'record') {
  const item = items.find(row => String(row.id) === String(id));
  requireThat(item, `Choose an available ${label}.`);
  return item;
}

export function serial(prefix, ordinal) {
  return `${prefix}-${String(ordinal).padStart(3, '0')}`;
}

export function badge(text) {
  return `<span class="status-label">${escape(text)}</span>`;
}

export function button(action, text, id = '', variant = '') {
  return `<button type="button" class="${escape(variant)}" data-action="${escape(action)}" data-id="${escape(id)}">${escape(text)}</button>`;
}

export function field(name, label, { type = 'text', value = '', hint = '', min, max, step, required = true } = {}) {
  return `<label><span>${escape(label)}</span><input name="${escape(name)}" type="${escape(type)}" value="${escape(value)}"${min === undefined ? '' : ` min="${escape(min)}"`}${max === undefined ? '' : ` max="${escape(max)}"`}${step === undefined ? '' : ` step="${escape(step)}"`}${required ? ' required' : ''}>${hint ? `<small>${escape(hint)}</small>` : ''}</label>`;
}

export function select(name, label, options, value = '') {
  return `<label><span>${escape(label)}</span><select name="${escape(name)}" required><option value="" disabled${value ? '' : ' selected'}>Choose ${escape(label.toLowerCase())}</option>${options.map(([key, text]) => `<option value="${escape(key)}"${String(key) === String(value) ? ' selected' : ''}>${escape(text)}</option>`).join('')}</select></label>`;
}

export function form(action, fields, label, id = '') {
  return `<form data-action="${escape(action)}" data-id="${escape(id)}"><div class="fields">${fields.join('')}</div><button class="primary" type="submit">${escape(label)}</button></form>`;
}

export function table(headers, rows, empty = 'There are no records yet.') {
  if (!rows.length) return `<p class="empty">${escape(empty)}</p>`;
  return `<div class="table-wrap" tabindex="0" role="region" aria-label="${escape(headers[0])} table"><table><thead><tr>${headers.map(header => `<th scope="col">${escape(header)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map((value, column) => column === 0 ? `<th scope="row">${value}</th>` : `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function summary(pairs) {
  return `<dl class="summary">${pairs.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>`;
}

export function csv(rows) {
  return rows.map(row => row.map(value => {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^[\s]*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n') + '\r\n';
}
