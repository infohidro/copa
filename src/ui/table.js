// Tela de Tabela: classificação + artilharia.
import { getPlayer } from '../state.js';
import { standings, topScorers } from '../standings.js';
import { h, teamName, teamColor, isLight } from './dom.js';

const COLS = ['P', 'J', 'V', 'E', 'D', 'GP', 'GC', 'SG'];
const OPTIONAL = new Set(['GP', 'GC']);

const colClass = (c) => (OPTIONAL.has(c) ? 'num opt' : 'num');

function standingsTable(state) {
  const rows = standings(state);
  const anyPlayed = rows.some((r) => r.J > 0);
  const head = h('tr', {},
    h('th', { class: 'pos' }, 'Pos'),
    h('th', { class: 'tname' }, 'Time'),
    COLS.map((c) => h('th', { class: colClass(c) }, c)));
  const body = rows.map((r, i) => h('tr', { class: i === 0 && anyPlayed ? 'leader' : '' },
    h('td', { class: 'pos' }, String(i + 1)),
    h('td', { class: 'tname' },
      h('span', { class: `dot${isLight(teamColor(r.team)) ? ' light' : ''}`, style: `background:${teamColor(r.team)}` }),
      h('span', { class: 'tn' }, teamName(r.team))),
    COLS.map((c) => h('td', { class: colClass(c) }, c === 'SG' && r.SG > 0 ? `+${r.SG}` : String(r[c])))));
  return h('table', { class: 'standings' }, h('thead', {}, head), h('tbody', {}, body));
}

function scorersList(state) {
  const top = topScorers(state);
  if (!top.length) return h('p', { class: 'muted' }, 'Nenhum gol ainda.');
  return h('ol', { class: 'scorers' }, top.map((s, i) => {
    const p = getPlayer(s.playerId);
    const team = p && p.teamId ? teamName(p.teamId) : 'Goleiro';
    return h('li', { class: 'scorer' },
      h('span', { class: 'pos' }, String(i + 1)),
      h('span', { class: 'sname' }, p ? p.name : s.playerId),
      h('span', { class: 'steam muted' }, team),
      h('span', { class: 'sgoals' }, String(s.goals)));
  }));
}

export function renderTable(state, root) {
  root.replaceChildren(
    h('h1', {}, 'Tabela'),
    standingsTable(state),
    h('h2', {}, 'Artilharia'),
    scorersList(state));
}
