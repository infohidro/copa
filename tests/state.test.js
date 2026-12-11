import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STATE_VERSION, initialState, reduce, score, liveMatch, getPlayer, rosterFor, newId,
} from '../src/state.js';

const T0 = 1000000;
const get = (s, id) => s.matches.find((m) => m.id === id);
const run = (s, a, now = T0) => {
  const r = reduce(s, a, now);
  assert.equal(r.error, undefined, r.error);
  return r.state;
};
const live1 = () => run(initialState(), { type: 'start', matchId: 'j1' });

test('initialState has 6 scheduled fixtures', () => {
  const s = initialState();
  assert.equal(s.version, STATE_VERSION);
  assert.equal(s.matches.length, 6);
  assert.ok(s.matches.every((m) => m.status === 'scheduled' && m.kind === 'group'
    && m.motm === null && m.shootout.length === 0 && m.goals.length === 0));
  assert.equal(s.draw, null);
  assert.deepEqual(s.awards, { craque: null, puskas: { playerId: null, note: '' }, goleiro: null });
});

test('start sets live and clock; second live match is refused', () => {
  const s = live1();
  assert.equal(get(s, 'j1').status, 'live');
  assert.equal(get(s, 'j1').clock.startedAt, T0);
  assert.equal(liveMatch(s).id, 'j1');
  const r = reduce(s, { type: 'start', matchId: 'j2' }, T0);
  assert.ok(r.error);
  assert.equal(r.state, s);
});

test('start of non-group match requires two distinct valid goalkeepers', () => {
  const s = initialState();
  const extra = { ...s, matches: [...s.matches, { ...get(s, 'j1'), id: 'x1', kind: 'extra', gk: { home: null, away: null } }] };
  assert.ok(reduce(extra, { type: 'start', matchId: 'x1' }, T0).error);
  assert.ok(reduce(extra, { type: 'start', matchId: 'x1', gk: { home: 'gk-mario', away: 'gk-mario' } }, T0).error);
  assert.ok(reduce(extra, { type: 'start', matchId: 'x1', gk: { home: 'gk-mario', away: 'nope' } }, T0).error);
  const ok = run(extra, { type: 'start', matchId: 'x1', gk: { home: 'gk-mario', away: 'gk-heitor' } });
  assert.deepEqual(get(ok, 'x1').gk, { home: 'gk-mario', away: 'gk-heitor' });
});

test('unknown match and unknown action give errors', () => {
  const s = initialState();
  assert.ok(reduce(s, { type: 'start', matchId: 'zz' }, T0).error);
  const r = reduce(s, { type: 'bogus' }, T0);
  assert.ok(r.error);
  assert.equal(r.state, s);
});

test('goal on non-live match is refused', () => {
  const s = initialState();
  const r = reduce(s, { type: 'goal', matchId: 'j1', team: 'verde', playerId: 'verde-caio', ownGoal: false }, T0);
  assert.ok(r.error);
  assert.equal(r.state, s);
});

test('goal at 90s counts and is in minute 2', () => {
  const s = run(live1(), { type: 'goal', matchId: 'j1', team: 'verde', playerId: 'verde-caio', ownGoal: false }, T0 + 90000);
  assert.deepEqual(score(get(s, 'j1')), { home: 1, away: 0 });
  assert.equal(get(s, 'j1').goals[0].minute, 2);
  assert.ok(get(s, 'j1').goals[0].id);
});

test('goal by player outside the roster is refused', () => {
  const s = live1();
  assert.ok(reduce(s, { type: 'goal', matchId: 'j1', team: 'verde', playerId: 'branco-valmir', ownGoal: false }, T0).error);
  assert.ok(reduce(s, { type: 'goal', matchId: 'j1', team: 'verde', playerId: 'verde-caio', ownGoal: true }, T0).error);
  assert.ok(reduce(s, { type: 'goal', matchId: 'j1', team: 'azul', playerId: 'azul-rangel', ownGoal: false }, T0).error);
});

test('goalkeeper goal accepted for own side only', () => {
  const s = live1();
  const ok = run(s, { type: 'goal', matchId: 'j1', team: 'verde', playerId: 'gk-mario', ownGoal: false });
  assert.deepEqual(score(get(ok, 'j1')), { home: 1, away: 0 });
  assert.ok(reduce(s, { type: 'goal', matchId: 'j1', team: 'branco', playerId: 'gk-mario', ownGoal: false }, T0).error);
});

test('own goal credits the opponent side', () => {
  const s = run(live1(), { type: 'goal', matchId: 'j1', team: 'branco', playerId: 'verde-caio', ownGoal: true });
  assert.deepEqual(score(get(s, 'j1')), { home: 0, away: 1 });
});

test('removeGoal removes the goal', () => {
  let s = run(live1(), { type: 'goal', matchId: 'j1', team: 'verde', playerId: 'verde-caio', ownGoal: false });
  const goalId = get(s, 'j1').goals[0].id;
  assert.ok(reduce(s, { type: 'removeGoal', matchId: 'j1', goalId: 'nope' }, T0).error);
  s = run(s, { type: 'removeGoal', matchId: 'j1', goalId });
  assert.deepEqual(score(get(s, 'j1')), { home: 0, away: 0 });
});

test('pause/resume only on live; elapsed excludes pause', () => {
  const s0 = initialState();
  assert.ok(reduce(s0, { type: 'pause', matchId: 'j1' }, T0).error);
  let s = live1();
  s = run(s, { type: 'pause', matchId: 'j1' }, T0 + 60000);
  s = run(s, { type: 'resume', matchId: 'j1' }, T0 + 160000);
  assert.equal(get(s, 'j1').clock.pausedMs, 100000);
});

