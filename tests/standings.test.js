import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialState } from '../src/state.js';
import { standings, topScorers, artilheiros } from '../src/standings.js';

// Monta estado com jogos {id: [status, kind, [golsHome, golsAway]]}; gols com ids de jogadores reais.
const P = { vermelho: 'vermelho-matheus', azul: 'azul-rangel', verde: 'verde-caio', branco: 'branco-valmir' };
function build(spec) {
  const s = initialState();
  s.matches = s.matches.map((m) => {
    const sp = spec[m.id];
    if (!sp) return m;
    const [status, h, a, extra = {}] = sp;
    const goals = [];
    for (let i = 0; i < h; i++) goals.push({ id: `${m.id}h${i}`, team: m.home, playerId: P[m.home], ownGoal: false, minute: 1 });
    for (let i = 0; i < a; i++) goals.push({ id: `${m.id}a${i}`, team: m.away, playerId: P[m.away], ownGoal: false, minute: 1 });
    return { ...m, status, goals: [...goals, ...(extra.goals || [])], kind: extra.kind || m.kind };
  });
  return s;
}
const row = (t, s) => standings(s).find((r) => r.team === t);

test('sem jogos: 4 times zerados, em ordem de nome', () => {
  const t = standings(initialState());
  assert.equal(t.length, 4);
  assert.deepEqual(t.map((r) => r.team), ['azul', 'branco', 'verde', 'vermelho']);
  assert.ok(t.every((r) => r.P === 0 && r.J === 0));
});

test('vitoria=3, empate=1, derrota=0 e estatisticas', () => {
  const s = build({ j1: ['finished', 2, 0], j2: ['finished', 1, 1] }); // verde 2x0 branco; azul 1x1 vermelho
  assert.deepEqual(row('verde', s), { team: 'verde', P: 3, J: 1, V: 1, E: 0, D: 0, GP: 2, GC: 0, SG: 2 });
  assert.deepEqual(row('branco', s), { team: 'branco', P: 0, J: 1, V: 0, E: 0, D: 1, GP: 0, GC: 2, SG: -2 });
  assert.equal(row('azul', s).P, 1);
  assert.equal(row('vermelho', s).E, 1);
  assert.equal(standings(s)[0].team, 'verde');
});

test('jogo ao vivo nao conta na tabela mas conta na artilharia', () => {
  const s = build({ j1: ['live', 3, 0] });
  assert.equal(row('verde', s).J, 0);
  assert.deepEqual(topScorers(s), [{ playerId: 'verde-caio', goals: 3 }]);
});

test('jogo extra nao conta na tabela', () => {
  const s = build({ j1: ['finished', 1, 0, { kind: 'extra' }] });
  assert.equal(row('verde', s).J, 0);
});

test('gol contra conta no placar e nao na artilharia', () => {
  // j1 verde x branco: branco faz gol contra (verde recebe)
  const own = { goals: [{ id: 'og', team: 'verde', playerId: 'branco-valmir', ownGoal: true, minute: 5 }] };
  const s = build({ j1: ['finished', 0, 0, own] });
  assert.equal(row('verde', s).GP, 1);
  assert.equal(row('verde', s).P, 3);
  assert.deepEqual(topScorers(s), []);
  assert.deepEqual(artilheiros(s), []);
});

test('confronto direto decide 2 times iguais em P/V/SG/GP', () => {
  // azul e verde: P3 V1 SG0 GP2; verde venceu o confronto (j3 azul 1x2 verde).
  const t = build({ j3: ['finished', 1, 2], j1: ['finished', 0, 1], j2: ['finished', 1, 0] });
  const a = row('verde', t); const b = row('azul', t);
  assert.deepEqual([a.P, a.V, a.SG, a.GP], [3, 1, 0, 2]);
  assert.deepEqual([b.P, b.V, b.SG, b.GP], [3, 1, 0, 2]);
  assert.deepEqual(standings(t).map((r) => r.team), ['branco', 'verde', 'azul', 'vermelho']);
});

test('2 iguais sem vantagem no confronto (empate): desempata por nome', () => {
  const t = build({ j3: ['finished', 1, 1] });
  assert.deepEqual(standings(t).slice(0, 2).map((r) => r.team), ['azul', 'verde']);
});

test('3 times iguais em P/V/SG/GP: mini-tabela decide (contra ordem alfabetica)', () => {
  // ciclo: azul 2x0 verde, verde 1x0 vermelho, vermelho 1x0 azul; todos perdem p/ branco.
  // Gerais: P3 V1 SG-2 GP2. Mini: azul +1, vermelho 0, verde -1.
  const t = build({
    j3: ['finished', 2, 0], j5: ['finished', 0, 1], j2: ['finished', 0, 1],
    j1: ['finished', 1, 2], j4: ['finished', 1, 3], j6: ['finished', 0, 3],
  });
  for (const x of ['azul', 'verde', 'vermelho']) {
    const r = row(x, t);
    assert.deepEqual([r.P, r.V, r.SG, r.GP], [3, 1, -2, 2], x);
  }
  assert.deepEqual(standings(t).map((r) => r.team), ['branco', 'azul', 'vermelho', 'verde']);
});

test('topScorers ordena por gols e depois nome; artilheiros devolve empatados no topo', () => {
  const s = build({ j1: ['finished', 2, 0], j2: ['finished', 2, 1] });
  // verde-caio 2, azul-rangel 2, vermelho-matheus 1
  assert.deepEqual(topScorers(s), [
    { playerId: 'verde-caio', goals: 2 },
    { playerId: 'azul-rangel', goals: 2 },
    { playerId: 'vermelho-matheus', goals: 1 },
  ]);
  assert.deepEqual(artilheiros(s), ['verde-caio', 'azul-rangel']);
});

test('topScorers vazio quando ninguem marcou', () => {
  assert.deepEqual(topScorers(initialState()), []);
  assert.deepEqual(artilheiros(initialState()), []);
});
