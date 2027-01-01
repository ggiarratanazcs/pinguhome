"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronLeft, ChevronRight, List, Pencil, Plus, X, ZoomIn, ZoomOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Libro } from "@/lib/database.types";
import type { MembroCasa } from "@/lib/sessione";
import { CAMINO, COMODINO, INTERRUTTORE, PULSANTE_MURO, SCRITTA, STANZA, disponi, perData } from "@/lib/libri";
import { Avatar, Pulsante } from "@/components/ui";
import { Foglio, Stelle } from "@/components/foglio";
import { useDesktop } from "@/lib/schermo";
import { cn } from "@/lib/utils";
import { Camino } from "./camino";
import { Copertina } from "./copertina";
import { ElencoLibri } from "./elenco-libri";
import { DorsoLibro } from "./dorso-libro";
import { MobileGirevole } from "./mobile-girevole";
import { StanzaTelefono } from "./stanza-telefono";
import { MascheraLibro } from "./maschera-libro";

const RICORDO = "uchi-camino";

export function AppLibreria({ famigliaId, userId, membri, iniziali }: { famigliaId: string; userId: string; membri: MembroCasa[]; iniziali: Libro[] }) {
  const supabase = useMemo(() => createClient(), []);
  const [libri, setLibri] = useState(iniziali);
  const [scelto, setScelto] = useState<string | null>(null);
  const [maschera, setMaschera] = useState<{ libro: Libro | null; letto?: boolean } | null>(null);
  // Il lato della libreria che si vede: davanti i letti, dietro quelli da leggere
  const [lato, setLato] = useState<Libro["stato"]>("letto");
  const [elenco, setElenco] = useState(false);
  const [filtro, setFiltro] = useState("tutti");
  const [avviso, setAvviso] = useState<string | null>(null);
  const [misura, setMisura] = useState<{ w: number; h: number } | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const avvisa = useCallback((t: string) => {
    setAvviso(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAvviso(null), 2600);
  }, []);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const o = new ResizeObserver(([v]) => {
      const { width, height } = v.contentRect;
      if (width && height) setMisura({ w: width, h: height });
    });
    o.observe(el);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    const canale = supabase
      .channel(`libri-${famigliaId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "libri", filter: `famiglia_id=eq.${famigliaId}` }, (p) => {
        if (p.eventType !== "DELETE") setLibri((x) => [...x.filter((r) => r.id !== (p.new as Libro).id), p.new as Libro]);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "libri" }, (p) => {
        setLibri((x) => x.filter((r) => r.id !== (p.old as Libro).id));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canale);
    };
  }, [famigliaId, supabase]);

  async function salva(l: Libro) {
    const { error } = await supabase.from("libri").upsert(l);
    if (error) return avvisa("Non sono riuscito a salvare");
    setLibri((x) => [...x.filter((r) => r.id !== l.id), l]);
    setMaschera(null);
    // Se il libro va sull'altro lato, la libreria si gira e lo mostra al suo posto
    setScelto(l.stato === lato ? l.id : null);
    if (l.stato !== lato) setElenco(false);
    setLato(l.stato);
  }

  async function elimina(l: Libro) {
    const { error } = await supabase.from("libri").delete().eq("id", l.id);
    if (error) return avvisa("Non sono riuscito a eliminare");
    setLibri((x) => x.filter((r) => r.id !== l.id));
    setMaschera(null);
    setScelto(null);
  }

  const libro = libri.find((l) => l.id === scelto) ?? null;

  const passa = (l: Libro) => {
    if (filtro === "tutti" || l.stato !== "letto") return true;
    const chi = l.letto_da?.length ? l.letto_da : membri.map((m) => m.id);
    return filtro === "insieme" ? chi.length > 1 : chi.includes(filtro);
  };

  return (
    <main>
      {/* Telefono: riempie lo schermo sotto la barra blu, la pagina non scorre */}
      <div ref={area} className="fixed inset-x-0 bottom-0 top-[calc(env(safe-area-inset-top)+3.5rem)] z-10 overflow-hidden bg-[#1d130b] lg:relative lg:inset-auto lg:h-dvh lg:bg-[#2a1c10]">
      {misura ? (
        <Stanza misura={misura} libri={libri} membri={membri} lato={lato} onGira={() => setLato(lato === "letto" ? "da_leggere" : "letto")} scelto={scelto} filtro={filtro} onFiltro={setFiltro} passa={passa} elenco={elenco} onElenco={() => setElenco(true)} onScegli={setScelto} onAggiungi={() => setMaschera({ libro: null })} />
      ) : null}
      </div>

      <AnimatePresence>
        {elenco && !libro && !maschera ? (
          <ElencoLibri key="elenco" lato={lato} libri={libri.filter((l) => l.stato === lato && passa(l))} membri={membri} filtri={lato === "letto" ? filtriPersone(membri) : []} filtro={filtro} onFiltro={setFiltro} onScegli={setScelto} onChiudi={() => setElenco(false)} />
        ) : null}
        {libro && !maschera ? (
          <SchedaLibro
            key="scheda"
            libro={libro}
            membri={membri}
            onChiudi={() => setScelto(null)}
            onModifica={() => setMaschera({ libro })}
            onLetto={() => setMaschera({ libro, letto: true })}
          />
        ) : null}
        {maschera ? (
          <MascheraLibro
            key="maschera"
            libro={maschera.libro}
            oraLetto={maschera.letto}
            statoIniziale={lato}
            membri={membri}
            userId={userId}
            famigliaId={famigliaId}
            onAnnulla={() => setMaschera(null)}
            onSalva={salva}
            onElimina={elimina}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {avviso ? (
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            role="status"
            className="fixed bottom-28 left-1/2 z-[90] -translate-x-1/2 whitespace-nowrap rounded-full bg-dorso px-5 py-3 text-[0.875rem] font-semibold text-su-dorso shadow-xl lg:bottom-8"
          >
            {avviso}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </main>
  );
}

function filtriPersone(membri: MembroCasa[]) {
  if (membri.length < 2) return [];
  return [{ id: "tutti", nome: "Tutti" }, ...membri.map((m) => ({ id: m.id, nome: m.nome.split(" ")[0] })), { id: "insieme", nome: "Insieme" }];
}

function Stanza({
  misura,
  libri,
  membri,
  lato,
  onGira,
  scelto,
  filtro,
  onFiltro,
  passa,
  elenco,
  onElenco,
  onScegli,
  onAggiungi,
}: {
  misura: { w: number; h: number };
  libri: Libro[];
  membri: MembroCasa[];
  lato: Libro["stato"];
  onGira: () => void;
  scelto: string | null;
  filtro: string;
  onFiltro: (f: string) => void;
  passa: (l: Libro) => boolean;
  elenco: boolean;
  onElenco: () => void;
  onScegli: (id: string) => void;
  onAggiungi: () => void;
}) {
  // La Stanza si monta solo nel browser: qui la memoria del dispositivo c'è già
  const [acceso, setAcceso] = useState(() => {
    try {
      return localStorage.getItem(RICORDO) !== "spento";
    } catch {
      return true;
    }
  });
  const desktop = useDesktop();
  const [vicino, setVicino] = useState(false);
  const [pagine, setPagine] = useState({ letto: 0, da_leggere: 0 });
  // Il lato fermo sul muro: diverso da "lato" finché la libreria sta girando
  const [fermo, setFermo] = useState(lato);
  const gira = fermo !== lato;
  const luce = useRef<HTMLImageElement>(null);

  function premiCamino() {
    setAcceso(!acceso);
    try {
      localStorage.setItem(RICORDO, acceso ? "spento" : "acceso");
    } catch {}
  }

  const letti = useMemo(() => libri.filter((l) => l.stato === "letto").sort(perData), [libri]);
  const daLeggere = useMemo(() => libri.filter((l) => l.stato === "da_leggere").sort((a, b) => a.creato_il.localeCompare(b.creato_il)), [libri]);
  const lati = useMemo(() => ({ letto: disponi(letti), da_leggere: disponi(daLeggere) }), [letti, daLeggere]);
  const pareti = lati[lato];
  const paginaDi = (l: Libro["stato"]) => Math.min(pagine[l], lati[l].length - 1);
  const pagina = paginaDi(lato);
  const setPagina = (n: number) => setPagine((p) => ({ ...p, [lato]: n }));

  const filtri = filtriPersone(membri);
  // La foto riempie lo schermo tenendo sempre dentro libreria e camino; da vicino si inquadra solo la libreria
  const { w, h } = misura;
  const piena = Math.max(w / STANZA.w, h / STANZA.h);
  const scala = vicino ? Math.max(piena, Math.min((h - 96) / 785, w / 800)) : piena;
  const fuocoX = vicino ? 895 : 1080;
  const centrata = Math.min(0, Math.max(w - STANZA.w * scala, w / 2 - fuocoX * scala));
  // Sul retro, se la finestra è stretta, ci si sposta quanto basta per vedere la scritta sopra l'ulivo
  const x = lato === "da_leggere" ? Math.max(centrata, -(SCRITTA.x - 6) * scala) : centrata;
  const y = vicino ? Math.max(h - STANZA.h * scala, -10 * scala) : 0;

  const dorsi = (l: Libro["stato"]) =>
    lati[l][paginaDi(l)].map((d) => <DorsoLibro key={d.libro.id} d={d} spento={!passa(d.libro)} aperto={scelto === d.libro.id} onApri={() => onScegli(d.libro.id)} />);

  const conta = lato === "letto" ? `${letti.length} ${letti.length === 1 ? "libro letto" : "libri letti"}` : `${daLeggere.length} da leggere`;
  const stanza = (
    <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/libreria/spenta-hd.webp" alt="" draggable={false} className="absolute inset-0 size-full max-w-none select-none" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={luce} src="/libreria/accesa-hd.webp" alt="" draggable={false} className="absolute inset-0 size-full max-w-none select-none" style={{ opacity: 0 }} />
        <Camino acceso={acceso} luce={luce} />
        <button
          onClick={premiCamino}
          aria-pressed={acceso}
          aria-label={acceso ? "Spegni il camino" : "Accendi il camino"}
          title={acceso ? "Spegni il camino" : "Accendi il camino"}
          className="absolute cursor-pointer rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          style={{ left: CAMINO.x - 6, top: CAMINO.y - 6, width: CAMINO.w + 12, height: CAMINO.h + 12 }}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/libreria/comodino.webp" alt="" draggable={false} className="pointer-events-none absolute max-w-none select-none" style={{ left: COMODINO.x, top: COMODINO.y, width: COMODINO.w, height: COMODINO.h }} />
        <PulsanteMuro premuto={gira} onPremi={onGira} />
        <Interruttore acceso={elenco} fermo={gira} onPremi={onElenco} />
        <AnimatePresence>{lato === "da_leggere" ? <Scritta key="scritta" /> : null}</AnimatePresence>
        {gira ? (
          <MobileGirevole key={lato} acceso={acceso} davanti={dorsi(fermo)} dietro={dorsi(lato)} onFermo={() => setFermo(lato)} />
        ) : (
          dorsi(lato)
        )}
    </>
  );

  if (!desktop)
    return (
      <StanzaTelefono
        misura={misura}
        lato={lato}
        gira={gira}
        quanti={lato === "letto" ? conta : String(daLeggere.length)}
        pagina={pagina}
        pagine={pareti.length}
        onPagina={setPagina}
        onGira={onGira}
        onElenco={onElenco}
        onAggiungi={onAggiungi}
      >
        {stanza}
      </StanzaTelefono>
    );

  return (
    <>
      <div
        className="absolute left-0 top-0 origin-top-left transition-transform duration-700 ease-[cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none"
        style={{ width: STANZA.w, height: STANZA.h, transform: `translate(${x}px, ${y}px) scale(${scala})` }}
      >
        {stanza}
      </div>

      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/60 to-transparent" />

      <div className="absolute inset-x-8 bottom-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="text-white [text-shadow:0_1px_10px_rgba(0,0,0,.5)]">
          <h1 className="titolo text-[1.75rem]">Libreria</h1>
          <p className="mt-1 text-[0.875rem] text-white/80">
            {conta}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {pareti.length > 1 ? (
            <div className="flex items-center gap-1 rounded-full bg-black/45 p-1 text-white backdrop-blur-md">
              <button onClick={() => setPagina(pagina - 1)} disabled={pagina === 0} aria-label="Scaffali precedenti" className="anello-focus grid size-9 place-items-center rounded-full hover:bg-white/15 disabled:opacity-35">
                <ChevronLeft className="size-4" />
              </button>
              <span className="numeri px-1 text-[0.8125rem]">
                {pagina + 1}/{pareti.length}
              </span>
              <button onClick={() => setPagina(pagina + 1)} disabled={pagina === pareti.length - 1} aria-label="Scaffali successivi" className="anello-focus grid size-9 place-items-center rounded-full hover:bg-white/15 disabled:opacity-35">
                <ChevronRight className="size-4" />
              </button>
            </div>
          ) : null}
          {filtri.length > 1 && lato === "letto" ? (
            <div className="flex items-center gap-1 rounded-full bg-black/45 p-1 backdrop-blur-md">
              {filtri.map((f) => (
                <button
                  key={f.id}
                  onClick={() => onFiltro(f.id)}
                  aria-pressed={filtro === f.id}
                  className={cn("anello-focus h-9 rounded-full px-4 text-[0.875rem] transition-colors", filtro === f.id ? "bg-white font-semibold text-[#2b2118]" : "text-white/85 hover:bg-white/15")}
                >
                  {f.nome}
                </button>
              ))}
            </div>
          ) : null}
          <button
            onClick={() => setVicino(!vicino)}
            aria-pressed={vicino}
            aria-label={vicino ? "Torna alla stanza" : "Avvicinati alla libreria"}
            title={vicino ? "Torna alla stanza" : "Avvicinati alla libreria"}
            className="anello-focus grid size-11 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/60"
          >
            {vicino ? <ZoomOut className="size-5" /> : <ZoomIn className="size-5" />}
          </button>
          <Pulsante onClick={onAggiungi} className="px-5 shadow-lg">
            <Plus className="size-4" /> Aggiungi libro
          </Pulsante>
        </div>
      </div>
    </>
  );
}

/** Interruttore da muro: apre l'elenco dei libri del lato che si sta guardando */
function Interruttore({ acceso, fermo, onPremi }: { acceso: boolean; fermo: boolean; onPremi: () => void }) {
  return (
    <button
      onClick={onPremi}
      disabled={fermo}
      aria-label="Elenco dei libri"
      title="Elenco dei libri"
      className="group absolute rounded-[4px] outline-none before:absolute before:-inset-x-[10px] before:-inset-y-5 focus-visible:ring-2 focus-visible:ring-white/80"
      style={{
        left: INTERRUTTORE.x,
        top: INTERRUTTORE.y,
        width: INTERRUTTORE.w,
        height: INTERRUTTORE.h,
        background: "linear-gradient(100deg, #2b2723, #1b1815 60%, #131110)",
        boxShadow: "0 0 0 .6px rgba(255,214,160,.28) inset, 1px 1px 0 rgba(255,220,170,.12) inset, 3px 4px 7px rgba(40,22,8,.55), 1px 1px 2px rgba(30,16,6,.6)",
      }}
    >
      <span aria-hidden className="absolute inset-[6px] overflow-hidden rounded-[2px] bg-[#070605]" style={{ perspective: 90 }}>
        {/* Il tasto basculante: mezzo in luce e mezzo in ombra, si inclina premendolo */}
        <span
          className={cn(
            "absolute inset-[1px] grid place-items-center rounded-[1.5px] transition-transform duration-150 [transform:rotateX(9deg)] group-active:[transform:rotateX(-9deg)]",
            acceso && "[transform:rotateX(-9deg)]",
          )}
          style={{ background: "linear-gradient(180deg, #e7be74, #c79548 47%, #a87832 50%, #8a5f26)", boxShadow: "0 1px 0 rgba(255,240,205,.7) inset, 0 -1px 0 rgba(60,35,10,.6) inset" }}
        >
          <List className="size-[15px] text-[#3a2409]" strokeWidth={2.2} />
        </span>
      </span>
    </button>
  );
}

/** Lettere retroilluminate sul muro: si accendono quando la libreria ha finito di girare */
function Scritta() {
  const lettere = "titolo absolute inset-x-0 top-0 block whitespace-nowrap text-center";
  return (
    <motion.div
      className="pointer-events-none absolute select-none"
      style={{ left: SCRITTA.x, top: SCRITTA.y, width: SCRITTA.w, height: 36, fontSize: 26, lineHeight: "36px" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 0.75, 0.25, 0.9, 0.6, 1] }}
      exit={{ opacity: 0, transition: { duration: 0.35 } }}
      transition={{ delay: 2.3, duration: 0.9, times: [0, 0.12, 0.24, 0.42, 0.55, 1] }}
    >
      {/* La luce che bagna l'intonaco dietro le lettere */}
      <span aria-hidden className="absolute -inset-x-2 -inset-y-10 mix-blend-soft-light" style={{ background: "radial-gradient(ellipse 50% 50% at 50% 50%, rgba(255,214,140,.95), transparent)" }} />
      <span aria-hidden className={cn(lettere, "text-[#ffb54d] opacity-70 blur-[9px]")}>da leggere</span>
      <span aria-hidden className={cn(lettere, "text-[#ffd48a] blur-[3.2px]")}>da leggere</span>
      <span aria-hidden className={cn(lettere, "text-[#fff0cf] blur-[1.1px]")} style={{ WebkitTextStroke: "1.7px #ffe6b4" }}>da leggere</span>
      <span className={lettere} style={{ color: "#3a2512", textShadow: "0 -.6px 0 rgba(255,225,170,.55)" }}>da leggere</span>
    </motion.div>
  );
}

/** Pulsante in ottone sul muro: apre il passaggio segreto */
function PulsanteMuro({ premuto, onPremi }: { premuto: boolean; onPremi: () => void }) {
  return (
    <button
      onClick={onPremi}
      disabled={premuto}
      aria-label="Gira la libreria"
      title="Gira la libreria"
      className="group absolute rounded-[4px] outline-none before:absolute before:-inset-x-[10px] before:-inset-y-5 focus-visible:ring-2 focus-visible:ring-white/80"
      style={{
        left: PULSANTE_MURO.x,
        top: PULSANTE_MURO.y,
        width: PULSANTE_MURO.w,
        height: PULSANTE_MURO.h,
        background: "linear-gradient(100deg, #2b2723, #1b1815 60%, #131110)",
        boxShadow: "0 0 0 .6px rgba(255,214,160,.28) inset, 1px 1px 0 rgba(255,220,170,.12) inset, 3px 4px 7px rgba(40,22,8,.55), 1px 1px 2px rgba(30,16,6,.6)",
      }}
    >
      <span
        aria-hidden
        className={cn("absolute left-1/2 top-1/2 size-[17px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-150 group-active:scale-90", premuto && "scale-90")}
        style={{
          background: "radial-gradient(circle at 34% 28%, #fff0c4, #d9a955 34%, #94682a 72%, #6d4a1b)",
          boxShadow: premuto ? "0 0 0 1.5px #0c0a09, 0 0 9px 2px rgba(255,190,90,.75)" : "0 0 0 1.5px #0c0a09, 1px 2px 3px rgba(0,0,0,.7), 0 0 7px rgba(255,190,90,.28)",
        }}
      />
    </button>
  );
}

function SchedaLibro({
  libro,
  membri,
  onChiudi,
  onModifica,
  onLetto,
}: {
  libro: Libro;
  membri: MembroCasa[];
  onChiudi: () => void;
  onModifica: () => void;
  onLetto: () => void;
}) {
  const lettori = membri.filter((m) => !libro.letto_da?.length || libro.letto_da.includes(m.id));
  const letto = libro.stato === "letto";
  return (
    <Foglio onChiudi={onChiudi} etichetta={libro.titolo} largo>
      <div className="flex gap-5">
        <Copertina titolo={libro.titolo} autore={libro.autore} url={libro.copertina_url} className="w-36" />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[1.25rem] font-bold leading-tight [overflow-wrap:anywhere]">{libro.titolo}</p>
            <button onClick={onChiudi} aria-label="Chiudi" className="anello-focus -mr-1 -mt-1 grid size-9 shrink-0 place-items-center rounded-full bg-superficie-2 text-tenue hover:text-inchiostro">
              <X className="size-4" />
            </button>
          </div>
          {libro.autore ? <p className="mt-1 text-[0.9375rem] text-tenue">{libro.autore}</p> : null}
          {letto ? (
            <div className="mt-4 flex flex-col gap-2">
              {lettori.map((m) => (
                <div key={m.id} className="flex items-center gap-2.5">
                  <Avatar nome={m.nome} colore={m.colore} className="size-7" />
                  <span className="text-[0.875rem]">{m.nome.split(" ")[0]}</span>
                  {libro.voti[m.id] ? <Stelle valore={libro.voti[m.id]} /> : null}
                </div>
              ))}
              {libro.letto_il ? (
                <p className="text-[0.8125rem] text-tenue">
                  {new Date(`${libro.letto_il}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-3 text-[0.875rem] text-tenue">Da leggere</p>
          )}
        </div>
      </div>
      {libro.note ? <p className="mt-5 whitespace-pre-line rounded-[16px] bg-superficie-2 p-4 text-[0.9375rem]">{libro.note}</p> : null}
      <div className="mt-6 flex justify-end gap-2">
        <Pulsante variante={letto ? "secondario" : "fantasma"} onClick={onModifica} className="h-10 px-5">
          <Pencil className="size-4" /> Modifica
        </Pulsante>
        {!letto ? (
          <Pulsante onClick={onLetto} className="h-10 px-5">
            <Check className="size-4" /> Letto
          </Pulsante>
        ) : null}
      </div>
    </Foglio>
  );
}
