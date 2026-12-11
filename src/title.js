// Decisão do título: regra pura sobre o estado.
import { standings } from './standings.js';
import { score } from './state.js';
import { shootoutResult } from './penalties.js';

export const isDecider = (m) => m.kind === 'extra' || m.kind === 'final';
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

// Decider esperado: null (campeão pela tabela), {needsDraw}, ou {kind, teams}.
function expectedDecider(state, rows) {
  const inOrder = (chosen) => rows.map((r) => r.team).filter((t) => chosen.includes(t));
  const top = Math.max(...rows.map((r) => r.P));
  const leaders = rows.filter((r) => r.P === top); // ordem da classificação
  if (leaders.length === 1) return { none: true, team: leaders[0].team };
  if (leaders.length === 2) return { kind: 'extra', teams: leaders.map((r) => r.team) };
  const cmp = (a, b) => (b.SG - a.SG) || (b.GP - a.GP);
  const sorted = [...leaders].sort(cmp); // estável: mantém ordem da classificação nos empates
  const kind = 'final';
  if (cmp(sorted[1], sorted[2]) !== 0) return { kind, teams: inOrder(sorted.slice(0, 2).map((r) => r.team)) };
  const boundary = sorted[1];
  const sure = sorted.filter((r) => cmp(r, boundary) < 0).map((r) => r.team);
  const tied = sorted.filter((r) => cmp(r, boundary) === 0).map((r) => r.team);
  const slots = 2 - sure.length;
  const d = state.draw;
  if (d && Array.isArray(d.tied) && Array.isArray(d.picked)
    && sameSet(d.tied, tied) && d.picked.length === slots
    && new Set(d.picked).size === slots && d.picked.every((t) => tied.includes(t))) {
    const chosen = [...sure, ...d.picked];
    return { kind, teams: inOrder(chosen) };
  }
  return { needsDraw: true, tied, slots };
}

export function titleStatus(state) {
  if (state.matches.some((m) => m.kind === 'group' && m.status !== 'finished')) {
    return { kind: 'inProgress' };
  }
  const rows = standings(state);
  const exp = expectedDecider(state, rows);
  const decider = state.matches.find(isDecider);
  if (exp.needsDraw) {
    if (decider) return { kind: 'staleDecider', matchId: decider.id };
    return { kind: 'needsDraw', tied: exp.tied, slots: exp.slots };
  }
  if (decider) {
    if (exp.none || decider.kind !== exp.kind || !sameSet([decider.home, decider.away], exp.teams)) {
      return { kind: 'staleDecider', matchId: decider.id };
    }
    if (decider.status !== 'finished') return { kind: 'deciderPending', matchId: decider.id };
    const s = score(decider);
    if (s.home !== s.away) {
      return { kind: 'champion', team: s.home > s.away ? decider.home : decider.away, via: decider.kind };
    }
    const p = shootoutResult(decider);
    if (p.done) return { kind: 'champion', team: p.winner, via: 'penalties' };
    return { kind: 'penalties', matchId: decider.id };
  }
  if (exp.none) return { kind: 'champion', team: exp.team, via: 'table' };
  return { kind: 'needsDecider', deciderKind: exp.kind, teams: exp.teams };
}
