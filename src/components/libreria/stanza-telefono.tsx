"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, type PanInfo } from "motion/react";
import { ChevronLeft, ChevronRight, List, Plus } from "lucide-react";
import type { Libro } from "@/lib/database.types";
import { CENTRI_COLONNE, MOBILE, SCAFFALI, STANZA } from "@/lib/libri";

/** Le tre soste mentre si scorre: ulivo, libreria, camino */
const SOSTE = [380, MOBILE.x + MOBILE.w / 2, 1552];
const LIBRERIA = SOSTE[1];
/** Spazio in basso per la barra dell'app */
const BARRA = 92;

const fra = (n: number, min: number, max: number) => Math.min(Math.max(n, Math.min(min, max)), max);
const piuVicina = (valori: number[], v: number) => valori.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

/**
 * La stanza sul telefono: il mobile largo quanto lo schermo. Si trascina di lato per girare nella stanza,
 * si tocca uno scaffale per avvicinarsi. Si muove solo la stanza, mai la pagina.
 */
export function StanzaTelefono({
  misura,
  lato,
  gira,
  quanti,
  pagina,
  pagine,
  onPagina,
  onGira,
  onElenco,
  onAggiungi,
  children,
}: {
  misura: { w: number; h: number };
  lato: Libro["stato"];
  gira: boolean;
  quanti: string;
  pagina: number;
  pagine: number;
  onPagina: (n: number) => void;
  onGira: () => void;
  onElenco: () => void;
  onAggiungi: () => void;
  children: ReactNode;
}) {
  const { w, h } = misura;
  const calmo = useReducedMotion();
  const lontana = Math.max(w / STANZA.w, Math.min(w / MOBILE.w, (h - BARRA - 76) / MOBILE.h));
  const vicina = Math.max(lontana, Math.min(w / 252, (h - BARRA) / 290));
  const [vicino, setVicino] = useState(false);
  // Il punto della foto al centro dello schermo (in alto, per l'altezza)
  const vista = useRef({ cx: LIBRERIA, cy: 0 });
  const trascinato = useRef(false);

  const limiti = (s: number, daVicino: boolean) => ({ left: w - STANZA.w * s, right: 0, top: daVicino ? Math.min(0, h - BARRA - (MOBILE.h + 6) * s) : 0, bottom: 0 });
  const posizione = (s: number, daVicino: boolean) => {
    const l = limiti(s, daVicino);
    return { x: fra(w / 2 - vista.current.cx * s, l.left, l.right), y: fra(-vista.current.cy * s, l.top, l.bottom) };
  };

  const x = useMotionValue(Math.min(0, Math.max(w - STANZA.w * lontana, w / 2 - LIBRERIA * lontana)));
  const y = useMotionValue(0);
  const scale = useMotionValue(lontana);

  function vai(daVicino: boolean, cx: number, cy: number, subito = false) {
    vista.current = { cx, cy };
    setVicino(daVicino);
    const s = daVicino ? vicina : lontana;
    const p = posizione(s, daVicino);
    const t = subito || calmo ? { duration: 0 } : { duration: 0.6, ease: [0.3, 0.7, 0.2, 1] as const };
    animate(scale, s, t);
    animate(x, p.x, t);
    animate(y, p.y, t);
  }

  // Lo schermo ha cambiato misura (rotazione, tastiera): si resta dove si era
  const ultima = useRef(misura);
  useEffect(() => {
    if (ultima.current === misura) return;
    ultima.current = misura;
    vai(vicino, vista.current.cx, vista.current.cy, true);
  });

  // La libreria gira: si torna davanti al mobile per vederla
  const ultimoLato = useRef(lato);
  useEffect(() => {
    if (ultimoLato.current === lato) return;
    ultimoLato.current = lato;
    vai(false, LIBRERIA, 0);
  });

  function lascia(_: unknown, info: PanInfo) {
    const s = scale.get();
    const l = limiti(s, vicino);
    const arrivo = (w / 2 - (x.get() + info.velocity.x * 0.18)) / s;
    const cx = vicino ? piuVicina(CENTRI_COLONNE, arrivo) : piuVicina(SOSTE, arrivo);
    const ay = fra(y.get() + info.velocity.y * 0.22, l.top, l.bottom);
    vista.current = { cx, cy: -ay / s };
    const molla = calmo ? { duration: 0 } : ({ type: "spring", stiffness: 210, damping: 30 } as const);
    animate(x, fra(w / 2 - cx * s, l.left, l.right), { ...molla, ...(calmo ? {} : { velocity: info.velocity.x }) });
    animate(y, ay, molla);
    setTimeout(() => (trascinato.current = false), 60);
  }

  const tondo = "anello-focus grid size-11 shrink-0 place-items-center rounded-full bg-white/12 text-white transition active:scale-95 disabled:opacity-40";
  const fondo = Math.min(h, STANZA.h * lontana);

  return (
    <>
      <motion.div
        drag={vicino ? true : "x"}
        dragDirectionLock
        dragMomentum={false}
        dragElastic={0.12}
        dragConstraints={limiti(vicino ? vicina : lontana, vicino)}
        onPointerDownCapture={() => (trascinato.current = false)}
        onDragStart={() => (trascinato.current = true)}
        onDragEnd={lascia}
        onClickCapture={(e) => {
          // Il dito che ha trascinato non deve anche premere
          if (trascinato.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className="absolute left-0 top-0 touch-none select-none [-webkit-touch-callout:none]"
        style={{ width: STANZA.w, height: STANZA.h, x, y, scale, originX: 0, originY: 0 }}
      >
        {children}
        {!vicino && !gira
          ? SCAFFALI.map((s) => (
              <button
                key={`${s.riga}-${s.colonna}`}
                onClick={() => vai(true, CENTRI_COLONNE[s.colonna], Math.max(16, s.y - 60))}
                aria-label={`Avvicinati allo scaffale ${s.riga + 1}, colonna ${s.colonna + 1}`}
                className="absolute outline-none focus-visible:ring-4 focus-visible:ring-white/70"
                style={{ left: s.x, top: s.y, width: s.w, height: s.h }}
              />
            ))
          : null}
      </motion.div>

      <AnimatePresence initial={false}>
        {vicino ? (
          <motion.button
            key="indietro"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => vai(false, LIBRERIA, 0)}
            aria-label="Torna alla stanza"
            className="anello-focus absolute left-4 top-3 grid size-11 place-items-center rounded-full bg-black/60 text-white backdrop-blur-md"
          >
            <ChevronLeft className="size-5" />
          </motion.button>
        ) : (
          <motion.div key="comandi" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-x-0 bottom-0" style={{ height: Math.max(h - fondo + 120, BARRA + 130) }}>
            {/* Il tappeto sfuma nel buio, sotto ci sono i comandi */}
            <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-transparent to-[#1d130b] to-[110px]" />
            <div className="absolute inset-x-5 flex items-center justify-between gap-3" style={{ bottom: `calc(env(safe-area-inset-bottom) + ${BARRA}px)` }}>
              <p className="min-w-0 text-[0.9375rem] text-white/85">
                {lato === "da_leggere" ? (
                  <motion.span
                    key="insegna"
                    className="titolo mr-2 text-[1.25rem] text-[#fff1d2] [text-shadow:0_0_6px_#ffc766,0_0_18px_#ff9d2e,0_0_34px_rgba(255,140,30,.7)]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [0, 0.75, 0.25, 0.9, 0.6, 1] }}
                    transition={{ delay: 2.3, duration: 0.9, times: [0, 0.12, 0.24, 0.42, 0.55, 1] }}
                  >
                    da leggere
                  </motion.span>
                ) : null}
                <span className="numeri">{quanti}</span>
              </p>
              <div className="pointer-events-auto flex items-center gap-2">
                {pagine > 1 ? (
                  <span className="flex items-center text-white">
                    <button onClick={() => onPagina(pagina - 1)} disabled={pagina === 0} aria-label="Scaffali precedenti" className="anello-focus grid h-11 w-8 place-items-center disabled:opacity-35">
                      <ChevronLeft className="size-4" />
                    </button>
                    <span className="numeri text-[0.8125rem]">
                      {pagina + 1}/{pagine}
                    </span>
                    <button onClick={() => onPagina(pagina + 1)} disabled={pagina === pagine - 1} aria-label="Scaffali successivi" className="anello-focus grid h-11 w-8 place-items-center disabled:opacity-35">
                      <ChevronRight className="size-4" />
                    </button>
                  </span>
                ) : null}
                <button onClick={onGira} disabled={gira} aria-label="Gira la libreria" className={tondo}>
                  <span
                    aria-hidden
                    className="size-[22px] rounded-full shadow-[0_0_0_2px_#0c0a09,0_0_10px_rgba(255,190,90,.45)]"
                    style={{ background: "radial-gradient(circle at 34% 28%, #fff0c4, #d9a955 34%, #94682a 72%, #6d4a1b)" }}
                  />
                </button>
                <button onClick={onElenco} disabled={gira} aria-label="Elenco dei libri" className={tondo}>
                  <List className="size-5" />
                </button>
                <button onClick={onAggiungi} aria-label="Aggiungi libro" className="anello-focus grid size-11 shrink-0 place-items-center rounded-full bg-becco text-su-becco transition active:scale-95">
                  <Plus className="size-5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
