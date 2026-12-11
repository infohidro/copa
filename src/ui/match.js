// Tela da partida: cronômetro, placar, gols, pausa, encerrar, melhor da partida e pênaltis.
import { TEAMS, GOALKEEPERS } from '../data.js';
import { score, rosterFor, getPlayer } from '../state.js';
import { elapsedMs, formatClock, isOvertime } from '../clock.js';
import { motmCandidates } from '../awards.js';
import { shootoutResult } from '../penalties.js';
import { isDecider } from '../title.js';
import { h, teamName, teamColor, isLight, teamChip, STATUS } from './dom.js';

// --- Estado de módulo (vive enquanto a página estiver aberta) ---
let ticker = null; // setInterval do relógio
let closeSheet = null; // fecha a folha aberta, se houver
let mounted = null; // { matchId, live } da tela montada
const alerted = new Set(); // partidas cujo alerta de 12:00 já tocou
let gkPick = { matchId: null, home: null, away: null };

// --- Áudio: criado/retomado num toque do usuário para o bip posterior ser permitido ---
let audioCtx = null;
function primeAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* sem áudio */ }
}

function beep() {
  primeAudio();
  if (!audioCtx) return;
  try {
    const t0 = audioCtx.currentTime;
    for (const start of [0, 0.35]) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'square';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.25, t0 + start);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + start + 0.25);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t0 + start);
      osc.stop(t0 + start + 0.26);
    }
  } catch { /* sem áudio */ }
}

function fireAlert() {
  try { navigator.vibrate?.([400, 200, 400]); } catch { /* ok */ }
  beep();
}

// --- Wake Lock ---
let wakeLock = null;
let wakeRequesting = false;
let releaseTimer = null;

async function acquireWakeLock() {
  clearTimeout(releaseTimer);
  if (wakeLock || wakeRequesting || !navigator.wakeLock) return;
  wakeRequesting = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
    // A tela pode ter saído do ao vivo enquanto o pedido estava pendente.
    if (mounted?.live) wakeLock = lock;
    else lock.release().catch(() => {});
  } catch { /* sem suporte ou negado */ }
  wakeRequesting = false;
}

function releaseWakeLock() {
  clearTimeout(releaseTimer);
  const lock = wakeLock;
  wakeLock = null;
  if (lock) lock.release().catch(() => {});
}

let visibilityHooked = false;
function hookVisibility() {
  if (visibilityHooked) return;
  visibilityHooked = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && mounted?.live) acquireWakeLock();
  });
}

// --- Jogadores ---
function playerInfo(id) {
  for (const t of TEAMS) {
    const p = t.players.find((x) => x.id === id);
    if (p) return { name: p.name, captain: !!p.captain, gk: false };
  }
  const p = getPlayer(id);
  return { name: p?.name ?? id, captain: false, gk: String(id).startsWith('gk-') };
}

const nameOf = (id) => playerInfo(id).name;

function playerLabel(id) {
  const p = playerInfo(id);
  return `${p.gk ? '🧤 ' : ''}${p.name}${p.captain ? ' (C)' : ''}`;
}

const sideOf = (m, team) => (team === m.home ? 'home' : 'away');
const other = (side) => (side === 'home' ? 'away' : 'home');

// --- Folha inferior ---
function openSheet(title, build) {
  if (closeSheet) closeSheet();
  const root = document.getElementById('dialog-root');
  const previous = document.activeElement;
  const body = h('div', { class: 'sheet-body' });
  const heading = h('h2', { class: 'sheet-title' });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' }, heading, body);
  const overlay = h('div', { class: 'overlay' }, sheet);
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  function close() {
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
    if (closeSheet === close) closeSheet = null;
    if (previous && previous.focus && document.contains(previous)) previous.focus();
  }
  const api = {
    close,
    fill(t, ...kids) {
      heading.textContent = t;
      body.replaceChildren(...kids.flat().filter(Boolean));
      body.scrollTop = 0;
      body.querySelector('button:not([disabled])')?.focus();
    },
  };
  closeSheet = close;
  document.addEventListener('keydown', onKey, true);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  root.append(overlay);
  api.fill(title, build(api));
  return api;
}

const cancelBtn = (api, label = 'Cancelar') =>
  h('button', { type: 'button', class: 'btn-block sheet-cancel', onclick: () => api.close() }, label);

