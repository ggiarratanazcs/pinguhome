"use client";

import { useEffect, type ReactNode } from "react";
import { motion } from "motion/react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Una stella: vuota, mezza o piena */
function Stella({ quanta, className }: { quanta: number; className: string }) {
  return (
    <span className="relative block">
      <Star className={cn(className, quanta >= 1 ? "fill-becco text-becco" : "text-linea-forte")} strokeWidth={1.6} />
      {quanta > 0 && quanta < 1 ? (
        <span aria-hidden className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">
          <Star className={cn(className, "max-w-none fill-becco text-becco")} strokeWidth={1.6} />
        </span>
      ) : null}
    </span>
  );
}

/** Voto da mezza a 5 stelle: si legge, oppure si tocca. La metà sinistra della stella vale mezzo voto; ritoccando lo stesso voto si toglie. */
export function Stelle({ valore, onCambia, grandi = false }: { valore: number; onCambia?: (n: number) => void; grandi?: boolean }) {
  const lato = grandi ? "size-7" : "size-3.5";
  const quanta = (n: number) => (valore >= n ? 1 : valore >= n - 0.5 ? 0.5 : 0);
  const dillo = (n: number) => `${n.toLocaleString("it-IT")} su 5`;
  if (!onCambia)
    return (
      <span className="flex items-center gap-0.5" role="img" aria-label={dillo(valore)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Stella key={n} quanta={quanta(n)} className={lato} />
        ))}
      </span>
    );
  return (
    <span className="flex items-center" role="radiogroup">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className="relative px-[3px] py-0.5 transition active:scale-90">
          <Stella quanta={quanta(n)} className={lato} />
          {[n - 0.5, n].map((voto, i) => (
            <button
              key={voto}
              type="button"
              role="radio"
              aria-checked={valore === voto}
              aria-label={dillo(voto)}
              onClick={() => onCambia(valore === voto ? 0 : voto)}
              className={cn("anello-focus absolute inset-y-0 w-1/2 rounded-md", i ? "right-0" : "left-0")}
            />
          ))}
        </span>
      ))}
    </span>
  );
}

/** Scheda che si apre sopra la pagina: dal basso su telefono, al centro su PC */
export function Foglio({ children, onChiudi, etichetta, largo = false }: { children: ReactNode; onChiudi: () => void; etichetta: string; largo?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onChiudi();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onChiudi]);
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] flex items-end justify-center bg-dorso/45 p-3 backdrop-blur-[2px] sm:items-center"
      onClick={onChiudi}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={etichetta}
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 32 }}
        animate={{ y: 0 }}
        exit={{ y: 32 }}
        transition={{ type: "spring", stiffness: 420, damping: 34 }}
        className={cn("max-h-[90dvh] w-full overflow-y-auto rounded-[28px] bg-superficie p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl", largo ? "max-w-lg" : "max-w-md")}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
