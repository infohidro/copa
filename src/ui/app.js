// Shell da UI: estado, dispatch, rotas por hash, toast e diálogo de confirmação.
import { loadState, saveState } from '../storage.js';
import { reduce } from '../state.js';
import { renderGames } from './games.js';

let state = loadState();

const placeholder = (title) => (_state, root) => {
  const h1 = document.createElement('h1');
  h1.textContent = title;
  const p = document.createElement('p');
  p.className = 'placeholder';
  p.textContent = 'Em construção';
  root.replaceChildren(h1, p);
};

// Tarefas 10-11: trocar cada placeholder por um import de ./match.js, table.js, awards.js, settings.js.
const routes = {
  games: renderGames,
  match: placeholder('Jogo'),
  table: placeholder('Tabela'),
  awards: placeholder('Prêmios'),
  config: placeholder('Configurações'),
};

function parseRoute() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const parts = hash.split('/').filter(Boolean);
  if (parts[0] === 'jogo' && parts[1]) return { name: 'match', tab: 'games', param: decodeURIComponent(parts[1]) };
  if (parts[0] === 'tabela') return { name: 'table', tab: 'table' };
  if (parts[0] === 'premios') return { name: 'awards', tab: 'awards' };
  if (parts[0] === 'config') return { name: 'config', tab: 'config' };
  return { name: 'games', tab: 'games' };
}

export function render() {
  const route = parseRoute();
  const root = document.getElementById('app');
  for (const a of document.querySelectorAll('#nav a')) {
    a.classList.toggle('active', a.dataset.tab === route.tab);
  }
  try {
    routes[route.name](state, root, ctx, route.param);
  } catch (e) {
    console.error(e);
    root.textContent = 'Erro ao exibir a tela.';
  }
}

let toastTimer;
export function toast(msg, { error = false } = {}) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.toggle('error', error);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}

export function dispatch(action) {
  const res = reduce(state, action, Date.now());
  if (res.error) {
    toast(res.error, { error: true });
    return res;
  }
  state = res.state;
  saveState(state);
  render();
  return res;
}

export function navigate(path) {
  location.hash = path.startsWith('#') ? path : `#${path}`;
}

export function confirmAction(msg, { confirmLabel = 'Confirmar', danger = false } = {}) {
  return new Promise((resolve) => {
    const root = document.getElementById('dialog-root');
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML = '<div class="dialog" role="alertdialog" aria-modal="true"><p></p><div class="row"><button type="button" data-no>Cancelar</button><button type="button" data-yes></button></div></div>';
    overlay.querySelector('p').textContent = msg;
    const yes = overlay.querySelector('[data-yes]');
    yes.textContent = confirmLabel;
    yes.className = danger ? 'btn-danger' : 'btn-primary';
    const done = (v) => { overlay.remove(); resolve(v); };
    yes.addEventListener('click', () => done(true));
    overlay.querySelector('[data-no]').addEventListener('click', () => done(false));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) done(false); });
    root.append(overlay);
    overlay.querySelector('[data-no]').focus();
  });
}

const ctx = { dispatch, confirmAction, navigate, toast };

window.addEventListener('hashchange', render);
render();