function openGoalSheet(m, side, ctx) {
  const team = m[side];
  const list = (api, ownGoal) => {
    const rosterSide = ownGoal ? other(side) : side;
    const pick = (id) => {
      api.close();
      const res = ctx.dispatch({ type: 'goal', matchId: m.id, team, playerId: id, ownGoal });
      if (!res.error) ctx.toast(ownGoal ? `Gol contra de ${nameOf(id)}` : `⚽ Gol de ${nameOf(id)}`);
    };
    return [
      ownGoal ? h('p', { class: 'sheet-hint' }, `Gol contra a favor do ${teamName(team)} — quem fez?`) : null,
      h('div', { class: 'pick-list' }, rosterFor(m, rosterSide).map((id) =>
        h('button', { type: 'button', class: 'pick', onclick: () => pick(id) }, playerLabel(id)))),
      ownGoal
        ? h('button', { type: 'button', class: 'btn-block', onclick: () => api.fill(`Gol do ${teamName(team)}`, list(api, false)) }, '‹ Voltar')
        : h('button', { type: 'button', class: 'btn-block own-goal', onclick: () => api.fill(`Gol contra (${teamName(m[other(side)])})`, list(api, true)) }, 'Gol contra'),
      cancelBtn(api),
    ];
  };
  openSheet(`Gol do ${teamName(team)}`, (api) => list(api, false));
}

function openMotmSheet(state, matchId, ctx) {
  const cands = motmCandidates(state, matchId);
  openSheet('Melhor da partida', (api) => [
    h('div', { class: 'pick-list' }, cands.map(({ playerId, blocked }) => {
      const team = getPlayer(playerId)?.teamId;
      return h('button', {
        type: 'button',
        class: 'pick',
        disabled: blocked,
        onclick: () => { api.close(); ctx.dispatch({ type: 'setMotm', matchId, playerId }); },
      },
      h('span', {}, playerLabel(playerId)),
      blocked ? h('span', { class: 'pick-note' }, 'já premiado') : (team ? h('span', { class: 'pick-note' }, teamName(team)) : null));
    })),
    cancelBtn(api, 'Definir depois'),
  ]);
}

function openKickSheet(m, team, playerId, ctx) {
  openSheet(`Pênalti: ${nameOf(playerId)}`, (api) => {
    const kick = (scored) => { api.close(); ctx.dispatch({ type: 'kick', matchId: m.id, team, playerId, scored }); };
    return [
      h('div', { class: 'kick-row' },
        h('button', { type: 'button', class: 'kick-yes', onclick: () => kick(true) }, '✓ Converteu'),
        h('button', { type: 'button', class: 'kick-no', onclick: () => kick(false) }, '✗ Perdeu')),
      cancelBtn(api),
    ];
  });
}

// --- Blocos da tela ---
function teamButton(m, side, ctx) {
  const t = m[side];
  return h('button', {
    type: 'button',
    class: `goal-btn ${isLight(teamColor(t)) ? 'light' : 'dark'}`,
    style: `background:${teamColor(t)}`,
    onclick: () => openGoalSheet(m, side, ctx),
  }, `+ GOL ${teamName(t).toUpperCase()}`);
}

function goalList(m, ctx, removable = true) {
  if (!m.goals.length) return h('p', { class: 'muted' }, 'Nenhum gol ainda.');
  const items = [...m.goals].reverse().map((g) => {
    const name = nameOf(g.playerId);
    const own = g.ownGoal ? (g.team === m.home ? m.away : m.home) : g.team; // time de quem fez
    const remove = async () => {
      if (await ctx.confirmAction(`Remover gol de ${name}?`, { confirmLabel: 'Remover', danger: true })) {
        ctx.dispatch({ type: 'removeGoal', matchId: m.id, goalId: g.id });
      }
    };
    return h('li', { class: 'event' },
      h('span', { class: 'event-text' }, `${g.minute}' ${name} (${teamName(own)})${g.ownGoal ? ' (contra)' : ''}`),
      removable && h('button', { type: 'button', class: 'x-btn', 'aria-label': `Remover gol de ${name}`, onclick: remove }, '✕'));
  });
  return h('ul', { class: 'events' }, items);
}

