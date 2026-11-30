import "server-only";

/**
 * Cliente mínimo do chat da Twitch (IRC sobre WebSocket seguro).
 * Liga, entra num canal, lê mensagens e envia respostas, com reconexão
 * automática. Usa o WebSocket nativo do Node 22+, sem dependências.
 */

const IRC_URL = "wss://irc-ws.chat.twitch.tv:443";
/** A Twitch envia PING de ~5 em ~5 minutos; sem nada durante este tempo, religa. */
const SILENCE_TIMEOUT_MS = 7 * 60_000;
const MIN_RECONNECT_DELAY_MS = 2_000;
const MAX_RECONNECT_DELAY_MS = 60_000;
/** Intervalo mínimo entre mensagens enviadas (o limite da Twitch é ~20 por 30 s). */
const SEND_INTERVAL_MS = 1_500;
const MAX_PENDING_SENDS = 10;

export interface ChatMessage {
  /** Nome de utilizador em minúsculas. */
  login: string;
  displayName: string;
  text: string;
  isBroadcaster: boolean;
  isMod: boolean;
  isVip: boolean;
  isSubscriber: boolean;
}

export interface Credentials {
  accessToken: string;
  login: string;
}

export interface TwitchIrcOptions {
  channel: string;
  /** Chamado em cada (re)ligação para obter um token válido. */
  getCredentials: () => Promise<Credentials>;
  /** Chamado quando a Twitch recusa o login (para o token em cache ser descartado). */
  onAuthFailure?: () => void;
  onMessage: (message: ChatMessage) => void;
  log?: (message: string) => void;
}

function unescapeTag(value: string): string {
  return value.replace(/\\(.)/g, (_, c: string) => {
    switch (c) {
      case ":":
        return ";";
      case "s":
        return " ";
      case "n":
        return "\n";
      case "r":
        return "\r";
      default:
        return c;
    }
  });
}

function parseTags(raw: string): Map<string, string> {
  const tags = new Map<string, string>();
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) tags.set(part, "");
    else tags.set(part.slice(0, eq), unescapeTag(part.slice(eq + 1)));
  }
  return tags;
}

/** Interpreta uma linha IRC; devolve `null` se não for uma mensagem de chat. */
export function parsePrivmsg(line: string): ChatMessage | null {
  let rest = line;
  let tags = new Map<string, string>();
  if (rest.startsWith("@")) {
    const space = rest.indexOf(" ");
    if (space === -1) return null;
    tags = parseTags(rest.slice(1, space));
    rest = rest.slice(space + 1);
  }

  const match = /^:([^!\s]+)![^\s]* PRIVMSG #[^\s]+ :(.*)$/.exec(rest);
  if (!match) return null;

  const badges = new Set(
    (tags.get("badges") ?? "")
      .split(",")
      .filter(Boolean)
      .map((badge) => badge.split("/")[0]),
  );
  const login = match[1].toLowerCase();

  return {
    login,
    displayName: tags.get("display-name") || match[1],
    text: match[2],
    isBroadcaster: badges.has("broadcaster"),
    isMod: tags.get("mod") === "1" || badges.has("moderator"),
    isVip: badges.has("vip"),
    isSubscriber: badges.has("subscriber") || tags.get("subscriber") === "1",
  };
}

export class TwitchIrcClient {
  private readonly channel: string;
  private socket: WebSocket | null = null;
  private stopped = false;
  private reconnectDelayMs = MIN_RECONNECT_DELAY_MS;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private botLogin = "";
  private joined = false;
  private readonly sendQueue: string[] = [];
  private sendTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSendAt = 0;

