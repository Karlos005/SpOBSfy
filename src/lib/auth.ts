import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Se WIDGET_KEY estiver definida, só aceita pedidos com essa chave exata.
 * Sem WIDGET_KEY o acesso é livre (uso local).
 */
export function isWidgetKeyValid(provided: string | null | undefined): boolean {
  const expected = process.env.WIDGET_KEY?.trim();
  if (!expected) return true;
  if (!provided) return false;

  // Comparação em tempo constante (os hashes têm sempre o mesmo tamanho).
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
