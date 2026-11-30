import "server-only";

/* -------------------------------------------------------------------------- */
/*  Autenticação da Twitch (Authorization Code flow, cliente confidencial)    */
/* -------------------------------------------------------------------------- */

const AUTHORIZE_URL = "https://id.twitch.tv/oauth2/authorize";
const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const VALIDATE_URL = "https://id.twitch.tv/oauth2/validate";

/** Cookie que guarda o `state` do OAuth entre o login e o callback. */
export const TWITCH_OAUTH_STATE_COOKIE = "spobsfy_twitch_oauth_state";

/** `chat:read` para ler os comandos e `chat:edit` para responder no chat. */
export const TWITCH_SCOPES = ["chat:read", "chat:edit"] as const;

const DEFAULT_REDIRECT_URI = "http://localhost:3000/api/twitch/callback";
const REQUEST_TIMEOUT_MS = 8000;
/** Margem para renovar o access token antes de realmente expirar. */
const TOKEN_EXPIRY_MARGIN_MS = 60_000;

export class TwitchConfigError extends Error {
  readonly missing: string[];

  constructor(missing: string[]) {
    super(
      `Variáveis de ambiente da Twitch em falta: ${missing.join(", ")}. Vê o ficheiro .env.example.`,
    );
    this.name = "TwitchConfigError";
    this.missing = missing;
  }
}

export class TwitchAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TwitchAuthError";
  }
}

export interface TwitchClientConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

interface TwitchTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string[];
}

function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/** Credenciais da app da Twitch (login e renovação de tokens). */
export function getTwitchClientConfig(): TwitchClientConfig {
  const clientId = readEnv("TWITCH_CLIENT_ID");
  const clientSecret = readEnv("TWITCH_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    const missing: string[] = [];
    if (!clientId) missing.push("TWITCH_CLIENT_ID");
    if (!clientSecret) missing.push("TWITCH_CLIENT_SECRET");
    throw new TwitchConfigError(missing);
  }
  return {
    clientId,
    clientSecret,
    redirectUri: readEnv("TWITCH_REDIRECT_URI") ?? DEFAULT_REDIRECT_URI,
  };
}

export function buildTwitchAuthorizeUrl(config: TwitchClientConfig, oauthState: string): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: TWITCH_SCOPES.join(" "),
    state: oauthState,
    force_verify: "true",
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

async function postToken(body: URLSearchParams): Promise<TwitchTokenResponse> {
  let res: Response;
  try {
    res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "erro desconhecido";
    throw new TwitchAuthError(`Não foi possível contactar a Twitch (${reason}).`);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new TwitchAuthError(
      `A Twitch recusou o pedido de token (${res.status}). Confirma o Client ID/Secret e, se for preciso, repete o login em /api/twitch/login.${detail ? ` Detalhe: ${detail}` : ""}`,
    );
  }

  const json: unknown = await res.json();
  if (
    typeof json !== "object" ||
    json === null ||
    typeof (json as TwitchTokenResponse).access_token !== "string" ||
    typeof (json as TwitchTokenResponse).expires_in !== "number"
  ) {
    throw new TwitchAuthError("Resposta de token da Twitch inválida.");
  }
  return json as TwitchTokenResponse;
}

/** Troca o `code` do callback por tokens. */
export function exchangeTwitchCode(code: string): Promise<TwitchTokenResponse> {
  const config = getTwitchClientConfig();
  return postToken(
    new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: config.redirectUri,
    }),
  );
}

/* -------------------------------------------------------------------------- */
/*  Access token para o chat                                                  */
/* -------------------------------------------------------------------------- */

export interface TwitchChatCredentials {
  accessToken: string;
  /** Nome de utilizador (em minúsculas) da conta a que o token pertence. */
  login: string;
}

interface TwitchAuthState {
  creds: TwitchChatCredentials | null;
  expiresAt: number;
}

const globalForTwitch = globalThis as typeof globalThis & {
  __spobsfyTwitchAuth?: TwitchAuthState;
};

const authState: TwitchAuthState = (globalForTwitch.__spobsfyTwitchAuth ??= {
  creds: null,
  expiresAt: 0,
});

async function validateToken(accessToken: string): Promise<{ login: string; scopes: string[] }> {
  let res: Response;
  try {
    res = await fetch(VALIDATE_URL, {
      headers: { Authorization: `OAuth ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "erro desconhecido";
    throw new TwitchAuthError(`Não foi possível validar o token da Twitch (${reason}).`);
  }
  if (!res.ok) throw new TwitchAuthError(`A Twitch rejeitou o token (${res.status}).`);

  const json = (await res.json()) as { login?: unknown; scopes?: unknown };
  if (typeof json.login !== "string") throw new TwitchAuthError("Resposta de validação inválida.");
  const scopes = Array.isArray(json.scopes) ? json.scopes.filter((s) => typeof s === "string") : [];
  return { login: json.login.toLowerCase(), scopes };
}

/**
 * Devolve um access token válido (renovando-o com o refresh token quando
 * necessário) e o nome da conta, para ligar ao chat.
 */
export async function getTwitchChatCredentials(): Promise<TwitchChatCredentials> {
  if (authState.creds && Date.now() < authState.expiresAt - TOKEN_EXPIRY_MARGIN_MS) {
    return authState.creds;
  }

  const config = getTwitchClientConfig();
  const refreshToken = readEnv("TWITCH_REFRESH_TOKEN");
  if (!refreshToken) throw new TwitchConfigError(["TWITCH_REFRESH_TOKEN"]);

  const token = await postToken(
    new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  );

  const { login, scopes } = await validateToken(token.access_token);
  const missing = TWITCH_SCOPES.filter((scope) => !scopes.includes(scope));
  if (missing.length > 0) {
    throw new TwitchAuthError(
      `O token da Twitch não tem as permissões ${missing.join(", ")}. Repete o login em /api/twitch/login.`,
    );
  }

  authState.creds = { accessToken: token.access_token, login };
  authState.expiresAt = Date.now() + token.expires_in * 1000;
  return authState.creds;
}

/** Esquece o access token em cache (p. ex. depois de a Twitch o recusar no chat). */
export function invalidateTwitchCredentials(): void {
  authState.creds = null;
  authState.expiresAt = 0;
}
