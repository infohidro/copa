// Tela de Jogos: faixa do título + cards dos jogos.
import { score } from '../state.js';
import { titleStatus } from '../title.js';
import { h, teamName, teamColor, isLight, teamChip, STATUS } from './dom.js';

function matchCard(m) {
  const s = score(m);
  const stripe = h('div', { class: 'stripe' },
    [m.home, m.away].map((t) => h('i', { class: isLight(teamColor(t)) ? 'light' : '', style: `background:${teamColor(t)}` })));
  return h('a', { class: 'card', href: `#/jogo/${m.id}` },
    h('div', { class: 'card-head' },
      h('span', { class: 'card-label' }, m.label),
      h('span', { class: `badge ${m.status}` }, STATUS[m.status] ?? m.status)),
    stripe,
    h('div', { class: 'card-body' },
      h('div', { class: 'team home' }, teamChip(m.home)),
      m.status === 'scheduled'
        ? h('div', { class: 'score pending' }, 'x')
        : h('div', { class: 'score' }, `${s.home} x ${s.away}`),
      h('div', { class: 'team away' }, teamChip(m.away))));
}

function banner(state, ctx) {
  const st = titleStatus(state);
  const deciderLabel = (kind) => (kind === 'final' ? 'Final' : 'Jogo Extra');
  // Concordância pt-BR: a Final / o Jogo Extra.
  const gen = (kind) => (kind === 'final'
    ? { art: 'a', created: 'criada', tied: 'empatada' }
    : { art: 'o', created: 'criado', tied: 'empatado' });
  const link = (id, text) => h('a', { class: 'btn btn-primary', href: `#/jogo/${id}` }, text);
  switch (st.kind) {
    case 'inProgress':
      return h('div', { class: 'banner subtle' }, h('p', {}, 'Fase de grupos'));
    case 'needsDecider': {
      const names = st.teams.map(teamName);
      const text = st.deciderKind === 'final'
        ? `Final: ${names[0]} x ${names[1]} (definida por saldo de gols / sorteio)`
        : `Empate no topo: ${names[0]} e ${names[1]} → Jogo Extra`;
      return h('div', { class: 'banner' }, h('p', {}, text),
        h('button', { class: 'btn-primary btn-block', onclick: () => ctx.dispatch({ type: 'createDecider' }) },
          st.deciderKind === 'final' ? 'Criar final' : 'Criar jogo extra'));
    }
    case 'needsDraw': {
      const names = st.tied.map(teamName).join(', ');
      const onDraw = () => {
        const pool = [...st.tied];
        const picked = [];
        while (picked.length < st.slots) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
        const res = ctx.dispatch({ type: 'drawLots', picked });
        if (!res || res.error) return;
        ctx.toast(`Sorteado: ${picked.map(teamName).join(' e ')}`);
      };
      return h('div', { class: 'banner' },
        h('p', {}, `Empate total entre ${names} na disputa pela final. É preciso sortear ${st.slots === 1 ? '1 vaga' : `${st.slots} vagas`}.`),
        h('button', { class: 'btn-primary btn-block', onclick: onDraw }, 'Sortear'));
    }
    case 'deciderPending':
    case 'penalties': {
      const m = state.matches.find((x) => x.id === st.matchId);
      const label = deciderLabel(m?.kind);
      return h('div', { class: 'banner' },
        h('p', {}, st.kind === 'penalties' ? `${label} ${gen(m?.kind).tied}: decidir nos pênaltis.` : `${label} pendente.`),
        link(st.matchId, st.kind === 'penalties' ? 'Ir para os pênaltis' : `Abrir ${label}`));
    }
    case 'staleDecider': {
      const m = state.matches.find((x) => x.id === st.matchId);
      const label = deciderLabel(m?.kind);
      const redo = async () => {
        if (await ctx.confirmAction(`Apagar ${gen(m?.kind).art} ${label} e refazer a decisão?`, { confirmLabel: 'Refazer', danger: true })) {
          ctx.dispatch({ type: 'deleteDecider' });
        }
      };
      return h('div', { class: 'banner warn' },
        h('p', {}, `A classificação mudou depois que ${gen(m?.kind).art} ${label} foi ${gen(m?.kind).created}.`),
        h('button', { class: 'btn-danger btn-block', onclick: redo }, 'Refazer'));
    }
    case 'champion':
      return h('div', { class: 'banner champ' }, h('p', { class: 'big' }, `🏆 Campeão: ${teamName(st.team)}`));
    default:
      return null;
  }
}

export function renderGames(state, root, ctx) {
  const order = (m) => (m.kind === 'group' ? 0 : 1);
  const matches = state.matches.map((m, i) => ({ m, i })).sort((a, b) => order(a.m) - order(b.m) || a.i - b.i).map((x) => x.m);
  root.replaceChildren(
    h('h1', {}, '4ª Copa Grand Park'),
    banner(state, ctx),
    h('div', { class: 'cards' }, matches.map(matchCard)));
}
