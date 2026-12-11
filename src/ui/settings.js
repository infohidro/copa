// Tela de Configurações: backup, restauração e zerar a Copa.
import { exportBackup, parseBackup, shareBackup } from '../storage.js';
import { h } from './dom.js';

const APP_VERSION = 1;

export function renderSettings(state, root, ctx) {
  const onExport = async () => {
    try {
      await shareBackup(state);
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      ctx.toast('Não foi possível exportar o backup.', { error: true });
    }
  };

  const fileInput = h('input', {
    type: 'file', accept: 'application/json,.json', hidden: true, 'aria-label': 'Arquivo de backup',
  });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    let text;
    try { text = await file.text(); } catch { ctx.toast('Não foi possível ler o arquivo.', { error: true }); return; }
    const parsed = parseBackup(text);
    if (parsed.error) { ctx.toast(parsed.error, { error: true }); return; }
    if (!(await ctx.confirmAction('Substituir todos os dados pelo backup?', { confirmLabel: 'Substituir', danger: true }))) return;
    const res = ctx.dispatch({ type: 'import', state: parsed.state });
    if (res && !res.error) ctx.toast('Backup restaurado.');
  });

  const onReset = async () => {
    if (!(await ctx.confirmAction('Zerar a Copa?', { confirmLabel: 'Continuar' }))) return;
    if (!(await ctx.confirmAction('Tem certeza? Isso apaga todos os jogos e prêmios.', { confirmLabel: 'Zerar tudo', danger: true }))) return;
    const res = ctx.dispatch({ type: 'reset' });
    if (res && !res.error) { ctx.navigate('#/'); ctx.toast('Copa zerada.'); }
  };

  root.replaceChildren(
    h('h1', {}, 'Configurações'),
    h('div', { class: 'panel' },
      h('h2', {}, 'Backup'),
      h('p', { class: 'muted' }, 'Guarde uma cópia dos dados da Copa em arquivo.'),
      h('div', { class: 'stack' },
        h('button', { type: 'button', class: 'btn-primary btn-block', onclick: onExport }, 'Exportar backup'),
        h('button', { type: 'button', class: 'btn-block', onclick: () => fileInput.click() }, 'Importar backup'),
        fileInput)),
    h('div', { class: 'panel' },
      h('h2', {}, 'Zona de perigo'),
      h('button', { type: 'button', class: 'btn-danger btn-block', onclick: onReset }, 'Zerar Copa')),
    h('p', { class: 'muted version' }, `Versão ${APP_VERSION}`));
}
