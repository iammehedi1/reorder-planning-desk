import { escape, csv } from './ui.mjs';
import * as project from './project.mjs';

const main = document.querySelector('#workspace');
const feedback = document.querySelector('#feedback');
const storageKey = 'demo:' + project.slug + ':v1';
let state = readState();

function readState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && saved.version === 1) return saved.data;
  } catch {
    announce('Saved demo data could not be read. The example data has been loaded.', 'error');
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
  localStorage.removeItem(storageKey);
  state = project.seed();
  draw();
  announce('Demo data reset to the original synthetic records.');
});
draw();
