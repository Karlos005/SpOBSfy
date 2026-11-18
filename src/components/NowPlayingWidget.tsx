"use client";

import { useEffect, useMemo, useState } from "react";
import NowPlayingCard, {
  type CardContent,
  type ProgressAnchor,
} from "@/components/NowPlayingCard";
import { DEFAULT_ACCENT, loadCoverAccent } from "@/lib/color";
import type { NowPlaying } from "@/lib/spotify";

const POLL_INTERVAL_MS = 3000;
const ERROR_POLL_INTERVAL_MS = 5000;
/** Quando a música está quase a acabar, consulta mais cedo para apanhar a seguinte. */
const MIN_POLL_INTERVAL_MS = 900;
const END_OF_TRACK_PADDING_MS = 400;
/** Tempo máximo a esperar que a nova capa carregue antes de trocar de música. */
const COVER_PRELOAD_TIMEOUT_MS = 1500;
/** Limite da compensação pela latência entre o servidor e o browser. */
const MAX_LATENCY_COMPENSATION_MS = 5000;

interface NowPlayingWidgetProps {
  widgetKey: string | null;
  hideOnPause: boolean;
  scale: number;
}

interface Snapshot {
  data: NowPlaying | null;
  anchor: ProgressAnchor | null;
  accent: string;
  hasError: boolean;
}

const EMPTY_ANCHOR: ProgressAnchor = { progressMs: 0, durationMs: 0, isPlaying: false, at: 0 };

function isNowPlaying(value: unknown): value is NowPlaying {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<NowPlaying>;
  return (
    typeof candidate.isPlaying === "boolean" &&
    typeof candidate.progressMs === "number" &&
    typeof candidate.durationMs === "number" &&
    typeof candidate.fetchedAt === "number"
  );
}

function nextDelay(data: NowPlaying): number {
  if (!data.isPlaying || data.durationMs <= 0) return POLL_INTERVAL_MS;
  const remaining = data.durationMs - data.progressMs;
  const untilEnd = remaining + END_OF_TRACK_PADDING_MS;
  return Math.min(POLL_INTERVAL_MS, Math.max(MIN_POLL_INTERVAL_MS, untilEnd));
}

export default function NowPlayingWidget({
  widgetKey,
  hideOnPause,
  scale,
}: NowPlayingWidgetProps) {
  const [snapshot, setSnapshot] = useState<Snapshot>({
    data: null,
    anchor: null,
    accent: DEFAULT_ACCENT,
    hasError: false,
  });

  const endpoint = useMemo(
    () => (widgetKey ? `/api/now-playing?key=${encodeURIComponent(widgetKey)}` : "/api/now-playing"),
    [widgetKey],
  );

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let currentCover: string | null = null;
    let currentAccent = DEFAULT_ACCENT;

    const schedule = (delayMs: number) => {
      if (!stopped) timer = setTimeout(poll, delayMs);
    };

    async function poll(): Promise<void> {
      let delay = POLL_INTERVAL_MS;

      try {
        const res = await fetch(endpoint, { cache: "no-store", signal: controller.signal });

        if (res.status === 429) {
          // Respeita o Retry-After; mantém o que já está no ecrã.
          const retryAfter = Number.parseInt(res.headers.get("retry-after") ?? "", 10);
          delay = Math.max(POLL_INTERVAL_MS, (Number.isFinite(retryAfter) ? retryAfter : 5) * 1000);
        } else if (!res.ok) {
          setSnapshot((previous) => ({ ...previous, hasError: true }));
          delay = ERROR_POLL_INTERVAL_MS;
        } else {
          const body: unknown = await res.json();
          if (!isNowPlaying(body)) throw new Error("Resposta inválida");

          // Carrega a capa nova (e extrai a cor da barra) antes de trocar de música,
          // para não aparecer a meio da animação.
          if (body.albumArt && body.albumArt !== currentCover) {
            currentAccent = await loadCoverAccent(body.albumArt, COVER_PRELOAD_TIMEOUT_MS);
          } else if (!body.albumArt) {
            currentAccent = DEFAULT_ACCENT;
          }
          if (stopped) return;
          currentCover = body.albumArt;

          // Compensa o tempo que a resposta demorou a chegar (mesma máquina => relógios iguais).
          const lag = body.isPlaying
            ? Math.min(Math.max(Date.now() - body.fetchedAt, 0), MAX_LATENCY_COMPENSATION_MS)
            : 0;

          setSnapshot({
            data: body,
            accent: currentAccent,
            hasError: false,
            anchor: {
              progressMs: Math.min(body.progressMs + lag, body.durationMs),
              durationMs: body.durationMs,
              isPlaying: body.isPlaying,
              at: performance.now(),
            },
          });
          delay = nextDelay({ ...body, progressMs: body.progressMs + lag });
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setSnapshot((previous) => ({ ...previous, hasError: true }));
        delay = ERROR_POLL_INTERVAL_MS;
      }

      schedule(delay);
    }

    schedule(0);

    return () => {
      stopped = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [endpoint]);

  const { data, anchor, accent, hasError } = snapshot;
  const hasTrack = data !== null && data.trackId !== null && data.title !== null;
  const isLoading = data === null && !hasError;

  let content: CardContent;
  let cardAnchor: ProgressAnchor;
  let visible: boolean;

  if (hasTrack && anchor) {
    content = {
      contentKey: data.trackId ?? "track",
      title: data.title ?? "",
      artist: data.artist ?? "",
      albumArt: data.albumArt,
      accent,
    };
    cardAnchor = anchor;
    visible = data.isPlaying || !hideOnPause;
  } else {
    // Estado vazio: nada a tocar (ou ainda sem ligação ao Spotify).
    content =
      data === null && hasError
        ? { contentKey: "error", title: "Sem ligação", artist: "Verifica o .env.local", albumArt: null, accent: DEFAULT_ACCENT }
        : { contentKey: "empty", title: "Nada a tocar", artist: "", albumArt: null, accent: DEFAULT_ACCENT };
    cardAnchor = EMPTY_ANCHOR;
    visible = !isLoading && !hideOnPause;
  }

  return <NowPlayingCard content={content} anchor={cardAnchor} visible={visible} scale={scale} />;
}
