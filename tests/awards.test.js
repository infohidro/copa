import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState, reduce, rosterFor } from '../src/state.js';
import { motmCandidates, motmWinners, craqueBlocked, awardWarnings } from '../src/awards.js';

const T0 = 1000000;
const get = (s, id) => s.matches.find((m) => m.id === id);
const run = (s, a) => {
  const r = reduce(s, a, T0);
  assert.equal(r.error, undefined, r.error);
  return r.state;
};
// joga e encerra um jogo; goals = [[teamId, playerId], ...]
const play = (s, id, goals = []) => {
  s = run(s, { type: 'start', matchId: id });
  for (const [team, playerId] of goals) s = run(s, { type: 'goal', matchId: id, team, playerId });
  return run(s, { type: 'finish', matchId: id });
};
const pl = (s, id, side, i = 0) => rosterFor(get(s, id), side)[i];

test('candidato fica bloqueado após ser melhor de outro jogo; mesmo jogo não bloqueia', () => {
  let s = play(initialState(), 'j1');
  const p = pl(s, 'j1', 'home');
  s = run(s, { type: 'setMotm', matchId: 'j1', playerId: p });
  assert.deepEqual(motmWinners(s), [p]);
  assert.deepEqual(motmWinners(s, 'j1'), []);
  // no próprio jogo: não bloqueado, e trocar é permitido
  assert.equal(motmCandidates(s, 'j1').find((c) => c.playerId === p).blocked, false);
  s = run(s, { type: 'setMotm', matchId: 'j1', playerId: pl(s, 'j1', 'home', 1) });
  s = run(s, { type: 'setMotm', matchId: 'j1', playerId: p });
  // jogo seguinte com o mesmo time: bloqueado
  s = play(s, 'j3');
  const j5 = play(s, 'j5');
  const cand = motmCandidates(j5, 'j5');
  const verde = cand.find((c) => c.playerId === p);
  assert.ok(verde.blocked);
  const r = reduce(j5, { type: 'setMotm', matchId: 'j5', playerId: p }, T0);
  assert.equal(r.error, 'Esse jogador já foi o melhor de outra partida.');
  assert.equal(r.state, j5);
  assert.equal(run(j5, { type: 'setMotm', matchId: 'j5', playerId: null }).matches.length, 6);
});

test('motmCandidates inclui goleiros dos dois lados e [] para jogo desconhecido', () => {
  const s = initialState();
  const ids = motmCandidates(s, 'j1').map((c) => c.playerId);
  assert.ok(ids.includes('gk-mario') && ids.includes('gk-heitor'));
  assert.deepEqual(motmCandidates(s, 'nope'), []);
});

test('craque igual ao artilheiro é recusado; empatados bloqueiam ambos', () => {
  let s = initialState();
  const a = pl(s, 'j1', 'home');
  const b = pl(s, 'j1', 'away');
  s = play(s, 'j1', [['verde', a], ['branco', b]]);
  assert.ok(craqueBlocked(s, a) && craqueBlocked(s, b));
  for (const id of [a, b]) {
    const r = reduce(s, { type: 'setAward', award: 'craque', playerId: id }, T0);
    assert.equal(r.error, 'O artilheiro não pode ser o Craque da Copa.');
    assert.equal(r.state, s);
  }
  const c = pl(s, 'j1', 'home', 1);
  s = run(s, { type: 'setAward', award: 'craque', playerId: c });
  assert.equal(s.awards.craque, c);
  s = run(s, { type: 'setAward', award: 'craque', playerId: null });
  assert.equal(s.awards.craque, null);
});

test('reabrir e marcar gol faz o craque virar artilheiro: aviso e craque mantido', () => {
  let s = play(initialState(), 'j1', [['verde', pl(initialState(), 'j1', 'home')]]);
  const c = pl(s, 'j1', 'home', 1);
  s = run(s, { type: 'setAward', award: 'craque', playerId: c });
  assert.deepEqual(awardWarnings(s), []);
  s = run(s, { type: 'reopen', matchId: 'j1' });
  s = run(s, { type: 'goal', matchId: 'j1', team: 'verde', playerId: c });
  assert.equal(s.awards.craque, c);
  assert.deepEqual(awardWarnings(s), ['O Craque escolhido agora é artilheiro — o regulamento não permite.']);
});

test('setAward goleiro só aceita gk-*; prêmio inválido e jogador inexistente falham', () => {
  const s = initialState();
  assert.ok(reduce(s, { type: 'setAward', award: 'goleiro', playerId: pl(s, 'j1', 'home') }, T0).error);
  assert.equal(run(s, { type: 'setAward', award: 'goleiro', playerId: 'gk-mario' }).awards.goleiro, 'gk-mario');
  assert.ok(reduce(s, { type: 'setAward', award: 'puskas', playerId: null }, T0).error);
  assert.ok(reduce(s, { type: 'setAward', award: 'craque', playerId: 'zzz' }, T0).error);
});

test('setPuskas valida jogador e nota (trim, máx 140)', () => {
  const s = initialState();
  const p = pl(s, 'j1', 'home');
  const t = run(s, { type: 'setPuskas', playerId: p, note: '  de bicicleta ' });
  assert.deepEqual(t.awards.puskas, { playerId: p, note: 'de bicicleta' });
  assert.ok(reduce(s, { type: 'setPuskas', playerId: 'zzz', note: '' }, T0).error);
  assert.ok(reduce(s, { type: 'setPuskas', playerId: p, note: 'x'.repeat(141) }, T0).error);
  assert.equal(run(s, { type: 'setPuskas', playerId: null, note: 'x'.repeat(140) }).awards.puskas.note.length, 140);
});
