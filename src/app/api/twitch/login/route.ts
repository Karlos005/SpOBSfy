import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  TWITCH_OAUTH_STATE_COOKIE,
  TwitchConfigError,
  buildTwitchAuthorizeUrl,
  getTwitchClientConfig,
} from "@/lib/twitch-auth";

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function GET(request: NextRequest): Promise<Response> {
  let config;
  try {
    config = getTwitchClientConfig();
  } catch (error) {
    if (error instanceof TwitchConfigError) return textResponse(error.message, 500);
    throw error;
  }

  let redirectUrl: URL;
  try {
    redirectUrl = new URL(config.redirectUri);
  } catch {
    return textResponse("TWITCH_REDIRECT_URI não é um URL válido.", 500);
  }

  // O cookie de verificação é por host: se o login foi aberto por outro host,
  // passa para o do redirect URI para o cookie bater certo no callback.
  const requestHost = request.headers.get("host") ?? request.nextUrl.host;
  if (requestHost !== redirectUrl.host) {
    return NextResponse.redirect(new URL("/api/twitch/login", redirectUrl.origin));
  }

  const oauthState = randomBytes(16).toString("hex");
  const response = NextResponse.redirect(buildTwitchAuthorizeUrl(config, oauthState));
  response.cookies.set(TWITCH_OAUTH_STATE_COOKIE, oauthState, {
    httpOnly: true,
    sameSite: "lax",
    secure: redirectUrl.protocol === "https:",
    path: "/api/twitch",
    maxAge: 10 * 60,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
