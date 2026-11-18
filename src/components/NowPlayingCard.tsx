"use client";

import { useEffect, useRef } from "react";
import { formatTime } from "@/lib/format";
import Marquee from "@/components/Marquee";

/** Dimensões do cartão em pixels (sem `scale`). */
export const CARD_WIDTH = 314;
export const CARD_HEIGHT = 91;

/** Largura do cartão "fechado": só a capa com a margem à volta (11 + 67 + 11). */
const COLLAPSED_WIDTH = 89;
/** Largura da coluna de texto/barra (fixa, para não reflowar durante a animação). */
const TEXT_COLUMN_WIDTH = 212;
/** Quanto o texto desliza para trás da capa (sem sair da margem esquerda do cartão). */
const HIDE_SHIFT = 78;

const EASE_IN_OUT = "cubic-bezier(0.65, 0, 0.35, 1)";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

/** Margem à volta do cartão, para a sombra não ser cortada pelo Browser Source. */
const OUTER_MARGIN = 8;

/**
 * Ponto de referência para a interpolação do progresso:
 * `progressMs` era o valor real em `at` (timestamp de performance.now()).
 */
export interface ProgressAnchor {
  progressMs: number;
  durationMs: number;
  isPlaying: boolean;
  at: number;
}

export interface CardContent {
  /** Muda quando a música muda; dispara a animação de entrada. */
  contentKey: string;
  title: string;
  artist: string;
  albumArt: string | null;
  /** Cor do preenchimento da barra (normalmente extraída da capa). */
  accent: string;
}

interface NowPlayingCardProps {
  content: CardContent;
  anchor: ProgressAnchor;
  visible: boolean;
  scale: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function currentProgress(anchor: ProgressAnchor): number {
  const elapsed = anchor.isPlaying ? performance.now() - anchor.at : 0;
  return clamp(anchor.progressMs + elapsed, 0, anchor.durationMs);
}

function ratioOf(progressMs: number, durationMs: number): number {
  return durationMs > 0 ? clamp(progressMs / durationMs, 0, 1) : 0;
}

function MusicNoteIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="26"
      height="26"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </svg>
  );
}

