import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newClock, startClock, pauseClock, resumeClock,
  elapsedMs, minuteOf, formatClock, isOvertime, MATCH_MS,
} from '../src/clock.js';

test('newClock is all null/zero and elapsed 0', () => {
  assert.deepEqual(newClock(), { startedAt: null, pausedAt: null, pausedMs: 0 });
  assert.equal(elapsedMs(newClock(), 5000), 0);
});

test('running clock counts from start', () => {
  const c = startClock(newClock(), 1000);
  assert.equal(elapsedMs(c, 61000), 60000);
});

test('paused clock is frozen at pausedAt', () => {
  const c = pauseClock(startClock(newClock(), 1000), 61000);
  assert.equal(elapsedMs(c, 999999), 60000);
});

test('resume adds pause duration to pausedMs', () => {
  let c = pauseClock(startClock(newClock(), 1000), 61000);
  c = resumeClock(c, 100000);
  assert.equal(c.pausedAt, null);
  assert.equal(c.pausedMs, 39000);
  assert.equal(elapsedMs(c, 110000), 70000);
});

test('two pauses accumulate', () => {
  let c = startClock(newClock(), 0);
  c = resumeClock(pauseClock(c, 10000), 20000);
  c = resumeClock(pauseClock(c, 30000), 50000);
  assert.equal(c.pausedMs, 30000);
  assert.equal(elapsedMs(c, 60000), 30000);
});

test('transitions are immutable and idempotent', () => {
  const c = startClock(newClock(), 1000);
  const p = pauseClock(c, 2000);
  assert.equal(c.pausedAt, null);
  assert.equal(pauseClock(p, 3000), p);
  assert.equal(resumeClock(c, 3000), c);
  assert.equal(startClock(c, 9000), c);
  const n = newClock();
  assert.equal(pauseClock(n, 5), n);
  assert.equal(resumeClock(n, 5), n);
});

test('survives JSON round-trip', () => {
  const c = pauseClock(startClock(newClock(), 1000), 61000);
  assert.equal(elapsedMs(JSON.parse(JSON.stringify(c)), 500000), 60000);
});

test('formatClock', () => {
  assert.equal(formatClock(462000), '07:42');
  assert.equal(formatClock(720000), '12:00');
  assert.equal(formatClock(783000), '13:03');
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(-5), '00:00');
});

test('minuteOf and isOvertime', () => {
  assert.equal(minuteOf(30000), 1);
  assert.equal(minuteOf(60000), 2);
  assert.equal(MATCH_MS, 720000);
  assert.equal(isOvertime(719999), false);
  assert.equal(isOvertime(720000), true);
});
