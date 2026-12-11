# App da 4ª Copa Grand Park — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PWA offline para celular que conduz a Copa: partidas com cronômetro e gols, classificação, decisão do título (jogo extra/final/pênaltis), prêmios e backup.

**Architecture:** Site estático sem build. Toda regra de negócio em módulos ES puros (`src/`) testados com `node --test`; o estado é um objeto JSON alterado só por `reduce(state, action)` e salvo inteiro no `localStorage` a cada ação. A UI (`src/ui/`) renderiza a partir do estado e despacha ações; nada de lógica de placar/tabela na UI.

**Tech Stack:** HTML + CSS + JavaScript (ES modules, sem dependências), Node 24 `node:test` + `node:assert/strict`, Service Worker + Web App Manifest, Web Share / Wake Lock / Vibration APIs.

**Spec:** `docs/superpowers/specs/2026-12-11-copa-grand-park-design.md`

## Global Constraints

- Interface toda em português do Brasil.
- Alvos de toque ≥ 48px; alto contraste; tema escuro com dourado e as cores dos times (Vermelho, Azul, Verde, Branco).
- Zero dependências de runtime; nenhum servidor; nenhuma requisição de rede depois da instalação.
- Pontos: vitória 3, empate 1, derrota 0. Partida: 12 minutos (720 000 ms).
- Times identificados pela cor; ids fixos `vermelho`, `azul`, `verde`, `branco`.
- Estado persistido a cada ação; recarregar a página nunca perde placar nem cronômetro.
- Toda ação destrutiva (remover gol, encerrar, reabrir, importar, zerar) pede confirmação.

## Review Focus

1. Recarregar/fechar o app com jogo ao vivo e pausado → cronômetro volta com o mesmo tempo (Task 2 e Task 3 testam com `now` injetado).
2. Reabrir um jogo da fase depois que o jogo extra/final já existe → aviso e opção de regerar; a tabela recalcula (Task 5 teste `stale decider`).
3. Gol contra → soma para o time do botão, não entra na artilharia (Task 3 e Task 4).
4. Importar backup inválido ou de outra versão → recusa sem tocar no estado atual (Task 8).
5. Tentar iniciar um segundo jogo com outro ao vivo → ação recusada com mensagem (Task 3).

## File Structure

```
index.html                 # shell, <main id="app">, registra sw
styles.css
manifest.webmanifest
sw.js                      # cache-first de todos os arquivos
icons/icon.svg, icon-192.png, icon-512.png, apple-touch-icon.png
src/data.js                # times, jogadores, goleiros, jogos (fixos)
src/clock.js               # tempo decorrido a partir de timestamps
src/state.js               # initialState(), reduce(), score(), getPlayer()
src/standings.js           # tabela e artilharia
src/title.js               # decisão do título
src/penalties.js           # placar e fim da disputa de pênaltis
src/awards.js              # melhor da partida, craque
src/storage.js             # localStorage + backup (export/import)
src/ui/app.js              # store, roteador por hash, render
src/ui/games.js, match.js, table.js, awards.js, settings.js
tests/*.test.js
PUBLICAR.md                # passo a passo de publicação e instalação
package.json               # {"type":"module","scripts":{"test":"node --test tests/"}}
```

---

### Task 1: Projeto, dados da Copa e testes

**Files:**
- Create: `package.json`, `.gitignore`, `src/data.js`
- Test: `tests/data.test.js`

**Interfaces:**
- Produces:
  - `TEAMS: Array<{id:'vermelho'|'azul'|'verde'|'branco', name:string, color:string, players: Array<{id:string, name:string, captain?:true}>}>`
  - `GOALKEEPERS: Array<{id:string, name:string}>` — ids `gk-angelo`, `gk-robson`, `gk-mario`, `gk-heitor`
  - `FIXTURES: Array<{id:'j1'..'j6', label:'1º Jogo'.., home:TeamId, away:TeamId, gk:{home:string, away:string}}>`
  - Player ids `<time>-<slug-do-nome>` (ex.: `vermelho-julmar`, `verde-fabiano-a1`)

