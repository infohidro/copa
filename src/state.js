// Estado da Copa e reducer puro. Serializável em JSON; nunca muta.
import { TEAMS, GOALKEEPERS, FIXTURES } from './data.js';
import {
  newClock, startClock, pauseClock, resumeClock, elapsedMs, minuteOf,
} from './clock.js';
import { titleStatus, isDecider } from './title.js';
import { shootoutResult } from './penalties.js';
import { motmWinners, craqueBlocked } from './awards.js';

export const STATE_VERSION = 1;

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Forma mínima que as telas assumem. Reexportada por storage.js.
export function isValidState(st) {
  return isObj(st)
    && st.version === STATE_VERSION
    && Array.isArray(st.matches)
    && isObj(st.awards) && isObj(st.awards.puskas)
    && (st.draw === null || isObj(st.draw));
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function initialState() {
  return {
    version: STATE_VERSION,
    matches: FIXTURES.map((f) => ({
      id: f.id,
      label: f.label,
      kind: 'group',
      home: f.home,
      away: f.away,
      gk: { ...f.gk },
      status: 'scheduled',
      clock: newClock(),
      goals: [],
      motm: null,
      shootout: [],
    })),
    draw: null,
    awards: { craque: null, puskas: { playerId: null, note: '' }, goleiro: null },
  };
}

export function getPlayer(id) {
  for (const t of TEAMS) {
    const p = t.players.find((x) => x.id === id);
    if (p) return { id: p.id, name: p.name, teamId: t.id };
  }
  const g = GOALKEEPERS.find((x) => x.id === id);
  return g ? { id: g.id, name: g.name, teamId: null } : null;
}

export function rosterFor(match, side) {
  const team = TEAMS.find((t) => t.id === match[side]);
  const ids = team ? team.players.map((p) => p.id) : [];
  const gk = match.gk[side];
  return gk ? [...ids, gk] : ids;
}

export function score(match) {
  const s = { home: 0, away: 0 };
  for (const g of match.goals) {
    if (g.team === match.home) s.home += 1;
    else if (g.team === match.away) s.away += 1;
  }
  return s;
}

export const liveMatch = (state) => state.matches.find((m) => m.status === 'live') || null;

const fail = (state, error) => ({ state, error });
const ok = (state) => ({ state });

const replaceMatch = (state, match) => ({
  ...state,
  matches: state.matches.map((m) => (m.id === match.id ? match : m)),
});

// Cada handler: (state, action, now, match) => {state, error?}. `match` já resolvido.
const matchHandlers = {
  start(state, a, now, m) {
    if (m.status !== 'scheduled') return fail(state, 'Este jogo já foi iniciado.');
    if (liveMatch(state)) return fail(state, 'Já existe um jogo ao vivo.');
    let gk = m.gk;
    if (m.kind !== 'group') {
      const { home, away } = a.gk || {};
      const valid = (id) => GOALKEEPERS.some((g) => g.id === id);
      if (!valid(home) || !valid(away)) return fail(state, 'Escolha os goleiros dos dois lados.');
      if (home === away) return fail(state, 'Os goleiros devem ser diferentes.');
      gk = { home, away };
    }
    return ok(replaceMatch(state, { ...m, gk, status: 'live', clock: startClock(m.clock, now) }));
  },

  pause(state, a, now, m) {
    if (m.status !== 'live') return fail(state, 'O jogo não está ao vivo.');
    return ok(replaceMatch(state, { ...m, clock: pauseClock(m.clock, now) }));
  },

  resume(state, a, now, m) {
    if (m.status !== 'live') return fail(state, 'O jogo não está ao vivo.');
    return ok(replaceMatch(state, { ...m, clock: resumeClock(m.clock, now) }));
  },

  goal(state, a, now, m) {
    if (m.status !== 'live') return fail(state, 'O jogo não está ao vivo.');
    const side = a.team === m.home ? 'home' : a.team === m.away ? 'away' : null;
    if (!side) return fail(state, 'Time inválido para este jogo.');
    const scorerSide = a.ownGoal ? (side === 'home' ? 'away' : 'home') : side;
    if (!rosterFor(m, scorerSide).includes(a.playerId)) {
      return fail(state, 'Este jogador não está em campo neste jogo.');
    }
    const goal = {
      id: newId(),
      team: a.team,
      playerId: a.playerId,
      ownGoal: !!a.ownGoal,
      minute: minuteOf(elapsedMs(m.clock, now)),
    };
    return ok(replaceMatch(state, { ...m, goals: [...m.goals, goal] }));
  },

  removeGoal(state, a, now, m) {
    if (!m.goals.some((g) => g.id === a.goalId)) return fail(state, 'Gol não encontrado.');
    if (isDecider(m) && m.shootout.length) return fail(state, 'Apague os pênaltis antes de alterar os gols.');
    return ok(replaceMatch(state, { ...m, goals: m.goals.filter((g) => g.id !== a.goalId) }));
  },

  finish(state, a, now, m) {
    if (m.status !== 'live') return fail(state, 'O jogo não está ao vivo.');
    return ok(replaceMatch(state, { ...m, status: 'finished', clock: pauseClock(m.clock, now) }));
  },

  reopen(state, a, now, m) {
    if (m.status !== 'finished') return fail(state, 'O jogo não está encerrado.');
    if (liveMatch(state)) return fail(state, 'Já existe um jogo ao vivo.');
    if (m.shootout.length) return fail(state, 'Apague os pênaltis antes de reabrir.');
    return ok(replaceMatch(state, { ...m, status: 'live', clock: resumeClock(m.clock, now) }));
  },

  kick(state, a, now, m) {
    const s = score(m);
    if (!isDecider(m) || m.status !== 'finished' || s.home !== s.away) {
      return fail(state, 'Pênaltis só valem em jogo decisivo encerrado e empatado.');
    }
    const res = shootoutResult(m);
    if (res.done) return fail(state, 'A disputa de pênaltis já terminou.');
    if (a.team !== res.nextTeam) return fail(state, 'Não é a vez deste time.');
    const side = a.team === m.home ? 'home' : 'away';
    if (!rosterFor(m, side).includes(a.playerId)) {
      return fail(state, 'Este jogador não está em campo neste jogo.');
    }
    const k = { id: newId(), team: a.team, playerId: a.playerId, scored: !!a.scored };
    return ok(replaceMatch(state, { ...m, shootout: [...m.shootout, k] }));
  },

  removeKick(state, a, now, m) {
    if (!m.shootout.some((k) => k.id === a.kickId)) return fail(state, 'Cobrança não encontrada.');
    return ok(replaceMatch(state, { ...m, shootout: m.shootout.filter((k) => k.id !== a.kickId) }));
  },

  setMotm(state, a, now, m) {
    if (m.status !== 'finished') return fail(state, 'O jogo ainda não foi encerrado.');
    if (a.playerId !== null
      && !rosterFor(m, 'home').includes(a.playerId)
      && !rosterFor(m, 'away').includes(a.playerId)) {
      return fail(state, 'Este jogador não participou do jogo.');
    }
    if (a.playerId !== null && motmWinners(state, m.id).includes(a.playerId)) {
      return fail(state, 'Esse jogador já foi o melhor de outra partida.');
    }
    return ok(replaceMatch(state, { ...m, motm: a.playerId }));
  },
};

// Handlers sem partida alvo (createDecider, drawLots, import, reset...): (state, action, now).
const globalHandlers = {
  createDecider(state) {
    const st = titleStatus(state);
    if (st.kind !== 'needsDecider') return fail(state, 'Não há jogo decisivo a criar agora.');
    const isFinal = st.deciderKind === 'final';
    return ok({
      ...state,
      matches: [...state.matches, {
        id: st.deciderKind,
        label: isFinal ? 'Final' : 'Jogo Extra',
        kind: st.deciderKind,
        home: st.teams[0],
        away: st.teams[1],
        gk: { home: null, away: null },
        status: 'scheduled',
        clock: newClock(),
        goals: [],
        motm: null,
        shootout: [],
      }],
    });
  },

  drawLots(state, a) {
    const st = titleStatus(state);
    if (st.kind !== 'needsDraw') return fail(state, 'Não há sorteio pendente.');
    const picked = a.picked;
    if (!Array.isArray(picked) || picked.length !== st.slots
      || new Set(picked).size !== picked.length || !picked.every((t) => st.tied.includes(t))) {
      return fail(state, `Escolha ${st.slots} entre os times empatados.`);
    }
    return ok({ ...state, draw: { tied: [...st.tied], picked: [...picked] } });
  },

  setAward(state, a) {
    const id = a.playerId;
    if (a.award !== 'craque' && a.award !== 'goleiro') return fail(state, 'Prêmio inválido.');
    if (id !== null) {
      if (!getPlayer(id)) return fail(state, 'Jogador não encontrado.');
      if (a.award === 'goleiro' && !String(id).startsWith('gk-')) {
        return fail(state, 'O Melhor Goleiro deve ser um goleiro.');
      }
      if (a.award === 'craque' && craqueBlocked(state, id)) {
        return fail(state, 'O artilheiro não pode ser o Craque da Copa.');
      }
    }
    return ok({ ...state, awards: { ...state.awards, [a.award]: id } });
  },

  setPuskas(state, a) {
    const id = a.playerId;
    if (id !== null && !getPlayer(id)) return fail(state, 'Jogador não encontrado.');
    if (typeof a.note !== 'string') return fail(state, 'Nota inválida.');
    const note = a.note.trim();
    if (note.length > 140) return fail(state, 'A nota deve ter no máximo 140 caracteres.');
    return ok({ ...state, awards: { ...state.awards, puskas: { playerId: id, note } } });
  },

  import(state, a) {
    if (!isValidState(a.state)) return fail(state, 'Backup inválido.');
    return ok(a.state);
  },

  reset() {
    return ok(initialState());
  },

  deleteDecider(state) {
    if (!state.draw && !state.matches.some(isDecider)) return fail(state, 'Não há jogo decisivo nem sorteio.');
    return ok({ ...state, matches: state.matches.filter((m) => !isDecider(m)), draw: null });
  },
};

export function reduce(state, action, now) {
  const type = action && action.type;
  if (globalHandlers[type]) return globalHandlers[type](state, action, now);
  const handler = matchHandlers[type];
  if (!handler) return fail(state, 'Ação desconhecida.');
  const match = state.matches.find((m) => m.id === action.matchId);
  if (!match) return fail(state, 'Jogo não encontrado.');
  return handler(state, action, now, match);
}
