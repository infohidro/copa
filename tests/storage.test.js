import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, loadState, saveState, exportBackup, parseBackup } from '../src/storage.js';
import { initialState } from '../src/state.js';

const fake = (init = {}) => {
  const m = { ...init };
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
};

test('round-trip save/load', () => {
  const s = fake();
  const st = initialState();
  st.draw = { x: 1 };
  assert.equal(saveState(st, s), true);
  assert.deepEqual(loadState(s), st);
});

test('load: ausente, lixo, não-objeto, versão errada, matches inválido', () => {
  const init = initialState();
  assert.deepEqual(loadState(fake()), init);
  assert.deepEqual(loadState(fake({ [STORAGE_KEY]: 'lixo{' })), init);
  assert.deepEqual(loadState(fake({ [STORAGE_KEY]: '42' })), init);
  assert.deepEqual(loadState(fake({ [STORAGE_KEY]: 'null' })), init);
  assert.deepEqual(loadState(fake({ [STORAGE_KEY]: JSON.stringify({ version: 2, matches: [] }) })), init);
  assert.deepEqual(loadState(fake({ [STORAGE_KEY]: JSON.stringify({ version: 1, matches: 'x' }) })), init);
});

test('load/save nunca lançam', () => {
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.deepEqual(loadState(bad), initialState());
  assert.equal(saveState(initialState(), bad), false);
});

test('parseBackup erros', () => {
  assert.deepEqual(parseBackup('x'), { error: 'Arquivo inválido.' });
  assert.deepEqual(parseBackup('{}'), { error: 'Este arquivo não é um backup da Copa.' });
  assert.deepEqual(parseBackup(JSON.stringify({ app: 'copa-grand-park', version: 2, state: initialState() })), { error: 'Backup de outra versão do app.' });
  assert.deepEqual(parseBackup(JSON.stringify({ app: 'copa-grand-park', version: 1, state: { version: 2, matches: [] } })), { error: 'Backup de outra versão do app.' });
  assert.deepEqual(parseBackup(JSON.stringify({ app: 'copa-grand-park', version: 1, state: { version: 1 } })), { error: 'Backup incompleto.' });
  assert.deepEqual(parseBackup(JSON.stringify({ app: 'copa-grand-park', version: 1 })), { error: 'Backup incompleto.' });
});

test('exportBackup/parseBackup válido', () => {
  const st = initialState();
  const txt = exportBackup(st, Date.UTC(2026, 5, 1));
  const env = JSON.parse(txt);
  assert.equal(env.app, 'copa-grand-park');
  assert.equal(env.version, 1);
  assert.equal(env.exportedAt, '2026-06-01T00:00:00.000Z');
  assert.deepEqual(parseBackup(txt), { state: st });
});

test('parseBackup e loadState rejeitam estado sem awards', () => {
  const st = initialState();
  delete st.awards;
  const env = JSON.stringify({ app: 'copa-grand-park', version: 1, state: st });
  assert.deepEqual(parseBackup(env), { error: 'Backup incompleto.' });
  assert.deepEqual(loadState(fake({ [STORAGE_KEY]: JSON.stringify(st) })), initialState());
});
