# Como colocar o app da Copa no ar (grátis)

Você vai usar o GitHub só como "armário" para guardar os arquivos. É de graça e leva uns 10 minutos.

## 1. Criar conta no GitHub
Acesse https://github.com e clique em **Sign up**. Guarde bem o usuário e a senha.

## 2. Criar o repositório
Clique em **+ → New repository**. Nome: **copa**. Marque **Public** e clique em **Create repository**.

## 3. Enviar os arquivos
Use um **computador** (o navegador do celular não envia pastas). Na página do repositório, clique em **Add file → Upload files** e arraste para a área de upload as pastas **src** e **icons** e os arquivos abaixo (pode arrastar tudo de uma vez):

- a pasta **src** (com a pasta **ui** dentro)
- a pasta **icons**
- `index.html`
- `styles.css`
- `manifest.webmanifest`
- `sw.js`

**NÃO envie** as pastas `docs`, `tests`, `scripts`, `.superpowers`, `.claude`, nem `package.json` e `PUBLICAR.md` (não fazem falta). Depois clique em **Commit changes**.

## 4. Ligar o site (Pages)
**Settings → Pages → Build and deployment → Deploy from a branch** → escolha **main** e **/ (root)** → **Save**.

## 5. Esperar o link
Espere 1 a 3 minutos e atualize a página. O endereço será:

**https://SEU-USUARIO.github.io/copa/**

## 6. Instalar no celular (com internet)
- **Android (Chrome):** abra o link, toque no menu **⋮** → **Adicionar à tela inicial** (ou **Instalar app**).
- **iPhone (Safari):** abra o link, toque em **Compartilhar** → **Adicionar à Tela de Início**.

## 7. Testar sem internet
Abra o app **uma vez com internet** (assim ele guarda tudo). Depois ligue o **modo avião** e abra de novo: tem que funcionar normalmente.

## 8. Antes da Copa
Faça um jogo de teste para conhecer o app. Depois vá em **Configurações → Zerar Copa** para começar do zero.

## 9. Backup
Em **Configurações → Exportar backup** e envie o arquivo para você mesmo pelo **WhatsApp**. Faça isso ao fim de cada rodada.

## 10. Publicar uma correção
1. Reenvie o que mudou em **Add file → Upload files**. Arquivos soltos na raiz (como `index.html`, `styles.css`, `sw.js`) podem ser enviados direto. Para mudar algo dentro de `src` (inclusive `src/ui`) ou `icons`, arraste a pasta **inteira** `src` (ou `icons`) de novo, para os arquivos caírem na pasta certa; nunca envie sozinho um arquivo que está dentro de uma pasta, ele iria parar na raiz. Arquivo com o mesmo nome substitui o antigo.
2. Troque a versão no `sw.js`, direto no site do GitHub: no repositório, clique em **sw.js**, clique no **lápis** (Edit this file), na primeira linha troque `copa-v1` por `copa-v2` (na vez seguinte, `v3`, e assim por diante) e clique em **Commit changes**. Sem isso o celular continua com a versão velha.
3. No celular, **feche o app e abra duas vezes** para carregar a versão nova.
