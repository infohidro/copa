// Tela de Prêmios: melhor da partida, Craque, Puskás e Melhor Goleiro.
import { TEAMS, GOALKEEPERS } from '../data.js';
import { getPlayer } from '../state.js';
import { artilheiros } from '../standings.js';
import { awardWarnings, craqueBlocked } from '../awards.js';
import { h, teamName } from './dom.js';

const PUSKAS_MAX = 140;

function playerText(id) {
  if (!id) return '—';
  const p = getPlayer(id);
  if (!p) return '—';
  return p.teamId ? `${p.name} (${teamName(p.teamId)})` : `🧤 ${p.name}`;
}

let closeSheet = null;

function openSheet(title, build) {
  if (closeSheet) closeSheet();
  const root = document.getElementById('dialog-root');
  const previous = document.activeElement;
  const body = h('div', { class: 'sheet-body' });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('h2', { class: 'sheet-title' }, title), body);
  const overlay = h('div', { class: 'overlay' }, sheet);
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  function close() {
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
    if (closeSheet === close) closeSheet = null;
    if (previous && previous.focus && document.contains(previous)) previous.focus();
  }
  closeSheet = close;
  document.addEventListener('keydown', onKey, true);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  body.replaceChildren(...build({ close }).flat().filter(Boolean));
  root.append(overlay);
  body.querySelector('button:not([disabled]), input')?.focus();
}

const cancelBtn = (api) =>
  h('button', { type: 'button', class: 'btn-block sheet-cancel', onclick: () => api.close() }, 'Cancelar');

// Opções agrupadas: [{ title, ids }] -> botões; `disabled(id)` devolve nota ou null.
function groupedPicker(groups, { current, disabled = () => null, onPick }) {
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

const allGroups = () => [
  ...TEAMS.map((t) => ({ title: teamName(t.id), ids: t.players.map((p) => p.id) })),
  { title: 'Goleiros', ids: GOALKEEPERS.map((g) => g.id) },
];

function awardCard(title, valueText, actions, extra) {
  return h('div', { class: 'panel award' },
    h('h2', {}, title),
    h('div', { class: 'award-value' }, valueText),
    extra,
    h('div', { class: 'award-actions' }, actions));
}

export function renderAwards(state, root, ctx) {
  const warnings = awardWarnings(state);
  const artil = new Set(artilheiros(state));

  const setAward = (award, playerId) => ctx.dispatch({ type: 'setAward', award, playerId });

  const pickCraque = () => openSheet('Craque da Copa', (api) => [
    h('p', { class: 'sheet-hint' }, 'Artilheiros não podem ser o Craque.'),
    groupedPicker(allGroups(), {
      current: state.awards.craque,
      disabled: (id) => (artil.has(id) || craqueBlocked(state, id) ? 'artilheiro' : null),
      onPick: (id) => { api.close(); setAward('craque', id); },
    }),
    cancelBtn(api),
  ]);

  const pickGoleiro = () => openSheet('Melhor Goleiro', (api) => [
    groupedPicker([{ ids: GOALKEEPERS.map((g) => g.id) }], {
      current: state.awards.goleiro,
      onPick: (id) => { api.close(); setAward('goleiro', id); },
    }),
    cancelBtn(api),
  ]);

  const note = h('input', {
    type: 'text', class: 'text-input', maxlength: String(PUSKAS_MAX), placeholder: 'Descrição do gol (opcional)',
    'aria-label': 'Descrição do gol Puskás', value: state.awards.puskas.note || '',
  });
  const savePuskas = (playerId) => ctx.dispatch({ type: 'setPuskas', playerId, note: note.value });
  const pickPuskas = () => openSheet('Prêmio Puskás', (api) => [
    groupedPicker(allGroups(), {
      current: state.awards.puskas.playerId,
      onPick: (id) => { api.close(); savePuskas(id); },
    }),
    cancelBtn(api),
  ]);

  const motmRows = state.matches.map((m) => h('a', { class: 'motm-row', href: `#/jogo/${m.id}` },
    h('span', { class: 'motm-label' }, m.label),
    h('span', { class: m.motm ? 'motm-name' : 'muted' }, playerText(m.motm))));

  const clearBtn = (onclick, disabled) =>
    h('button', { type: 'button', onclick, disabled }, 'Limpar');
  const puskas = state.awards.puskas;

  root.replaceChildren(
    h('h1', {}, 'Prêmios'),
    warnings.length
      ? h('div', { class: 'banner warn', role: 'alert' }, warnings.map((w) => h('p', {}, w)))
      : null,
    h('div', { class: 'panel' }, h('h2', {}, 'Melhor da partida'), h('div', { class: 'motm-list' }, motmRows)),
    awardCard('Craque da Copa', playerText(state.awards.craque), [
      h('button', { type: 'button', class: 'btn-primary', onclick: pickCraque }, state.awards.craque ? 'Trocar' : 'Escolher'),
      clearBtn(() => setAward('craque', null), !state.awards.craque),
    ]),
    awardCard('Prêmio Puskás', playerText(puskas.playerId) + (puskas.note ? ` — ${puskas.note}` : ''), [
      h('button', { type: 'button', class: 'btn-primary', onclick: pickPuskas }, puskas.playerId ? 'Trocar jogador' : 'Escolher jogador'),
      h('button', { type: 'button', onclick: () => savePuskas(puskas.playerId) }, 'Salvar'),
      clearBtn(() => { note.value = ''; ctx.dispatch({ type: 'setPuskas', playerId: null, note: '' }); }, !puskas.playerId && !puskas.note),
    ], note),
    awardCard('Melhor Goleiro', playerText(state.awards.goleiro), [
      h('button', { type: 'button', class: 'btn-primary', onclick: pickGoleiro }, state.awards.goleiro ? 'Trocar' : 'Escolher'),
      clearBtn(() => setAward('goleiro', null), !state.awards.goleiro),
    ]));

  return () => { if (closeSheet) closeSheet(); };
}
