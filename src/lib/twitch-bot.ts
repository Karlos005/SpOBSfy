import "server-only";
import { SpotifyRateLimitError } from "@/lib/spotify";
import {
  SpotifyQueueError,
  addToQueue,
  getQueue,
  getTrack,
  parseTrackReference,
  searchTrack,
  type QueueSnapshot,
  type QueueTrack,
} from "@/lib/spotify-queue";
import { getTwitchChatCredentials, invalidateTwitchCredentials } from "@/lib/twitch-auth";
import { TwitchIrcClient, type ChatMessage } from "@/lib/twitch-irc";

/* -------------------------------------------------------------------------- */
/*  Configuração                                                              */
/* -------------------------------------------------------------------------- */

const DEFAULT_COOLDOWN_SEC = 30;
const DEFAULT_MAX_PER_USER = 3;
/** Cooldown curto de um !sr que não chegou a adicionar nada (evita spam de pesquisas). */
const FAILED_SR_COOLDOWN_MS = 5_000;
/** Cooldown do !queue (para ninguém inundar o chat). Mods e broadcaster ignoram-no. */
const QUEUE_COOLDOWN_MS = 10_000;
/** Quantas faixas mostrar no !queue. */
const QUEUE_PREVIEW_COUNT = 5;
/** Tamanho máximo do texto do !queue (o chat aceita 500 caracteres). */
const QUEUE_MAX_CHARS = 440;
/** Tempo que o Spotify pode demorar a mostrar uma faixa acabada de adicionar. */
const REQUEST_GRACE_MS = 20_000;
/** Pedidos que já não aparecem na fila e são mais antigos que isto são esquecidos. */
const REQUEST_MAX_AGE_MS = 3 * 60 * 60_000;

