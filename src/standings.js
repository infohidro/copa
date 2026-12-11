// Classificação e artilharia. Funções puras sobre o estado.
import { TEAMS } from './data.js';
import { score, getPlayer } from './state.js';

const byName = (a, b) => a.localeCompare(b, 'pt-BR');
const nameOf = (id) => (TEAMS.find((t) => t.id === id) || { name: id }).name;

const groupFinished = (state) =>
  state.matches.filter((m) => m.kind === 'group' && m.status === 'finished');

function accumulate(rows, m) {
  const s = score(m);
  const h = rows[m.home];
  const a = rows[m.away];
  if (!h || !a) return;
  h.J += 1; a.J += 1;
  h.GP += s.home; h.GC += s.away;
  a.GP += s.away; a.GC += s.home;
  if (s.home > s.away) { h.V += 1; a.D += 1; h.P += 3; }
  else if (s.home < s.away) { a.V += 1; h.D += 1; a.P += 3; }
  else { h.E += 1; a.E += 1; h.P += 1; a.P += 1; }
  h.SG = h.GP - h.GC; a.SG = a.GP - a.GC;
}

const emptyRows = (ids) => Object.fromEntries(
  ids.map((id) => [id, { team: id, P: 0, J: 0, V: 0, E: 0, D: 0, GP: 0, GC: 0, SG: 0 }]),
);

// Ordena um grupo totalmente empatado em P, V, SG e GP por confronto direto, depois nome.
function breakTie(group, matches) {
  if (group.length < 2) return group;
  const ids = group.map((r) => r.team);
  const mini = emptyRows(ids);
  for (const m of matches) {
    if (ids.includes(m.home) && ids.includes(m.away)) accumulate(mini, m);
  }
  return [...group].sort((a, b) =>
    (mini[b.team].P - mini[a.team].P)
    || (mini[b.team].SG - mini[a.team].SG)
    || byName(nameOf(a.team), nameOf(b.team)));
}

export function standings(state) {
  const rows = emptyRows(TEAMS.map((t) => t.id));
  const matches = groupFinished(state);
  for (const m of matches) accumulate(rows, m);
  const list = Object.values(rows).sort((a, b) =>
    (b.P - a.P) || (b.V - a.V) || (b.SG - a.SG) || (b.GP - a.GP));
  const same = (a, b) => a.P === b.P && a.V === b.V && a.SG === b.SG && a.GP === b.GP;
  const out = [];
  for (let i = 0; i < list.length;) {
    let j = i + 1;
    while (j < list.length && same(list[i], list[j])) j += 1;
    out.push(...breakTie(list.slice(i, j), matches));
    i = j;
  }
  return out;
}

export function topScorers(state) {
  const counts = new Map();
  for (const m of state.matches) {
    if (m.status !== 'live' && m.status !== 'finished') continue;
    for (const g of m.goals) {
      if (g.ownGoal) continue;
      counts.set(g.playerId, (counts.get(g.playerId) || 0) + 1);
    }
  }
  const pname = (id) => (getPlayer(id) || { name: id }).name;
  return [...counts].map(([playerId, goals]) => ({ playerId, goals }))
    .sort((a, b) => (b.goals - a.goals) || byName(pname(a.playerId), pname(b.playerId)));
}

export function artilheiros(state) {
  const top = topScorers(state);
  if (!top.length) return [];
  return top.filter((s) => s.goals === top[0].goals).map((s) => s.playerId);
}