- [ ] **Step 1:** `git init`; criar `package.json` acima e `.gitignore` (`node_modules/`).
- [ ] **Step 2: Write the failing test** `tests/data.test.js`:
  - cada time tem 8 jogadores, exatamente 1 `captain` (Julmar, Rodrigo, Jean, Rafael Tiquinho);
  - todos os ids de jogadores e goleiros são únicos;
  - `FIXTURES` em ordem: j1 verde×branco (mario, heitor), j2 azul×vermelho (angelo, robson), j3 azul×verde (heitor, robson), j4 vermelho×branco (angelo, mario), j5 vermelho×verde (heitor, angelo), j6 azul×branco (mario, robson);
  - cada par de times aparece exatamente uma vez; cada time joga 3 vezes; cada goleiro defende cada time no máximo 1 vez.
- [ ] **Step 3:** Run `npm test` → FAIL (módulo não existe).
- [ ] **Step 4:** Implementar `src/data.js` com os elencos e jogos da spec (seção "Dados da Copa").
- [ ] **Step 5:** Run `npm test` → PASS.
- [ ] **Step 6:** Commit `feat: dados da Copa`.

### Task 2: Cronômetro

**Files:** Create `src/clock.js`; Test `tests/clock.test.js`

**Interfaces:**
- Produces:
  - `type Clock = {startedAt:number|null, pausedAt:number|null, pausedMs:number}`
  - `newClock(): Clock` (tudo nulo/0)
  - `startClock(c, now)`, `pauseClock(c, now)`, `resumeClock(c, now)` → novo `Clock` (imutável; pausar pausado/retomar rodando = no-op)
  - `elapsedMs(c, now): number`
  - `minuteOf(ms): number` — `Math.floor(ms/60000)+1` (gol aos 0:30 = 1')
  - `formatClock(ms): string` — `"07:42"`, `"12:00"`, `"13:05"`
  - `MATCH_MS = 720000`; `isOvertime(ms) = ms >= MATCH_MS`

- [ ] **Step 1: Write failing tests:** start em 1000, now 61000 → 60000; pausa em 61000, now 999999 → 60000; resume em 100000, now 110000 → 70000; duas pausas acumulam; `formatClock(462000)==="07:42"`; `minuteOf(30000)===1`; `isOvertime(720000)===true`.
- [ ] **Step 2:** Run `npm test` → FAIL.
- [ ] **Step 3:** Implementar `src/clock.js`.
- [ ] **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: cronômetro por timestamps`.

### Task 3: Estado e ciclo da partida

**Files:** Create `src/state.js`; Test `tests/state.test.js`

**Interfaces:**
- Consumes: `FIXTURES`, `TEAMS`, `GOALKEEPERS`; funções de `clock.js`.
- Produces:
  - `STATE_VERSION = 1`
  - `type Goal = {id:string, team:TeamId, playerId:string, ownGoal:boolean, minute:number}` — `team` é quem recebe o gol; em gol contra `playerId` é do adversário.
  - `type Match = {id, label, kind:'group'|'extra'|'final', home, away, gk:{home:string|null, away:string|null}, status:'scheduled'|'live'|'finished', clock:Clock, goals:Goal[], motm:string|null, shootout:Kick[]}`
  - `type State = {version:1, matches:Match[], draw:{tied:TeamId[], picked:TeamId[]}|null, awards:{craque:string|null, puskas:{playerId:string|null, note:string}, goleiro:string|null}}`
  - `initialState(): State` — 6 jogos de `FIXTURES`, status `scheduled`.
  - `reduce(state, action, now): {state, error?:string}` — nunca muta; em erro devolve o mesmo `state` + mensagem em português.
  - Ações: `{type:'start', matchId, gk?:{home,away}}`, `'pause'`, `'resume'`, `{type:'goal', matchId, team, playerId, ownGoal}`, `{type:'removeGoal', matchId, goalId}`, `'finish'`, `'reopen'`, `{type:'setMotm', matchId, playerId|null}`. (Tasks 5–7 adicionam mais tipos a este mesmo reducer.)
  - `score(match): {home:number, away:number}`
  - `liveMatch(state): Match|null`
  - `getPlayer(id): {id, name, teamId|null}` (goleiros com `teamId:null`)
  - `rosterFor(match, side:'home'|'away'): string[]` — jogadores do time + goleiro daquele lado.

- [ ] **Step 1: Write failing tests:**
  - `start` j1 → `live`, `clock.startedAt===now`; `start` j2 com j1 ao vivo → `error` e estado igual.
  - `start` de jogo `kind!=='group'` sem `gk` → `error`.
  - `goal` em jogo não ao vivo → `error`; `goal` com `playerId` fora de `rosterFor` do lado (ou do adversário quando `ownGoal`) → `error`.
  - `goal` verde/`verde-caio` aos 90 000 ms → `score(j1)={home:1,away:0}`, `minute:2`.
  - gol do goleiro `gk-mario` pelo verde em j1 é aceito; pelo branco em j1 é recusado.
  - gol contra: `team:'branco', playerId:'verde-caio', ownGoal:true` → `away` sobe.
  - `removeGoal` tira o gol.
  - `finish` → `finished`, `clock` pausado; `reopen` → `live` de novo, só se nenhum outro ao vivo.
  - JSON round-trip: `JSON.parse(JSON.stringify(state))` reduz igual (estado é serializável).
- [ ] **Step 2:** Run `npm test` → FAIL.
- [ ] **Step 3:** Implementar `src/state.js` (ids de gol: `crypto.randomUUID()`).
- [ ] **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: estado e ciclo da partida`.

### Task 4: Classificação e artilharia

**Files:** Create `src/standings.js`; Test `tests/standings.test.js`

**Interfaces:**
- Consumes: `State`, `score()`.
- Produces:
  - `standings(state): Array<{team, P, J, V, E, D, GP, GC, SG}>` — só jogos `kind:'group'` e `finished`; ordenado por P, V, SG, GP, confronto direto, nome.
  - `topScorers(state): Array<{playerId, goals}>` — todos os jogos com status `live` ou `finished`, sem `ownGoal`, sem pênaltis; desc por gols; vazio se ninguém marcou.
  - `artilheiros(state): string[]` — ids empatados no topo.

Confronto direto: entre os times ainda empatados após GP, montar mini-tabela só com jogos entre eles (pontos, depois saldo); persistindo, nome.

- [ ] **Step 1: Write failing tests:** vitória=3/empate=1; jogo ao vivo não conta na tabela mas conta na artilharia; jogo extra não conta na tabela; gol contra conta no placar e não na artilharia; caso de 2 times iguais em P/V/SG/GP decidido pelo confronto direto; 3 iguais decidido pela mini-tabela.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementar. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: classificação e artilharia`.

### Task 5: Decisão do título

**Files:** Create `src/title.js`; Modify `src/state.js` (novas ações); Test `tests/title.test.js`

**Interfaces:**
- Consumes: `standings()`, `score()`, `shootoutResult()` (Task 6 — nesta task, tratar decider empatado como `'penalties'`).
- Produces:
  - `titleStatus(state)` →
    - `{kind:'inProgress'}` — algum jogo de grupo não encerrado;
    - `{kind:'champion', team, via:'table'|'extra'|'final'|'penalties'}`;
    - `{kind:'needsDecider', deciderKind:'extra'|'final', teams:[a,b]}`;
    - `{kind:'needsDraw', tied:TeamId[], slots:number}` — empate em P, SG e GP impede escolher os 2;
    - `{kind:'deciderPending', matchId}` / `{kind:'penalties', matchId}`;
    - `{kind:'staleDecider', matchId}` — decider existe mas os times dele não batem mais com a regra.
  - Ações no reducer: `{type:'createDecider'}` (usa `titleStatus`; id `extra` ou `final`; `gk` nulo), `{type:'drawLots', picked:TeamId[]}` (UI sorteia com `Math.random` e envia o resultado), `{type:'deleteDecider'}`.

Regra (spec): 1 líder → campeão; 2 empatados em pontos no topo → extra; 3 ou 4 → final entre os 2 de melhor SG, depois GP, depois sorteio (`draw.picked`).

- [ ] **Step 1: Write failing tests:** líder isolado; 2 empatados → `needsDecider extra`; 3 empatados com SG distintos → final dos 2 melhores; 3 empatados com 2º/3º iguais em SG e GP → `needsDraw slots:1`; após `drawLots` → `needsDecider final`; 4 empatados; decider vencido no tempo → `champion via extra`; `reopen` de jogo de grupo mudando o líder com decider criado → `staleDecider`; `deleteDecider` limpa também `draw`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementar. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: decisão do título`.

### Task 6: Pênaltis

**Files:** Create `src/penalties.js`; Modify `src/state.js`, `src/title.js`; Test `tests/penalties.test.js`

**Interfaces:**
- Produces:
  - `type Kick = {id, team, playerId, scored:boolean}`
  - `shootoutResult(match): {home:number, away:number, done:boolean, winner:TeamId|null, nextTeam:TeamId}`
  - Ações: `{type:'kick', matchId, team, playerId, scored}` (só com decider `finished` e empatado), `{type:'removeKick', matchId, kickId}`.

Regra: alternadas começando pelo `home`. Fase 1: até 5 cada; acaba antes quando um lado não alcança mais (`gols + cobranças restantes < gols do outro`). Fase 2 (morte súbita): após cada par completo, se diferente → fim. Qualquer jogador do time ou goleiro do lado pode cobrar; a ordem não é imposta.

- [ ] **Step 1: Write failing tests:** 3×0 após 3 cobranças de cada → done; 5×4 após 5 cada → done; 4×4 após 5 cada → não done; morte súbita 5×5 → 6×5 após par → done; `nextTeam` alterna; `kick` com time errado (fora da vez) → `error`; `titleStatus` vira `champion via penalties`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementar. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: pênaltis`.

### Task 7: Prêmios

**Files:** Create `src/awards.js`; Modify `src/state.js`; Test `tests/awards.test.js`

**Interfaces:**
- Produces:
  - `motmWinners(state, exceptMatchId?): string[]`
  - `motmCandidates(state, matchId): Array<{playerId, blocked:boolean}>` — jogadores dos dois times + os 2 goleiros do jogo; `blocked` se já foi melhor em outro jogo (vale para grupo, extra e final).
  - `craqueBlocked(state, playerId): boolean` — está em `artilheiros(state)`.
  - `awardWarnings(state): string[]` — ex.: `"O Craque escolhido agora é artilheiro — o regulamento não permite."`
  - Ações: `setMotm` recusa jogador bloqueado; `{type:'setAward', award:'craque'|'goleiro', playerId}` (craque recusa bloqueado; goleiro só `gk-*`); `{type:'setPuskas', playerId, note}`.

- [ ] **Step 1: Write failing tests:** candidato bloqueado após vencer outro jogo; trocar o melhor do mesmo jogo não se bloqueia; craque igual artilheiro → `error`; artilheiros empatados bloqueiam ambos; reabrir jogo que torna o craque artilheiro → `awardWarnings` não vazio e `awards.craque` mantido; `setAward goleiro` com jogador de linha → `error`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementar. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: prêmios`.

### Task 8: Persistência e backup

**Files:** Create `src/storage.js`; Test `tests/storage.test.js`

**Interfaces:**
- Produces:
  - `STORAGE_KEY = 'copa-grand-park-v1'`
  - `loadState(storage = globalThis.localStorage): State` — inválido/ausente → `initialState()`
  - `saveState(state, storage)`
  - `exportBackup(state): string` — `JSON.stringify({app:'copa-grand-park', version:1, exportedAt, state})`
  - `parseBackup(text): {state} | {error:string}` — rejeita JSON inválido, `app` diferente, `version` diferente, `matches` ausente.
  - `shareBackup(state)` (UI-side, `navigator.share` com `File` `copa-backup-AAAA-MM-DD.json`; fallback `<a download>`) — sem teste.

- [ ] **Step 1: Write failing tests** (storage falso `{getItem,setItem}`): round-trip; storage com lixo → `initialState()`; `parseBackup('{}')`, `parseBackup('x')`, versão 2 → `error`; backup válido → `state` igual.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementar. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: persistência e backup`.

### Task 9: Shell da UI e tela de Jogos

**Files:** Create `index.html`, `styles.css`, `src/ui/app.js`, `src/ui/games.js`

**Interfaces:**
- Consumes: `loadState`, `saveState`, `reduce`, `score`, `titleStatus`.
- Produces:
  - `dispatch(action)` — `reduce(state, action, Date.now())`, salva, re-renderiza; `error` → toast.
  - `confirmAction(msg): Promise<boolean>` — diálogo próprio grande (não `window.confirm`).
  - Rotas por hash: `#/` jogos, `#/jogo/<id>`, `#/tabela`, `#/premios`, `#/config`; barra inferior fixa com 3 abas (Jogos, Tabela, Prêmios) + engrenagem.
  - Cada tela: `render<Tela>(state, root, ctx)` onde `ctx = {dispatch, confirmAction, navigate}`.

Tela Jogos: card por jogo (rótulo, faixa nas cores dos times, placar, selo *A jogar / Ao vivo / Encerrado*); faixa do topo conforme `titleStatus` ("Campeão: Azul 🏆", botão "Criar jogo extra"/"Criar final", botão "Sortear" para `needsDraw`, aviso de `staleDecider` com "Refazer").

- [ ] **Step 1:** Implementar shell e tela.
- [ ] **Step 2:** Verificar no navegador embutido (servidor estático `npx serve` ou `python -m http.server`) em viewport `mobile`: 6 cards na ordem, sem rolagem horizontal, toque abre `#/jogo/j1`; recarregar mantém o estado.
- [ ] **Step 3:** Commit `feat: shell e tela de jogos`.

### Task 10: Tela da partida

**Files:** Create `src/ui/match.js`; Modify `styles.css`

**Interfaces:**
- Consumes: `rosterFor`, `elapsedMs`, `formatClock`, `isOvertime`, `motmCandidates`, `shootoutResult`, `GOALKEEPERS`.

Comportamento (layout da spec):
- Cabeçalho: rótulo, cronômetro (atualiza com `requestAnimationFrame`/`setInterval` 250 ms só nesta tela), placar grande, goleiros do jogo.
- *A jogar*: botão **Iniciar**; em extra/final, antes, seletor de goleiro para cada lado (4 opções, não pode repetir).
- *Ao vivo*: `+ GOL <TIME>` para cada lado → folha com jogadores de `rosterFor` (goleiro marcado 🧤) + "Gol contra" → lista do adversário. Lista de gols (minuto, nome, "(contra)", [x] com confirmação). **Pausar/Retomar**, **Encerrar** (confirmação).
- Ao cruzar 12:00: `navigator.vibrate([400,200,400])`, bip via `AudioContext` e relógio em vermelho piscando; dispara uma vez por partida (guardar em memória por `matchId`).
- Wake Lock pedido ao entrar com jogo ao vivo e liberado ao sair/encerrar; re-pedir em `visibilitychange`.
- Após **Encerrar**: folha "Melhor da partida" com `motmCandidates` (bloqueados desabilitados) + "Definir depois".
- *Encerrado*: placar final, melhor da partida (editável), **Reabrir** (confirmação). Se decider empatado: painel de pênaltis — vez de quem (`nextTeam`), lista de quem pode cobrar, botões ✓ Converteu / ✗ Perdeu, histórico com remover, placar de pênaltis, "Campeão" ao fim.

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** Verificar em viewport mobile: iniciar j1, gol em 2 toques, gol contra, remover, pausar e recarregar (tempo igual), encerrar → escolher melhor; simular 12:00 trocando `startedAt` via console e ver alerta; extra com pênaltis até campeão.
- [ ] **Step 3:** Commit `feat: tela da partida`.

### Task 11: Tabela, Prêmios e Configurações

**Files:** Create `src/ui/table.js`, `src/ui/awards.js`, `src/ui/settings.js`

- Tabela: colunas Pos, Time, P, J, V, E, D, GP, GC, SG (cabe em 375px: nome do time como bolinha de cor + nome curto); abaixo, Artilharia (posição, nome, time, gols).
- Prêmios: lista "Melhor da partida" por jogo; seletores Craque (artilheiros desabilitados com "artilheiro"), Puskás (jogador + texto livre), Melhor Goleiro (4 goleiros); `awardWarnings` em destaque.
- Configurações: **Exportar backup**, **Importar backup** (`<input type=file accept=application/json>` → `parseBackup` → confirmação → `{type:'import', state}` substitui tudo), **Zerar Copa** (duas confirmações → `initialState()`), versão do app.
  - Adicionar ações `import` e `reset` ao reducer em `src/state.js` com teste em `tests/state.test.js`.

- [ ] **Step 1:** Escrever testes de `import`/`reset` no reducer → FAIL → implementar → PASS.
- [ ] **Step 2:** Implementar as três telas.
- [ ] **Step 3:** Verificar em viewport mobile: tabela sem rolagem horizontal; exportar baixa JSON; importar o mesmo arquivo restaura; arquivo inválido mostra erro e não altera nada.
- [ ] **Step 4:** Commit `feat: tabela, prêmios e configurações`.

### Task 12: PWA offline e guia de publicação

**Files:** Create `manifest.webmanifest`, `sw.js`, `icons/*`, `PUBLICAR.md`; Modify `index.html`

- Manifest: `name:"4ª Copa Grand Park"`, `short_name:"Copa GP"`, `display:"standalone"`, `start_url:"./"`, `scope:"./"`, `background_color`/`theme_color` escuros, ícones 192/512 PNG + `apple-touch-icon` 180. Caminhos relativos (GitHub Pages serve em subpasta).
- Ícone: escudo dourado com bola (SVG próprio); PNGs gerados a partir dele de qualquer forma e versionados.
- `sw.js`: `CACHE = 'copa-v1'`; `install` faz `addAll` da lista fixa de arquivos; `fetch` cache-first; `activate` remove caches antigos. Bump do nome do cache em cada republicação (anotado no PUBLICAR.md).
- `PUBLICAR.md` em português: criar conta GitHub, novo repositório público, enviar os arquivos pela web ("Add file → Upload files"), ativar Pages (Settings → Pages → branch main / root), abrir o link no celular, instalar (Android: menu ⋮ → "Adicionar à tela inicial"; iPhone/Safari: Compartilhar → "Adicionar à Tela de Início"), abrir uma vez com internet, testar em modo avião. Como republicar correções.

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** Verificar no navegador embutido: manifest válido e sw ativo (DevTools/`navigator.serviceWorker.controller`), recarregar com servidor parado ainda abre o app.
- [ ] **Step 3:** Run `npm test` → tudo PASS.
- [ ] **Step 4:** Commit `feat: PWA offline e guia de publicação`.
