import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  SpotifyConfigError,
  buildAuthorizeUrl,
  getClientConfig,
} from "@/lib/spotify";

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function GET(request: NextRequest): Promise<Response> {
  let config;
  try {
    config = getClientConfig();
  } catch (error) {
    if (error instanceof SpotifyConfigError) return textResponse(error.message, 500);
    throw error;
  }

  let redirectUrl: URL;
  try {
    redirectUrl = new URL(config.redirectUri);
  } catch {
    return textResponse("SPOTIFY_REDIRECT_URI não é um URL válido.", 500);
  }

  // O cookie de verificação é por host. Se o login foi aberto por "localhost",
  // passa para o host do redirect URI (127.0.0.1) para o cookie bater certo no callback.
  // (Usa o header Host: o `nextUrl.host` pode ser normalizado pelo servidor.)
  const requestHost = request.headers.get("host") ?? request.nextUrl.host;
  if (requestHost !== redirectUrl.host) {
    return NextResponse.redirect(new URL("/api/spotify/login", redirectUrl.origin));
  }

  const oauthState = randomBytes(16).toString("hex");
  const response = NextResponse.redirect(buildAuthorizeUrl(config, oauthState));
  response.cookies.set(OAUTH_STATE_COOKIE, oauthState, {
    httpOnly: true,
    sameSite: "lax",
    secure: redirectUrl.protocol === "https:",
    path: "/api/spotify",
    maxAge: 10 * 60,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
