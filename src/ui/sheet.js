// Folha inferior compartilhada (bottom sheet) e seletor de jogadores agrupado.
import { getPlayer } from '../state.js';
import { h } from './dom.js';

let closeSheet = null; // fecha a folha aberta, se houver

export function closeOpenSheet() {
  if (closeSheet) closeSheet();
}

export function openSheet(title, build) {
  closeOpenSheet();
  const root = document.getElementById('dialog-root');
  const previous = document.activeElement;
  const body = h('div', { class: 'sheet-body' });
  const heading = h('h2', { class: 'sheet-title' });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' }, heading, body);
  const overlay = h('div', { class: 'overlay' }, sheet);
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  function close() {
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
    if (closeSheet === close) closeSheet = null;
    if (previous && previous.focus && document.contains(previous)) previous.focus();
  }
  const api = {
    close,
    fill(t, ...kids) {
      heading.textContent = t;
      body.replaceChildren(...kids.flat().filter(Boolean));
      body.scrollTop = 0;
      body.querySelector('button:not([disabled])')?.focus();
    },
  };
  closeSheet = close;
  document.addEventListener('keydown', onKey, true);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  root.append(overlay);
  api.fill(title, build(api));
  return api;
}

export const cancelBtn = (api, label = 'Cancelar') =>
  h('button', { type: 'button', class: 'btn-block sheet-cancel', onclick: () => api.close() }, label);

// Grupos [{ title?, ids }] -> botões; `disabled(id)` devolve uma nota (e desabilita) ou null.
export function groupedPicker(groups, { current, disabled = () => null, onPick }) {
  return groups.flatMap((g) => [
    g.title ? h('h3', { class: 'group-title' }, g.title) : null,
    h('div', { class: 'pick-list' }, g.ids.map((id) => {
      const note = disabled(id);
      const p = getPlayer(id);
      return h('button', {
        type: 'button', class: `pick${id === current ? ' selected' : ''}`, disabled: !!note, onclick: () => onPick(id),
      }, h('span', {}, p ? p.name : id), note ? h('span', { class: 'pick-note' }, note) : null);
    })),
  ]);
}
