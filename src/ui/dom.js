// Helpers de DOM compartilhados entre as telas: h(), cores e chips dos times.
import { TEAMS } from '../data.js';

export const teamName = (id) => TEAMS.find((t) => t.id === id)?.name ?? id;
export const teamColor = (id) => TEAMS.find((t) => t.id === id)?.color ?? '#888';
export const isLight = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 180;
};

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}

export const teamChip = (id) =>
  h('span', { class: `chip ${isLight(teamColor(id)) ? 'light' : 'dark'}`, style: `background:${teamColor(id)}` }, teamName(id));

export const STATUS = { scheduled: 'A jogar', live: 'Ao vivo', finished: 'Encerrado' };
