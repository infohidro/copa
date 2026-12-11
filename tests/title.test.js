import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, reduce } from '../src/state.js';
import { titleStatus } from '../src/title.js';

const NOW = 1_000_000;
const PLAYER = { vermelho: 'vermelho-matheus', azul: 'azul-rangel', verde: 'verde-caio', branco: 'branco-valmir' };
const run = (s, a) => { const r = reduce(s, a, NOW); assert.equal(r.error, undefined, r.error); return r.state; };

// Joga uma partida inteira: start, gols, finish.
function play(state, matchId, h, a, gk) {
  const m0 = state.matches.find((m) => m.id === matchId);
  let s = run(state, { type: 'start', matchId, ...(gk ? { gk } : {}) });
  for (let i = 0; i < h; i++) s = run(s, { type: 'goal', matchId, team: m0.home, playerId: PLAYER[m0.home] });
  for (let i = 0; i < a; i++) s = run(s, { type: 'goal', matchId, team: m0.away, playerId: PLAYER[m0.away] });
  return run(s, { type: 'finish', matchId });
}
// scores: placares [h,a] de j1..j6
// j1 verde-branco, j2 azul-vermelho, j3 azul-verde, j4 vermelho-branco, j5 vermelho-verde, j6 azul-branco
const groups = (scores) => scores.reduce((s, [h, a], i) => play(s, `j${i + 1}`, h, a), initialState());
const GK = { home: 'gk-angelo', away: 'gk-robson' };
const set = (arr) => [...arr].sort();

const SOLO = [[0, 0], [1, 0], [1, 0], [0, 0], [0, 0], [1, 0]]; // azul 9 pts
const TWO = [[1, 0], [1, 0], [0, 0], [0, 0], [0, 1], [1, 0]]; // azul e verde 7 pts
const THREE = [[2, 0], [0, 1], [1, 0], [1, 0], [0, 1], [3, 0]]; // azul/verde/vermelho 6 pts, SG 3/2/1
const THREE_TIE = [[1, 0], [0, 1], [1, 0], [1, 0], [0, 1], [3, 0]]; // 2º e 3º iguais (verde, vermelho)
const FOUR_FLAT = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]];
const FOUR_GP = [[1, 1], [2, 2], [0, 0], [3, 3], [0, 0], [0, 0]]; // SG 0, GP: vermelho 5, branco 4

test('inProgress com jogo de grupo não encerrado', () => {
  assert.deepEqual(titleStatus(initialState()), { kind: 'inProgress' });
  const s = run(groups(SOLO.slice(0, 5)), { type: 'start', matchId: 'j6' });
  assert.deepEqual(titleStatus(s), { kind: 'inProgress' });
});

test('líder isolado é campeão pela tabela', () => {
  assert.deepEqual(titleStatus(groups(SOLO)), { kind: 'champion', team: 'azul', via: 'table' });
});

test('2 empatados em pontos -> needsDecider extra', () => {
  const st = titleStatus(groups(TWO));
  assert.equal(st.kind, 'needsDecider');
  assert.equal(st.deciderKind, 'extra');
  assert.deepEqual(set(st.teams), ['azul', 'verde']);
});

test('3 empatados com SG distintos -> final dos 2 melhores', () => {
  const st = titleStatus(groups(THREE));
  assert.equal(st.kind, 'needsDecider');
  assert.equal(st.deciderKind, 'final');
  assert.deepEqual(st.teams, ['azul', 'verde']);
});

test('3 empatados, 2º/3º iguais em SG e GP -> needsDraw slots 1; sorteio resolve', () => {
  let s = groups(THREE_TIE);
  const st = titleStatus(s);
  assert.equal(st.kind, 'needsDraw');
  assert.equal(st.slots, 1);
  assert.deepEqual(set(st.tied), ['verde', 'vermelho']);
  s = run(s, { type: 'drawLots', picked: ['vermelho'] });
  const after = titleStatus(s);
  assert.equal(after.kind, 'needsDecider');
  assert.equal(after.deciderKind, 'final');
  assert.deepEqual(set(after.teams), ['azul', 'vermelho']);
});

test('4 empatados: desempate por GP; totalmente iguais pedem sorteio de 2', () => {
  const st = titleStatus(groups(FOUR_GP));
  assert.equal(st.kind, 'needsDecider');
  assert.equal(st.deciderKind, 'final');
  assert.deepEqual(set(st.teams), ['branco', 'vermelho']);

  let s = groups(FOUR_FLAT);
  const d = titleStatus(s);
  assert.equal(d.kind, 'needsDraw');
  assert.equal(d.slots, 2);
  assert.equal(d.tied.length, 4);
  s = run(s, { type: 'drawLots', picked: ['azul', 'verde'] });
  const f = titleStatus(s);
  assert.equal(f.kind, 'needsDecider');
  assert.deepEqual(set(f.teams), ['azul', 'verde']);
});

test('drawLots valida picked e só vale em needsDraw', () => {
  const s = groups(THREE_TIE);
  const bad = (picked) => reduce(s, { type: 'drawLots', picked }, NOW);
  for (const picked of [['azul'], ['verde', 'vermelho'], ['verde', 'verde'], []]) {
    const r = bad(picked);
    assert.ok(r.error, JSON.stringify(picked));
    assert.equal(r.state, s);
  }
  const g = groups(TWO);
  const r = reduce(g, { type: 'drawLots', picked: ['azul'] }, NOW);
  assert.ok(r.error);
  assert.equal(r.state, g);
});

test('sorteio guardado é ignorado se o conjunto empatado mudou', () => {
  let s = run(groups(THREE_TIE), { type: 'drawLots', picked: ['vermelho'] });
  s = { ...s, draw: { tied: ['verde', 'branco'], picked: ['verde'] } };
  assert.equal(titleStatus(s).kind, 'needsDraw');
});

