import { timingSafeEqual } from "node:crypto";

/** Cabeçalhos das páginas HTML simples dos callbacks de login. */
const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
} as const;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function htmlPage(title: string, body: string, status = 200): Response {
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

/** Compara o `state` do OAuth em tempo constante. */
export function stateMatches(expected: string | undefined, received: string | null): boolean {
  if (!expected || !received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}
