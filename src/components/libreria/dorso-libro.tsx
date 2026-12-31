"use client";

import type { Dorso } from "@/lib/libri";
import { cn } from "@/lib/utils";

/** Il dorso di un libro sullo scaffale: carta o tela, con la luce dei LED che arriva dall'alto */
export function DorsoLibro({ d, spento, aperto, onApri }: { d: Dorso; spento: boolean; aperto: boolean; onApri: () => void }) {
  const { libro, w, h, tinta, stile } = d;
  const cognome = libro.autore?.split(",")[0].trim().split(" ").at(-1) ?? "";
  const fascia = stile === 0 ? Math.round(h * 0.15) : 0;
  const righe = w >= 25 && libro.titolo.length > 18 ? 2 : 1;
  // Il cognome si scrive solo se il titolo resta leggibile
  const conAutore = cognome.length > 0 && (libro.titolo.length * 4) / righe < h - fascia - cognome.length * 3.9 - 23;
  const spazio = h - fascia - (conAutore ? cognome.length * 3.9 + 23 : 18);
  const corpo = Math.max(4.6, Math.min(righe === 2 ? w * 0.36 : w * 0.5, 11.5, (spazio * righe * 0.92) / (libro.titolo.length * 0.6)));
  const serif = stile === 1 || stile === 3;
  return (
    <button
      onClick={onApri}
      title={libro.autore ? `${libro.titolo} — ${libro.autore}` : libro.titolo}
      aria-label={libro.autore ? `${libro.titolo}, ${libro.autore}` : libro.titolo}
      className={cn("group absolute outline-none transition-opacity duration-300", spento && "pointer-events-none opacity-20")}
      style={{ left: d.x, top: d.base - h, width: w, height: h, transform: d.inclina ? `rotate(${d.inclina}deg)` : undefined, transformOrigin: "0% 100%" }}
    >
      {/* Ombra sul legno: dietro e sotto */}
      <span aria-hidden className="absolute -right-[7px] bottom-0 top-[6px] w-[12px] bg-gradient-to-r from-black/45 to-transparent blur-[2px]" />
      <span aria-hidden className="absolute -bottom-[2px] -left-px -right-px h-[4px] bg-black/60 blur-[1.5px]" />
      <span
        className={cn(
          "absolute inset-0 overflow-hidden rounded-[1.5px] transition-transform duration-300 ease-out group-hover:-translate-y-[9px] group-focus-visible:-translate-y-[9px]",
          aperto && "-translate-y-[9px]",
        )}
        style={{ background: tinta.fondo, color: tinta.testo }}
      >
        {stile === 0 ? <span aria-hidden className="absolute inset-x-0 top-0" style={{ height: fascia, background: tinta.testo, opacity: 0.85 }} /> : null}
        {stile === 1 ? (
          <>
            <span aria-hidden className="absolute inset-x-0 top-[6px] h-px bg-current opacity-60" />
            <span aria-hidden className="absolute inset-x-0 bottom-[6px] h-px bg-current opacity-60" />
          </>
        ) : null}
        <span
          className={cn("absolute inset-0 flex rotate-180 items-center gap-[5px] overflow-hidden", serif ? "font-serif" : "font-semibold")}
          style={{ writingMode: "vertical-rl", padding: `9px 0 ${fascia + (fascia ? 5 : 9)}px`, justifyContent: conAutore ? "space-between" : "center" }}
        >
          {conAutore ? (
            <span className="shrink-0 whitespace-nowrap uppercase opacity-75" style={{ fontSize: 5.2, letterSpacing: "0.04em" }}>
              {cognome}
            </span>
          ) : null}
          <span
            className="overflow-hidden text-center"
            style={{ fontSize: corpo, lineHeight: 1.08, maxHeight: spazio, whiteSpace: righe === 1 ? "nowrap" : "normal", textOverflow: "ellipsis" }}
          >
            {libro.titolo}
          </span>
        </span>
        {/* Tondo del dorso, poi luce calda dall'alto e buio verso il ripiano */}
        <span aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(0,0,0,.42), rgba(0,0,0,.06) 16%, rgba(255,255,255,.16) 38%, rgba(255,255,255,0) 60%, rgba(0,0,0,.12) 84%, rgba(0,0,0,.46))" }} />
        <span aria-hidden className="absolute inset-0 mix-blend-multiply" style={{ background: "linear-gradient(180deg, #ffe2b8, #e9b983 45%, #a8713f)" }} />
        <span aria-hidden className="absolute inset-x-0 top-0 h-[1.5px] bg-[#ffdfae]/70" />
      </span>
    </button>
  );
}