test('createDecider cria extra/final com gk nulo e só quando needsDecider', () => {
  let s = run(groups(TWO), { type: 'createDecider' });
  const m = s.matches.find((x) => x.id === 'extra');
  assert.equal(m.kind, 'extra');
  assert.equal(m.label, 'Jogo Extra');
  assert.deepEqual(set([m.home, m.away]), ['azul', 'verde']);
  assert.deepEqual(m.gk, { home: null, away: null });
  assert.equal(m.status, 'scheduled');
  assert.deepEqual(m.goals, []);
  assert.deepEqual(m.shootout, []);
  assert.equal(m.motm, null);
  assert.deepEqual(titleStatus(s), { kind: 'deciderPending', matchId: 'extra' });
  const again = reduce(s, { type: 'createDecider' }, NOW);
  assert.ok(again.error);
  assert.equal(again.state, s);

  const f = run(groups(THREE), { type: 'createDecider' });
  const fm = f.matches.find((x) => x.id === 'final');
  assert.equal(fm.kind, 'final');
  assert.equal(fm.label, 'Final');

  const early = initialState();
  const r = reduce(early, { type: 'createDecider' }, NOW);
  assert.ok(r.error);
  assert.equal(r.state, early);
  const solo = groups(SOLO);
  assert.ok(reduce(solo, { type: 'createDecider' }, NOW).error);
});

test('decider vencido no tempo -> campeão via extra', () => {
  let s = run(groups(TWO), { type: 'createDecider' });
  const m = s.matches.find((x) => x.id === 'extra');
  s = play(s, 'extra', 1, 0, GK);
  assert.deepEqual(titleStatus(s), { kind: 'champion', team: m.home, via: 'extra' });
});

test('decider da final vencido pelo visitante -> campeão via final', () => {
  let s = run(groups(THREE), { type: 'createDecider' });
  const m = s.matches.find((x) => x.id === 'final');
  s = play(s, 'final', 0, 2, GK);
  assert.deepEqual(titleStatus(s), { kind: 'champion', team: m.away, via: 'final' });
});

test('decider empatado -> penalties', () => {
  let s = run(groups(TWO), { type: 'createDecider' });
  s = play(s, 'extra', 1, 1, GK);
  assert.deepEqual(titleStatus(s), { kind: 'penalties', matchId: 'extra' });
});

test('reopen de jogo de grupo -> inProgress; ao reencerrar mudando o líder -> staleDecider', () => {
  let s = run(groups(TWO), { type: 'createDecider' });
  s = run(s, { type: 'reopen', matchId: 'j6' });
  assert.deepEqual(titleStatus(s), { kind: 'inProgress' });
  const goalId = s.matches.find((m) => m.id === 'j6').goals[0].id;
  s = run(s, { type: 'removeGoal', matchId: 'j6', goalId });
  s = run(s, { type: 'finish', matchId: 'j6' });
  assert.deepEqual(titleStatus(s), { kind: 'staleDecider', matchId: 'extra' });
});

test('decider com kind divergente do esperado é stale', () => {
  // final criada com 3 empatados; depois azul cai e restam 2 líderes (esperado: extra)
  let s = run(groups(THREE), { type: 'createDecider' });
  s = run(s, { type: 'reopen', matchId: 'j6' });
  for (const g of s.matches.find((m) => m.id === 'j6').goals) {
    s = run(s, { type: 'removeGoal', matchId: 'j6', goalId: g.id });
  }
  s = run(s, { type: 'finish', matchId: 'j6' });
  assert.deepEqual(titleStatus(s), { kind: 'staleDecider', matchId: 'final' });
});

test('deleteDecider remove o jogo e limpa draw', () => {
  let s = run(groups(THREE_TIE), { type: 'drawLots', picked: ['vermelho'] });
  s = run(s, { type: 'createDecider' });
  assert.ok(s.matches.some((m) => m.id === 'final'));
  s = run(s, { type: 'deleteDecider' });
  assert.ok(!s.matches.some((m) => m.id === 'final'));
  assert.equal(s.draw, null);
  assert.equal(titleStatus(s).kind, 'needsDraw');
  const r = reduce(s, { type: 'deleteDecider' }, NOW);
  assert.ok(r.error);
  assert.equal(r.state, s);
  // só draw existente também pode ser limpo
  const d = run(groups(THREE_TIE), { type: 'drawLots', picked: ['vermelho'] });
  assert.equal(run(d, { type: 'deleteDecider' }).draw, null);
});

test('times do decider vêm sempre na ordem da classificação (sem sorteio e com sorteio)', async () => {
  const { standings } = await import('../src/standings.js');
  const order = (s, teams) => standings(s).map((r) => r.team).filter((t) => teams.includes(t));
  for (const sc of [TWO, THREE, FOUR_GP]) {
    const st = titleStatus(groups(sc));
    assert.deepEqual(st.teams, order(groups(sc), st.teams));
  }
  const s = run(groups(THREE_TIE), { type: 'drawLots', picked: ['vermelho'] });
  const st = titleStatus(s);
  assert.deepEqual(st.teams, order(s, st.teams));
  assert.deepEqual(st.teams, order(s, ['azul', 'vermelho']));
});

test('decider existente com sorteio pendente -> staleDecider', () => {
  let s = run(groups(THREE_TIE), { type: 'drawLots', picked: ['vermelho'] });
  s = run(s, { type: 'createDecider' });
  s = { ...s, draw: null }; // sorteio invalidado: voltaria a pedir sorteio
  assert.deepEqual(titleStatus(s), { kind: 'staleDecider', matchId: 'final' });
});
