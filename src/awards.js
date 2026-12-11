// Prêmios: melhor da partida, Craque, Puskas, Melhor Goleiro. Funções puras.
import { rosterFor } from './state.js';
import { artilheiros } from './standings.js';

export function motmWinners(state, exceptMatchId) {
  return state.matches
    .filter((m) => m.id !== exceptMatchId && m.motm)
    .map((m) => m.motm);
}

export function motmCandidates(state, matchId) {
  const m = state.matches.find((x) => x.id === matchId);
  if (!m) return [];
  const taken = new Set(motmWinners(state, matchId));
  const ids = [...new Set([...rosterFor(m, 'home'), ...rosterFor(m, 'away')])];
  return ids.map((playerId) => ({ playerId, blocked: taken.has(playerId) }));
}

export const craqueBlocked = (state, playerId) => artilheiros(state).includes(playerId);

export function awardWarnings(state) {
  const c = state.awards.craque;
  return c && craqueBlocked(state, c)
    ? ['O Craque escolhido agora é artilheiro — o regulamento não permite.']
    : [];
}
