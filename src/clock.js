// Cronômetro por timestamps: puro (sem Date.now), serializável em JSON.
export const MATCH_MS = 720000;

export const newClock = () => ({ startedAt: null, pausedAt: null, pausedMs: 0 });

export function startClock(c, now) {
  if (c.startedAt !== null) return c;
  return { ...c, startedAt: now };
}

export function pauseClock(c, now) {
  if (c.startedAt === null || c.pausedAt !== null) return c;
  return { ...c, pausedAt: now };
}

export function resumeClock(c, now) {
  if (c.pausedAt === null) return c;
  return { ...c, pausedAt: null, pausedMs: c.pausedMs + (now - c.pausedAt) };
}

export function elapsedMs(c, now) {
  if (c.startedAt === null) return 0;
  const end = c.pausedAt !== null ? c.pausedAt : now;
  return Math.max(0, end - c.startedAt - c.pausedMs);
}

export const minuteOf = (ms) => Math.floor(ms / 60000) + 1;

export function formatClock(ms) {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const isOvertime = (ms) => ms >= MATCH_MS;