  constructor(private readonly options: TwitchIrcOptions) {
    this.channel = options.channel.replace(/^#/, "").toLowerCase();
  }

  start(): void {
    this.stopped = false;
    void this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    if (this.sendTimer) clearTimeout(this.sendTimer);
    this.socket?.close();
  }

  /** Envia uma mensagem para o chat (respeitando o ritmo de envio). */
  say(text: string): void {
    if (this.sendQueue.length >= MAX_PENDING_SENDS) this.sendQueue.shift();
    // Uma linha só; a Twitch limita as mensagens a 500 caracteres.
    this.sendQueue.push(text.replace(/[\r\n]+/g, " ").slice(0, 480));
    this.flushSendQueue();
  }

  private log(message: string): void {
    this.options.log?.(message);
  }

  private async connect(): Promise<void> {
    if (this.stopped) return;

    let creds: Credentials;
    try {
      creds = await this.options.getCredentials();
    } catch (error) {
      this.log(`Não foi possível obter o token: ${error instanceof Error ? error.message : error}`);
      this.scheduleReconnect();
      return;
    }
    if (this.stopped) return;

    this.botLogin = creds.login;
    this.joined = false;
    const socket = new WebSocket(IRC_URL);
    this.socket = socket;

    socket.addEventListener("open", () => {
      socket.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
      socket.send(`PASS oauth:${creds.accessToken}`);
      socket.send(`NICK ${creds.login}`);
      socket.send(`JOIN #${this.channel}`);
      this.armSilenceTimer();
    });

    socket.addEventListener("message", (event) => {
      this.armSilenceTimer();
      const data = typeof event.data === "string" ? event.data : "";
      for (const line of data.split("\r\n")) {
        if (line) this.handleLine(socket, line);
      }
    });

    socket.addEventListener("error", () => {
      // O motivo concreto chega no "close"; aqui só evitamos erros não tratados.
    });

    socket.addEventListener("close", () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.joined = false;
      if (this.silenceTimer) clearTimeout(this.silenceTimer);
      if (!this.stopped) {
        this.log("Ligação ao chat terminada; a tentar de novo.");
        this.scheduleReconnect();
      }
    });
  }

  private handleLine(socket: WebSocket, line: string): void {
    if (line.startsWith("PING")) {
      socket.send(`PONG ${line.slice(5) || ":tmi.twitch.tv"}`);
      return;
    }

    // Comandos relevantes (com ou sem tags à frente).
    const command = /^(?:@[^ ]+ )?(?::[^ ]+ )?([A-Z0-9]+)/.exec(line)?.[1];

    switch (command) {
      case "PRIVMSG": {
        const message = parsePrivmsg(line);
        if (message && message.login !== this.botLogin) this.options.onMessage(message);
        return;
      }
      case "ROOMSTATE":
      case "366": // fim da lista de nomes: o JOIN foi aceite
        if (!this.joined) {
          this.joined = true;
          this.reconnectDelayMs = MIN_RECONNECT_DELAY_MS;
          this.log(`Ligado ao chat de #${this.channel} como ${this.botLogin}.`);
          this.flushSendQueue();
        }
        return;
      case "RECONNECT":
        socket.close();
        return;
      case "NOTICE":
        if (/authentication failed|improperly formatted auth/i.test(line)) {
          this.log("A Twitch recusou o login do bot. Repete o login em /api/twitch/login.");
          this.options.onAuthFailure?.();
          socket.close();
        } else {
          this.log(`NOTICE: ${line.replace(/^@[^ ]+ /, "")}`);
        }
        return;
      default:
        return;
    }
  }

  private armSilenceTimer(): void {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => {
      this.log("Sem atividade da Twitch; a religar.");
      this.socket?.close();
    }, SILENCE_TIMEOUT_MS);
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer) return;
    const delay = this.reconnectDelayMs;
    this.reconnectDelayMs = Math.min(this.reconnectDelayMs * 2, MAX_RECONNECT_DELAY_MS);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }

  private flushSendQueue(): void {
    if (this.sendTimer || this.sendQueue.length === 0) return;
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN || !this.joined) return;

    const wait = Math.max(0, this.lastSendAt + SEND_INTERVAL_MS - Date.now());
    this.sendTimer = setTimeout(() => {
      this.sendTimer = null;
      const next = this.sendQueue.shift();
      const current = this.socket;
      if (next && current && current.readyState === WebSocket.OPEN) {
        current.send(`PRIVMSG #${this.channel} :${next}`);
        this.lastSendAt = Date.now();
      }
      this.flushSendQueue();
    }, wait);
  }
}
