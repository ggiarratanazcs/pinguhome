"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, X, ZoomIn, ZoomOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Libro } from "@/lib/database.types";
import type { MembroCasa } from "@/lib/sessione";
import { CAMINO, STANZA, VANI_DA_LEGGERE, VANI_LETTI, disponi, perData } from "@/lib/libri";
import { Avatar, Pulsante } from "@/components/ui";
import { Foglio, Stelle } from "@/components/foglio";
import { cn } from "@/lib/utils";
import { Camino } from "./camino";
import { Copertina } from "./copertina";
import { DorsoLibro } from "./dorso-libro";
import { MascheraLibro } from "./maschera-libro";

const RICORDO = "uchi-camino";

export function AppLibreria({ famigliaId, userId, membri, iniziali }: { famigliaId: string; userId: string; membri: MembroCasa[]; iniziali: Libro[] }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [libri, setLibri] = useState(iniziali);
  const [scelto, setScelto] = useState<string | null>(null);
  const [maschera, setMaschera] = useState<{ libro: Libro | null; letto?: boolean } | null>(null);
  const [avviso, setAvviso] = useState<string | null>(null);
  const [misura, setMisura] = useState<{ w: number; h: number } | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const avvisa = useCallback((t: string) => {
    setAvviso(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAvviso(null), 2600);
  }, []);

  // La stanza per ora c'è solo su PC
  useEffect(() => {
    if (!window.matchMedia("(min-width: 1024px)").matches) router.replace("/");
  }, [router]);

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
    setScelto(l.id);
  }

  async function elimina(l: Libro) {
    const { error } = await supabase.from("libri").delete().eq("id", l.id);
    if (error) return avvisa("Non sono riuscito a eliminare");
    setLibri((x) => x.filter((r) => r.id !== l.id));
    setMaschera(null);
    setScelto(null);
  }

  const libro = libri.find((l) => l.id === scelto) ?? null;

  return (
    <main ref={area} className="relative hidden h-dvh overflow-hidden bg-[#2a1c10] lg:block">
      {misura ? (
        <Stanza misura={misura} libri={libri} membri={membri} scelto={scelto} onScegli={setScelto} onAggiungi={() => setMaschera({ libro: null })} />
      ) : null}

      <AnimatePresence>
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
            className="fixed bottom-8 left-1/2 z-[90] -translate-x-1/2 rounded-full bg-dorso px-5 py-3 text-[0.875rem] font-semibold text-su-dorso shadow-xl"
          >
            {avviso}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </main>
  );
}

function Stanza({
  misura,
  libri,
  membri,
  scelto,
  onScegli,
  onAggiungi,
}: {
  misura: { w: number; h: number };
  libri: Libro[];
  membri: MembroCasa[];
  scelto: string | null;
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
  const [vicino, setVicino] = useState(false);
  const [filtro, setFiltro] = useState("tutti");
  const [paginaVoluta, setPagina] = useState(0);
  const luce = useRef<HTMLImageElement>(null);

  function premiCamino() {
    setAcceso(!acceso);
    try {
      localStorage.setItem(RICORDO, acceso ? "spento" : "acceso");
    } catch {}
  }

  const letti = useMemo(() => libri.filter((l) => l.stato === "letto").sort(perData), [libri]);
  const daLeggere = useMemo(() => libri.filter((l) => l.stato === "da_leggere").sort((a, b) => a.creato_il.localeCompare(b.creato_il)), [libri]);
  const pareti = useMemo(() => {
    const a = disponi(letti, VANI_LETTI);
    const b = disponi(daLeggere, VANI_DA_LEGGERE);
    return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [...(a[i] ?? []), ...(b[i] ?? [])]);
  }, [letti, daLeggere]);
  const pagina = Math.min(paginaVoluta, pareti.length - 1);

  const filtri = [
    { id: "tutti", nome: "Tutti" },
    ...(membri.length > 1 ? [...membri.map((m) => ({ id: m.id, nome: m.nome.split(" ")[0] })), { id: "insieme", nome: "Insieme" }] : []),
  ];
  const passa = (l: Libro) => {
    if (filtro === "tutti") return true;
    if (l.stato !== "letto") return false;
    const chi = l.letto_da?.length ? l.letto_da : membri.map((m) => m.id);
    return filtro === "insieme" ? chi.length > 1 : chi.includes(filtro);
  };

  // La foto riempie lo schermo tenendo sempre dentro libreria e camino; da vicino si inquadra solo la libreria
  const { w, h } = misura;
  const piena = Math.max(w / STANZA.w, h / STANZA.h);
  const scala = vicino ? Math.max(piena, Math.min((h - 96) / 785, w / 800)) : piena;
  const fuocoX = vicino ? 895 : 1080;
  const x = Math.min(0, Math.max(w - STANZA.w * scala, w / 2 - fuocoX * scala));
  const y = vicino ? Math.max(h - STANZA.h * scala, -10 * scala) : 0;

  return (
    <>
      <div
        className="absolute left-0 top-0 origin-top-left transition-transform duration-700 ease-[cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none"
        style={{ width: STANZA.w, height: STANZA.h, transform: `translate(${x}px, ${y}px) scale(${scala})` }}
      >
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
        {pareti[pagina].map((d) => (
          <DorsoLibro key={d.libro.id} d={d} spento={!passa(d.libro)} aperto={scelto === d.libro.id} onApri={() => onScegli(d.libro.id)} />
        ))}
      </div>

      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/60 to-transparent" />

      <div className="absolute inset-x-8 bottom-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="text-white [text-shadow:0_1px_10px_rgba(0,0,0,.5)]">
          <h1 className="titolo text-[1.75rem]">Libreria</h1>
          <p className="mt-1 text-[0.875rem] text-white/80">
            {letti.length} {letti.length === 1 ? "libro letto" : "libri letti"}
            {daLeggere.length ? ` · ${daLeggere.length} da leggere` : ""}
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
          {filtri.length > 1 ? (
            <div className="flex items-center gap-1 rounded-full bg-black/45 p-1 backdrop-blur-md">
              {filtri.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFiltro(f.id)}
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
