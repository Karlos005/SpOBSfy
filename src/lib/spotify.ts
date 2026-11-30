import "server-only";

/* -------------------------------------------------------------------------- */
/*  Tipos                                                                     */
/* -------------------------------------------------------------------------- */

/** Resposta limpa devolvida por /api/now-playing. */
export interface NowPlaying {
  isPlaying: boolean;
  title: string | null;
  artist: string | null;
  albumArt: string | null;
  progressMs: number;
  durationMs: number;
  trackId: string | null;
  fetchedAt: number;
}

interface SpotifyImage {
  url: string;
  width: number | null;
  height: number | null;
}

interface SpotifyArtist {
  name: string;
}

interface SpotifyTrackItem {
  type: "track";
  id: string | null;
  name: string;
  duration_ms: number;
  artists: SpotifyArtist[];
  album: { images: SpotifyImage[] };
}

interface SpotifyEpisodeItem {
  type: "episode";
  id: string | null;
  name: string;
  duration_ms: number;
  images: SpotifyImage[];
  show: { name: string; publisher?: string; images?: SpotifyImage[] };
}

type SpotifyItem = SpotifyTrackItem | SpotifyEpisodeItem;

interface SpotifyCurrentlyPlaying {
  is_playing: boolean;
  progress_ms: number | null;
  currently_playing_type: string;
  item: SpotifyItem | null;
}

interface SpotifyTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

/* -------------------------------------------------------------------------- */
/*  Erros                                                                     */
/* -------------------------------------------------------------------------- */

export class SpotifyConfigError extends Error {
  readonly missing: string[];

  constructor(missing: string[]) {
    super(
      `Variáveis de ambiente em falta: ${missing.join(", ")}. Vê o ficheiro .env.example.`,
    );
    this.name = "SpotifyConfigError";
    this.missing = missing;
  }
}

export class SpotifyAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SpotifyAuthError";
  }
}

export class SpotifyRateLimitError extends Error {
  readonly retryAfterSec: number;

  constructor(retryAfterSec: number) {
    super(`Limite de pedidos do Spotify atingido. Tenta novamente em ${retryAfterSec}s.`);
    this.name = "SpotifyRateLimitError";
    this.retryAfterSec = retryAfterSec;
  }
}

export class SpotifyApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "SpotifyApiError";
    this.status = status;
  }
}

export class SpotifyNetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SpotifyNetworkError";
  }
}

/* -------------------------------------------------------------------------- */
/*  Configuração                                                              */
/* -------------------------------------------------------------------------- */

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const AUTHORIZE_URL = "https://accounts.spotify.com/authorize";
const CURRENTLY_PLAYING_URL =
  "https://api.spotify.com/v1/me/player/currently-playing?additional_types=track,episode";

/** Cookie que guarda o `state` do OAuth entre o login e o callback. */
export const OAUTH_STATE_COOKIE = "spobsfy_oauth_state";

export const SPOTIFY_SCOPES = [
  "user-read-currently-playing",
  "user-read-playback-state",
  // Necessário para os pedidos do chat da Twitch (adicionar à fila). Requer Spotify Premium.
  "user-modify-playback-state",
] as const;

const REQUEST_TIMEOUT_MS = 8000;
/** Margem para renovar o access token antes de realmente expirar. */
const TOKEN_EXPIRY_MARGIN_MS = 60_000;
const DEFAULT_RETRY_AFTER_SEC = 5;

export interface SpotifyClientConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/** Credenciais necessárias para o login e para trocar o code por tokens. */
export function getClientConfig(): SpotifyClientConfig {
  const clientId = readEnv("SPOTIFY_CLIENT_ID");
  const clientSecret = readEnv("SPOTIFY_CLIENT_SECRET");
  const redirectUri = readEnv("SPOTIFY_REDIRECT_URI");

  const missing: string[] = [];
  if (!clientId) missing.push("SPOTIFY_CLIENT_ID");
  if (!clientSecret) missing.push("SPOTIFY_CLIENT_SECRET");
  if (!redirectUri) missing.push("SPOTIFY_REDIRECT_URI");
  if (!clientId || !clientSecret || !redirectUri) {
    throw new SpotifyConfigError(missing);
  }

  return { clientId, clientSecret, redirectUri };
}

function getRefreshToken(): string {
  const refreshToken = readEnv("SPOTIFY_REFRESH_TOKEN");
  if (!refreshToken) throw new SpotifyConfigError(["SPOTIFY_REFRESH_TOKEN"]);
  return refreshToken;
}

