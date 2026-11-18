/** Cor por omissão da barra (usada quando a capa não permite extrair uma cor). */
export const DEFAULT_ACCENT = "#5865f2";

const SAMPLE_SIZE = 32;
const HUE_BUCKETS = 12;

interface Hsl {
  h: number;
  s: number;
  l: number;
}

function rgbToHsl(r: number, g: number, b: number): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };

  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

function hslToCss({ h, s, l }: Hsl): string {
  return `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
}

/**
 * Calcula a cor dominante "vibrante" a partir dos pixels RGBA de uma imagem pequena
 * e ajusta-a para ficar bem visível sobre o fundo escuro do widget.
 */
export function accentFromPixels(data: Uint8ClampedArray): string {
  const buckets = Array.from({ length: HUE_BUCKETS }, () => ({ weight: 0, sin: 0, cos: 0, s: 0, l: 0 }));
  let grayWeight = 0;
  let grayLightness = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const { h, s, l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    // Ignora quase-preto e quase-branco: não dão uma boa cor de destaque.
    if (l < 0.12 || l > 0.9) continue;

    if (s < 0.18) {
      grayWeight += 1;
      grayLightness += l;
      continue;
    }

    // Pixels saturados e de luminosidade média pesam mais.
    const weight = s * (1 - Math.abs(l - 0.5));
    const bucket = buckets[Math.floor(h / (360 / HUE_BUCKETS)) % HUE_BUCKETS];
    const rad = (h * Math.PI) / 180;
    bucket.weight += weight;
    bucket.sin += Math.sin(rad) * weight;
    bucket.cos += Math.cos(rad) * weight;
    bucket.s += s * weight;
    bucket.l += l * weight;
  }

  const best = buckets.reduce((a, b) => (b.weight > a.weight ? b : a));
  // Capas praticamente a preto e branco: usa um cinzento claro.
  if (best.weight < 0.5) {
    if (grayWeight === 0) return DEFAULT_ACCENT;
    return hslToCss({ h: 0, s: 0, l: Math.min(Math.max(grayLightness / grayWeight, 0.6), 0.85) });
  }

  const hue = ((Math.atan2(best.sin, best.cos) * 180) / Math.PI + 360) % 360;
  return hslToCss({
    h: hue,
    s: Math.min(Math.max(best.s / best.weight, 0.55), 0.9),
    l: Math.min(Math.max(best.l / best.weight, 0.55), 0.68),
  });
}

/**
 * Carrega a capa e extrai a cor de destaque. Nunca falha: em caso de erro
 * (rede, CORS, tempo excedido) devolve a cor por omissão.
 */
export function loadCoverAccent(url: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(DEFAULT_ACCENT), timeoutMs);

    image.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return resolve(DEFAULT_ACCENT);
        context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        resolve(accentFromPixels(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data));
      } catch {
        resolve(DEFAULT_ACCENT);
      }
    };
    image.onerror = () => {
      clearTimeout(timer);
      resolve(DEFAULT_ACCENT);
    };
    image.src = url;
  });
}
