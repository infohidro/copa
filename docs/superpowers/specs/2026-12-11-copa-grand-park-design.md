# App da 4ª Copa Grand Park — Design

Data: 2026-12-11

## Intenção

O organizador conduz a Copa sozinho, **pelo celular, em pé na beira do campo**, sem árbitro e talvez sem internet. Ele precisa, jogo a jogo: iniciar a partida, cronometrar, registrar quem fez cada gol (o placar muda sozinho), encerrar, e ver a classificação atualizar até sair o campeão — incluindo jogo extra / final e pênaltis previstos no regulamento.

Sucesso = durante o evento ele nunca precisa de papel ou planilha paralela, e nenhum dado se perde se o celular bloquear, a aba fechar ou a bateria acabar.

## Objetivos

- Conduzir os 6 jogos da fase única, na ordem oficial, com goleiro do rodízio já definido em cada jogo.
- Registrar gols em **2 toques** (time → jogador), com desfazer.
- Cronômetro de 12 min com pausa.
- Classificação automática e decisão do título conforme regulamento (jogo extra, final, pênaltis).
- Melhor da partida por jogo, com bloqueio de quem já ganhou.
- Artilharia automática; registro dos prêmios votados (Craque, Puskás, Melhor Goleiro).
- Funcionar 100% offline após a primeira abertura; estado persistido no aparelho.

## Não-objetivos

- Telão / tela para o público.
- Vários celulares sincronizados, contas, login, servidor.
- Cartões, faltas, assistências, substituições.
- Votação dentro do app (a votação acontece fora; o app só guarda o resultado).
- Editar times/jogadores pela interface (dados fixos no código; ver "Deixado ao construtor").

## Anti-objetivos (falharia mesmo "funcionando")

- Perder o placar de um jogo em andamento ao recarregar/fechar o app.
- Botões pequenos ou fluxos de vários passos para marcar gol.
- Depender de rede durante o evento.
- Não conseguir corrigir um gol lançado errado ou um jogo encerrado por engano.

## Restrições

- Uso em celular (Android ou iPhone), uma mão, ao sol: alto contraste, alvos de toque grandes (≥ 48px), tipografia grande.
- Interface em português do Brasil.
- Sem backend. Hospedagem estática gratuita (GitHub Pages ou Netlify).

## Abordagens consideradas

1. **App web instalável (PWA) — escolhida.** Página estática + service worker para offline + manifest para "Adicionar à tela inicial". Estado em `localStorage`. Simples de instalar e corrigir; Android e iPhone.
2. Servidor no notebook acessado pelo Wi-Fi do celular — descartada: exige notebook e rede no campo; se a rede cair, o app para.
3. App nativo Android (APK) — descartada: ferramental pesado, só Android, nenhum ganho para o uso.

O organizador escolheu a opção 1.

## Dados da Copa (fixos)

Times identificados pela **cor** (as artes usam "Time A/B/C/D" e "Time 1/2/3/4" com numeração diferente; a cor é o que bate).

| Cor | Jogadores (8, capitão marcado) |
|---|---|
| Vermelho | Vinícius Tricolor, Matheus, Conrado, Marcao, Nori, Cláudio, Ramos, **Julmar (C)** |
| Azul | Lucas Morador, Rangel, Fabiano, Rafael Praça, Leandro Winckler, Meno Bom, Gustavo, **Rodrigo (C)** |
| Verde | Leandro Praça, Matheus Quadra A, Caio, Fabiano A1, Marcelo Pai do Pedro, Ricardo, Mamute, **Jean (C)** |
| Branco | Valmir, Miquéias Duarte, Leandro, Lucas, Valdez, Helton, Leo, **Rafael Tiquinho (C)** |

Goleiros (rodízio, não pertencem a time): Ângelo, Robson, Mário, Heitor.

| Jogo | Confronto | Goleiros |
|---|---|---|
| 1º | Verde x Branco | Verde: Mário · Branco: Heitor |
| 2º | Azul x Vermelho | Azul: Ângelo · Vermelho: Robson |
| 3º | Azul x Verde | Azul: Heitor · Verde: Robson |
| 4º | Vermelho x Branco | Vermelho: Ângelo · Branco: Mário |
| 5º | Vermelho x Verde | Vermelho: Heitor · Verde: Ângelo |
| 6º | Azul x Branco | Azul: Mário · Branco: Robson |

Nomes repetidos entre times (ex.: "Matheus", "Fabiano", "Leandro", "Lucas") são jogadores diferentes: identificar por id, exibir sempre com a cor do time quando houver ambiguidade.

## Comportamento

### Telas

1. **Jogos** (tela inicial): lista dos jogos na ordem, cada um com estado *a jogar / ao vivo / encerrado* e placar. Jogo extra/final aparece quando gerado. Atalho para Classificação e Prêmios.
2. **Partida**:
   ```
   ┌─────────────────────────────┐
   │ 2º JOGO   ⏱ 07:42  ● AO VIVO│
   │  AZUL   2  x  1  VERMELHO   │
   │ Gol: Ângelo     Gol: Robson │
   ├─────────────────────────────┤
   │ [ + GOL AZUL ] [ + GOL VERM]│
   ├─────────────────────────────┤
   │ ⚽ 06' Rangel (Azul)   [x]  │
   │ ⚽ 04' Nori (Verm.)    [x]  │
   ├─────────────────────────────┤
   │ [PAUSAR]  [ENCERRAR PARTIDA]│
   └─────────────────────────────┘
   ```
   "+ GOL" abre a lista dos jogadores daquele time **mais o goleiro dele naquele jogo**; tocar no nome registra o gol com o minuto do cronômetro.
   No fim dessa lista, **"Gol contra"**: abre os jogadores (e goleiro) do **adversário**; o gol entra para o time do botão, aparece na lista como "(contra)" e **não conta para a artilharia**.
