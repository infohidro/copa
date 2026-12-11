import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const block = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
const assets = block ? [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];

test('sw.js lista ASSETS', () => {
  assert.ok(assets.length > 0);
});

test('todo arquivo listado em ASSETS existe', () => {
  for (const a of assets) {
    const p = a === './' ? 'index.html' : a.replace(/^\.\//, '');
    assert.ok(existsSync(join(root, p)), `ausente: ${a}`);
  }
});

test('todo módulo de src/ e src/ui/ está em ASSETS', () => {
  for (const dir of ['src', 'src/ui']) {
    for (const f of readdirSync(join(root, dir)).filter((n) => n.endsWith('.js'))) {
      assert.ok(assets.includes(`./${dir}/${f}`), `faltando no cache offline: ./${dir}/${f}`);
    }
  }
});
