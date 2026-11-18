import NowPlayingWidget from "@/components/NowPlayingWidget";
import { isWidgetKeyValid } from "@/lib/auth";

type SearchParams = Record<string, string | string[] | undefined>;

const MIN_SCALE = 0.25;
const MAX_SCALE = 5;

function firstValue(value: string | string[] | undefined): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  return first ?? null;
}

/** Sem o parâmetro usa `fallback`; "0/false/no/off" desliga e qualquer outro valor liga. */
function parseFlag(value: string | null, fallback: boolean): boolean {
  if (value === null || value.trim() === "") return fallback;
  return !["0", "false", "no", "off"].includes(value.trim().toLowerCase());
}

function parseScale(value: string | null): number {
  const parsed = value === null ? Number.NaN : Number.parseFloat(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return 1;
  return Math.min(Math.max(parsed, MIN_SCALE), MAX_SCALE);
}

export default async function WidgetPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const key = firstValue(params.key);

  if (!isWidgetKeyValid(key)) {
    return (
      <p className="m-2 inline-block rounded-md bg-black/70 px-2 py-1 font-sans text-xs text-white">
        Chave do widget inválida ou em falta (?key=...).
      </p>
    );
  }

  return (
    <NowPlayingWidget
      widgetKey={key}
      hideOnPause={parseFlag(firstValue(params.hideOnPause), true)}
      scale={parseScale(firstValue(params.scale))}
    />
  );
}