function basicAuthHeader({ clientId, clientSecret }: SpotifyClientConfig): string {
  const encoded = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  return `Basic ${encoded}`;
}

/* -------------------------------------------------------------------------- */
/*  Estado em memória (sobrevive ao hot reload em desenvolvimento)            */
/* -------------------------------------------------------------------------- */

interface SpotifyState {
  accessToken: string | null;
  accessTokenExpiresAt: number;
  tokenPromise: Promise<string> | null;
  rateLimitedUntil: number;
  inflight: Promise<NowPlaying> | null;
}

const globalForSpotify = globalThis as typeof globalThis & {
  __spobsfyState?: SpotifyState;
};

const state: SpotifyState = (globalForSpotify.__spobsfyState ??= {
  accessToken: null,
  accessTokenExpiresAt: 0,
  tokenPromise: null,
  rateLimitedUntil: 0,
  inflight: null,
});

/* -------------------------------------------------------------------------- */
/*  HTTP                                                                      */
/* -------------------------------------------------------------------------- */

async function spotifyFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "erro desconhecido";
    throw new SpotifyNetworkError(`Não foi possível contactar o Spotify (${reason}).`);
  }
}

function parseRetryAfter(res: Response): number {
  const raw = res.headers.get("retry-after");
  const seconds = raw ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_RETRY_AFTER_SEC;
}

async function requestToken(
  body: URLSearchParams,
  config: SpotifyClientConfig,
): Promise<SpotifyTokenResponse> {
  const res = await spotifyFetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: basicAuthHeader(config),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  if (res.status === 429) throw new SpotifyRateLimitError(parseRetryAfter(res));

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    if (res.status === 400 || res.status === 401) {
      throw new SpotifyAuthError(
        `O Spotify recusou as credenciais (${res.status}). Confirma o Client ID/Secret e, se for preciso, repete o login para gerar um novo refresh token.${detail ? ` Detalhe: ${detail}` : ""}`,
      );
    }
    throw new SpotifyApiError(res.status, `Erro ${res.status} ao pedir token ao Spotify.`);
  }

  const json: unknown = await res.json();
  if (
    typeof json !== "object" ||
    json === null ||
    typeof (json as SpotifyTokenResponse).access_token !== "string" ||
    typeof (json as SpotifyTokenResponse).expires_in !== "number"
  ) {
    throw new SpotifyApiError(502, "Resposta de token do Spotify inválida.");
  }
  return json as SpotifyTokenResponse;
}

/* -------------------------------------------------------------------------- */
/*  Autenticação                                                              */
/* -------------------------------------------------------------------------- */

/** URL para onde redirecionar o utilizador no passo único de login. */
export function buildAuthorizeUrl(config: SpotifyClientConfig, oauthState: string): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    scope: SPOTIFY_SCOPES.join(" "),
    redirect_uri: config.redirectUri,
    state: oauthState,
    show_dialog: "true",
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

/** Troca o `code` do callback por tokens (Authorization Code flow). */
export async function exchangeCodeForTokens(code: string): Promise<SpotifyTokenResponse> {
  const config = getClientConfig();
  return requestToken(
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: config.redirectUri,
    }),
    config,
  );
}

async function refreshAccessToken(): Promise<string> {
  const config = getClientConfig();
  const refreshToken = getRefreshToken();

  const token = await requestToken(
    new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
    config,
  );

  state.accessToken = token.access_token;
  state.accessTokenExpiresAt = Date.now() + token.expires_in * 1000;
  return token.access_token;
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  const stillValid =
    state.accessToken !== null &&
    Date.now() < state.accessTokenExpiresAt - TOKEN_EXPIRY_MARGIN_MS;

  if (!forceRefresh && stillValid && state.accessToken) return state.accessToken;

  // Evita renovações em paralelo quando vários pedidos chegam ao mesmo tempo.
  if (!state.tokenPromise) {
    state.tokenPromise = refreshAccessToken().finally(() => {
      state.tokenPromise = null;
    });
  }
  return state.tokenPromise;
}

/* -------------------------------------------------------------------------- */
/*  Now playing                                                               */
/* -------------------------------------------------------------------------- */

function emptyNowPlaying(): NowPlaying {
  return {
    isPlaying: false,
    title: null,
    artist: null,
    albumArt: null,
    progressMs: 0,
    durationMs: 0,
    trackId: null,
    fetchedAt: Date.now(),
  };
}

