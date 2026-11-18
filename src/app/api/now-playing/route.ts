import type { NextRequest } from "next/server";
import { isWidgetKeyValid } from "@/lib/auth";
import {
  SpotifyApiError,
  SpotifyAuthError,
  SpotifyConfigError,
  SpotifyNetworkError,
  SpotifyRateLimitError,
  getNowPlaying,
} from "@/lib/spotify";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function errorResponse(
  status: number,
  error: string,
  message: string,
  extraHeaders: Record<string, string> = {},
): Response {
  return Response.json({ error, message }, { status, headers: { ...NO_STORE, ...extraHeaders } });
}

export async function GET(request: NextRequest): Promise<Response> {
  if (!isWidgetKeyValid(request.nextUrl.searchParams.get("key"))) {
    return errorResponse(401, "invalid_key", "Chave do widget inválida ou em falta.");
  }

  try {
    const data = await getNowPlaying();
    return Response.json(data, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof SpotifyRateLimitError) {
      return errorResponse(429, "rate_limited", error.message, {
        "Retry-After": String(error.retryAfterSec),
      });
    }
    if (error instanceof SpotifyConfigError) {
      return errorResponse(500, "config", error.message);
    }
    if (error instanceof SpotifyAuthError) {
      return errorResponse(502, "auth", error.message);
    }
    if (error instanceof SpotifyNetworkError) {
      return errorResponse(502, "network", error.message);
    }
    if (error instanceof SpotifyApiError) {
      return errorResponse(502, "spotify", error.message);
    }
    return errorResponse(500, "unknown", "Erro inesperado.");
  }
}
