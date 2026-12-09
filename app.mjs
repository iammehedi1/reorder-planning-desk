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

function draw() {
  const view = project.view(state);
  document.querySelector('#facts').innerHTML = (view.facts ?? []).map(([label, value]) =>
    `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('');
  main.innerHTML = view.panels.map((panel, index) =>
    `<section class="panel ${panel.wide ? 'wide' : ''}" aria-labelledby="panel-${index}">
       <header><h2 id="panel-${index}">${escape(panel.title)}</h2>
       ${panel.hint ? `<p>${escape(panel.hint)}</p>` : ''}</header>
       ${panel.content}
     </section>`).join('');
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
    announce(error instanceof Error ? error.message : 'The change could not be saved.', 'error');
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
draw();
