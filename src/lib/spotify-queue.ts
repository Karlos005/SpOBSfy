import "server-only";
import { SpotifyApiError, spotifyRequest } from "@/lib/spotify";

/* -------------------------------------------------------------------------- */
/*  Tipos                                                                     */
/* -------------------------------------------------------------------------- */

export interface QueueTrack {
  id: string;
  uri: string;
  title: string;
  artist: string;
}

export interface QueueSnapshot {
  current: QueueTrack | null;
  /** Próximas faixas, pela ordem em que vão tocar (inclui as que vêm da playlist/álbum). */
  upcoming: QueueTrack[];
}

/** Motivos de falha ao adicionar à fila que merecem uma resposta própria no chat. */
export type QueueErrorCode = "no_device" | "forbidden" | "not_found";

export class SpotifyQueueError extends Error {
  readonly code: QueueErrorCode;

  constructor(code: QueueErrorCode, message: string) {
    super(message);
    this.name = "SpotifyQueueError";
    this.code = code;
  }
}

interface RawArtist {
  name: string;
}

interface RawItem {
  type?: string;
  id?: string | null;
  uri?: string;
  name?: string;
  artists?: RawArtist[];
  show?: { name?: string };
}

/* -------------------------------------------------------------------------- */
/*  Referências a faixas (links e URIs do Spotify)                            */
/* -------------------------------------------------------------------------- */

const TRACK_ID_PATTERN = /^[A-Za-z0-9]{22}$/;

export type TrackReference =
  | { kind: "track"; id: string }
  | { kind: "unsupported" }
  | { kind: "none" };

/**
 * Reconhece `spotify:track:ID` e links `open.spotify.com/track/ID` (com ou sem
 * prefixo de idioma, p. ex. `/intl-pt/`). Links de álbuns/playlists/artistas
 * são marcados como não suportados para o chat não os tratar como pesquisa.
 */
export function parseTrackReference(input: string): TrackReference {
  const text = input.trim();

  const uri = /^spotify:(track|album|playlist|artist|show|episode):([A-Za-z0-9]+)$/i.exec(text);
  if (uri) {
    return uri[1].toLowerCase() === "track" && TRACK_ID_PATTERN.test(uri[2])
      ? { kind: "track", id: uri[2] }
      : { kind: "unsupported" };
  }

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { kind: "none" };
  }
  if (url.hostname !== "open.spotify.com") return { kind: "none" };

  const segments = url.pathname.split("/").filter(Boolean);
  if (segments[0]?.startsWith("intl-")) segments.shift();
  const [type, id] = segments;
  if (type === "track" && id && TRACK_ID_PATTERN.test(id)) return { kind: "track", id };
  return { kind: "unsupported" };
}

/* -------------------------------------------------------------------------- */
/*  Mapeamento                                                                */
/* -------------------------------------------------------------------------- */

function mapItem(item: RawItem | null | undefined): QueueTrack | null {
  if (!item || !item.id || !item.uri || !item.name) return null;
  const artist =
    item.type === "episode"
      ? (item.show?.name ?? "")
      : (item.artists ?? []).map((a) => a.name).join(", ");
  return { id: item.id, uri: item.uri, title: item.name, artist };
}

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new SpotifyApiError(502, "Resposta do Spotify inválida (JSON).");
  }
}

/* -------------------------------------------------------------------------- */
/*  Operações                                                                 */
/* -------------------------------------------------------------------------- */

/** Obtém uma faixa pelo ID. Devolve `null` se não existir. */
export async function getTrack(id: string): Promise<QueueTrack | null> {
  const res = await spotifyRequest("GET", `https://api.spotify.com/v1/tracks/${id}`);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new SpotifyApiError(res.status, `Erro ${res.status} ao obter a faixa.`);
  return mapItem((await readJson(res)) as RawItem | null);
}

/** Pesquisa por texto e devolve a primeira faixa (a mais relevante). */
export async function searchTrack(query: string): Promise<QueueTrack | null> {
  const params = new URLSearchParams({ q: query, type: "track", limit: "1" });
  const res = await spotifyRequest("GET", `https://api.spotify.com/v1/search?${params}`);
  if (!res.ok) throw new SpotifyApiError(res.status, `Erro ${res.status} ao pesquisar no Spotify.`);

  const body = (await readJson(res)) as { tracks?: { items?: (RawItem | null)[] } } | null;
  for (const item of body?.tracks?.items ?? []) {
    const track = mapItem(item);
    if (track) return track;
  }
  return null;
}

/** Junta uma faixa ao fim da fila do Spotify (requer Premium e um dispositivo ativo). */
export async function addToQueue(uri: string): Promise<void> {
  const params = new URLSearchParams({ uri });
  const res = await spotifyRequest("POST", `https://api.spotify.com/v1/me/player/queue?${params}`);
  if (res.ok) return;

  if (res.status === 404) {
    throw new SpotifyQueueError("no_device", "Não há nenhum dispositivo Spotify ativo.");
  }
  if (res.status === 403) {
    throw new SpotifyQueueError(
      "forbidden",
      "O Spotify recusou o pedido (403). Falta o Premium ou a permissão user-modify-playback-state: repete o login em /api/spotify/login.",
    );
  }
  throw new SpotifyApiError(res.status, `Erro ${res.status} ao adicionar à fila.`);
}

/** Lê a faixa atual e as próximas da fila. */
export async function getQueue(): Promise<QueueSnapshot> {
  const res = await spotifyRequest("GET", "https://api.spotify.com/v1/me/player/queue");
  if (!res.ok) throw new SpotifyApiError(res.status, `Erro ${res.status} ao ler a fila.`);

  const body = (await readJson(res)) as {
    currently_playing?: RawItem | null;
    queue?: (RawItem | null)[];
  } | null;

  const upcoming: QueueTrack[] = [];
  for (const item of body?.queue ?? []) {
    const track = mapItem(item);
    if (track) upcoming.push(track);
  }
  return { current: mapItem(body?.currently_playing), upcoming };
}
