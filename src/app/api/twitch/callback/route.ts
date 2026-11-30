import type { NextRequest } from "next/server";
import { escapeHtml, htmlPage, stateMatches } from "@/lib/oauth-page";
import {
  TWITCH_OAUTH_STATE_COOKIE,
  TwitchAuthError,
  TwitchConfigError,
  exchangeTwitchCode,
} from "@/lib/twitch-auth";

function errorPage(message: string, status: number): Response {
  return htmlPage(
    "Erro no login da Twitch",
    `<h1>Não foi possível concluir o login</h1><p class="err">${escapeHtml(message)}</p><p>Volta a abrir <code>/api/twitch/login</code> para tentar de novo.</p>`,
    status,
  );
}

export async function GET(request: NextRequest): Promise<Response> {
  const params = request.nextUrl.searchParams;

  const twitchError = params.get("error");
  if (twitchError) {
    const description = params.get("error_description");
    return errorPage(
      `A Twitch devolveu o erro "${twitchError}"${description ? `: ${description}` : ""}.`,
      400,
    );
  }

  const expectedState = request.cookies.get(TWITCH_OAUTH_STATE_COOKIE)?.value;
  if (!stateMatches(expectedState, params.get("state"))) {
    return errorPage(
      "O parâmetro de verificação (state) não bate certo. Começa o login em /api/twitch/login, no mesmo browser.",
      400,
    );
  }

  const code = params.get("code");
  if (!code) return errorPage("A Twitch não devolveu nenhum código de autorização.", 400);

  try {
    const tokens = await exchangeTwitchCode(code);
    if (!tokens.refresh_token) {
      return errorPage("A Twitch não devolveu um refresh token.", 502);
    }

    const token = escapeHtml(tokens.refresh_token);
    const response = htmlPage(
      "Refresh token da Twitch",
      `<h1>Login concluído</h1>
<p>Fizeste login com a conta que vai falar no chat. Copia esta linha para o teu <code>.env.local</code>, guarda o ficheiro e reinicia o servidor:</p>
<textarea id="line" readonly spellcheck="false">TWITCH_REFRESH_TOKEN=${token}</textarea>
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
      `${TWITCH_OAUTH_STATE_COOKIE}=; Path=/api/twitch; Max-Age=0; HttpOnly; SameSite=Lax`,
    );
    return response;
  } catch (error) {
    if (error instanceof TwitchConfigError || error instanceof TwitchAuthError) {
      return errorPage(error.message, 502);
    }
    return errorPage("Erro inesperado ao trocar o código por tokens.", 500);
  }
}
