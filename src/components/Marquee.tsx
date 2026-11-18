"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

interface MarqueeProps {
  text: string;
  className?: string;
}

/** Espaço entre o fim do texto e o início da cópia que o segue. */
const GAP_PX = 36;
/** Velocidade do scroll, em pixels por segundo. */
const SPEED_PX_PER_SEC = 34;

/**
 * Mostra o texto com ellipsis. Se não couber na largura disponível,
 * passa a andar em loop de forma suave.
 */
export default function Marquee({ text, className }: MarqueeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  // null = o texto cabe; caso contrário, distância de um ciclo completo (texto + espaço).
  const [shift, setShift] = useState<number | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;

    const update = () => {
      // offsetWidth/clientWidth ignoram transforms (o widget pode estar com scale).
      const textWidth = measure.offsetWidth;
      const overflow = textWidth > container.clientWidth + 1;
      setShift(overflow ? textWidth + GAP_PX : null);
    };

    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [text]);

  const style: CSSProperties | undefined =
    shift === null
      ? undefined
      : ({
          "--marquee-shift": `${shift}px`,
          "--marquee-duration": `${shift / SPEED_PX_PER_SEC}s`,
        } as CSSProperties);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden whitespace-nowrap ${shift === null ? "" : "marquee-mask"} ${className ?? ""}`}
      title={text}
    >
      {/* Medidor invisível com a largura natural do texto. */}
      <span
        ref={measureRef}
        aria-hidden
        className="pointer-events-none invisible absolute top-0 left-0 whitespace-nowrap"
      >
        {text}
      </span>

      {shift === null ? (
        <span className="block truncate">{text}</span>
      ) : (
        <div className="marquee-track" style={style}>
          <span style={{ paddingRight: GAP_PX }}>{text}</span>
          <span aria-hidden style={{ paddingRight: GAP_PX }}>
            {text}
          </span>
        </div>
      )}
    </div>
  );
}
