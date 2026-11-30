# SpOBSfy

Widget de "now playing" do Spotify para usar como **Browser Source no OBS** (uso pessoal).
Mostra a capa, o título, o artista e uma barra de progresso que anda suavemente, com fundo
transparente. Feito com Next.js (App Router), TypeScript e Tailwind CSS. Não usa base de dados
nem contas de utilizador.

## 1. Criar a app no Spotify Developer Dashboard

1. Abre <https://developer.spotify.com/dashboard> e entra com a tua conta Spotify.
2. Clica em **Create app** e dá-lhe um nome e uma descrição à tua escolha.
3. Em **Redirect URIs** adiciona exatamente:

   ```
   http://127.0.0.1:3000/api/spotify/callback
   ```

   O Spotify já não aceita `localhost`; tem de ser o IP loopback `127.0.0.1`.
4. Em **Which API/SDKs are you planning to use?** escolhe **Web API** e guarda.
5. Abre a app, vai a **Settings** e copia:
   - **Client ID**
   - **Client secret** (clica em **View client secret**)

## 2. Correr o projeto

```bash
npm install
```

Copia o ficheiro de exemplo e preenche-o:

```bash
cp .env.example .env.local
```

(no PowerShell: `Copy-Item .env.example .env.local`)

No `.env.local` preenche, para já, estas três variáveis:

| Variável | Valor |
| --- | --- |
| `SPOTIFY_CLIENT_ID` | O Client ID da tua app |
| `SPOTIFY_CLIENT_SECRET` | O Client secret da tua app |
| `SPOTIFY_REDIRECT_URI` | `http://127.0.0.1:3000/api/spotify/callback` |

Depois arranca o servidor:

```bash
npm run dev
```

## 3. Obter o refresh token (só uma vez)

1. Abre <http://127.0.0.1:3000/api/spotify/login> (usa sempre `127.0.0.1`, não `localhost`).
2. Aceita as permissões no Spotify (`user-read-currently-playing`, `user-read-playback-state` e
   `user-modify-playback-state`; esta última só é usada pelo chat da Twitch).
3. Vais ser levado a uma página que mostra a linha `SPOTIFY_REFRESH_TOKEN=...`. Copia-a para o
   `.env.local`.
4. Pára e volta a arrancar o `npm run dev` para o Next.js ler o novo valor.

O refresh token não expira por si; só precisas de repetir este passo se revogares o acesso da app
na tua conta Spotify.

## 4. Adicionar ao OBS

1. No OBS, adiciona uma fonte **Browser** (Browser Source).
2. Em **URL** escreve:

   ```
   http://127.0.0.1:3000/widget
   ```

3. Em **Width** coloca `400` e em **Height** `150`.
4. Deixa o **Custom CSS** como está (sem CSS personalizado extra): o fundo da página já é
   transparente.

O servidor (`npm run dev`, ou `npm run build` + `npm start`) tem de estar a correr enquanto usas o
widget.

### Arrancar o servidor automaticamente quando o OBS abre

Em vez de correres o `npm run dev` à mão, podes pedir ao próprio OBS que ligue o servidor. É um passo feito uma única vez:

1. No OBS, vai a **Ferramentas > Scripts** (Tools > Scripts).
2. Clica no **+** e escolhe o ficheiro `scripts\obs-autostart.lua` deste projeto.

A partir daí, sempre que abres o OBS (pelo ícone normal), o servidor arranca sem janela em segundo plano e, quando fechas o OBS, é parado. Na primeira vez (e sempre que o código mudar) faz primeiro o build, o que demora alguns segundos; o widget só responde depois disso.

Notas:

- Se o servidor já estiver a correr na porta 3000 (por exemplo, o `npm run dev`), é reutilizado e não é parado no fim.
- O arranque é totalmente silencioso (sem janelas). Se o OBS não suportar a forma silenciosa, o script usa uma alternativa que pode piscar uma janela de consola; isso fica registado em Ferramentas > Scripts > Script Log.
- Os registos ficam em `.next\server.log`, `.next\server.err.log` e `.next\build.log`.
- Se mudares o projeto de pasta, volta a adicionar o script no OBS.

### Parâmetros opcionais do URL

| Parâmetro | Exemplo | O que faz |
| --- | --- | --- |
| `hideOnPause` | `?hideOnPause=0` | Por omissão o cartão esconde-se (tudo desliza para trás da capa e a capa faz fade) quando a música pára ou não há nada a tocar. Com `0` fica sempre visível: congelado em pausa e com "Nada a tocar" quando parado. |
| `scale` | `?scale=1.5` | Escala o widget (por omissão `1`). Aumenta também o Width/Height da fonte no OBS. |
| `key` | `?key=A_TUA_CHAVE` | Obrigatório se definires `WIDGET_KEY` no `.env.local`. |

