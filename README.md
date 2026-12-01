# SpOBSfy

[Versão em português](README.pt.md)

A **"now playing" Spotify widget for OBS**, with **song requests from Twitch chat** (`!sr` and
`!queue`). Personal use: no database and no user accounts.

<p align="center">
  <img src="docs/images/widget-a-tocar.png" alt="Widget showing the cover art, title, artist and progress bar" width="320">
</p>

- Shows the cover art, title, artist and a smoothly moving progress bar, on a transparent background
  (an OBS Browser Source).
- Twitch chat can request songs (`!sr`) and see the queue (`!queue`). *(optional)*
- The server starts **by itself when you open OBS** and stops when you close it. *(optional, Windows)*
- Built with Next.js (App Router), TypeScript and Tailwind CSS.

> **About the screenshots:** they were taken on a Portuguese system (OBS, Windows and the Twitch console
> are in Portuguese). The text below always gives the English name of each button or field, for example
> *Navegador* = **Browser**, *Largura* = **Width**, *Altura* = **Height**, *Ferramentas* = **Tools**,
> *Gerir* = **Manage**.

## Contents

1. [Requirements](#1-requirements)
2. [Install the project](#2-install-the-project)
3. [Create the Spotify app](#3-create-the-spotify-app)
4. [Connect your Spotify account (refresh token)](#4-connect-your-spotify-account-refresh-token)
5. [Test the widget](#5-test-the-widget)
6. [Add it to OBS](#6-add-it-to-obs)
7. [Start the server automatically with OBS](#7-start-the-server-automatically-with-obs)
8. [Twitch chat: `!sr` and `!queue` (optional)](#8-twitch-chat-sr-and-queue-optional)
9. [Reference](#9-reference)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Requirements

| What | What for |
| --- | --- |
| [Node.js](https://nodejs.org) **22 or newer** | Runs the server (the Twitch bot uses Node 22+'s built-in WebSocket). Must be in your `PATH`. |
| [Git](https://git-scm.com) | To download the project (`git clone`). Without Git you can use the ZIP (see step 2). |
| [OBS Studio](https://obsproject.com) | Shows the widget as a Browser Source. |
| Spotify account | Reads what is playing. |
| Spotify **Premium** | Only for `!sr` (the Spotify API only lets Premium accounts add to the queue). |
| Windows 10/11 | Only for starting the server automatically with OBS (the scripts use PowerShell). Everything else works on any system. |

---

## 2. Install the project

You will type a few commands in a **console** (terminal). If you have never used one,
[step 4.1](#41-open-the-console-inside-the-project-folder) shows how to open one in a folder.

1. **Download the project.** Pick the folder where you want to keep it (for example
   `Documents\GitHub`), open a console in that folder and type:

   ```bash
   git clone https://github.com/Karlos005/SpOBSfy.git
   ```

   This creates the `SpOBSfy` folder. *(Without Git: on GitHub click **Code → Download ZIP** and extract
   it; the folder may be called `SpOBSfy-main`, which is the same thing.)*

2. **Install the dependencies.** Open a console **inside the `SpOBSfy` folder** and type:

   ```bash
   npm install
   ```

   It takes a minute or two and you only need to do it once.

3. **Create the configuration file** from the example, in the same console:

   ```bash
   copy .env.example .env.local
   ```

   (on macOS/Linux: `cp .env.example .env.local`)

`.env.local` holds your secrets and **never goes to git**. You will fill it in bit by bit in the next
steps.

To edit it, right-click the `.env.local` file (in the project folder) → **Open with** → **Notepad** (or
VS Code, if you have it). Because the name starts with a dot, if you cannot see it enable
**View → Show → File name extensions** and make sure it is not called `.env.local.txt`.
At the [end of this README](#envlocal-variables) you can see how the file should look.

---

## 3. Create the Spotify app

1. Open <https://developer.spotify.com/dashboard> and sign in with your account.
2. Click **Create app** and give it any name and description.

   ![Create an app in the Spotify dashboard](docs/images/spotify-1-criar-app.png)

3. Under **Redirect URIs** add **exactly**:

   ```
   http://127.0.0.1:3000/api/spotify/callback
   ```

   Spotify no longer accepts `localhost`; it has to be the IP `127.0.0.1`.

   ![Redirect URI in Spotify](docs/images/spotify-2-redirect-uri.png)

4. Under **Which API/SDKs are you planning to use?** choose **Web API** and save.

   ![Choose Web API](docs/images/spotify-3-web-api.png)

5. Open the app → **Settings** and copy the **Client ID** and the **Client secret** (**View client
   secret**).

   ![Client ID and Client secret](docs/images/spotify-3-credenciais.png)

6. Fill in `.env.local`:

   | Variable | Value |
   | --- | --- |
   | `SPOTIFY_CLIENT_ID` | Your app's Client ID |
   | `SPOTIFY_CLIENT_SECRET` | Your app's Client secret |
   | `SPOTIFY_REDIRECT_URI` | `http://127.0.0.1:3000/api/spotify/callback` |

---

## 4. Connect your Spotify account (refresh token)

You only do this **once**. You will need the **console** (also called the *terminal*): a black window
where you type commands. You do not need to know how to program, just follow the steps.

### 4.1 Open the console inside the project folder

The console must be opened **in the project folder**, that is, the `SpOBSfy` folder that was created
when you cloned the project (step 2).

1. Open **File Explorer** and find the `SpOBSfy` folder (the one where you ran the clone).
2. **Right-click the `SpOBSfy` folder** and choose **Open in Terminal**.

   ![Right-click the SpOBSfy folder and choose Open in Terminal](docs/images/consola-abrir-no-terminal.png)

3. A window opens whose last line ends in `SpOBSfy>`. If it ends in another folder, you opened the
   wrong one: close the window and try again.

> **No «Open in Terminal» option?** (Windows 10, for example.) Open the `SpOBSfy` folder, click the
> Explorer **address bar** (where the folder path is shown), delete the text, type `cmd` and press
> **Enter**. A console opens already inside the right folder.

### 4.2 Start the server with `npm run dev`

1. In the console, type the command below and press **Enter**:

   ```bash
   npm run dev
   ```

2. Wait a few seconds until **Ready** appears. The console stays "busy": that is normal, it means the
   server is running.

   ![Console with npm run dev running](docs/images/consola-npm-run-dev.png)

3. **Do not close this window** while you do the next steps. You can minimise it.

### 4.3 Log in to Spotify

1. Open <http://127.0.0.1:3000/api/spotify/login> in your browser (always use `127.0.0.1`, not
   `localhost`).
2. Accept the permissions in Spotify:
   - `user-read-currently-playing` and `user-read-playback-state`: read what is playing;
   - `user-modify-playback-state`: add songs to the queue (only used by Twitch chat).
3. You will be taken to a page with the line `SPOTIFY_REFRESH_TOKEN=...`. Copy it into `.env.local`
   and save the file.

   ![Page with the Spotify refresh token](docs/images/spotify-token.png)

### 4.4 Restart the server

For the server to read the new value, **stop it and start it again**: click the console window, press
**Ctrl + C** (if it asks whether to terminate, type `Y` and Enter) and then type `npm run dev` again.

The Spotify dashboard states that the app's refresh token has a lifetime of **180 days**
(*Refresh Token Lifetime*). When the widget stops working with the `auth` error, repeat this step 4.
You also need to repeat it if you revoke the app's access in your Spotify account, or if the app starts
needing new permissions.

---

## 5. Test the widget

With the server running and a song playing in Spotify, open this in your browser:

<http://127.0.0.1:3000/widget>

You should see the widget card. The background is transparent, so in the browser it shows over the
page background. If nothing appears, see [troubleshooting](#10-troubleshooting).

---

## 6. Add it to OBS

1. In OBS, in the **Sources** panel (bottom right), click the **+** button.

   ![OBS Sources panel with the + button](docs/images/obs-1a-painel-fontes.png)

2. In the list that appears, choose **Browser** **①** and click **Add a new Browser** **②** (create a
   new source). Give it any name (for example `Spotify`) and confirm.

   ![Add a Browser source in OBS](docs/images/obs-1b-escolher-navegador.png)

3. The source properties open. Fill in the 3 fields highlighted in the screenshot:
   1. **URL**: `http://127.0.0.1:3000/widget`
   2. **Width** (*Largura*): `400`
   3. **Height** (*Altura*): `150`

   Leave **Custom CSS** as it is: OBS already fills it with `background-color: rgba(0, 0, 0, 0)`, and a
   transparent background is what the widget needs. Click **OK** (*Aceitar*).

   ![Browser source properties](docs/images/obs-2-propriedades-browser.png)

4. Position and resize the source in your scene however you like.

The server (`npm run dev`, or `npm run build` + `npm start`) has to be running while you use the
widget. To avoid having to think about that, go on to the next step.

---

## 7. Start the server automatically with OBS

Instead of running `npm run dev` by hand, OBS can start the server when it opens and stop it when it
closes. You do this **only once** (Windows).

### Install the script

1. **First**, make sure you have already run `npm install` and filled in `.env.local` (steps 2 to 4).
2. In OBS, open the **Tools** menu (*Ferramentas*) → **Scripts**.

   ![Tools > Scripts menu](docs/images/obs-3-ferramentas-scripts.png)

3. In the **Scripts** window, on the **Scripts** tab, click the **+** button (bottom left).

   ![OBS Scripts window](docs/images/obs-4-janela-scripts.png)

4. A file picker opens. Go to the **`scripts`** folder inside the project folder, choose the file
   **`obs-autostart.lua`** and click **Open** (*Abrir*).

   ![Choose the obs-autostart.lua file](docs/images/obs-5-escolher-ficheiro.png)

   **Where is the script?** It is inside the folder where you cloned the project, at:

   ```
   SpOBSfy\scripts\obs-autostart.lua
   ```

   For example, if you cloned the project into `Documents\GitHub` (as in the screenshot), the full path
   is `C:\Users\YOUR_USER\Documents\GitHub\SpOBSfy\scripts\obs-autostart.lua`.
   In the screenshot: **①** is the folder path (`Documents > GitHub > SpOBSfy > scripts`) and **②** is
   the `obs-autostart.lua` file. If you do not remember where you cloned the project, search for the
   `SpOBSfy` folder in File Explorer: the script is in its `scripts` subfolder.

5. The script appears in the list, with the description *"Liga o servidor do widget Spotify (SpOBSfy) ao
   abrir o OBS e desliga-o ao fechar."* (in English: starts the Spotify widget server when OBS opens and
   stops it when it closes). In the **Script Log** you should see
   `[SpOBSfy] start-server.ps1 iniciado (sem janela).` ("started, no window").

   ![Script loaded in OBS](docs/images/obs-6-script-adicionado.png)

From now on, every time you open OBS (with its normal icon), the server starts without a window in the
background and, when you close OBS, it is stopped.

### What each script does

| File | What it does |
| --- | --- |
| `scripts/obs-autostart.lua` | This is the one you add to OBS. When loaded it runs `start-server.ps1` (no window); when OBS closes it runs `stop-server.ps1`. |
| `scripts/start-server.ps1` | If port 3000 is still free: runs `npm run build` when the code changed since the last build (or there is no build yet) and starts the production server in the background. Saves the PID in `.next\server.pid`. |
| `scripts/stop-server.ps1` | Stops the server that `start-server.ps1` started (and only that one). |

You can also run `start-server.ps1` and `stop-server.ps1` by hand in PowerShell.

### Important notes

- **The first time** (and whenever the code changes) the script builds first, which takes a few
  seconds. The widget only responds after that: if OBS shows a blank widget, wait a moment and use the
  refresh button (*Refresh cache of current page*) in the source properties.
- **Changed `.env.local`?** The server only reads the file when it starts. Close and reopen OBS (or run
  `stop-server.ps1` and `start-server.ps1`).
- **The Twitch bot is only connected while OBS is open**, because it runs inside the same server.
- If the server is already running on port 3000 (for example `npm run dev`), it is reused and is **not**
  stopped when you close OBS.
- Startup is completely silent. If OBS does not support the windowless way, the script falls back to one
  that may flash a console window; this is recorded in the Script Log.
- `node` and `npm` must be in the Windows `PATH`. If you installed Node while OBS was open, restart OBS.
- If you move the project to another folder, add the script to OBS again.

### Where to see the logs

They are all in the project's `.next\` folder:

| File | Contents |
| --- | --- |
| `server.log` | Server output (includes the bot's `[twitch] ...` lines). |
| `server.err.log` | Server errors. |
| `build.log` | Build output. |

---

## 8. Twitch chat: `!sr` and `!queue` (optional)

The server can connect to Twitch chat and let viewers request songs:

| Command | What it does |
| --- | --- |
| `!sr <name or Spotify link>` | Searches for the song (or uses the `spotify:track:...` link/URI) and adds it to the Spotify queue. |
| `!queue` | Shows what is playing and the next 5 songs (chat requests appear with `@who requested`). |

<p align="center">
  <img src="docs/images/chat-exemplo.png" alt="Example conversation with the bot in chat" width="460">
</p>

**Rules** (the defaults can be changed, see the [variables table](#envlocal-variables)):

- Each viewer waits 30 s between requests and can have up to 3 songs in the queue at a time.
- Mods and the broadcaster have no limits.
- Duplicate songs and album/playlist links are rejected.
- The bot answers in chat in English.
- Spotify must be **open on an active device** (PC, phone...) and the account must be **Premium**.

### Setup (once)

1. **Repeat the Spotify login** (steps 4.3 and 4.4) and update `SPOTIFY_REFRESH_TOKEN`: the chat needs
   the `user-modify-playback-state` permission, which the old token does not have.
2. Open <https://dev.twitch.tv/console/apps> (sign in with your Twitch account; Twitch requires
   **two-factor authentication** to be enabled on the account to register apps) and click
   **Register Your Application** **①** (*Regista a tua aplicação*).

   ![Twitch applications console](docs/images/twitch-1a-consola-aplicacoes.png)

   Fill in the form (the **Name** is up to you) and click **Create** **④** (*Criar*):
   1. **OAuth Redirect URLs** (*URL de redirecionamento OAuth*): `http://localhost:3000/api/twitch/callback`
      and click **Add** (without this the address is not saved).
   2. **Category**: `Chat Bot`.
   3. **Client Type**: `Confidential` (*Confidencial*).

   ![Register the app on Twitch](docs/images/twitch-1b-registar-app.png)

3. The created app appears in the list (②, in the previous image). Click **Manage** (*Gerir*): the app
   page opens. Copy the **Client ID** (*ID de cliente*) **①** and click **New Secret** (*Novo segredo*)
   **②** to generate the **Client Secret**. **Twitch only shows the secret once**: copy it right away;
   if you lose it, generate another one.

   ![Twitch Client ID and secret](docs/images/twitch-2-credenciais.png)

4. Fill in `.env.local`: `TWITCH_CHANNEL` (your channel name, without `#`), `TWITCH_CLIENT_ID`,
   `TWITCH_CLIENT_SECRET` and `TWITCH_REDIRECT_URI=http://localhost:3000/api/twitch/callback`.
5. With the server running, open <http://localhost:3000/api/twitch/login> **with the account that will
   speak in chat**: yours, or a bot account if you prefer the messages to come from another name (in
   that case make it a moderator of the channel to avoid rate limits). Authorize and copy the
   `TWITCH_REFRESH_TOKEN=...` line into `.env.local`.

   ![Page with the Twitch refresh token](docs/images/twitch-token.png)

6. **Restart the server.** In the terminal (or in `.next\server.log`) you should see the line
   `[twitch] Ligado ao chat de #yourchannel como ...` ("connected to the chat of #yourchannel as ...").

   ![Terminal with the bot connected](docs/images/terminal-bot-ligado.png)

Without `TWITCH_CHANNEL` the bot stays off and everything else works as before.

> If Twitch rejects `localhost` as a Redirect URL, use the same (exact) value in both places: in the
> Twitch console and in `TWITCH_REDIRECT_URI`.

---

## 9. Reference

### `.env.local` variables

This is how `.env.local` should look once filled in (the secret values are blurred in the screenshot).
One variable per line, **no spaces** around the `=` and **no quotes**:

![Example of a filled-in .env.local, with the secret values blurred](docs/images/env-local-exemplo.png)

| Variable | Required | Description |
| --- | --- | --- |
| `SPOTIFY_CLIENT_ID` | yes | Spotify app Client ID. |
| `SPOTIFY_CLIENT_SECRET` | yes | Spotify app Client secret. |
| `SPOTIFY_REDIRECT_URI` | yes | `http://127.0.0.1:3000/api/spotify/callback` (same as registered in Spotify). |
| `SPOTIFY_REFRESH_TOKEN` | yes | Obtained in step 4. |
| `WIDGET_KEY` | no | If set, the widget and `/api/now-playing` only respond with `?key=...`. |
| `TWITCH_CHANNEL` | for the bot | Channel the bot listens to. Without it the bot stays off. |
| `TWITCH_CLIENT_ID` | for the bot | Twitch app Client ID. |
| `TWITCH_CLIENT_SECRET` | for the bot | Twitch app Client Secret. |
| `TWITCH_REDIRECT_URI` | for the bot | Defaults to `http://localhost:3000/api/twitch/callback`. |
| `TWITCH_REFRESH_TOKEN` | for the bot | Obtained in step 8. |
| `TWITCH_SR_COOLDOWN_SEC` | no | Seconds between requests from the same viewer (default `30`). |
| `TWITCH_SR_MAX_PER_USER` | no | Songs from the same viewer in the queue at once (default `3`). |

### Optional widget URL parameters

| Parameter | Example | What it does |
| --- | --- | --- |
| `hideOnPause` | `?hideOnPause=0` | By default the card hides itself (everything slides behind the cover and the cover fades) when the music stops or nothing is playing. With `0` it stays always visible: frozen while paused and showing "Nada a tocar" ("Nothing playing") when stopped. |
| `scale` | `?scale=1.5` | Scales the widget (default `1`). Also increase the source's Width/Height in OBS. |
| `key` | `?key=YOUR_KEY` | Required if you set `WIDGET_KEY` in `.env.local`. |

You can combine several: `http://127.0.0.1:3000/widget?hideOnPause=0&scale=1.25`.

### npm scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server at <http://127.0.0.1:3000> |
| `npm run build` | Production build |
| `npm start` | Runs the production build |
| `npm run lint` | ESLint |

### How it works

- `/api/now-playing` renews the access token with the refresh token (and keeps it in memory until it
  expires), queries Spotify and returns clean JSON. It handles "nothing playing" (204), an expired token
  (401, renews and retries once), rate limiting (429, honours `Retry-After`) and network errors.
- `/widget` asks the server about every ~3 seconds and interpolates the progress locally between
  requests, so the bar and the time move smoothly. While paused, the bar freezes.
- Very long titles and artists scroll as a marquee.
- The Twitch bot starts with the server (`src/instrumentation.ts`), connects to chat over IRC on
  WebSocket, and uses the Spotify API to search, add to the queue and read the queue. It reconnects by
  itself if the connection drops and renews the Twitch tokens automatically.
- The Spotify queue includes the songs that follow from the playlist/album; chat requests are always
  added before them (Spotify plays the manual queue first).

### Security

- The **Client Secret** and the **refresh tokens** (Spotify and Twitch) live only in `.env.local` and
  are used only on the server. They are never sent to the browser.
- `.env.local` is in `.gitignore`, so it does not go to git. Only `.env.example` (no secrets) is
  versioned.
- The server only listens on `127.0.0.1` (your machine). If you share the widget URL outside it, set a
  `WIDGET_KEY`.
- In any screenshots you share, always hide Client Secrets and refresh tokens.

---

## 10. Troubleshooting

| Symptom | What to do |
| --- | --- |
| The widget is blank in OBS | Check that the server is running (open <http://127.0.0.1:3000/widget> in the browser). With automatic start, wait for the build to finish (see `.next\build.log`) and refresh the source. |
| `npm` / `git` "is not recognized as a command" | Node.js (or Git) is not installed, or you installed it with the console open: install it, **close the console** and open another one. |
| `.env.local` has no effect | Make sure the file is really called `.env.local` (not `.env.local.txt`), that it is in the `SpOBSfy` folder, and restart the server. |
| `/api/now-playing` returns `config` / "Variáveis de ambiente em falta" (missing environment variables) | Something is missing in `.env.local`, or you did not restart the server after editing it. |
| `auth` / "O Spotify recusou as credenciais" (Spotify rejected the credentials) | Wrong Client ID/Secret or revoked refresh token: repeat step 4. |
| The widget shows "Nada a tocar" with `hideOnPause=0` | Nothing is playing in Spotify, or it has been paused for a long time. Press play on a song. |
| Spotify login gives "INVALID_CLIENT: Invalid redirect URI" | `SPOTIFY_REDIRECT_URI` must be **identical** to the one registered in the dashboard, with `127.0.0.1` and no trailing slash. |
| The login says the `state` does not match | Start the login again, in the same browser, and use the same host as the redirect URI (`127.0.0.1` for Spotify, `localhost` for Twitch). |
| Port 3000 busy | Another server is running. Close it, or leave it running and use the widget with it. |
| `[twitch] ... Bot desativado` ("bot disabled") in the log | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` or `TWITCH_REFRESH_TOKEN` is missing: see step 8. |
| Twitch: "redirect_uri does not match" | `TWITCH_REDIRECT_URI` must be **identical** to the OAuth Redirect URL registered in the Twitch console. |
| The bot does not answer in chat | Check the log (`[twitch] ...`). Make sure `TWITCH_CHANNEL` is the right channel name and that the Twitch login was done with the account that should speak. |
| `!sr` says Spotify is not active | Open Spotify on your PC (or another device) and play something, so that there is an active device. |
| `!sr` says "permissions problem" with Spotify | The account is not Premium, or the refresh token is old: repeat step 4. |
| OBS does not start the server | Check the **Script Log** (Tools → Scripts). Make sure Node is in the `PATH` and that you ran `npm install`. Errors end up in `.next\server.err.log` and `.next\build.log`. |
