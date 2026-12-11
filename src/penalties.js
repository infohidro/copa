// Disputa de pênaltis: regra pura sobre match.shootout (cobranças em ordem, home primeiro).

export function shootoutResult(match) {
  const kicks = match.shootout || [];
  let home = 0; let away = 0; let hk = 0; let ak = 0;
  for (const k of kicks) {
    if (k.team === match.home) { hk += 1; if (k.scored) home += 1; }
    else { ak += 1; if (k.scored) away += 1; }
  }
  let done = false;
  if (hk <= 5 && ak <= 5) {
    done = home + (5 - hk) < away || away + (5 - ak) < home;
  }
  if (!done && hk === ak && hk >= 5) done = home !== away; // morte súbita: após par completo
  const winner = done ? (home > away ? match.home : match.away) : null;
  return { home, away, done, winner, nextTeam: hk <= ak ? match.home : match.away };
}
