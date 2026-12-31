"use client";

import { useEffect, type ReactNode } from "react";
import { motion } from "motion/react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Voto da 1 a 5: si legge, oppure si tocca per cambiarlo */
export function Stelle({ valore, onCambia, grandi = false }: { valore: number; onCambia?: (n: number) => void; grandi?: boolean }) {
  return (
    <span className="flex items-center gap-0.5" role={onCambia ? "radiogroup" : undefined}>
      {[1, 2, 3, 4, 5].map((n) => {
        const piena = n <= valore;
        const s = <Star className={cn(grandi ? "size-7" : "size-3.5", piena ? "fill-becco text-becco" : "text-linea-forte")} strokeWidth={1.6} />;
        return onCambia ? (
          <button key={n} type="button" role="radio" aria-checked={valore === n} aria-label={`${n} su 5`} onClick={() => onCambia(valore === n ? 0 : n)} className="anello-focus rounded-md p-0.5 transition active:scale-90">
            {s}
          </button>
        ) : (
          <span key={n}>{s}</span>
        );
      })}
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
