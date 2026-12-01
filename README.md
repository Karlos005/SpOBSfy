# SpOBSfy

[English version](README.en.md)

Widget de **"a tocar agora" do Spotify para o OBS**, com **pedidos de músicas pelo chat da Twitch**
(`!sr` e `!queue`). Uso pessoal, sem base de dados nem contas de utilizadores.

<p align="center">
  <img src="docs/images/widget-a-tocar.png" alt="Widget a mostrar capa, título, artista e barra de progresso" width="320">
</p>

- Mostra a capa, o título, o artista e uma barra de progresso que anda suavemente, com fundo
  transparente (Browser Source do OBS).
- O chat da Twitch pode pedir músicas (`!sr`) e ver a fila (`!queue`). *(opcional)*
- O servidor liga-se **sozinho quando abres o OBS** e desliga-se quando o fechas. *(opcional, Windows)*
- Feito com Next.js (App Router), TypeScript e Tailwind CSS.

## Índice

1. [Requisitos](#1-requisitos)
2. [Instalar o projeto](#2-instalar-o-projeto)
3. [Criar a app no Spotify](#3-criar-a-app-no-spotify)
4. [Ligar a conta do Spotify (refresh token)](#4-ligar-a-conta-do-spotify-refresh-token)
5. [Testar o widget](#5-testar-o-widget)
6. [Adicionar ao OBS](#6-adicionar-ao-obs)
7. [Arrancar o servidor automaticamente com o OBS](#7-arrancar-o-servidor-automaticamente-com-o-obs)
8. [Chat da Twitch: `!sr` e `!queue` (opcional)](#8-chat-da-twitch-sr-e-queue-opcional)
9. [Referência](#9-referência)
10. [Resolução de problemas](#10-resolução-de-problemas)

---

## 1. Requisitos

| O quê | Para quê |
| --- | --- |
| [Node.js](https://nodejs.org) **22 ou superior** | Correr o servidor (o bot da Twitch usa o WebSocket nativo do Node 22+). Tem de estar no `PATH`. |
| [Git](https://git-scm.com) | Para descarregar o projeto (`git clone`). Sem Git, dá para usar o ZIP (ver o passo 2). |
| [OBS Studio](https://obsproject.com) | Mostrar o widget como Browser Source. |
| Conta Spotify | Ler o que está a tocar. |
| Spotify **Premium** | Só para o `!sr` (a API do Spotify só deixa adicionar à fila a contas Premium). |
| Windows 10/11 | Só para o arranque automático com o OBS (os scripts usam PowerShell). O resto funciona em qualquer sistema. |

---

## 2. Instalar o projeto

Vais escrever alguns comandos numa **consola** (terminal). Se nunca usaste uma, o [passo 4.1](#41-abrir-a-consola-dentro-da-pasta-do-projeto)
mostra como a abrir numa pasta.

1. **Descarregar o projeto.** Escolhe a pasta onde o queres guardar (por exemplo `Documentos\GitHub`),
   abre uma consola nessa pasta e escreve:

   ```bash
   git clone https://github.com/Karlos005/SpOBSfy.git
   ```

   Isto cria a pasta `SpOBSfy`. *(Sem Git: no GitHub clica em **Code → Download ZIP** e extrai o ZIP; a
   pasta pode chamar-se `SpOBSfy-main`, é a mesma coisa.)*

2. **Instalar as dependências.** Abre uma consola **dentro da pasta `SpOBSfy`** e escreve:

   ```bash
   npm install
   ```

   Demora um ou dois minutos e só é preciso fazer uma vez.

3. **Criar o ficheiro de configuração** a partir do exemplo, na mesma consola:

   ```bash
   copy .env.example .env.local
   ```

   (no macOS/Linux: `cp .env.example .env.local`)

O `.env.local` guarda os segredos e **nunca vai para o git**. Vais preenchê-lo aos poucos nos
próximos passos.

Para o editar, clica com o botão direito no ficheiro `.env.local` (na pasta do projeto) → **Abrir com** →
**Bloco de Notas** (ou o VS Code, se o tiveres). Como o nome começa por ponto, se não o vires ativa
**Ver → Mostrar → Extensões de nomes de ficheiros** e confirma que não se chama `.env.local.txt`.
Ao [fim do README](#variáveis-do-envlocal) vês como o ficheiro deve ficar.

---

## 3. Criar a app no Spotify

1. Abre <https://developer.spotify.com/dashboard> e entra com a tua conta.
2. Clica em **Create app**, dá-lhe um nome e uma descrição à tua escolha.

   ![Criar app no dashboard do Spotify](docs/images/spotify-1-criar-app.png)

3. Em **Redirect URIs** adiciona **exatamente**:

   ```
   http://127.0.0.1:3000/api/spotify/callback
   ```

   O Spotify já não aceita `localhost`; tem de ser o IP `127.0.0.1`.

   ![Redirect URI no Spotify](docs/images/spotify-2-redirect-uri.png)

4. Em **Which API/SDKs are you planning to use?** escolhe **Web API** e guarda.

   ![Escolher Web API](docs/images/spotify-3-web-api.png)

5. Abre a app → **Settings** e copia o **Client ID** e o **Client secret** (**View client secret**).

   ![Client ID e Client secret](docs/images/spotify-3-credenciais.png)

6. Preenche no `.env.local`:

   | Variável | Valor |
   | --- | --- |
   | `SPOTIFY_CLIENT_ID` | O Client ID da tua app |
   | `SPOTIFY_CLIENT_SECRET` | O Client secret da tua app |
   | `SPOTIFY_REDIRECT_URI` | `http://127.0.0.1:3000/api/spotify/callback` |

---

## 4. Ligar a conta do Spotify (refresh token)

Isto faz-se **uma vez**. Vais precisar da **consola** (também chamada *terminal*): é uma janela preta
onde se escrevem comandos. Não é preciso saber programar, basta seguir os passos.

### 4.1 Abrir a consola dentro da pasta do projeto

A consola tem de ser aberta **na pasta do projeto**, ou seja, a pasta `SpOBSfy` que foi criada quando
fizeste o clone (passo 2).

1. Abre o **Explorador de Ficheiros** e encontra a pasta `SpOBSfy` (a que está no sítio onde fizeste o clone).
2. Clica com o **botão direito do rato na pasta `SpOBSfy`** e escolhe **Abrir no Terminal**.

   ![Botão direito na pasta SpOBSfy e Abrir no Terminal](docs/images/consola-abrir-no-terminal.png)

3. Abre-se uma janela onde a última linha termina em `SpOBSfy>`. Se terminar noutra pasta, fechaste a
   pasta errada: fecha a janela e repete.

> **Não aparece «Abrir no Terminal»?** (Windows 10, por exemplo.) Abre a pasta `SpOBSfy`, clica na
> **barra de endereço** do Explorador (onde aparece o caminho da pasta), apaga o texto, escreve `cmd` e
> carrega em **Enter**. Abre-se uma consola já dentro da pasta certa.

### 4.2 Ligar o servidor com `npm run dev`

1. Na consola escreve o comando abaixo e carrega em **Enter**:

   ```bash
   npm run dev
   ```

2. Espera uns segundos até aparecer **Ready**. A consola fica "ocupada": é normal, quer dizer que o
   servidor está a correr.

   ![Consola com o npm run dev a correr](docs/images/consola-npm-run-dev.png)

3. **Não feches esta janela** enquanto fazes os próximos passos. Podes minimizá-la.

### 4.3 Fazer o login no Spotify

1. Abre no browser <http://127.0.0.1:3000/api/spotify/login> (usa sempre `127.0.0.1`, não `localhost`).
2. Aceita as permissões no Spotify:
   - `user-read-currently-playing` e `user-read-playback-state`: ler o que está a tocar;
   - `user-modify-playback-state`: juntar músicas à fila (só usada pelo chat da Twitch).
3. Vais ser levado a uma página com a linha `SPOTIFY_REFRESH_TOKEN=...`. Copia-a para o `.env.local`
   e guarda o ficheiro.

   ![Página com o refresh token do Spotify](docs/images/spotify-token.png)

### 4.4 Reiniciar o servidor

Para o servidor ler o novo valor, **pára-o e volta a ligá-lo**: clica na janela da consola, carrega em
**Ctrl + C** (se perguntar se queres terminar, escreve `S` e Enter) e depois escreve outra vez
`npm run dev`.

O Spotify indica no dashboard que o refresh token da app tem uma validade de **180 dias**
(*Refresh Token Lifetime*). Quando o widget deixar de funcionar com o erro `auth`, repete este passo 4.
Também precisas de o repetir se revogares o acesso da app na tua conta Spotify, ou se a app passar a
precisar de novas permissões.

---

## 5. Testar o widget

Com o servidor a correr e uma música a tocar no Spotify, abre no browser:

<http://127.0.0.1:3000/widget>

Deves ver o cartão do widget. O fundo é transparente, por isso no browser aparece sobre o fundo da
página. Se não aparecer nada, vê a [resolução de problemas](#10-resolução-de-problemas).

---

## 6. Adicionar ao OBS

1. No OBS, no painel **Fontes** (em baixo, à direita), clica no botão **+**.

   ![Painel Fontes do OBS com o botão +](docs/images/obs-1a-painel-fontes.png)

2. Na lista que aparece, escolhe **Navegador** (*Browser*) **①** e clica em **Adicionar um novo Navegador**
   **②**. Dá-lhe um nome à tua escolha (por exemplo `Spotify`) e confirma.

   ![Adicionar fonte Navegador no OBS](docs/images/obs-1b-escolher-navegador.png)

3. Abrem-se as propriedades da fonte. Preenche os 3 campos realçados no print (no OBS em português
   chamam-se **URL**, **Largura** e **Altura**):
   1. **URL**: `http://127.0.0.1:3000/widget`
   2. **Largura** (*Width*): `400`
   3. **Altura** (*Height*): `150`

   Deixa a **CSS personalizada** como está: o OBS já a preenche com `background-color: rgba(0, 0, 0, 0)`,
   e o fundo transparente é o que o widget precisa. Clica em **Aceitar**.

   ![Propriedades da fonte Browser](docs/images/obs-2-propriedades-browser.png)

4. Posiciona e redimensiona a fonte na cena como quiseres.

O servidor (`npm run dev`, ou `npm run build` + `npm start`) tem de estar a correr enquanto usas o
widget. Para não te preocupares com isso, passa ao próximo passo.

---

## 7. Arrancar o servidor automaticamente com o OBS

Em vez de correres o `npm run dev` à mão, o OBS pode ligar o servidor quando abre e desligá-lo quando
fecha. É um passo feito **uma única vez** (Windows).

### Instalar o script

1. **Antes de mais**, confirma que já fizeste `npm install` e preencheste o `.env.local` (passos 2 a 4).
2. No OBS, abre o menu **Ferramentas** (*Tools*) → **Scripts**.

   ![Menu Ferramentas > Scripts](docs/images/obs-3-ferramentas-scripts.png)

3. Na janela **Scripts**, no separador **Scripts**, clica no botão **+** (em baixo, à esquerda).

   ![Janela Scripts do OBS](docs/images/obs-4-janela-scripts.png)

4. Abre-se uma janela para escolher o ficheiro. Vai à pasta **`scripts`** dentro da pasta do projeto e
   escolhe o ficheiro **`obs-autostart.lua`**, depois clica em **Abrir**.

   ![Escolher o ficheiro obs-autostart.lua](docs/images/obs-5-escolher-ficheiro.png)

   **Onde está o script?** Está dentro da pasta onde fizeste o clone do projeto, em:

   ```
   SpOBSfy\scripts\obs-autostart.lua
   ```

   Por exemplo, se clonaste o projeto para `Documentos\GitHub` (como no print), o caminho completo é
   `C:\Users\O_TEU_UTILIZADOR\Documents\GitHub\SpOBSfy\scripts\obs-autostart.lua`.
   No print: **①** é o caminho da pasta (`Documentos > GitHub > SpOBSfy > scripts`) e **②** é o ficheiro
   `obs-autostart.lua`. Se não te lembras onde clonaste o projeto, procura a pasta `SpOBSfy` no
   Explorador de Ficheiros: o script está na subpasta `scripts`.

5. O script aparece na lista, com a descrição *"Liga o servidor do widget Spotify (SpOBSfy) ao abrir o
   OBS e desliga-o ao fechar."* No **Script Log** deves ver `[SpOBSfy] start-server.ps1 iniciado (sem janela).`

   ![Script carregado no OBS](docs/images/obs-6-script-adicionado.png)

A partir daqui, sempre que abres o OBS (pelo ícone normal), o servidor arranca sem janela em segundo
plano e, quando fechas o OBS, é parado.

### O que cada script faz

| Ficheiro | Função |
| --- | --- |
| `scripts/obs-autostart.lua` | É o que adicionas ao OBS. Ao carregar, corre `start-server.ps1` (sem janela); quando o OBS fecha, corre `stop-server.ps1`. |
| `scripts/start-server.ps1` | Se a porta 3000 ainda estiver livre: faz `npm run build` quando o código mudou desde o último build (ou ainda não há build) e arranca o servidor em produção em segundo plano. Guarda o PID em `.next\server.pid`. |
| `scripts/stop-server.ps1` | Pára o servidor que o `start-server.ps1` arrancou (e só esse). |

Também podes correr o `start-server.ps1` e o `stop-server.ps1` à mão, num PowerShell.

### Notas importantes

- **Na primeira vez** (e sempre que o código mudar) o script faz primeiro o build, o que demora alguns
  segundos. O widget só responde depois disso: se o OBS mostrar o widget em branco, espera um pouco e
  usa o botão de atualizar (*Refresh cache of current page*) nas propriedades da fonte.
- **Mudaste o `.env.local`?** O servidor só lê o ficheiro ao arrancar. Fecha e volta a abrir o OBS (ou
  corre o `stop-server.ps1` e o `start-server.ps1`).
- **O bot da Twitch só está ligado enquanto o OBS estiver aberto**, porque corre dentro do mesmo servidor.
- Se o servidor já estiver a correr na porta 3000 (por exemplo, o `npm run dev`), é reutilizado e **não**
  é parado quando fechas o OBS.
- O arranque é totalmente silencioso. Se o OBS não suportar a forma sem janela, o script usa uma
  alternativa que pode piscar uma janela de consola; isso fica registado no Script Log.
- O `node` e o `npm` têm de estar no `PATH` do Windows. Se instalaste o Node com o OBS aberto, reinicia o OBS.
- Se mudares o projeto de pasta, volta a adicionar o script no OBS.

### Onde ver os registos

Estão todos na pasta `.next\` do projeto:

| Ficheiro | Conteúdo |
| --- | --- |
| `server.log` | Saída do servidor (inclui as linhas `[twitch] ...` do bot). |
| `server.err.log` | Erros do servidor. |
| `build.log` | Saída do build. |

---

## 8. Chat da Twitch: `!sr` e `!queue` (opcional)

O servidor pode ligar-se ao chat da Twitch e deixar os espectadores pedir músicas:

| Comando | O que faz |
| --- | --- |
| `!sr <nome ou link do Spotify>` | Pesquisa a música (ou usa o link/URI `spotify:track:...`) e junta-a à fila do Spotify. |
| `!queue` | Mostra o que está a tocar e as próximas 5 músicas (os pedidos do chat aparecem com `@quem pediu`). |

<p align="center">
  <img src="docs/images/chat-exemplo.png" alt="Exemplo de conversa com o bot no chat" width="460">
</p>

**Regras** (as predefinições podem ser mudadas, ver a [tabela de variáveis](#variáveis-do-envlocal)):

- Cada espectador espera 30 s entre pedidos e pode ter até 3 músicas na fila de cada vez.
- Mods e o broadcaster não têm limites.
- Músicas repetidas e links de álbuns/playlists são recusados.
- O bot responde no chat em inglês.
- O Spotify tem de estar **aberto num dispositivo ativo** (PC, telemóvel...) e a conta tem de ser **Premium**.

### Configuração (uma vez)

1. **Repete o login do Spotify** (passos 4.3 e 4.4) e atualiza o `SPOTIFY_REFRESH_TOKEN`: o chat precisa da
   permissão `user-modify-playback-state`, que o token antigo não tem.
2. Abre <https://dev.twitch.tv/console/apps> (entra com a tua conta da Twitch; a Twitch exige a
   **autenticação em dois passos** ativada na conta para registar apps) e clica em
   **Regista a tua aplicação** (*Register Your Application*) **①**.

   ![Consola de aplicações da Twitch](docs/images/twitch-1a-consola-aplicacoes.png)

   Preenche o formulário (o **Nome** é à tua escolha) e clica em **Criar** **④**:
   1. **URL de redirecionamento OAuth** (*OAuth Redirect URLs*): `http://localhost:3000/api/twitch/callback`
      e clica em **Adicionar** (sem isto o endereço não fica guardado).
   2. **Categoria** (*Category*): `Chat Bot`.
   3. **Tipo de cliente** (*Client Type*): `Confidencial` (*Confidential*).

   ![Registar a app na Twitch](docs/images/twitch-1b-registar-app.png)

3. A app criada aparece na lista (②, na imagem anterior). Clica em **Gerir**: abre-se a página da app.
   Copia o **ID de cliente** (*Client ID*) **①** e clica em **Novo segredo** (*New Secret*) **②** para gerar
   o **Segredo de cliente** (*Client Secret*). **A Twitch só mostra o segredo uma vez**: copia-o logo; se o
   perderes, gera outro.

   ![ID de cliente e segredo da Twitch](docs/images/twitch-2-credenciais.png)

4. Preenche no `.env.local`: `TWITCH_CHANNEL` (o nome do teu canal, sem `#`), `TWITCH_CLIENT_ID`,
   `TWITCH_CLIENT_SECRET` e `TWITCH_REDIRECT_URI=http://localhost:3000/api/twitch/callback`.
5. Com o servidor a correr, abre <http://localhost:3000/api/twitch/login> **com a conta que vai falar
   no chat**: a tua, ou uma conta de bot se preferires que as mensagens venham de outro nome (nesse caso
   torna-a moderadora do canal para evitar limites de velocidade). Autoriza e copia a linha
   `TWITCH_REFRESH_TOKEN=...` para o `.env.local`.

   ![Página com o refresh token da Twitch](docs/images/twitch-token.png)

6. **Reinicia o servidor.** Deves ver no terminal (ou em `.next\server.log`) a linha
   `[twitch] Ligado ao chat de #teucanal como ...`.

   ![Terminal com o bot ligado](docs/images/terminal-bot-ligado.png)

Sem `TWITCH_CHANNEL` o bot fica desligado e tudo o resto funciona como antes.

> Se a Twitch recusar o `localhost` como Redirect URL, usa o mesmo valor (exato) nos dois sítios: na
> consola da Twitch e em `TWITCH_REDIRECT_URI`.

---

## 9. Referência

### Variáveis do `.env.local`

Assim deve ficar o `.env.local` depois de preenchido (os valores secretos estão desfocados no print).
Cada variável numa linha, **sem espaços** à volta do `=` e **sem aspas**:

![Exemplo de um .env.local preenchido, com os valores secretos desfocados](docs/images/env-local-exemplo.png)

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `SPOTIFY_CLIENT_ID` | sim | Client ID da app do Spotify. |
| `SPOTIFY_CLIENT_SECRET` | sim | Client secret da app do Spotify. |
| `SPOTIFY_REDIRECT_URI` | sim | `http://127.0.0.1:3000/api/spotify/callback` (igual ao registado no Spotify). |
| `SPOTIFY_REFRESH_TOKEN` | sim | Obtido no passo 4. |
| `WIDGET_KEY` | não | Se definida, o widget e `/api/now-playing` só respondem com `?key=...`. |
| `TWITCH_CHANNEL` | para o bot | Canal onde o bot escuta. Sem ele o bot fica desligado. |
| `TWITCH_CLIENT_ID` | para o bot | Client ID da app da Twitch. |
| `TWITCH_CLIENT_SECRET` | para o bot | Client Secret da app da Twitch. |
| `TWITCH_REDIRECT_URI` | para o bot | Por omissão `http://localhost:3000/api/twitch/callback`. |
| `TWITCH_REFRESH_TOKEN` | para o bot | Obtido no passo 8. |
| `TWITCH_SR_COOLDOWN_SEC` | não | Segundos entre pedidos do mesmo espectador (por omissão `30`). |
| `TWITCH_SR_MAX_PER_USER` | não | Músicas do mesmo espectador ao mesmo tempo na fila (por omissão `3`). |

### Parâmetros opcionais do URL do widget

| Parâmetro | Exemplo | O que faz |
| --- | --- | --- |
| `hideOnPause` | `?hideOnPause=0` | Por omissão o cartão esconde-se (tudo desliza para trás da capa e a capa faz fade) quando a música pára ou não há nada a tocar. Com `0` fica sempre visível: congelado em pausa e com "Nada a tocar" quando parado. |
| `scale` | `?scale=1.5` | Escala o widget (por omissão `1`). Aumenta também o Width/Height da fonte no OBS. |
| `key` | `?key=A_TUA_CHAVE` | Obrigatório se definires `WIDGET_KEY` no `.env.local`. |

Podes combinar vários: `http://127.0.0.1:3000/widget?hideOnPause=0&scale=1.25`.

### Scripts npm

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento em <http://127.0.0.1:3000> |
| `npm run build` | Build de produção |
| `npm start` | Corre o build de produção |
| `npm run lint` | ESLint |

### Como funciona

- `/api/now-playing` renova o access token com o refresh token (e guarda-o em memória até expirar),
  consulta o Spotify e devolve JSON limpo. Trata "nada a tocar" (204), token expirado (401, renova e
  repete uma vez), limite de pedidos (429, respeita o `Retry-After`) e erros de rede.
- `/widget` pergunta ao servidor de ~3 em ~3 segundos e interpola o progresso localmente entre
  pedidos, por isso a barra e o tempo andam suaves. Em pausa, a barra congela.
- Títulos e artistas muito compridos passam a andar em marquee.
- O bot da Twitch arranca com o servidor (`src/instrumentation.ts`), liga-se ao chat por IRC sobre
  WebSocket, e usa a API do Spotify para pesquisar, juntar à fila e ler a fila. Religa-se sozinho se a
  ligação cair e renova os tokens da Twitch automaticamente.
- A fila do Spotify inclui as músicas que vêm a seguir da playlist/álbum; os pedidos do chat são sempre
  adicionados antes delas (o Spotify toca primeiro a fila manual).

### Segurança

- O **Client Secret** e os **refresh tokens** (Spotify e Twitch) vivem apenas no `.env.local` e são
  usados só no servidor. Nunca são enviados para o browser.
- O `.env.local` está no `.gitignore`, por isso não vai para o git. Só o `.env.example` (sem segredos)
  é versionado.
- O servidor só escuta em `127.0.0.1` (a tua máquina). Se partilhares o URL do widget fora dela, define
  uma `WIDGET_KEY`.
- Nos prints que partilhares, esconde sempre os Client Secrets e os refresh tokens.

---

## 10. Resolução de problemas

| Sintoma | O que fazer |
| --- | --- |
| O widget está em branco no OBS | Confirma que o servidor está a correr (abre <http://127.0.0.1:3000/widget> no browser). Com o arranque automático, espera o build terminar (ver `.next\build.log`) e atualiza a fonte. |
| `npm` / `git` "não é reconhecido como um comando" | O Node.js (ou o Git) não está instalado, ou instalaste-o com a consola aberta: instala-o, **fecha a consola** e abre outra. |
| O `.env.local` não faz efeito | Confirma que o ficheiro se chama mesmo `.env.local` (e não `.env.local.txt`), que está na pasta `SpOBSfy`, e reinicia o servidor. |
| `/api/now-playing` devolve `config` / "Variáveis de ambiente em falta" | Falta preencher algo no `.env.local`, ou não reiniciaste o servidor depois de o editar. |
| `auth` / "O Spotify recusou as credenciais" | Client ID/Secret errados ou refresh token revogado: repete o passo 4. |
| O widget mostra "Nada a tocar" com `hideOnPause=0` | Não há nada a tocar no Spotify, ou está em pausa há muito tempo. Dá play numa música. |
| O login do Spotify dá "INVALID_CLIENT: Invalid redirect URI" | O `SPOTIFY_REDIRECT_URI` tem de ser **igual** ao registado no dashboard, com `127.0.0.1` e sem barra no fim. |
| O login diz que o `state` não bate certo | Começa o login de novo, no mesmo browser, e usa o mesmo host do redirect URI (`127.0.0.1` para o Spotify, `localhost` para a Twitch). |
| Porta 3000 ocupada | Há outro servidor a correr. Fecha-o, ou deixa-o a correr e usa o widget com ele. |
| `[twitch] ... Bot desativado` no log | Falta `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` ou `TWITCH_REFRESH_TOKEN`: ver o passo 8. |
| A Twitch: "redirect_uri does not match" | O `TWITCH_REDIRECT_URI` tem de ser **igual** ao OAuth Redirect URL registado na consola da Twitch. |
| O bot não responde no chat | Vê o log (`[twitch] ...`). Confirma que `TWITCH_CHANNEL` é o nome certo do canal e que o login da Twitch foi feito com a conta que deve falar. |
| `!sr` diz que o Spotify não está ativo | Abre o Spotify no PC (ou outro dispositivo) e dá play a algo, para existir um dispositivo ativo. |
| `!sr` diz "problema de permissões no Spotify" | A conta não é Premium, ou o refresh token é antigo: repete o passo 4. |
| O OBS não arranca o servidor | Vê o **Script Log** (Ferramentas → Scripts). Confirma que o Node está no `PATH` e que fizeste `npm install`. Os erros ficam em `.next\server.err.log` e `.next\build.log`. |