export default function NowPlayingCard({
  content,
  anchor,
  visible,
  scale,
}: NowPlayingCardProps) {
  const fillRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const elapsedRef = useRef<HTMLSpanElement>(null);

  // Atualiza barra e tempo diretamente no DOM (sem re-render a cada frame).
  useEffect(() => {
    let frame = 0;
    let lastLabel = "";

    const paint = () => {
      const progress = currentProgress(anchor);
      const percent = `${ratioOf(progress, anchor.durationMs) * 100}%`;

      if (fillRef.current) fillRef.current.style.width = percent;
      if (knobRef.current) {
        // A bolinha fica centrada no fim do preenchimento, sem sair da barra.
        knobRef.current.style.left = `clamp(0px, calc(${percent} - 7px), calc(100% - 14px))`;
      }

      const label = formatTime(progress);
      const textNode = elapsedRef.current?.firstChild;
      if (label !== lastLabel && textNode instanceof Text) {
        textNode.nodeValue = label;
        lastLabel = label;
      }

      // Em pausa (ou parado) a barra fica congelada: não é preciso animar.
      if (anchor.isPlaying) frame = requestAnimationFrame(paint);
    };

    paint();
    return () => cancelAnimationFrame(frame);
  }, [anchor]);

  const initialPercent = `${ratioOf(anchor.progressMs, anchor.durationMs) * 100}%`;
  const hasCover = content.albumArt !== null;
  // O movimento da capa para quando a música está em pausa.
  const drift = anchor.isPlaying ? "running" : "paused";

  // Sequência ao esconder: o conteúdo desliza para trás da capa, o cartão fecha até ficar só
  // com a capa e, no fim, a capa faz um fade rápido. Ao mostrar, é o inverso.
  const cardTransition = visible
    ? `width 700ms ${EASE_OUT} 200ms, opacity 220ms ease-out 0ms, transform 500ms ${EASE_OUT} 0ms`
    : `width 640ms ${EASE_IN_OUT} 80ms, opacity 260ms ease-in 680ms, transform 320ms ease-in 680ms`;
  const columnTransition = visible
    ? `transform 650ms ${EASE_OUT} 420ms, opacity 450ms ease-out 440ms`
    : `transform 520ms ${EASE_IN_OUT} 0ms, opacity 340ms ease-in 60ms`;

  return (
    <div
      style={{
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        margin: OUTER_MARGIN,
        transform: `scale(${scale})`,
        transformOrigin: "top left",
      }}
    >
      <div
        className="relative h-full overflow-hidden rounded-[14px] bg-[#0b0d12]"
        style={{
          width: visible ? CARD_WIDTH : COLLAPSED_WIDTH,
          opacity: visible ? 1 : 0,
          transform: visible ? "scale(1)" : "scale(0.9)",
          transformOrigin: `${COLLAPSED_WIDTH / 2}px 50%`,
          transition: cardTransition,
          boxShadow: "0 6px 20px rgba(0, 0, 0, 0.38), 0 1px 3px rgba(0, 0, 0, 0.45)",
        }}
        aria-hidden={!visible}
      >
        {/* Camada com largura fixa: o cartão fecha como uma cortina, sem esmagar o conteúdo. */}
        <div className="absolute top-0 left-0 h-full" style={{ width: CARD_WIDTH }}>
          {/* Fundo: capa ligeiramente desfocada com um véu escuro (mais escuro em baixo). */}
          <div
            key={`bg-${content.contentKey}`}
            className="animate-track-in absolute inset-0"
            aria-hidden
          >
            {hasCover && (
              <div
                className="animate-bg-drift absolute -inset-2"
                style={{
                  animationPlayState: drift,
                  backgroundImage: `url("${content.albumArt}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center 40%",
                  filter: "blur(6px) saturate(1)",
                }}
              />
            )}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(11,13,18,0.34) 0%, rgba(11,13,18,0.5) 40%, rgba(9,10,14,0.86) 65%, rgba(4,5,6,0.98) 92%)",
              }}
            />
          </div>

          <div className="relative flex h-full items-start gap-[11px] pt-[11px] pl-[11px]">
            {/* A capa fica por cima (z-10): é por trás dela que o texto desaparece. */}
            <div
              key={`cover-${content.contentKey}`}
              className="animate-track-in relative z-10 h-[67px] w-[67px] shrink-0 overflow-hidden rounded-[6px] bg-[#15171c]"
            >
              {hasCover ? (
                // <img> simples: é um widget local e não precisamos do otimizador do Next.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={content.albumArt ?? undefined}
                  alt=""
                  width={67}
                  height={67}
                  draggable={false}
                  className="animate-cover-drift h-full w-full object-cover"
                  style={{ animationPlayState: drift }}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-white/35">
                  <MusicNoteIcon />
                </div>
              )}
            </div>

            <div
              className="flex shrink-0 flex-col"
              style={{
                width: TEXT_COLUMN_WIDTH,
                opacity: visible ? 1 : 0,
                transform: visible ? "translateX(0)" : `translateX(-${HIDE_SHIFT}px)`,
                transition: columnTransition,
              }}
            >
              <div key={`text-${content.contentKey}`} className="animate-track-in">
                <Marquee
                  text={content.title}
                  className="mt-[4px] h-[17px] text-[12px] leading-[17px] font-bold text-[#cdcdcd]"
                />
                <Marquee
                  text={content.artist || " "}
                  className="mt-[1px] h-[14px] text-[10.5px] leading-[14px] font-normal text-[#b9b9b9]"
                />
              </div>

              {/* Barra de progresso */}
              <div className="relative mt-[6px] h-[4px] w-full rounded-full bg-[#161616]">
                <div
                  ref={fillRef}
                  className="absolute top-0 left-0 h-full rounded-full"
                  style={{
                    width: initialPercent,
                    backgroundColor: content.accent,
                    transition: "background-color 600ms ease",
                    boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.1)",
                  }}
                />
                <div
                  ref={knobRef}
                  className="absolute top-1/2 h-[6px] w-[14px] -translate-y-1/2 rounded-full bg-white"
                  style={{ left: `clamp(0px, calc(${initialPercent} - 7px), calc(100% - 14px))` }}
                />
              </div>

              {/* Tempos */}
              <div className="mt-[4px] flex items-center justify-between font-mono text-[11.3px] leading-[14px] font-bold text-white">
                <span ref={elapsedRef}>{formatTime(anchor.progressMs)}</span>
                <span>{formatTime(anchor.durationMs)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Borda subtil (overlay, para não deslocar o conteúdo). */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[14px] border border-white/[0.07]"
        />
      </div>
    </div>
  );
}