Podes combinar vários: `http://127.0.0.1:3000/widget?hideOnPause=0&scale=1.25`.

Se definires `WIDGET_KEY`, tanto a página `/widget` como o endpoint `/api/now-playing` rejeitam
pedidos sem a chave certa.

## Chat da Twitch: `!sr` e `!queue` (opcional)

O servidor pode ligar-se ao chat da Twitch e deixar os espectadores pedir músicas:

| Comando | O que faz |
| --- | --- |
| `!sr <nome ou link do Spotify>` | Pesquisa a música (ou usa o link/URI `spotify:track:...`) e junta-a à fila do Spotify. |
| `!queue` | Mostra o que está a tocar e as próximas 5 músicas (os pedidos do chat aparecem com `@quem pediu`). |

Regras: cada espectador espera 30 s entre pedidos e pode ter até 3 músicas na fila de cada vez
(configurável); mods e o broadcaster não têm limites. Músicas repetidas e links de álbuns/playlists
são recusados. O bot responde no chat em português.

**Requisitos:** o Spotify tem de ser **Premium** (limitação da API para adicionar à fila), com o
Spotify aberto num dispositivo ativo, e é preciso **Node.js 22+** (usa o WebSocket nativo).

### Configuração (uma vez)

1. **Repete o login do Spotify** em <http://127.0.0.1:3000/api/spotify/login> e atualiza o
   `SPOTIFY_REFRESH_TOKEN`: o chat precisa da nova permissão `user-modify-playback-state`.
2. Em <https://dev.twitch.tv/console/apps> cria uma app (**Register Your Application**):
   - **OAuth Redirect URLs**: `http://localhost:3000/api/twitch/callback`
   - **Category**: Chat Bot · **Client Type**: **Confidential**
   - Copia o **Client ID** e gera um **Client Secret**.
3. No `.env.local` preenche `TWITCH_CHANNEL` (o teu canal), `TWITCH_CLIENT_ID`,
   `TWITCH_CLIENT_SECRET` e `TWITCH_REDIRECT_URI` (ver `.env.example`).
4. Com o servidor a correr, abre <http://localhost:3000/api/twitch/login> **com a conta que vai
   falar no chat** (a tua, ou uma conta de bot se preferires que as mensagens venham de outro nome;
   nesse caso torna-a moderadora para evitar limites de velocidade). Copia a linha
   `TWITCH_REFRESH_TOKEN=...` para o `.env.local`.
5. Reinicia o servidor. No terminal (e em `.next\server.log` se usares o OBS) aparece
   `[twitch] Ligado ao chat de #canal como ...`.

Sem `TWITCH_CHANNEL` o bot fica desligado e tudo o resto funciona como antes.

### Notas

- O bot liga-se quando o servidor arranca e religa-se sozinho se a ligação cair. Os tokens da
  Twitch são renovados automaticamente.
- A fila do Spotify inclui as músicas que vêm a seguir da playlist/álbum; os pedidos do chat são
  sempre adicionados antes delas (o Spotify toca primeiro a fila manual).
- Se `localhost` não funcionar como Redirect URL na tua app da Twitch, usa o mesmo valor (exato) nos
  dois sítios: na consola da Twitch e em `TWITCH_REDIRECT_URI`.

## Como funciona

- `/api/now-playing` renova o access token com o refresh token (e guarda-o em memória até
  expirar), consulta o Spotify e devolve JSON limpo. Trata "nada a tocar" (204), token expirado
  (401, renova e repete uma vez), limite de pedidos (429, respeita o `Retry-After`) e erros de rede.
- `/widget` pergunta ao servidor de ~3 em ~3 segundos e interpola o progresso localmente entre
  pedidos, por isso a barra e o tempo andam suaves. Em pausa, a barra congela.
- Títulos e artistas muito compridos passam a andar em marquee.

## Segurança

- O **Client Secret** e o **refresh token** vivem apenas no `.env.local` e são usados só no
  servidor (rotas `/api/...`). Nunca são enviados para o browser.
- O `.env.local` está no `.gitignore`, por isso não vai para o git. Só o `.env.example` (sem
  segredos) é versionado.
- Se partilhares o URL do widget fora da tua máquina, define uma `WIDGET_KEY`.

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento em <http://127.0.0.1:3000> |
| `npm run build` | Build de produção |
| `npm start` | Corre o build de produção |
| `npm run lint` | ESLint |
