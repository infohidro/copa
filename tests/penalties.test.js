import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, reduce } from '../src/state.js';
import { titleStatus } from '../src/title.js';
import { shootoutResult } from '../src/penalties.js';

const NOW = 1_000_000;
const PLAYER = { vermelho: 'vermelho-matheus', azul: 'azul-rangel', verde: 'verde-caio', branco: 'branco-valmir' };
const run = (s, a) => { const r = reduce(s, a, NOW); assert.equal(r.error, undefined, r.error); return r.state; };
const GK = { home: 'gk-angelo', away: 'gk-robson' };

function play(state, matchId, h, a, gk) {
  const m0 = state.matches.find((m) => m.id === matchId);
  let s = run(state, { type: 'start', matchId, ...(gk ? { gk } : {}) });
  for (let i = 0; i < h; i++) s = run(s, { type: 'goal', matchId, team: m0.home, playerId: PLAYER[m0.home] });
  for (let i = 0; i < a; i++) s = run(s, { type: 'goal', matchId, team: m0.away, playerId: PLAYER[m0.away] });
  return run(s, { type: 'finish', matchId });
}
const groups = (scores) => scores.reduce((s, [h, a], i) => play(s, `j${i + 1}`, h, a), initialState());
const TWO = [[1, 0], [1, 0], [0, 0], [0, 0], [0, 1], [1, 0]]; // azul e verde 7 pts

// Extra empatado 1x1 (home/away vêm do estado).
function tiedExtra() {
  let s = run(groups(TWO), { type: 'createDecider' });
  s = play(s, 'extra', 1, 1, GK);
  return s;
}
const extra = (s) => s.matches.find((m) => m.id === 'extra');
const kick = (s, scored, side) => {
  const m = extra(s);
  const team = side || shootoutResult(m).nextTeam;
  return run(s, { type: 'kick', matchId: 'extra', team, playerId: PLAYER[team], scored });
};
// pattern: lista alternada de booleans começando pelo home
const kicks = (s, pattern) => pattern.reduce((acc, sc) => kick(acc, sc), s);

test('sem cobranças: 0x0, não done, começa pelo home', () => {
  const s = tiedExtra();
  const m = extra(s);
  assert.deepEqual(shootoutResult(m), { home: 0, away: 0, done: false, winner: null, nextTeam: m.home });
});

test('nextTeam alterna a cada cobrança', () => {
  let s = tiedExtra();
  const m = extra(s);
  s = kick(s, true);
  assert.equal(shootoutResult(extra(s)).nextTeam, m.away);
  s = kick(s, false);
  assert.equal(shootoutResult(extra(s)).nextTeam, m.home);
});

test('3x0 após 3 cobranças de cada -> done (adversário não alcança)', () => {
  let s = tiedExtra();
  s = kicks(s, [true, false, true, false, true]);
  assert.equal(shootoutResult(extra(s)).done, false); // 3x0, away ainda tem 3 restantes? 0+3 >= 3
  s = kick(s, false);
  const r = shootoutResult(extra(s));
  assert.deepEqual([r.home, r.away, r.done, r.winner], [3, 0, true, extra(s).home]);
});

test('5x4 após 5 cobranças de cada -> done', () => {
  let s = tiedExtra();
  s = kicks(s, [true, true, true, true, true, true, true, true, true, false]);
  const r = shootoutResult(extra(s));
  assert.deepEqual([r.home, r.away, r.done, r.winner], [5, 4, true, extra(s).home]);
});

test('4x4 após 5 cobranças de cada -> não done', () => {
  let s = tiedExtra();
  s = kicks(s, [true, true, true, true, true, true, true, true, false, false]);
  const r = shootoutResult(extra(s));
  assert.deepEqual([r.home, r.away, r.done, r.winner], [4, 4, false, null]);
});

test('morte súbita: 5x5, 6x5 só termina após o par completo', () => {
  let s = tiedExtra();
  s = kicks(s, [true, true, true, true, true, true, true, true, true, true]); // 5x5
  assert.equal(shootoutResult(extra(s)).done, false);
  s = kick(s, true); // home 6
  assert.equal(shootoutResult(extra(s)).done, false);
  s = kick(s, false); // away erra -> 6x5
  const r = shootoutResult(extra(s));
  assert.deepEqual([r.home, r.away, r.done, r.winner], [6, 5, true, extra(s).home]);
});

