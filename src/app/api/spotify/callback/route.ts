import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  SpotifyApiError,
  SpotifyAuthError,
  SpotifyConfigError,
  SpotifyNetworkError,
  SpotifyRateLimitError,
  exchangeCodeForTokens,
} from "@/lib/spotify";

const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
} as const;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function page(title: string, body: string, status = 200): Response {
  const html = `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, sans-serif; background: #0b0d12; color: #e6e6e6; margin: 0; padding: 48px 20px; }
  main { max-width: 680px; margin: 0 auto; }
  h1 { font-size: 22px; margin: 0 0 16px; }
  p, li { line-height: 1.55; color: #c4c7cf; }
  code { background: #161922; padding: 2px 6px; border-radius: 6px; }
  textarea { width: 100%; box-sizing: border-box; min-height: 120px; background: #161922; color: #fff; border: 1px solid #2a2f3d; border-radius: 10px; padding: 12px; font: 13px ui-monospace, monospace; resize: vertical; }
  button { margin-top: 10px; background: #5865f2; color: #fff; border: 0; border-radius: 8px; padding: 9px 16px; font-size: 14px; cursor: pointer; }
  .err { color: #ff8a8a; }
</style>
</head>
<body><main>${body}</main></body>
</html>`;
  return new Response(html, { status, headers: PAGE_HEADERS });
}

function errorPage(message: string, status: number): Response {
  return page(
    "Erro no login do Spotify",
    `<h1>Não foi possível concluir o login</h1><p class="err">${escapeHtml(message)}</p><p>Volta a abrir <code>/api/spotify/login</code> para tentar de novo.</p>`,
    status,
  );
}

function stateMatches(expected: string | undefined, received: string | null): boolean {
  if (!expected || !received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: NextRequest): Promise<Response> {
  const params = request.nextUrl.searchParams;

  const spotifyError = params.get("error");
  if (spotifyError) {
    return errorPage(`O Spotify devolveu o erro "${spotifyError}".`, 400);
  }

  const expectedState = request.cookies.get(OAUTH_STATE_COOKIE)?.value;
  if (!stateMatches(expectedState, params.get("state"))) {
    return errorPage(
      "O parâmetro de verificação (state) não bate certo. Começa o login em http://127.0.0.1:3000/api/spotify/login, no mesmo browser.",
      400,
    );
  }

  const code = params.get("code");
  if (!code) return errorPage("O Spotify não devolveu nenhum código de autorização.", 400);

  try {
    const tokens = await exchangeCodeForTokens(code);
    if (!tokens.refresh_token) {
      return errorPage("O Spotify não devolveu um refresh token.", 502);
    }

    const token = escapeHtml(tokens.refresh_token);
    const response = page(
      "Refresh token do Spotify",
      `<h1>Login concluído</h1>
<p>Copia esta linha para o teu <code>.env.local</code>, guarda o ficheiro e reinicia o <code>npm run dev</code>:</p>
<textarea id="line" readonly spellcheck="false">SPOTIFY_REFRESH_TOKEN=${token}</textarea>
<button type="button" id="copy">Copiar</button>
<p>Este valor é secreto: não o partilhes nem o ponhas no git.</p>
<script>
  document.getElementById("copy").addEventListener("click", function () {
    var area = document.getElementById("line");
    area.select();
    navigator.clipboard.writeText(area.value).then(function () {
      document.getElementById("copy").textContent = "Copiado!";
    });
  });
</script>`,
    );
    response.headers.append(
      "Set-Cookie",
      `${OAUTH_STATE_COOKIE}=; Path=/api/spotify; Max-Age=0; HttpOnly; SameSite=Lax`,
    );
    return response;
  } catch (error) {
    if (
      error instanceof SpotifyConfigError ||
      error instanceof SpotifyAuthError ||
      error instanceof SpotifyApiError ||
      error instanceof SpotifyNetworkError ||
      error instanceof SpotifyRateLimitError
    ) {
      return errorPage(error.message, 502);
    }
    return errorPage("Erro inesperado ao trocar o código por tokens.", 500);
  }
}