3. **Classificação**: P, J, V, E, D, GP, GC, SG; e **Artilharia** abaixo.
4. **Prêmios**: melhor de cada partida; Craque, Puskás (jogador + descrição livre opcional), Melhor Goleiro.

### Ciclo da partida

- *A jogar* → **Iniciar** → *Ao vivo* (cronômetro roda) → **Encerrar** (confirmação) → escolher **Melhor da partida** → *Encerrado*.
- Qualquer jogo pode ser iniciado (não força a ordem), mas apenas um ao vivo por vez.
- **Reabrir** jogo encerrado (confirmação) para corrigir gols; a classificação recalcula.
- Gols removíveis com [x] (confirmação curta).

### Cronômetro

- Conta progressiva 00:00 → 12:00; continua contando depois de 12:00 (acréscimo), com indicação visual.
- **Pausar/Retomar** (jogador machucado).
- Ao atingir 12:00: vibrar + som + destaque. A partida **não** encerra sozinha.
- Baseado em timestamps (início, pausas), não em contagem de ticks: sobrevive a recarregar, bloquear a tela ou fechar o app.
- Manter a tela ligada durante jogo ao vivo (Wake Lock API quando disponível).

### Classificação e decisão do título

Pontos: vitória 3, empate 1, derrota 0. Ordenação na tabela: pontos, vitórias, saldo, gols pró, confronto direto, nome. *(Decisão do designer: com 3+ times ainda empatados, "confronto direto" = mini-tabela só entre os empatados — pontos, depois saldo; não afeta o título, só a exibição.)* Jogo extra/final **não** entram na tabela.

Ao encerrar o 6º jogo, avaliar empate **no 1º lugar** em pontos:
- 1 líder isolado → campeão.
- 2 empatados → gerar **Jogo extra** entre eles.
- 3 empatados → os 2 de melhor saldo jogam a **Final**. Se o empate em saldo impedir definir os 2: gols pró; persistindo, **sorteio** no app (botão, resultado registrado).
- 4 empatados → mesma regra (2 de melhor saldo → gols pró → sorteio). *(Não previsto no regulamento; decisão do organizador/proposta.)*

Jogo extra/final: mesmo ciclo de partida, 12 min. Goleiros não estão no rodízio → **escolher o goleiro de cada time ao iniciar** (entre os 4).
Se terminar empatado → **Pênaltis**:
- Cobranças alternadas, cada uma: cobrador + convertido/perdido.
- Série de 5 com jogadores de linha; encerra antecipadamente quando um time não pode mais alcançar.
- Empate após 5 → alternadas (morte súbita) com os demais jogadores e goleiros, nessa ordem; o app não impõe a ordem, só registra.
- Resultado: campeão definido; exibir "Campeão: X" na tela inicial.

Se a Classificação mudar por reabertura de jogo depois de gerado o jogo extra/final, avisar e oferecer regerar (apagando o jogo extra/final, com confirmação).

### Prêmios

- **Melhor da partida**: obrigatório ao encerrar (pode pular e definir depois). Jogadores que já ganharam aparecem desabilitados (regulamento item 10). Inclui goleiros. *(Decisão do designer: vale também para jogo extra e final, com a mesma regra de bloqueio.)*
- **Artilheiro**: maior número de gols (inclui jogo extra/final; pênaltis não contam). Empate → exibir todos empatados.
- **Craque**: seleção manual; se coincidir com o artilheiro, alerta de que o regulamento proíbe (item 11) e não permite salvar. *(Decisão do designer: com artilheiros empatados, todos ficam bloqueados. A checagem é recalculada sempre; se uma reabertura de jogo tornar o Craque salvo artilheiro, a tela de Prêmios mostra um aviso, sem apagar nada.)*
- **Puskás** e **Melhor Goleiro** (entre os 4 goleiros): seleção manual.

### Persistência e backup

- Todo o estado salvo em `localStorage` a cada ação.
- **Exportar backup**: gera JSON e usa Web Share API (WhatsApp etc.); fallback download.
- **Importar backup**: carregar arquivo JSON (confirmação; substitui o estado).
- **Zerar Copa** escondido em configurações, com confirmação dupla.

### Publicação

O organizador cria (ou usa) a própria conta gratuita e publica seguindo um passo a passo que o construtor escreve; é dele a conta que republica correções. Data do evento não informada: construir o escopo completo, na ordem de prioridade partida/placar/cronômetro → classificação → jogo extra/final/pênaltis → prêmios → backup.
Hospedar em GitHub Pages ou Netlify; incluir manifest (nome "Copa Grand Park", ícone, `display: standalone`, tema escuro/dourado como as artes) e service worker que faz cache de todos os arquivos. Escrever um passo a passo curto em português para instalar no celular (Android: menu → "Adicionar à tela inicial"; iPhone: Compartilhar → "Adicionar à Tela de Início").

## Deixado ao construtor

- Stack: preferir HTML/CSS/JS sem build (ou build mínimo) para facilitar republicar.
- Visual: escuro com dourado e cores dos times, inspirado nas artes; sem fotos.
- Modelo de dados interno, desde que o estado seja derivável dos eventos (gols, início/pausas/fim) para recalcular a tabela.
- Testes da lógica de classificação, desempate e pênaltis.
- Dados de times/jogos num único arquivo/objeto fácil de editar caso alguém mude antes do evento.
