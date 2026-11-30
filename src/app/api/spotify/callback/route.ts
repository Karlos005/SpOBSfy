import type { NextRequest } from "next/server";
import { escapeHtml, htmlPage as page, stateMatches } from "@/lib/oauth-page";
import {
  OAUTH_STATE_COOKIE,
  SpotifyApiError,
  SpotifyAuthError,
  SpotifyConfigError,
  SpotifyNetworkError,
  SpotifyRateLimitError,
  exchangeCodeForTokens,
} from "@/lib/spotify";

function errorPage(message: string, status: number): Response {
  return page(
    "Erro no login do Spotify",
    `<h1>Não foi possível concluir o login</h1><p class="err">${escapeHtml(message)}</p><p>Volta a abrir <code>/api/spotify/login</code> para tentar de novo.</p>`,
    status,
  );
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
