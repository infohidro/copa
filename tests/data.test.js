import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS, GOALKEEPERS, FIXTURES } from '../src/data.js';

const CAPTAINS = {
  vermelho: 'Julmar',
  azul: 'Rodrigo',
  verde: 'Jean',
  branco: 'Rafael Tiquinho',
};

test('há 4 times com 8 jogadores e exatamente 1 capitão cada', () => {
  assert.deepEqual(TEAMS.map((t) => t.id), ['vermelho', 'azul', 'verde', 'branco']);
  for (const team of TEAMS) {
    assert.equal(team.players.length, 8, team.id);
    const captains = team.players.filter((p) => p.captain);
    assert.equal(captains.length, 1, team.id);
    assert.equal(captains[0].name, CAPTAINS[team.id]);
  }
});

test('times têm nome e cor', () => {
  for (const team of TEAMS) {
    assert.match(team.color, /^#[0-9a-f]{6}$/i);
    assert.equal(team.name.toLowerCase(), team.id);
  }
});

test('ids de jogadores e goleiros são únicos e prefixados pelo time', () => {
  const ids = [
    ...TEAMS.flatMap((t) => t.players.map((p) => p.id)),
    ...GOALKEEPERS.map((g) => g.id),
  ];
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 32 + 4);
  for (const t of TEAMS) {
    for (const p of t.players) assert.ok(p.id.startsWith(`${t.id}-`), p.id);
  }
  assert.deepEqual(GOALKEEPERS.map((g) => g.id), ['gk-angelo', 'gk-robson', 'gk-mario', 'gk-heitor']);
});

test('FIXTURES na ordem da spec', () => {
  const simple = FIXTURES.map((f) => [f.id, f.label, f.home, f.away, f.gk.home, f.gk.away]);
  assert.deepEqual(simple, [
    ['j1', '1º Jogo', 'verde', 'branco', 'gk-mario', 'gk-heitor'],
    ['j2', '2º Jogo', 'azul', 'vermelho', 'gk-angelo', 'gk-robson'],
    ['j3', '3º Jogo', 'azul', 'verde', 'gk-heitor', 'gk-robson'],
    ['j4', '4º Jogo', 'vermelho', 'branco', 'gk-angelo', 'gk-mario'],
    ['j5', '5º Jogo', 'vermelho', 'verde', 'gk-heitor', 'gk-angelo'],
    ['j6', '6º Jogo', 'azul', 'branco', 'gk-mario', 'gk-robson'],
  ]);
});

test('todo par de times se enfrenta uma vez e cada time joga 3 vezes', () => {
  const pairs = FIXTURES.map((f) => [f.home, f.away].sort().join('x'));
  assert.equal(new Set(pairs).size, 6);
  for (const t of TEAMS) {
    const games = FIXTURES.filter((f) => f.home === t.id || f.away === t.id);
    assert.equal(games.length, 3, t.id);
  }
});

test('cada goleiro defende cada time no máximo uma vez e nunca duas vezes no mesmo jogo', () => {
  const seen = new Set();
  for (const f of FIXTURES) {
    assert.notEqual(f.gk.home, f.gk.away, f.id);
    for (const [gk, team] of [[f.gk.home, f.home], [f.gk.away, f.away]]) {
      const key = `${gk}:${team}`;
      assert.ok(!seen.has(key), key);
      seen.add(key);
    }
  }
});
