// Persistência em localStorage e backup em arquivo JSON.
import { initialState, STATE_VERSION, isValidState } from './state.js';

export { isValidState };

export const STORAGE_KEY = 'copa-grand-park-v1';
const APP_ID = 'copa-grand-park';

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export function loadState(storage = globalThis.localStorage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw == null) return initialState();
    const s = JSON.parse(raw);
    if (!isValidState(s)) return initialState();
    return s;
  } catch {
    return initialState();
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function exportBackup(state, now = Date.now()) {
  return JSON.stringify({
    app: APP_ID,
    version: STATE_VERSION,
    exportedAt: new Date(now).toISOString(),
    state,
  });
}

export function parseBackup(text) {
  let env;
  try { env = JSON.parse(text); } catch { return { error: 'Arquivo inválido.' }; }
  if (!isObj(env) || env.app !== APP_ID) return { error: 'Este arquivo não é um backup da Copa.' };
  if (env.version !== STATE_VERSION) return { error: 'Backup de outra versão do app.' };
  const st = env.state;
  if (isObj(st) && st.version !== undefined && st.version !== STATE_VERSION) {
    return { error: 'Backup de outra versão do app.' };
  }
  if (!isObj(st) || !Array.isArray(st.matches)) return { error: 'Backup incompleto.' };
  if (st.version !== STATE_VERSION) return { error: 'Backup de outra versão do app.' };
  if (!isValidState(st)) return { error: 'Backup incompleto.' };
  return { state: st };
}

// Somente navegador.
export async function shareBackup(state) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const name = `copa-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
  const file = new File([exportBackup(state)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'Backup Copa Grand Park' });
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