/** images[1] costuma ser a capa 300x300; usa a primeira como alternativa. */
function pickCoverUrl(images: SpotifyImage[] | undefined): string | null {
  if (!images || images.length === 0) return null;
  return images[1]?.url ?? images[0]?.url ?? null;
}

function isCurrentlyPlaying(value: unknown): value is SpotifyCurrentlyPlaying {
  return typeof value === "object" && value !== null && "is_playing" in value;
}

function mapCurrentlyPlaying(body: SpotifyCurrentlyPlaying): NowPlaying {
  const item = body.item;
  // Anúncios e conteúdo desconhecido chegam sem `item`.
  if (!item) return emptyNowPlaying();

  const durationMs = Math.max(0, item.duration_ms);
  const progressMs = Math.min(Math.max(0, body.progress_ms ?? 0), durationMs);
  const base = { isPlaying: body.is_playing, progressMs, durationMs, fetchedAt: Date.now() };

  if (item.type === "episode") {
    return {
      ...base,
      title: item.name,
      artist: item.show.name,
      albumArt: pickCoverUrl(item.images) ?? pickCoverUrl(item.show.images),
      trackId: item.id,
    };
  }

  return {
    ...base,
    title: item.name,
    artist: item.artists.map((artist) => artist.name).join(", "),
    albumArt: pickCoverUrl(item.album.images),
    trackId: item.id,
  };
}

async function fetchCurrentlyPlaying(allowRetry: boolean): Promise<NowPlaying> {
  const remainingMs = state.rateLimitedUntil - Date.now();
  if (remainingMs > 0) throw new SpotifyRateLimitError(Math.ceil(remainingMs / 1000));

  const accessToken = await getAccessToken();
  const res = await spotifyFetch(CURRENTLY_PLAYING_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 204) return emptyNowPlaying();

  if (res.status === 401) {
    if (!allowRetry) {
      throw new SpotifyAuthError("O Spotify recusou o access token mesmo depois de o renovar.");
    }
    await getAccessToken(true);
    return fetchCurrentlyPlaying(false);
  }

  if (res.status === 429) {
    const retryAfterSec = parseRetryAfter(res);
    state.rateLimitedUntil = Date.now() + retryAfterSec * 1000;
    throw new SpotifyRateLimitError(retryAfterSec);
  }

  if (!res.ok) {
    throw new SpotifyApiError(res.status, `Erro ${res.status} ao consultar o Spotify.`);
  }

  // Em alguns casos o Spotify responde 200 com o corpo vazio.
  const text = await res.text();
  if (!text.trim()) return emptyNowPlaying();

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SpotifyApiError(502, "Resposta do Spotify inválida (JSON).");
  }

  if (!isCurrentlyPlaying(parsed)) return emptyNowPlaying();
  return mapCurrentlyPlaying(parsed);
}

/**
 * Devolve o que está a tocar. Pedidos simultâneos partilham a mesma chamada
 * ao Spotify, para nunca multiplicar o número de pedidos.
 */
export function getNowPlaying(): Promise<NowPlaying> {
  if (!state.inflight) {
    state.inflight = fetchCurrentlyPlaying(true).finally(() => {
      state.inflight = null;
    });
  }
  return state.inflight;
}

/**
 * Pedido autenticado genérico à Web API do Spotify (usado pela fila de pedidos).
 * Renova o token uma vez em caso de 401 e respeita o limite de pedidos (429).
 * Devolve a resposta tal como veio; quem chama trata dos restantes códigos.
 */
export async function spotifyRequest(
  method: "GET" | "POST",
  url: string,
  allowRetry = true,
): Promise<Response> {
  const remainingMs = state.rateLimitedUntil - Date.now();
  if (remainingMs > 0) throw new SpotifyRateLimitError(Math.ceil(remainingMs / 1000));

  const accessToken = await getAccessToken();
  const res = await spotifyFetch(url, {
    method,
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    if (!allowRetry) {
      throw new SpotifyAuthError("O Spotify recusou o access token mesmo depois de o renovar.");
    }
    await getAccessToken(true);
    return spotifyRequest(method, url, false);
  }

  if (res.status === 429) {
    const retryAfterSec = parseRetryAfter(res);
    state.rateLimitedUntil = Date.now() + retryAfterSec * 1000;
    throw new SpotifyRateLimitError(retryAfterSec);
  }

  return res;
}