function readPositiveInt(name: string, fallback: number): number {
  const parsed = Number.parseInt(process.env[name]?.trim() ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/* -------------------------------------------------------------------------- */
/*  Estado (sobrevive ao hot reload em desenvolvimento)                       */
/* -------------------------------------------------------------------------- */

interface SongRequest {
  trackId: string;
  login: string;
  displayName: string;
  addedAt: number;
}

interface BotState {
  client: TwitchIrcClient | null;
  requests: SongRequest[];
  /** Até quando cada espectador (login) tem de esperar para outro !sr. */
  srCooldownUntil: Map<string, number>;
  queueCooldownUntil: number;
  /** Serializa os !sr para o limite por utilizador e os duplicados serem fiáveis. */
  srChain: Promise<void>;
}

const globalForBot = globalThis as typeof globalThis & { __spobsfyTwitchBot?: BotState };

const state: BotState = (globalForBot.__spobsfyTwitchBot ??= {
  client: null,
  requests: [],
  srCooldownUntil: new Map(),
  queueCooldownUntil: 0,
  srChain: Promise.resolve(),
});

function log(message: string): void {
  console.log(`[twitch] ${message}`);
}

/* -------------------------------------------------------------------------- */
/*  Respostas                                                                 */
/* -------------------------------------------------------------------------- */

function describe(track: QueueTrack): string {
  return track.artist ? `${track.title} – ${track.artist}` : track.title;
}

function isPrivileged(message: ChatMessage): boolean {
  return message.isBroadcaster || message.isMod;
}

function reply(message: ChatMessage, text: string): void {
  state.client?.say(`@${message.displayName} ${text}`);
}

function explainError(error: unknown): string {
  if (error instanceof SpotifyQueueError) {
    if (error.code === "no_device") {
      return "Spotify isn't active on the streamer's PC, so I can't add songs right now.";
    }
    return "I couldn't add it (Spotify permissions problem).";
  }
  if (error instanceof SpotifyRateLimitError) {
    return `Spotify is busy, try again in ${error.retryAfterSec}s.`;
  }
  return "something went wrong with Spotify, try again in a moment.";
}

/* -------------------------------------------------------------------------- */
/*  Pedidos pendentes                                                         */
/* -------------------------------------------------------------------------- */

/** Esquece os pedidos que já tocaram, comparando com a fila atual do Spotify. */
function pruneRequests(snapshot: QueueSnapshot | null): void {
  const now = Date.now();
  const present = new Set<string>(snapshot?.upcoming.map((track) => track.id));
  if (snapshot?.current) present.add(snapshot.current.id);

  state.requests = state.requests.filter((request) => {
    const age = now - request.addedAt;
    if (age > REQUEST_MAX_AGE_MS) return false;
    if (!snapshot) return true;
    return present.has(request.trackId) || age < REQUEST_GRACE_MS;
  });
}

async function readQueueSafely(): Promise<QueueSnapshot | null> {
  try {
    return await getQueue();
  } catch (error) {
    log(`Não foi possível ler a fila: ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/*  Comandos                                                                  */
/* -------------------------------------------------------------------------- */

async function resolveTrack(argument: string, message: ChatMessage): Promise<QueueTrack | null> {
  const reference = parseTrackReference(argument);
  if (reference.kind === "unsupported") {
    reply(message, "I only accept Spotify track links or URIs (not albums/playlists).");
    return null;
  }

  const track =
    reference.kind === "track" ? await getTrack(reference.id) : await searchTrack(argument);
  if (!track) {
    reply(message, `I couldn't find anything for "${argument.slice(0, 60)}".`);
    return null;
  }
  return track;
}

async function handleSongRequest(message: ChatMessage, argument: string): Promise<void> {
  if (!argument) {
    reply(message, "use !sr <song name or Spotify link>.");
    return;
  }

  const privileged = isPrivileged(message);
  const cooldownMs = readPositiveInt("TWITCH_SR_COOLDOWN_SEC", DEFAULT_COOLDOWN_SEC) * 1000;
  const maxPerUser = readPositiveInt("TWITCH_SR_MAX_PER_USER", DEFAULT_MAX_PER_USER);

  if (!privileged) {
    const waitMs = (state.srCooldownUntil.get(message.login) ?? 0) - Date.now();
    if (waitMs > 0) {
      reply(message, `please wait ${Math.ceil(waitMs / 1000)}s before requesting another song.`);
      return;
    }
    // Só uma música adicionada gasta o cooldown completo (ver mais abaixo).
    state.srCooldownUntil.set(message.login, Date.now() + FAILED_SR_COOLDOWN_MS);
  }

  try {
    const track = await resolveTrack(argument, message);
    if (!track) return;

    const snapshot = await readQueueSafely();
    pruneRequests(snapshot);

    if (snapshot) {
      const alreadyThere =
        snapshot.current?.id === track.id ||
        snapshot.upcoming.some((queued) => queued.id === track.id);
      if (alreadyThere) {
        reply(message, `"${describe(track)}" is already in the queue or playing.`);
        return;
      }
    }

    if (!privileged) {
      const pending = state.requests.filter((r) => r.login === message.login).length;
      if (pending >= maxPerUser) {
        reply(message, `you already have ${pending} song(s) in the queue; wait for one to play.`);
        return;
      }
    }

    await addToQueue(track.uri);
    state.requests.push({
      trackId: track.id,
      login: message.login,
      displayName: message.displayName,
      addedAt: Date.now(),
    });
    if (!privileged) state.srCooldownUntil.set(message.login, Date.now() + cooldownMs);
    reply(message, `"${describe(track)}" was added to the queue!`);
  } catch (error) {
    // Um erro do Spotify não deve gastar o cooldown do espectador.
    state.srCooldownUntil.delete(message.login);
    log(`Erro no !sr: ${error instanceof Error ? error.message : error}`);
    reply(message, explainError(error));
  }
}

async function handleQueue(message: ChatMessage): Promise<void> {
  if (!isPrivileged(message)) {
    if (Date.now() < state.queueCooldownUntil) return;
    state.queueCooldownUntil = Date.now() + QUEUE_COOLDOWN_MS;
  }

  try {
    const snapshot = await getQueue();
    pruneRequests(snapshot);

    if (!snapshot.current && snapshot.upcoming.length === 0) {
      reply(message, "nothing is playing and the queue is empty.");
      return;
    }

    const requesterByTrack = new Map<string, string>();
    for (const request of state.requests) {
      if (!requesterByTrack.has(request.trackId)) {
        requesterByTrack.set(request.trackId, request.displayName);
      }
    }

    const nowPlaying = snapshot.current ? `Now playing: ${describe(snapshot.current)}` : "Nothing playing";
    if (snapshot.upcoming.length === 0) {
      reply(message, `${nowPlaying}. The queue is empty — use !sr to request a song!`);
      return;
    }

    const prefix = `${nowPlaying} | Up next: `;
    const items: string[] = [];
    let length = prefix.length;
    for (const [index, track] of snapshot.upcoming.slice(0, QUEUE_PREVIEW_COUNT).entries()) {
      const requester = requesterByTrack.get(track.id);
      const item = `${index + 1}) ${describe(track)}${requester ? ` (@${requester})` : ""}`;
      if (items.length > 0 && length + item.length + 3 > QUEUE_MAX_CHARS) break;
      items.push(item);
      length += item.length + 3;
    }

    const remaining = snapshot.upcoming.length - items.length;
    const more = remaining > 0 ? ` (+${remaining})` : "";
    reply(message, `${prefix}${items.join(" · ")}${more}`);
  } catch (error) {
    log(`Erro no !queue: ${error instanceof Error ? error.message : error}`);
    reply(message, explainError(error));
  }
}

function handleMessage(message: ChatMessage): void {
  const match = /^!(\w+)(?:\s+([\s\S]*))?$/.exec(message.text.trim());
  if (!match) return;

  const command = match[1].toLowerCase();
  const argument = (match[2] ?? "").trim();

  if (command === "sr") {
    state.srChain = state.srChain.then(() => handleSongRequest(message, argument));
  } else if (command === "queue") {
    void handleQueue(message);
  }
}

/* -------------------------------------------------------------------------- */
/*  Arranque                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Liga o bot ao chat da Twitch se estiver configurado (`TWITCH_CHANNEL` e o
 * login feito). Sem configuração não faz nada, por isso o widget continua a
 * funcionar como antes. É seguro chamar mais do que uma vez.
 */
export function startTwitchBot(): void {
  if (state.client) return;

  const channel = process.env.TWITCH_CHANNEL?.trim();
  if (!channel) return; // Bot desativado.

  if (!process.env.TWITCH_CLIENT_ID?.trim() || !process.env.TWITCH_CLIENT_SECRET?.trim()) {
    log("TWITCH_CHANNEL definido, mas faltam TWITCH_CLIENT_ID/TWITCH_CLIENT_SECRET. Bot desativado.");
    return;
  }
  if (!process.env.TWITCH_REFRESH_TOKEN?.trim()) {
    log("Falta o TWITCH_REFRESH_TOKEN: abre /api/twitch/login para o obter. Bot desativado.");
    return;
  }

  const client = new TwitchIrcClient({
    channel,
    getCredentials: getTwitchChatCredentials,
    onAuthFailure: invalidateTwitchCredentials,
    onMessage: handleMessage,
    log,
  });
  state.client = client;
  client.start();
}