function gkSelector(m, ctx) {
  if (gkPick.matchId !== m.id) gkPick = { matchId: m.id, home: null, away: null };
  const start = h('button', { type: 'button', class: 'btn-primary btn-block big-action' }, 'Iniciar');
  const groups = {};
  const refresh = () => {
    for (const side of ['home', 'away']) {
      for (const b of groups[side]) {
        const id = b.dataset.gk;
        const sel = gkPick[side] === id;
        b.classList.toggle('selected', sel);
        b.setAttribute('aria-pressed', String(sel));
        b.disabled = gkPick[other(side)] === id;
      }
    }
    start.disabled = !(gkPick.home && gkPick.away && gkPick.home !== gkPick.away);
  };
  const block = (side) => {
    groups[side] = GOALKEEPERS.map((g) => h('button', {
      type: 'button',
      class: 'gk-opt',
      'data-gk': g.id,
      onclick: () => { gkPick[side] = gkPick[side] === g.id ? null : g.id; refresh(); },
    }, g.name));
    return h('div', { class: 'gk-side' }, h('div', { class: 'gk-side-head' }, '🧤 Goleiro do ', teamChip(m[side])), h('div', { class: 'gk-grid' }, groups[side]));
  };
  const wrap = h('div', { class: 'panel' }, block('home'), block('away'), start);
  start.addEventListener('click', () => {
    primeAudio();
    ctx.dispatch({ type: 'start', matchId: m.id, gk: { home: gkPick.home, away: gkPick.away } });
  });
  refresh();
  return wrap;
}

function penaltiesPanel(m, ctx) {
  const r = shootoutResult(m);
  const parts = [
    h('h2', {}, 'Pênaltis'),
    h('div', { class: 'pen-score' },
      teamChip(m.home), h('span', { class: 'pen-num' }, `${r.home} x ${r.away}`), teamChip(m.away)),
  ];
  if (r.done) {
    parts.push(h('div', { class: 'banner champ' }, h('p', { class: 'big' }, `🏆 Campeão: ${teamName(r.winner)}`)));
  } else {
    const side = sideOf(m, r.nextTeam);
    parts.push(
      h('p', { class: 'pen-turn' }, 'Vez de: ', teamChip(r.nextTeam)),
      h('div', { class: 'pick-list' }, rosterFor(m, side).map((id) =>
        h('button', { type: 'button', class: 'pick', onclick: () => openKickSheet(m, r.nextTeam, id, ctx) }, playerLabel(id)))),
    );
  }
  if (m.shootout.length) {
    const last = m.shootout[m.shootout.length - 1];
    const removeLast = async () => {
      if (await ctx.confirmAction(`Remover a cobrança de ${nameOf(last.playerId)}?`, { confirmLabel: 'Remover', danger: true })) {
        ctx.dispatch({ type: 'removeKick', matchId: m.id, kickId: last.id });
      }
    };
    parts.push(h('ol', { class: 'events kicks' }, m.shootout.map((k) =>
      h('li', { class: 'event' },
        h('span', { class: 'event-text' }, `${k.scored ? '✓' : '✗'} ${nameOf(k.playerId)} (${teamName(k.team)})`),
        k === last ? h('button', { type: 'button', class: 'x-btn', 'aria-label': 'Remover última cobrança', onclick: removeLast }, '✕') : null))));
  }
  return h('div', { class: 'panel' }, parts);
}