test('morte súbita: par igual continua; away vence', () => {
  let s = tiedExtra();
  s = kicks(s, [true, true, true, true, true, true, true, true, true, true, true, true]); // 6x6
  assert.equal(shootoutResult(extra(s)).done, false);
  s = kicks(s, [false, true]);
  const r = shootoutResult(extra(s));
  assert.equal(r.done, true);
  assert.equal(r.winner, extra(s).away);
});

test('kick fora da vez -> erro e mesmo estado', () => {
  const s = tiedExtra();
  const m = extra(s);
  const r = reduce(s, { type: 'kick', matchId: 'extra', team: m.away, playerId: PLAYER[m.away], scored: true }, NOW);
  assert.ok(r.error);
  assert.equal(r.state, s);
});

test('kick valida jogador (elenco + goleiro do lado) e id', () => {
  const s = tiedExtra();
  const m = extra(s);
  const bad = reduce(s, { type: 'kick', matchId: 'extra', team: m.home, playerId: PLAYER[m.away], scored: true }, NOW);
  assert.ok(bad.error);
  assert.equal(bad.state, s);
  const gk = run(s, { type: 'kick', matchId: 'extra', team: m.home, playerId: GK.home, scored: false });
  const k = extra(gk).shootout[0];
  assert.deepEqual([k.team, k.playerId, k.scored], [m.home, GK.home, false]);
  assert.equal(typeof k.id, 'string');
  assert.ok(k.id.length > 0);
});

test('kick só em decider encerrado e empatado', () => {
  const g = groups(TWO);
  const noDecider = reduce(g, { type: 'kick', matchId: 'j1', team: 'verde', playerId: PLAYER.verde, scored: true }, NOW);
  assert.ok(noDecider.error);
  let s = run(g, { type: 'createDecider' });
  const sched = reduce(s, { type: 'kick', matchId: 'extra', team: extra(s).home, playerId: PLAYER[extra(s).home], scored: true }, NOW);
  assert.ok(sched.error);
  s = play(s, 'extra', 1, 0, GK);
  const won = reduce(s, { type: 'kick', matchId: 'extra', team: extra(s).home, playerId: PLAYER[extra(s).home], scored: true }, NOW);
  assert.ok(won.error);
  assert.equal(won.state, s);
});

test('kick recusado quando a disputa já terminou', () => {
  let s = tiedExtra();
  s = kicks(s, [true, false, true, false, true, false]); // 3x0 done
  const m = extra(s);
  const r = reduce(s, { type: 'kick', matchId: 'extra', team: m.home, playerId: PLAYER[m.home], scored: true }, NOW);
  assert.ok(r.error);
  assert.equal(r.state, s);
});

test('removeKick remove por id; id inexistente -> erro', () => {
  let s = tiedExtra();
  s = kicks(s, [true, false]);
  const [k1, k2] = extra(s).shootout;
  s = run(s, { type: 'removeKick', matchId: 'extra', kickId: k2.id });
  assert.deepEqual(extra(s).shootout.map((k) => k.id), [k1.id]);
  const r = reduce(s, { type: 'removeKick', matchId: 'extra', kickId: 'nope' }, NOW);
  assert.ok(r.error);
  assert.equal(r.state, s);
});

test('removeKick reabre a disputa encerrada', () => {
  let s = tiedExtra();
  s = kicks(s, [true, false, true, false, true, false]);
  assert.equal(shootoutResult(extra(s)).done, true);
  const last = extra(s).shootout.at(-1);
  s = run(s, { type: 'removeKick', matchId: 'extra', kickId: last.id });
  assert.equal(shootoutResult(extra(s)).done, false);
});

test('titleStatus: penalties até done, depois champion via penalties', () => {
  let s = tiedExtra();
  assert.deepEqual(titleStatus(s), { kind: 'penalties', matchId: 'extra' });
  s = kicks(s, [false, true, false, true, false, true]); // away vence 3x0
  assert.deepEqual(titleStatus(s), { kind: 'champion', team: extra(s).away, via: 'penalties' });
});

test('reopen de decider com cobranças é recusado; sem cobranças funciona', () => {
  let s = tiedExtra();
  const free = run(s, { type: 'reopen', matchId: 'extra' });
  assert.equal(free.matches.find((m) => m.id === 'extra').status, 'live');
  s = kick(s, true);
  const r = reduce(s, { type: 'reopen', matchId: 'extra' }, NOW);
  assert.equal(r.error, 'Apague os pênaltis antes de reabrir.');
  assert.equal(r.state, s);
});
