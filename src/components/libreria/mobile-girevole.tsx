"use client";

import { useEffect, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { MOBILE, STANZA } from "@/lib/libri";

const DURATA = 2.8;
const CURVA = [0.62, 0.02, 0.28, 1] as const;
const { x, w, h, spessore, occhio } = MOBILE;

/** Un lato del mobile: lo stesso ritaglio della foto, con i suoi libri */
function Lato({ acceso, retro = false, children }: { acceso: boolean; retro?: boolean; children: ReactNode }) {
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ transform: `${retro ? "rotateY(180deg) " : ""}translateZ(${spessore / 2}px)`, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
    >
      <div className="absolute top-0" style={{ left: -x, width: STANZA.w, height: STANZA.h }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={acceso ? "/libreria/accesa-hd.webp" : "/libreria/spenta-hd.webp"} alt="" decoding="sync" draggable={false} className="absolute inset-0 size-full max-w-none" />
        {children}
      </div>
      {/* Girando si allontana dalla luce della stanza */}
      <motion.div
        aria-hidden
        className="absolute inset-0 bg-[#120a04]"
        initial={{ opacity: retro ? 0.7 : 0 }}
        animate={{ opacity: retro ? 0 : 0.7 }}
        transition={{ duration: DURATA * 0.5, delay: retro ? DURATA * 0.4 : 0.1, ease: "easeInOut" }}
      />
    </div>
  );
}

/**
 * Il passaggio segreto: il mobile gira di 180 gradi sul suo perno e mostra il retro.
 * Si monta solo mentre gira; da fermo si vede la foto con i libri sopra.
 */
export function MobileGirevole({ acceso, davanti, dietro, onFermo }: { acceso: boolean; davanti: ReactNode; dietro: ReactNode; onFermo: () => void }) {
  const calmo = useReducedMotion();
  useEffect(() => {
    if (calmo) onFermo();
  }, [calmo, onFermo]);

  const fianco = "absolute top-0 h-full bg-[linear-gradient(90deg,#0d0b0a_0_5%,#4a3019_7%,#6b4726_50%,#3d2714_93%,#0d0b0a_95%)]";
  return (
    <div className="pointer-events-none absolute top-0" style={{ left: x, width: w, height: h, perspective: 2000, perspectiveOrigin: `50% ${occhio}px` }}>
      {/* Quello che si intravede dietro: una stanza buia con un filo di luce in fondo */}
      <div
        aria-hidden
        className="absolute inset-0 overflow-hidden"
        style={{ background: "radial-gradient(ellipse 34% 46% at 50% 66%, #7a4a20 0%, #3a220f 45%, #150c06 80%, #0a0603 100%)", boxShadow: "inset 0 0 90px 30px #050302" }}
      >
        <div className="absolute inset-x-0 bottom-0 h-[11%] bg-gradient-to-t from-[#6b4524] to-[#24150a] opacity-70" style={{ clipPath: "polygon(0 100%, 100% 100%, 80% 0, 20% 0)" }} />
        <div className="absolute inset-y-0 left-0 w-[16%] bg-gradient-to-r from-[#3b2513] to-transparent opacity-80" />
        <div className="absolute inset-y-0 right-0 w-[16%] bg-gradient-to-l from-[#3b2513] to-transparent opacity-80" />
      </div>
      {/* Ombra sul pavimento, più larga a metà giro */}
      <motion.div
        aria-hidden
        className="absolute left-[8%] right-[8%] rounded-[50%] bg-black/60 blur-xl"
        style={{ top: h - 14, height: 70 }}
        initial={{ opacity: 0, scaleX: 1 }}
        animate={{ opacity: [0, 0.9, 0], scaleX: [1, 0.55, 1] }}
        transition={{ duration: DURATA, ease: "easeInOut" }}
      />
      <div className="absolute inset-0" style={{ transform: `translateZ(${-spessore / 2}px)`, transformStyle: "preserve-3d" }}>
        <motion.div
          className="absolute inset-0"
          style={{ transformStyle: "preserve-3d" }}
          initial={{ rotateY: 0 }}
          animate={{ rotateY: -180 }}
          transition={{ duration: DURATA, ease: CURVA, delay: 0.12 }}
          onAnimationComplete={onFermo}
        >
          <Lato acceso={acceso}>{davanti}</Lato>
          <Lato acceso={acceso} retro>
            {dietro}
          </Lato>
          <div aria-hidden className={fianco} style={{ width: spessore, left: -spessore / 2, transform: "rotateY(-90deg)" }} />
          <div aria-hidden className={fianco} style={{ width: spessore, right: -spessore / 2, transform: "rotateY(90deg)" }} />
        </motion.div>
      </div>
    </div>
  );
}