// --- Tela ---
export function renderMatch(state, root, ctx, matchId) {
  clearInterval(ticker);
  ticker = null;
  if (closeSheet) closeSheet();

  const back = h('a', { class: 'back', href: '#/' }, '‹ Jogos');
  const m = state.matches.find((x) => x.id === matchId);
  if (!m) {
    mounted = null;
    releaseWakeLock();
    root.replaceChildren(back, h('p', { class: 'placeholder' }, 'Jogo não encontrado.'));
    return undefined;
  }

  const live = m.status === 'live';
  const paused = live && m.clock.pausedAt !== null;
  const s = score(m);
  const now = Date.now();
  // Só alerta quem cruza 12:00 com a tela aberta; montada já após 12:00, fica só o estilo.
  if (isOvertime(elapsedMs(m.clock, now))) alerted.add(m.id);

  const clock = h('div', { class: 'clock' });
  const updateClock = () => {
    const ms = elapsedMs(m.clock, Date.now());
    const over = isOvertime(ms);
    clock.textContent = formatClock(ms);
    clock.classList.toggle('overtime', over);
    if (over && live && !alerted.has(m.id)) {
      alerted.add(m.id);
      fireAlert();
    }
  };
  updateClock();
  clock.classList.toggle('paused', paused);
  clock.classList.toggle('running', live && !paused);

  const gkName = (side) => (m.gk[side] ? `🧤 ${nameOf(m.gk[side])}` : '🧤 —');
  const board = h('section', { class: 'board' },
    h('div', { class: 'board-teams' },
      h('div', { class: 'board-side' }, teamChip(m.home), h('span', { class: 'gk-name' }, gkName('home'))),
      h('div', { class: 'big-score' }, m.status === 'scheduled' ? 'x' : `${s.home} x ${s.away}`),
      h('div', { class: 'board-side' }, teamChip(m.away), h('span', { class: 'gk-name' }, gkName('away')))),
    clock,
    paused ? h('div', { class: 'paused-tag' }, 'PAUSADO') : null);

  const head = h('div', { class: 'match-head' }, back,
    h('span', { class: 'card-label' }, m.label),
    h('span', { class: `badge ${m.status}` }, STATUS[m.status] ?? m.status));

  const body = [];
  if (m.status === 'scheduled') {
    if (isDecider(m)) {
      body.push(gkSelector(m, ctx));
    } else {
      body.push(h('button', {
        type: 'button',
        class: 'btn-primary btn-block big-action',
        onclick: () => { primeAudio(); ctx.dispatch({ type: 'start', matchId: m.id }); },
      }, 'Iniciar'));
    }
  } else if (live) {
    const onPause = () => {
      if (paused) { primeAudio(); ctx.dispatch({ type: 'resume', matchId: m.id }); } else ctx.dispatch({ type: 'pause', matchId: m.id });
    };
    const onFinish = async () => {
      if (!(await ctx.confirmAction('Encerrar a partida?', { confirmLabel: 'Encerrar', danger: true }))) return;
      const res = ctx.dispatch({ type: 'finish', matchId: m.id });
      if (!res.error) openMotmSheet(res.state, m.id, ctx);
    };
    body.push(
      h('div', { class: 'goal-row' }, teamButton(m, 'home', ctx), teamButton(m, 'away', ctx)),
      h('div', { class: 'ctrl-row' },
        h('button', { type: 'button', class: paused ? 'btn-primary' : '', onclick: onPause }, paused ? '▶ Retomar' : '⏸ Pausar'),
        h('button', { type: 'button', class: 'btn-danger', onclick: onFinish }, 'Encerrar')),
      h('h2', {}, 'Gols'),
      goalList(m, ctx),
    );
  } else {
    const motmName = m.motm ? nameOf(m.motm) : null;
    const onReopen = async () => {
      if (await ctx.confirmAction('Reabrir a partida?', { confirmLabel: 'Reabrir', danger: true })) {
        primeAudio();
        ctx.dispatch({ type: 'reopen', matchId: m.id });
      }
    };
    body.push(
      h('div', { class: 'panel motm' },
        h('span', {}, 'Melhor da partida: ', h('strong', {}, motmName ?? '—')),
        h('button', { type: 'button', onclick: () => openMotmSheet(state, m.id, ctx) }, motmName ? 'Alterar' : 'Definir')),
    );
    if (isDecider(m) && s.home === s.away) body.push(penaltiesPanel(m, ctx));
    body.push(
      h('h2', {}, 'Gols'),
      // Com pênaltis registrados, remover gol ou reabrir deixaria as cobranças órfãs.
      goalList(m, ctx, !(isDecider(m) && m.shootout.length)),
      h('button', { type: 'button', class: 'btn-block reopen', disabled: m.shootout.length > 0, onclick: onReopen }, 'Reabrir partida'),
      m.shootout.length ? h('p', { class: 'muted reopen-hint' }, 'Apague os pênaltis para reabrir.') : null,
    );
  }

  const screen = h('div', { class: 'match' }, head, board, body);
  // Qualquer toque na tela libera o áudio (útil se a página foi recarregada com o jogo já ao vivo).
  if (live) screen.addEventListener('pointerdown', primeAudio);
  root.replaceChildren(screen);

  mounted = { matchId: m.id, live };
  hookVisibility();
  if (live) {
    acquireWakeLock();
    if (!paused) ticker = setInterval(updateClock, 250);
  } else {
    releaseWakeLock();
  }

  return () => {
    clearInterval(ticker);
    ticker = null;
    if (closeSheet) closeSheet();
    mounted = null;
    // Adiado: se a próxima tela for esta mesma partida ainda ao vivo, ela cancela a liberação.
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(releaseWakeLock, 0);
  };
}