test('finish pauses clock; reopen resumes only if no other live', () => {
  assert.ok(reduce(initialState(), { type: 'finish', matchId: 'j1' }, T0).error);
  assert.ok(reduce(live1(), { type: 'reopen', matchId: 'j1' }, T0).error);
  let s = run(live1(), { type: 'finish', matchId: 'j1' }, T0 + 5000);
  assert.equal(get(s, 'j1').status, 'finished');
  assert.equal(get(s, 'j1').clock.pausedAt, T0 + 5000);
  assert.equal(liveMatch(s), null);
  const blocked = run(s, { type: 'start', matchId: 'j2' }, T0 + 6000);
  assert.ok(reduce(blocked, { type: 'reopen', matchId: 'j1' }, T0 + 7000).error);
  s = run(s, { type: 'reopen', matchId: 'j1' }, T0 + 9000);
  assert.equal(get(s, 'j1').status, 'live');
  assert.equal(get(s, 'j1').clock.pausedAt, null);
  assert.equal(get(s, 'j1').clock.pausedMs, 4000);
});

test('setMotm only on finished match with a roster player', () => {
  const s = live1();
  assert.ok(reduce(s, { type: 'setMotm', matchId: 'j1', playerId: 'verde-caio' }, T0).error);
  const f = run(s, { type: 'finish', matchId: 'j1' }, T0 + 1000);
  assert.ok(reduce(f, { type: 'setMotm', matchId: 'j1', playerId: 'azul-rangel' }, T0).error);
  const m = run(f, { type: 'setMotm', matchId: 'j1', playerId: 'branco-valmir' });
  assert.equal(get(m, 'j1').motm, 'branco-valmir');
  const c = run(m, { type: 'setMotm', matchId: 'j1', playerId: null });
  assert.equal(get(c, 'j1').motm, null);
});

test('helpers: getPlayer, rosterFor, newId', () => {
  assert.deepEqual(getPlayer('verde-caio'), { id: 'verde-caio', name: 'Caio', teamId: 'verde' });
  assert.deepEqual(getPlayer('gk-mario'), { id: 'gk-mario', name: 'Mário', teamId: null });
  assert.equal(getPlayer('xx'), null);
  const r = rosterFor(get(initialState(), 'j1'), 'home');
  assert.equal(r.length, 9);
  assert.ok(r.includes('gk-mario') && r.includes('verde-caio'));
  assert.notEqual(newId(), newId());
});

test('reduce never mutates and state survives JSON round-trip', () => {
  const s = live1();
  const frozen = JSON.stringify(s);
  const a = { type: 'goal', matchId: 'j1', team: 'verde', playerId: 'verde-caio', ownGoal: false };
  const r1 = run(s, a, T0 + 90000);
  assert.equal(JSON.stringify(s), frozen);
  const r2 = run(JSON.parse(frozen), a, T0 + 90000);
  assert.deepEqual(
    { ...r1, matches: r1.matches.map((m) => ({ ...m, goals: m.goals.map(({ id, ...g }) => g) })) },
    { ...r2, matches: r2.matches.map((m) => ({ ...m, goals: m.goals.map(({ id, ...g }) => g) })) },
  );
  assert.deepEqual(JSON.parse(JSON.stringify(r1)), r1);
});

test('import replaces the whole state; invalid input is rejected', () => {
  const base = live1();
  const other = run(initialState(), { type: 'start', matchId: 'j2' });
  const r = reduce(base, { type: 'import', state: other }, T0);
  assert.equal(r.error, undefined);
  assert.deepEqual(r.state, other);
  for (const bad of [null, 'x', [], {}, { version: 99, matches: [] }, { version: STATE_VERSION }, { version: STATE_VERSION, matches: {} }]) {
    const e = reduce(base, { type: 'import', state: bad }, T0);
    assert.equal(e.error, 'Backup inválido.');
    assert.equal(e.state, base);
  }
});

test('reset returns the initial state', () => {
  const s = run(live1(), { type: 'goal', matchId: 'j1', team: 'verde', playerId: 'verde-caio', ownGoal: false }, T0 + 5000);
  const r = reduce(s, { type: 'reset' }, T0);
  assert.equal(r.error, undefined);
  assert.deepEqual(r.state, initialState());
});

test('import rejects states with missing or garbled awards/draw', () => {
  const base = initialState();
  const bads = [
    (() => { const s = initialState(); delete s.awards; return s; })(),
    { ...initialState(), awards: 'x' },
    { ...initialState(), awards: { craque: null } },
    { ...initialState(), draw: 5 },
    (() => { const s = initialState(); delete s.draw; return s; })(),
  ];
  for (const bad of bads) assert.equal(reduce(base, { type: 'import', state: bad }, T0).error, 'Backup inválido.');
});

test('removeGoal is refused on a decider whose shootout has kicks', () => {
  const s = initialState();
  const base = get(s, 'j1');
  const dec = { ...base, id: 'x1', kind: 'extra', status: 'finished',
    goals: [{ id: 'g1', team: base.home, playerId: 'p', ownGoal: false, minute: 1 }],
    shootout: [{ id: 'k1' }] };
  const st = { ...s, matches: [...s.matches, dec] };
  const r = reduce(st, { type: 'removeGoal', matchId: 'x1', goalId: 'g1' }, T0);
  assert.equal(r.error, 'Apague os pênaltis antes de alterar os gols.');
  assert.equal(r.state, st);
});
