"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import dynamic from "next/dynamic";
import { Camera, Check, Flag, Heart, ImagePlus, Maximize2, Minimize2, Scan, Utensils, Link2, Loader2, LocateFixed, MapPin, Navigation, Pencil, Plus, Search, Star, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Locale, Visita } from "@/lib/database.types";
import type { MembroCasa } from "@/lib/sessione";
import {
  CUCINE,
  GENERI,
  cercaPosti,
  dataBreve,
  dataLunga,
  eLinkGoogle,
  indirizzoDi,
  leggiLinkGoogle,
  linkPortami,
  mediaVoti,
  statoPosto,
  visiteDi,
  votoBreve,
  type Risultato,
  type StatoPosto,
  type TipoPosto,
} from "@/lib/posti";
import { preparaFile } from "@/lib/scontrini";
import { useDesktop } from "@/lib/schermo";
import { Avatar, Pulsante } from "@/components/ui";
import { CONTENITORE, TestataSezione } from "@/components/testata-sezione";
import { cn } from "@/lib/utils";
import type { PuntoMappa } from "./mappa-posti";

// Leaflet funziona solo nel browser
const MappaPosti = dynamic(() => import("./mappa-posti").then((m) => m.MappaPosti), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-superficie-2" />,
});

type Filtro = "tutti" | StatoPosto;
type Maschera = { tipo: "posto"; posto: Locale | null; iniziale?: Risultato } | { tipo: "visita"; posto: Locale; visita: Visita | null } | null;

const TIPI: { id: "tutti" | TipoPosto; nome: string }[] = [
  { id: "tutti", nome: "Tutto" },
  { id: "mangiare", nome: "Mangiare" },
  { id: "visitare", nome: "Visitare" },
];

/** Colori per chi è stato da solo in un posto: niente verde e blu, che dicono "stati insieme" e "da provare" */
const COLORI_PERSONA = ["#f08c00", "#e64980", "#7950f2", "#e03131", "#f2b705", "#a0522d", "#d6336c", "#495057"];

const FILTRI: { id: Filtro; nome: string }[] = [
  { id: "tutti", nome: "Tutti" },
  { id: "stati", nome: "Stati" },
  { id: "provare", nome: "Da provare" },
];

/** URL temporanei delle foto delle visite */
function useFoto(percorsi: string[]) {
  const supabase = useMemo(() => createClient(), []);
  const [url, setUrl] = useState<Record<string, string>>({});
  const chiave = percorsi.slice().sort().join("|");
  useEffect(() => {
    const mancano = chiave ? chiave.split("|").filter((p) => !url[p]) : [];
    if (!mancano.length) return;
    supabase.storage
      .from("posti")
      .createSignedUrls(mancano, 60 * 60)
      .then(({ data }) => {
        if (!data) return;
        setUrl((u) => {
          const n = { ...u };
          for (const d of data) if (d.path && d.signedUrl) n[d.path] = d.signedUrl;
          return n;
        });
      });
    // url escluso: altrimenti richiederebbe di nuovo ogni volta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chiave, supabase]);
  return url;
}

export function AppPosti({
  famigliaId,
  userId,
  membri,
  coloriPosti,
  iniziali,
}: {
  famigliaId: string;
  userId: string;
  membri: MembroCasa[];
  coloriPosti: Record<string, string>;
  iniziali: { posti: Locale[]; visite: Visita[] };
}) {
  const supabase = useMemo(() => createClient(), []);
  const desktop = useDesktop();
  const [posti, setPosti] = useState(iniziali.posti);
  const [visite, setVisite] = useState(iniziali.visite);
  const [filtro, setFiltro] = useState<Filtro>("tutti");
  const [tipo, setTipo] = useState<"tutti" | TipoPosto>("tutti");
  // Telefono: mappa grande, metà e metà, oppure lista a tutto schermo
  const [ampiezza, setAmpiezza] = useState<"mappa" | "meta" | "lista">("meta");
  const [colori, setColori] = useState(coloriPosti);
  const [sceltaColori, setSceltaColori] = useState(false);
  // Colore di ciascuno sulla mappa: quello scelto, altrimenti uno diverso per persona
  const colorePosti = (id: string) => colori[id] ?? COLORI_PERSONA[Math.max(0, membri.findIndex((m) => m.id === id)) % COLORI_PERSONA.length];
  const [inquadra, setInquadra] = useState(0);
  const [cerca, setCerca] = useState("");
  const [scelto, setScelto] = useState<string | null>(null);
  const [maschera, setMaschera] = useState<Maschera>(null);
  const [avviso, setAvviso] = useState<string | null>(null);
  const centro = useRef<{ lat: number; lng: number } | undefined>(undefined);
  const timerAvviso = useRef<ReturnType<typeof setTimeout> | null>(null);

  const avvisa = useCallback((t: string) => {
    setAvviso(t);
    if (timerAvviso.current) clearTimeout(timerAvviso.current);
    timerAvviso.current = setTimeout(() => setAvviso(null), 2600);
  }, []);

  // Le modifiche di chi è in casa arrivano subito anche qui
  useEffect(() => {
    const canale = supabase
      .channel(`posti-${famigliaId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "posti", filter: `famiglia_id=eq.${famigliaId}` }, (p) => {
        if (p.eventType === "DELETE") setPosti((x) => x.filter((r) => r.id !== (p.old as Locale).id));
        else setPosti((x) => [...x.filter((r) => r.id !== (p.new as Locale).id), p.new as Locale]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "visite", filter: `famiglia_id=eq.${famigliaId}` }, (p) => {
        if (p.eventType === "DELETE") setVisite((x) => x.filter((r) => r.id !== (p.old as Visita).id));
        else setVisite((x) => [...x.filter((r) => r.id !== (p.new as Visita).id), p.new as Visita]);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canale);
    };
  }, [famigliaId, supabase]);

  // Chi ci è stato: se in tutte le visite c'era una persona sola, il segnaposto prende il suo colore
  const punti: PuntoMappa[] = useMemo(
    () =>
      posti.map((p) => {
        const vs = visite.filter((v) => v.posto_id === p.id);
        const chi = new Set(vs.flatMap((v) => (v.presenti?.length ? v.presenti : membri.map((m) => m.id))));
        const m = chi.size === 1 && membri.length > 1 ? membri.find((x) => chi.has(x.id)) : undefined;
        return { ...p, stato: statoPosto(p.id, visite), solo: m ? { nome: m.nome.split(" ")[0], colore: colorePosti(m.id) } : null };
      }),
    // colorePosti dipende da colori e membri
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [posti, visite, membri, colori],
  );

  const elenco = useMemo(() => {
    const ultima = (id: string) => visiteDi(id, visite)[0]?.data ?? "";
    return punti
      .filter((p) => filtro === "tutti" || p.stato === filtro)
      .filter((p) => tipo === "tutti" || p.tipo === tipo)
      .sort((a, b) => (ultima(b.id) || b.creato_il).localeCompare(ultima(a.id) || a.creato_il));
  }, [punti, visite, filtro, tipo]);

  const fotoUltime = useMemo(
    () => posti.map((p) => visiteDi(p.id, visite).find((v) => v.foto_path)?.foto_path).filter((x): x is string => Boolean(x)),
    [posti, visite],
  );
  const foto = useFoto(fotoUltime);
  const fotoDi = (id: string) => {
    const f = visiteDi(id, visite).find((v) => v.foto_path)?.foto_path;
    return f ? foto[f] ?? null : null;
  };

  const postoScelto = posti.find((p) => p.id === scelto) ?? null;

  // —— Salvataggi ——
  async function salvaPosto(dati: Omit<Locale, "id" | "famiglia_id" | "creato_il" | "aggiunto_da">, esistente: Locale | null): Promise<Locale | null> {
    const riga: Locale = esistente
      ? { ...esistente, ...dati }
      : { ...dati, id: crypto.randomUUID(), famiglia_id: famigliaId, aggiunto_da: userId, creato_il: new Date().toISOString() };
    setPosti((x) => [...x.filter((r) => r.id !== riga.id), riga]);
    const { error } = esistente ? await supabase.from("posti").update(dati).eq("id", riga.id) : await supabase.from("posti").insert(riga);
    if (error) {
      avvisa("Non sono riuscito a salvarlo");
      if (!esistente) setPosti((x) => x.filter((r) => r.id !== riga.id));
      return null;
    }
    return riga;
  }

  async function eliminaPosto(p: Locale) {
    const vs = visiteDi(p.id, visite);
    const file = vs.map((v) => v.foto_path).filter((x): x is string => Boolean(x));
    if (file.length) await supabase.storage.from("posti").remove(file);
    setPosti((x) => x.filter((r) => r.id !== p.id));
    setVisite((x) => x.filter((v) => v.posto_id !== p.id));
    setScelto(null);
    setMaschera(null);
    const { error } = await supabase.from("posti").delete().eq("id", p.id);
    if (error) avvisa("Non sono riuscito a eliminarlo");
  }

  async function salvaVisita(v: Visita, file: File | null, togliFoto: boolean) {
    let foto_path = v.foto_path;
    if (file) {
      const { blob, tipo } = await preparaFile(file);
      const percorso = `${famigliaId}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from("posti").upload(percorso, blob, { contentType: tipo });
      if (error) return avvisa("Non sono riuscito a caricare la foto");
      if (foto_path) await supabase.storage.from("posti").remove([foto_path]);
      foto_path = percorso;
    } else if (togliFoto && foto_path) {
      await supabase.storage.from("posti").remove([foto_path]);
      foto_path = null;
    }
    const riga = { ...v, foto_path };
    const nuova = !visite.some((x) => x.id === v.id);
    setVisite((x) => [...x.filter((r) => r.id !== riga.id), riga]);
    setMaschera(null);
    const { error } = nuova ? await supabase.from("visite").insert(riga) : await supabase.from("visite").update(riga).eq("id", riga.id);
    if (error) avvisa("Non sono riuscito a salvare la visita");
  }

  async function eliminaVisita(v: Visita) {
    if (v.foto_path) await supabase.storage.from("posti").remove([v.foto_path]);
    setVisite((x) => x.filter((r) => r.id !== v.id));
    setMaschera(null);
    await supabase.from("visite").delete().eq("id", v.id);
  }

  const propsCerca = {
    valore: cerca,
    onValore: setCerca,
    posti: punti,
    vicino: () => centro.current,
    onMio: (id: string) => {
      setCerca("");
      if (ampiezza === "lista") setAmpiezza("meta");
      setScelto(id);
    },
    onNuovo: (r: Risultato) => setMaschera({ tipo: "posto", posto: null, iniziale: r }),
  };

  const scheda = postoScelto ? (
    <SchedaPosto
      posto={postoScelto}
      visite={visiteDi(postoScelto.id, visite)}
      membri={membri}
      foto={foto}
      onChiudi={() => setScelto(null)}
      onModifica={() => setMaschera({ tipo: "posto", posto: postoScelto })}
      onVisita={(v) => setMaschera({ tipo: "visita", posto: postoScelto, visita: v })}
    />
  ) : null;

  return (
    <div className={cn(CONTENITORE, "pb-10 lg:pb-8")}>
      <TestataSezione titolo="posti" schede={FILTRI} attiva={filtro} onScheda={setFiltro}>
        {desktop ? <CercaAggiungi {...propsCerca} className="w-[26rem]" /> : null}
      </TestataSezione>

      {/* Telefono: Posti occupa lo schermo tra la testata e il fondo, come un'app: la pagina non scorre,
          scorre solo la lista (così niente finisce sopra la barra blu) */}
      <div className="fixed inset-x-0 bottom-0 top-[calc(env(safe-area-inset-top)+4.5rem)] z-20 bg-superficie lg:static lg:z-auto lg:bg-transparent">
      {!desktop && ampiezza !== "lista" ? <CercaAggiungi {...propsCerca} grande compatto className="absolute inset-x-3 top-3 z-[700]" /> : null}
      <div className="flex h-full flex-col lg:grid lg:h-[calc(100dvh-9.5rem)] lg:min-h-[520px] lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
        {/* Mappa */}
        <div
          className={cn(
            "relative isolate shrink-0 overflow-hidden transition-[height] duration-300 ease-out lg:!h-full lg:rounded-[24px]",
            ampiezza === "mappa" ? "h-[calc(100%-11rem)]" : ampiezza === "lista" ? "h-0" : "h-[48%]",
          )}
        >
          <MappaPosti
            punti={punti.filter((p) => (filtro === "tutti" || p.stato === filtro) && (tipo === "tutti" || p.tipo === tipo))}
            scelto={scelto}
            onScegli={setScelto}
            onSposta={(c) => (centro.current = c)}
            scostamento={desktop ? 180 : 0}
            inquadra={inquadra}
            className="absolute inset-0 z-0"
          />
          {/* Torna alla vista dall'alto con tutti i posti */}
          {posti.length ? (
            <button
              onClick={() => {
                setScelto(null);
                setInquadra((n) => n + 1);
              }}
              aria-label="Vedi tutti i posti"
              title="Vedi tutti i posti"
              className="anello-focus absolute bottom-[5.75rem] left-3 z-[500] grid size-10 place-items-center rounded-[12px] bg-superficie text-inchiostro shadow-[0_6px_16px_-6px_rgba(0,0,0,0.3)] lg:bottom-6 lg:left-4"
            >
              <Scan className="size-[18px]" />
            </button>
          ) : null}
          {/* Telefono: mappa a tutto schermo o di nuovo a metà */}
          <button
            onClick={() => setAmpiezza(ampiezza === "mappa" ? "meta" : "mappa")}
            aria-label={ampiezza === "mappa" ? "Riduci la mappa" : "Mappa a tutto schermo"}
            className="anello-focus absolute bottom-10 left-3 z-[500] grid size-10 place-items-center rounded-[12px] bg-superficie text-inchiostro shadow-[0_6px_16px_-6px_rgba(0,0,0,0.3)] lg:hidden"
          >
            {ampiezza === "mappa" ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
          {/* PC: la scheda del posto scelto sopra la mappa */}
          <AnimatePresence>
            {desktop && scheda ? (
              <motion.div
                key={postoScelto?.id}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
                className="absolute right-4 top-4 z-[500] max-h-[calc(100%-2rem)] w-[340px] overflow-y-auto rounded-[24px] bg-superficie p-4 shadow-[0_24px_48px_-24px_rgba(0,0,0,0.45)]"
              >
                {scheda}
              </motion.div>
            ) : null}
          </AnimatePresence>
          {posti.length === 0 ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-10 z-[500] flex justify-center lg:bottom-auto lg:top-1/2">
              <p className="rounded-full bg-superficie/95 px-4 py-2 text-[0.875rem] text-tenue shadow">Aggiungi il primo posto con il +</p>
            </div>
          ) : null}
        </div>

        {/* Lista: sul telefono sale dal basso sopra la mappa */}
        <section
          className={cn(
            "relative z-10 min-h-0 flex-1 overscroll-contain bg-superficie px-5 pb-32 md:px-12 lg:m-0 lg:overflow-y-auto lg:rounded-none lg:p-0 lg:pr-1",
            ampiezza === "lista" ? "overflow-y-auto" : "-mt-7 rounded-t-[28px]",
            ampiezza === "meta" && "overflow-y-auto",
            ampiezza === "mappa" && "overflow-hidden",
          )}
        >
          {/* Titolo e filtri restano fermi in cima mentre la lista scorre */}
          <div className="sticky top-0 z-10 -mx-5 bg-superficie px-5 pb-1 pt-3 md:-mx-12 md:px-12 lg:static lg:mx-0 lg:px-0 lg:pt-0">
          {ampiezza !== "lista" ? <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-superficie-3 lg:hidden" /> : null}
          <div className="relative mb-2 flex h-11 items-center gap-2 lg:hidden">
            <h1 className="titolo text-[1.375rem]">posti</h1>
            <div className="ml-auto flex items-center gap-2">
              {/* A tutto schermo la ricerca sale qui, accanto al titolo */}
              {ampiezza === "lista" && !desktop ? <CercaAggiungi {...propsCerca} compatto piccolo classeAperto="absolute inset-x-0 top-0 z-20" /> : null}
              <button
                onClick={() => setAmpiezza(ampiezza === "lista" ? "meta" : "lista")}
                aria-label={ampiezza === "lista" ? "Riduci la lista" : "Lista a tutto schermo"}
                className="anello-focus grid size-11 shrink-0 place-items-center rounded-full bg-superficie-2 text-inchiostro-2 hover:bg-superficie-3"
              >
                {ampiezza === "lista" ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
            </div>
          </div>
          {/* Filtri in una sola riga che scorre di lato: stato | cosa */}
          <div className="senza-barra -mx-5 mb-3 flex items-center gap-1.5 overflow-x-auto px-5 md:-mx-12 md:px-12 lg:mx-0 lg:flex-wrap lg:px-0">
            <div className="flex shrink-0 gap-1 rounded-full bg-superficie-2 p-1 text-[0.8125rem] lg:hidden">
              {FILTRI.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFiltro(f.id)}
                  className={cn("anello-focus h-8 whitespace-nowrap rounded-full px-3 transition", filtro === f.id ? "bg-superficie font-semibold text-inchiostro shadow-sm" : "text-tenue")}
                >
                  {f.nome}
                </button>
              ))}
            </div>
            <span className="mx-1 h-6 w-px shrink-0 bg-linea lg:hidden" />
            {TIPI.map((x) => (
              <button
                key={x.id}
                onClick={() => setTipo(x.id)}
                aria-pressed={tipo === x.id}
                className={cn(
                  "anello-focus flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[0.8125rem] transition",
                  tipo === x.id ? "bg-dorso font-semibold text-su-dorso" : "bg-superficie-2 text-inchiostro-2 hover:bg-superficie-3",
                )}
              >
                {x.id === "mangiare" ? <Utensils className="size-3.5" /> : x.id === "visitare" ? <Flag className="size-3.5" /> : null}
                {x.nome}
              </button>
            ))}
            {membri.length > 1 ? (
              <button
                onClick={() => setSceltaColori(true)}
                aria-label="I vostri colori sulla mappa"
                title="I vostri colori sulla mappa"
                className="anello-focus flex h-10 shrink-0 items-center gap-1 rounded-full bg-superficie-2 px-3 hover:bg-superficie-3"
              >
                {membri.map((m) => (
                  <span key={m.id} className="size-4 rounded-full ring-2 ring-superficie" style={{ background: colorePosti(m.id) }} />
                ))}
              </button>
            ) : null}
          </div>
          </div>
          <ul className="flex flex-col gap-1">
            {elenco.map((p) => {
              const vs = visiteDi(p.id, visite);
              const media = mediaVoti(vs);
              const f = fotoDi(p.id);
              const chi = membri.find((m) => m.id === p.aggiunto_da);
              return (
                <li key={p.id}>
                  <button
                    onClick={() => setScelto(p.id === scelto ? null : p.id)}
                    className={cn(
                      "anello-focus flex w-full items-center gap-3 rounded-[18px] p-2.5 text-left transition",
                      p.id === scelto ? "bg-becco-tenue" : "hover:bg-superficie-2",
                    )}
                  >
                    <span
                      className={cn("grid size-12 shrink-0 place-items-center overflow-hidden rounded-[14px]", p.stato === "stati" ? "bg-eco-tenue text-eco" : "bg-[#e3ecfd] text-[#2f6fe0]")}
                      style={p.solo ? { background: `color-mix(in srgb, ${p.solo.colore} 16%, white)`, color: p.solo.colore } : undefined}
                    >
                      {f ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={f} alt="" className="size-full object-cover" />
                      ) : p.tipo === "visitare" ? (
                        <Flag className="size-5 fill-current" />
                      ) : p.stato === "stati" ? (
                        <Star className="size-5 fill-current" />
                      ) : (
                        <Heart className="size-5 fill-current" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.nome}</span>
                      <span className="block truncate text-[0.8125rem] text-tenue">{[p.cucina, p.citta, p.prezzo ? "€".repeat(p.prezzo) : null].filter(Boolean).join(" · ")}</span>
                      <span
                        className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-[0.6875rem] font-bold", p.stato === "stati" ? "bg-eco-tenue text-eco" : "bg-[#e3ecfd] text-[#2f6fe0]")}
                        style={p.solo ? { background: `color-mix(in srgb, ${p.solo.colore} 16%, white)`, color: p.solo.colore } : undefined}
                      >
                        {p.solo ? `solo ${p.solo.nome}` : p.stato === "stati" ? "stati" : p.tipo === "visitare" ? "da visitare" : "da provare"}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[0.75rem] text-tenue">
                      {p.stato === "stati" ? (
                        <>
                          {media !== null ? (
                            <span className="numeri flex items-center justify-end gap-0.5 text-[0.9375rem] font-semibold text-inchiostro">
                              {votoBreve(media)} <Star className="size-3.5 fill-becco text-becco" />
                            </span>
                          ) : null}
                          <span className="block">{dataBreve(vs[0].data)}</span>
                        </>
                      ) : chi ? (
                        <span className="block max-w-[5.5rem] leading-tight">{chi.id === userId ? "aggiunto da te" : `aggiunto da ${chi.nome.split(" ")[0]}`}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {posti.length > 0 && elenco.length === 0 ? (
            <p className="py-8 text-center text-[0.9375rem] text-tenue">Nessun posto.</p>
          ) : null}
        </section>
      </div>
      </div>

      {/* Telefono: la scheda sale dal basso */}
      <AnimatePresence>
        {!desktop && scheda ? (
          <Foglio onChiudi={() => setScelto(null)} etichetta={postoScelto?.nome ?? ""}>
            {scheda}
          </Foglio>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {sceltaColori ? (
          <Foglio onChiudi={() => setSceltaColori(false)} etichetta="I vostri colori">
            <div className="flex items-center justify-between">
              <p className="text-[1.0625rem] font-bold">I vostri colori</p>
              <button onClick={() => setSceltaColori(false)} aria-label="Chiudi" className="anello-focus grid size-9 place-items-center rounded-full bg-superficie-2 text-tenue hover:text-inchiostro">
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-1 text-[0.875rem] text-tenue">I posti dove è stato solo uno di voi prendono il suo colore. Verde e blu restano per «stati insieme» e «da provare».</p>
            <div className="mt-4 flex flex-col gap-5">
              {membri.map((m) => {
                const mio = m.id === userId;
                return (
                  <div key={m.id}>
                    <p className="flex items-center gap-2 text-[0.9375rem] font-semibold">
                      <Avatar nome={m.nome} colore={m.colore} className="size-7" /> {m.nome.split(" ")[0]}
                      {!mio ? <span className="text-[0.75rem] font-normal text-tenue">· lo sceglie {m.nome.split(" ")[0]}</span> : null}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {COLORI_PERSONA.map((c) => {
                        const scelto = colorePosti(m.id) === c;
                        const altro = membri.some((x) => x.id !== m.id && colorePosti(x.id) === c);
                        return (
                          <button
                            key={c}
                            disabled={!mio || altro}
                            onClick={async () => {
                              setColori((x) => ({ ...x, [m.id]: c }));
                              const { error } = await supabase.from("profili").update({ colore_posti: c }).eq("id", userId);
                              if (error) avvisa("Non sono riuscito a salvare il colore");
                            }}
                            aria-label={c}
                            aria-pressed={scelto}
                            className={cn(
                              "anello-focus grid size-10 place-items-center rounded-full transition",
                              scelto ? "ring-[3px] ring-inchiostro ring-offset-2" : "",
                              (!mio || altro) && !scelto ? "opacity-25" : "",
                              mio && !altro ? "active:scale-90" : "",
                            )}
                            style={{ background: c }}
                          >
                            {scelto ? <Check className="size-4 text-white" strokeWidth={3} /> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </Foglio>
        ) : null}
        {maschera?.tipo === "posto" ? (
          <MascheraPosto
            key="posto"
            posto={maschera.posto}
            iniziale={maschera.iniziale}
            tipoIniziale={tipo === "tutti" ? undefined : tipo}
            onAnnulla={() => setMaschera(null)}
            onElimina={eliminaPosto}
            onSalva={async (dati, giaStati) => {
              const p = await salvaPosto(dati, maschera.posto);
              if (!p) return;
              setScelto(p.id);
              if (giaStati) setMaschera({ tipo: "visita", posto: p, visita: null });
              else {
                setMaschera(null);
                avvisa(maschera.posto ? "Salvato" : `${p.nome} aggiunto`);
              }
            }}
          />
        ) : null}
        {maschera?.tipo === "visita" ? (
          <MascheraVisita
            key="visita"
            posto={maschera.posto}
            visita={maschera.visita}
            membri={membri}
            coloreDi={colorePosti}
            userId={userId}
            famigliaId={famigliaId}
            giaStati={visite.some((v) => v.posto_id === maschera.posto.id)}
            fotoAttuale={maschera.visita?.foto_path ? foto[maschera.visita.foto_path] ?? null : null}
            onAnnulla={() => setMaschera(null)}
            onSalva={salvaVisita}
            onElimina={eliminaVisita}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {avviso ? (
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="pointer-events-none fixed bottom-28 left-1/2 z-[90] -translate-x-1/2 rounded-full bg-dorso px-4 py-2.5 text-[0.875rem] text-su-dorso shadow-lg lg:bottom-8"
          >
            {avviso}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function Stelle({ valore, onCambia, grandi = false }: { valore: number; onCambia?: (n: number) => void; grandi?: boolean }) {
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

function SchedaPosto({
  posto,
  visite,
  membri,
  foto,
  onChiudi,
  onModifica,
  onVisita,
}: {
  posto: Locale;
  visite: Visita[];
  membri: MembroCasa[];
  foto: Record<string, string>;
  onChiudi: () => void;
  onModifica: () => void;
  onVisita: (v: Visita | null) => void;
}) {
  const copertina = visite.find((v) => v.foto_path)?.foto_path;
  const stati = visite.length > 0;
  return (
    <div>
      {copertina && foto[copertina] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto[copertina]} alt="" className="mb-3 h-36 w-full rounded-[16px] object-cover" />
      ) : null}
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.25rem] font-bold leading-tight">{posto.nome}</h2>
          <p className="mt-1 text-[0.8125rem] text-tenue">{[posto.cucina, posto.citta, posto.prezzo ? "€".repeat(posto.prezzo) : null].filter(Boolean).join(" · ")}</p>
          {posto.indirizzo ? <p className="text-[0.8125rem] text-tenue">{posto.indirizzo}</p> : null}
        </div>
        <button onClick={onModifica} aria-label="Modifica" className="anello-focus grid size-9 shrink-0 place-items-center rounded-full text-tenue hover:bg-superficie-2 hover:text-inchiostro">
          <Pencil className="size-4" />
        </button>
        <button onClick={onChiudi} aria-label="Chiudi" className="anello-focus grid size-9 shrink-0 place-items-center rounded-full bg-superficie-2 text-tenue hover:text-inchiostro">
          <X className="size-4" />
        </button>
      </div>

      {stati ? (
        <dl className="mt-3">
          {membri.map((m) => {
            const media = mediaVoti(visite, m.id);
            return (
              <div key={m.id} className="flex items-center justify-between border-t border-linea py-2 text-[0.875rem]">
                <dt className="text-tenue">{m.nome.split(" ")[0]}</dt>
                <dd className="flex items-center gap-2">
                  {media !== null ? <Stelle valore={Math.round(media)} /> : <span className="text-tenue">—</span>}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}
      {posto.note ? <p className="mt-2 rounded-[14px] bg-superficie-2 px-3 py-2 text-[0.875rem] text-inchiostro-2">{posto.note}</p> : null}

      <div className="mt-4 flex gap-2">
        <a
          href={linkPortami(posto)}
          target="_blank"
          rel="noreferrer"
          className="anello-focus flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-becco font-semibold text-su-becco transition hover:bg-becco-hover active:scale-[0.98]"
        >
          <Navigation className="size-4" /> Portami qui
        </a>
        <Pulsante variante="secondario" onClick={() => onVisita(null)} className="h-11 px-4">
          <Plus className="size-4" /> {stati ? "Aggiungi visita" : "Ci siamo stati"}
        </Pulsante>
      </div>

      {stati ? (
        <section className="mt-5">
          <p className="text-[0.75rem] font-bold uppercase tracking-wide text-tenue">Le volte che ci siete stati</p>
          <ul className="mt-1">
            {visite.map((v) => (
              <li key={v.id} className="border-t border-linea first:border-t-0">
                <button onClick={() => onVisita(v)} className="anello-focus flex w-full gap-3 py-3 text-left">
                  {v.foto_path && foto[v.foto_path] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={foto[v.foto_path]} alt="" className="size-12 shrink-0 rounded-[12px] object-cover" />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.9375rem] font-semibold">{dataLunga(v.data)}</span>
                    <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                      {membri.map((m) =>
                        v.voti?.[m.id] ? (
                          <span key={m.id} className="flex items-center gap-1 text-[0.75rem] text-tenue">
                            {m.nome.split(" ")[0]} <Stelle valore={v.voti[m.id]} />
                          </span>
                        ) : null,
                      )}
                    </span>
                    {v.cosa ? <span className="mt-1 block text-[0.8125rem] text-inchiostro-2">{v.cosa}</span> : null}
                    {v.note ? <span className="block text-[0.8125rem] text-tenue">{v.note}</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** Foglio che sale dal basso (telefono) o finestra al centro (PC) */
function Foglio({ children, onChiudi, etichetta, largo = false }: { children: ReactNode; onChiudi: () => void; etichetta: string; largo?: boolean }) {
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
        className={cn("pb-sicuro max-h-[90dvh] w-full overflow-y-auto rounded-[28px] bg-superficie p-5 shadow-2xl sm:pb-5", largo ? "max-w-lg" : "max-w-md")}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

/** Dal tipo di OpenStreetMap: dove mangiare o da visitare, e il genere */
function deduciTipo(t: string | null): { tipo?: TipoPosto; genere?: string } {
  if (!t) return {};
  const generi: Record<string, string> = {
    museum: "Museo", gallery: "Museo", beach: "Spiaggia", park: "Parco", viewpoint: "Panorama", church: "Chiesa", cathedral: "Chiesa", place_of_worship: "Chiesa",
    monument: "Monumento", memorial: "Monumento", castle: "Monumento", ruins: "Monumento", archaeological_site: "Monumento", village: "Borgo", town: "Città", city: "Città", peak: "Natura",
    pizzeria: "Pizza", bar: "Bar", cafe: "Bar", pub: "Bar", ice_cream: "Gelateria", fast_food: "Street food", bakery: "Pasticceria",
  };
  const daVedere = ["museum", "attraction", "viewpoint", "monument", "memorial", "castle", "church", "cathedral", "place_of_worship", "park", "beach", "artwork", "gallery", "ruins", "archaeological_site", "zoo", "theme_park", "village", "town", "city", "peak"];
  const daMangiare = ["restaurant", "cafe", "bar", "pub", "fast_food", "pizzeria", "ice_cream", "bakery", "food_court", "biergarten"];
  return { tipo: daVedere.includes(t) ? "visitare" : daMangiare.includes(t) ? "mangiare" : undefined, genere: generi[t] };
}

/**
 * Un solo campo per cercare e aggiungere: sopra i vostri posti, sotto i posti nuovi dalla mappa,
 * in fondo «Sono qui» e «Incolla link». Un link di Google Maps scritto o incollato apre subito la scheda.
 */
function CercaAggiungi({
  valore,
  onValore,
  posti,
  vicino,
  onMio,
  onNuovo,
  grande = false,
  compatto = false,
  piccolo = false,
  classeAperto,
  className,
}: {
  valore: string;
  onValore: (t: string) => void;
  posti: PuntoMappa[];
  vicino: () => { lat: number; lng: number } | undefined;
  onMio: (id: string) => void;
  onNuovo: (r: Risultato) => void;
  /** Telefono: più alto e con ombra sopra la mappa */
  grande?: boolean;
  /** Telefono: chiuso è solo un cerchio con la lente, si apre toccandolo */
  compatto?: boolean;
  /** Cerchio più piccolo, per stare accanto al titolo della lista */
  piccolo?: boolean;
  /** Classi quando è aperto (se diverse da quelle da chiuso) */
  classeAperto?: string;
  className?: string;
}) {
  const [aperto, setAperto] = useState(false);
  const [espanso, setEspanso] = useState(!compatto);
  const [risultati, setRisultati] = useState<Risultato[]>([]);
  const [cercando, setCercando] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const valoreRef = useRef(valore);
  useEffect(() => {
    valoreRef.current = valore;
  });
  const chiudiTutto = () => {
    setAperto(false);
    if (compatto) setEspanso(false);
  };
  const t = valore.trim();

  const miei = t.length >= 2 ? posti.filter((p) => [p.nome, p.citta, p.cucina].some((x) => x?.toLowerCase().includes(t.toLowerCase()))).slice(0, 4) : [];

  // Si chiude toccando fuori
  useEffect(() => {
    if (!aperto) return;
    const fuori = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      setAperto(false);
      if (compatto && !valoreRef.current.trim()) setEspanso(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAperto(false);
    document.addEventListener("pointerdown", fuori);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fuori);
      window.removeEventListener("keydown", esc);
    };
  }, [aperto, compatto]);

  async function daLink(testo: string, segnale?: AbortSignal) {
    let url = testo;
    if (/goo\.gl/i.test(testo)) {
      const r = await fetch("/api/posti/link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: testo }), signal: segnale });
      url = ((await r.json()) as { url?: string }).url ?? testo;
    }
    const letto = leggiLinkGoogle(url);
    if (!letto) throw new Error("link");
    const dove = await indirizzoDi(letto.lat, letto.lng);
    chiudiTutto();
    onValore("");
    onNuovo({ nome: letto.nome ?? "", indirizzo: dove?.indirizzo ?? null, citta: dove?.citta ?? null, lat: letto.lat, lng: letto.lng, tipo: null });
  }

  // Ricerca mentre si scrive
  useEffect(() => {
    if (!aperto || t.length < 3) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setCercando(true);
      setErrore(null);
      try {
        if (eLinkGoogle(t)) await daLink(t, ctrl.signal);
        else setRisultati(await cercaPosti(t, vicino(), ctrl.signal));
      } catch (e) {
        if ((e as Error).name !== "AbortError") setErrore(eLinkGoogle(t) ? "Non riesco a leggere questo link: prova a cercare il nome." : "La ricerca non risponde, riprova tra poco.");
      } finally {
        setCercando(false);
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // daLink e vicino leggono solo valori correnti
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, aperto]);

  function sonoQui() {
    if (!navigator.geolocation) return setErrore("Il telefono non dà la posizione.");
    setCercando(true);
    setErrore(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        const dove = await indirizzoDi(lat, lng);
        setCercando(false);
        chiudiTutto();
        onNuovo({ nome: "", indirizzo: dove?.indirizzo ?? null, citta: dove?.citta ?? null, lat, lng, tipo: null });
      },
      () => {
        setCercando(false);
        setErrore("Non ho il permesso di usare la posizione.");
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  async function incolla() {
    setErrore(null);
    try {
      const testo = (await navigator.clipboard.readText()).trim();
      if (!eLinkGoogle(testo)) return setErrore("Negli appunti non c'è un link di Google Maps.");
      setCercando(true);
      await daLink(testo);
    } catch {
      setErrore("Incolla il link qui sopra, nel campo.");
    } finally {
      setCercando(false);
    }
  }

  const nuovi = t.length >= 3 && !eLinkGoogle(t) ? risultati : [];

  if (!espanso) {
    return (
      <div className={cn("pointer-events-none flex justify-end", className)}>
        <motion.button
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          onClick={() => {
            setEspanso(true);
            setAperto(true);
          }}
          aria-label="Cerca o aggiungi un posto"
          className={cn(
            "anello-focus pointer-events-auto grid place-items-center rounded-full text-inchiostro active:scale-95",
            piccolo ? "size-11 bg-superficie-2 hover:bg-superficie-3" : "size-12 bg-superficie shadow-[0_8px_20px_-10px_rgba(0,0,0,0.45)]",
          )}
        >
          <Search className={piccolo ? "size-[18px]" : "size-5"} strokeWidth={2.2} />
        </motion.button>
      </div>
    );
  }

  return (
    <motion.div
      ref={box}
      initial={compatto ? { opacity: 0, scaleX: 0.3 } : false}
      animate={{ opacity: 1, scaleX: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      style={{ originX: 1 }}
      className={cn("relative", classeAperto ?? className)}
    >
      <label
        className={cn(
          "flex items-center gap-2 rounded-full px-4 transition focus-within:ring-2 focus-within:ring-becco",
          grande ? "h-12 bg-superficie shadow-[0_8px_20px_-10px_rgba(0,0,0,0.35)]" : "h-11 bg-superficie-2 ring-1 ring-linea",
        )}
      >
        {eLinkGoogle(valore) ? <Link2 className="size-4 shrink-0 text-tenue" /> : <Search className="size-4 shrink-0 text-tenue" />}
        <input
          value={valore}
          onChange={(e) => {
            onValore(e.target.value);
            setAperto(true);
          }}
          onFocus={() => setAperto(true)}
          autoFocus={compatto}
          placeholder="Cerca o aggiungi un posto"
          className={cn("min-w-0 flex-1 bg-transparent outline-none placeholder:text-tenue", grande ? "text-[1rem]" : "text-[0.9375rem]")}
        />
        {cercando ? <Loader2 className="size-4 shrink-0 animate-spin text-tenue" /> : null}
        {valore || compatto ? (
          <button type="button" onClick={() => (onValore(""), setRisultati([]), setErrore(null), compatto && chiudiTutto())} aria-label="Cancella" className="anello-focus grid size-7 shrink-0 place-items-center rounded-full bg-superficie-2 text-tenue hover:text-inchiostro">
            <X className="size-3.5" />
          </button>
        ) : null}
      </label>

      <AnimatePresence>
        {aperto ? (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-x-0 top-[calc(100%+8px)] z-[600] max-h-[60dvh] overflow-y-auto rounded-[22px] bg-superficie p-2 shadow-[0_24px_48px_-20px_rgba(0,0,0,0.45)] ring-1 ring-linea"
          >
            {miei.length ? (
              <>
                <p className="px-2.5 pb-1 pt-2 text-[0.6875rem] font-bold uppercase tracking-wide text-tenue">I vostri posti</p>
                {miei.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => (chiudiTutto(), onMio(p.id))}
                    className="anello-focus flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2 text-left hover:bg-superficie-2"
                  >
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-[11px]", p.stato === "stati" ? "bg-eco-tenue text-eco" : "bg-[#e3ecfd] text-[#2f6fe0]")}>
                      {p.tipo === "visitare" ? <Flag className="size-4 fill-current" /> : p.stato === "stati" ? <Star className="size-4 fill-current" /> : <Heart className="size-4 fill-current" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.nome}</span>
                      <span className="block truncate text-[0.75rem] text-tenue">{[p.cucina, p.citta].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                ))}
              </>
            ) : null}

            {nuovi.length ? (
              <>
                <p className="px-2.5 pb-1 pt-3 text-[0.6875rem] font-bold uppercase tracking-wide text-tenue">Aggiungi un posto nuovo</p>
                {nuovi.map((r, i) => (
                  <button
                    key={`${r.lat},${r.lng},${i}`}
                    onClick={() => (chiudiTutto(), onValore(""), onNuovo(r))}
                    className="anello-focus flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2 text-left hover:bg-superficie-2"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-superficie-2 text-tenue">
                      <MapPin className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.nome}</span>
                      <span className="block truncate text-[0.75rem] text-tenue">{[r.indirizzo, r.citta].filter(Boolean).join(", ")}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-becco-tenue px-2.5 py-1 text-[0.75rem] font-bold text-becco-scuro">
                      <Plus className="size-3.5" strokeWidth={3} /> Aggiungi
                    </span>
                  </button>
                ))}
              </>
            ) : null}

            {t.length >= 3 && !cercando && !nuovi.length && !miei.length && !eLinkGoogle(t) && !errore ? (
              <p className="px-2.5 py-3 text-[0.8125rem] text-tenue">Non lo trovo: prova ad aggiungere la città, oppure usa «Sono qui» o il link di Google Maps.</p>
            ) : null}
            {errore ? <p className="px-2.5 py-2 text-[0.8125rem] text-pericolo">{errore}</p> : null}

            <div className="mt-1 grid grid-cols-2 gap-2 p-1">
              <button onClick={sonoQui} className="anello-focus flex h-11 items-center justify-center gap-2 rounded-[14px] bg-superficie-2 text-[0.875rem] font-semibold hover:bg-superficie-3">
                <LocateFixed className="size-4 text-becco-scuro" /> Sono qui
              </button>
              <button onClick={incolla} className="anello-focus flex h-11 items-center justify-center gap-2 rounded-[14px] bg-superficie-2 text-[0.875rem] font-semibold hover:bg-superficie-3">
                <Link2 className="size-4 text-becco-scuro" /> Incolla link
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}

function MascheraPosto({
  posto,
  iniziale,
  tipoIniziale,
  onAnnulla,
  onSalva,
  onElimina,
}: {
  posto: Locale | null;
  /** Posto nuovo: dati presi dalla ricerca, da «Sono qui» o dal link */
  iniziale?: Risultato;
  tipoIniziale?: TipoPosto;
  onAnnulla: () => void;
  onSalva: (dati: Omit<Locale, "id" | "famiglia_id" | "creato_il" | "aggiunto_da">, giaStati: boolean) => Promise<void>;
  onElimina: (p: Locale) => void;
}) {
  const dedotto = iniziale ? deduciTipo(iniziale.tipo) : {};
  const [nome, setNome] = useState(posto?.nome ?? iniziale?.nome ?? "");
  const [indirizzo, setIndirizzo] = useState(posto?.indirizzo ?? iniziale?.indirizzo ?? "");
  const [citta, setCitta] = useState(posto?.citta ?? iniziale?.citta ?? "");
  const [cucina, setCucina] = useState(posto?.cucina ?? dedotto.genere ?? "");
  const [tipo, setTipo] = useState<TipoPosto>(posto?.tipo ?? dedotto.tipo ?? tipoIniziale ?? "mangiare");
  const [prezzo, setPrezzo] = useState<number | null>(posto?.prezzo ?? null);
  const [note, setNote] = useState(posto?.note ?? "");
  const coord = posto ? { lat: posto.lat, lng: posto.lng } : iniziale ? { lat: iniziale.lat, lng: iniziale.lng } : null;
  const [giaStati, setGiaStati] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [conferma, setConferma] = useState(false);

  async function invia(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim() || !coord) return;
    setSalvo(true);
    await onSalva(
      {
        nome: nome.trim(),
        indirizzo: indirizzo.trim() || null,
        citta: citta.trim() || null,
        cucina: cucina.trim() || null,
        prezzo: tipo === "mangiare" ? prezzo : null,
        tipo,
        note: note.trim() || null,
        lat: coord.lat,
        lng: coord.lng,
      },
      !posto && giaStati,
    );
    setSalvo(false);
  }

  return (
    <Foglio onChiudi={onAnnulla} etichetta={posto ? posto.nome : "Aggiungi posto"}>
        <form onSubmit={invia}>
          <div className="flex items-center justify-between">
            <p className="text-[1.0625rem] font-bold">{posto ? "Modifica posto" : "Aggiungi posto"}</p>
            <button type="button" onClick={onAnnulla} aria-label="Chiudi" className="anello-focus grid size-9 place-items-center rounded-full bg-superficie-2 text-tenue hover:text-inchiostro">
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-4 flex flex-col gap-4 text-[0.875rem] text-tenue">
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Che posto è">
              {(
                [
                  { id: "mangiare", nome: "Dove mangiare", Icona: Utensils },
                  { id: "visitare", nome: "Da visitare", Icona: Flag },
                ] as const
              ).map(({ id, nome: n, Icona }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={tipo === id}
                  onClick={() => {
                    if (tipo !== id) setCucina("");
                    setTipo(id);
                  }}
                  className={cn(
                    "anello-focus flex h-12 items-center justify-center gap-2 rounded-[16px] text-[0.9375rem] transition",
                    tipo === id ? "bg-dorso font-semibold text-su-dorso" : "bg-superficie-2 text-inchiostro-2 hover:bg-superficie-3",
                  )}
                >
                  <Icona className="size-4" /> {n}
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1">
              Nome
              <input value={nome} onChange={(e) => setNome(e.target.value)} autoFocus={!nome} maxLength={120} className="campo-linea h-11 text-[1.0625rem] font-semibold text-inchiostro" />
            </label>
            <div className="grid grid-cols-[1fr_9rem] gap-3">
              <label className="flex flex-col gap-1">
                Indirizzo
                <input value={indirizzo} onChange={(e) => setIndirizzo(e.target.value)} className="campo-linea h-11 text-[1rem] text-inchiostro" />
              </label>
              <label className="flex flex-col gap-1">
                Città
                <input value={citta} onChange={(e) => setCitta(e.target.value)} className="campo-linea h-11 text-[1rem] text-inchiostro" />
              </label>
            </div>
            <div className="flex flex-col gap-1.5">
              {tipo === "mangiare" ? "Cucina" : "Genere"}
              <div className="flex flex-wrap gap-1.5">
                {[...(tipo === "mangiare" ? CUCINE : GENERI), ...(cucina && !([...CUCINE, ...GENERI] as string[]).includes(cucina) ? [cucina] : [])].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCucina(cucina === c ? "" : c)}
                    className={cn("anello-focus h-8 rounded-full px-3 text-[0.8125rem] transition", cucina === c ? "bg-dorso font-semibold text-su-dorso" : "bg-superficie-2 text-inchiostro-2 hover:bg-superficie-3")}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div className={cn("flex flex-col gap-1.5", tipo === "visitare" && "hidden")}>
              Prezzo
              <div className="flex gap-1.5">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPrezzo(prezzo === n ? null : n)}
                    className={cn("anello-focus h-9 w-14 rounded-full text-[0.875rem] font-semibold transition", prezzo === n ? "bg-dorso text-su-dorso" : "bg-superficie-2 text-inchiostro-2 hover:bg-superficie-3")}
                  >
                    {"€".repeat(n)}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex flex-col gap-1">
              Note
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="campo-linea h-11 text-[1rem] text-inchiostro" />
            </label>
            {!posto ? (
              <button
                type="button"
                role="switch"
                aria-checked={giaStati}
                onClick={() => setGiaStati(!giaStati)}
                className="anello-focus flex h-11 items-center gap-3 rounded-[14px] bg-superficie-2 px-3 text-left"
              >
                <Star className={cn("size-4", giaStati ? "fill-becco text-becco" : "text-tenue")} />
                <span className={cn("flex-1 text-[0.9375rem]", giaStati ? "font-semibold text-inchiostro" : "text-inchiostro-2")}>Ci siamo già stati</span>
                <span className={cn("relative h-6 w-10 rounded-full transition-colors", giaStati ? "bg-becco" : "bg-linea-forte")}>
                  <motion.span animate={{ x: giaStati ? 16 : 0 }} className="absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow" />
                </span>
              </button>
            ) : null}
          </div>

          <div className="mt-6 flex items-center justify-between gap-2">
            {posto ? (
              conferma ? (
                <span className="flex items-center gap-1">
                  <Pulsante type="button" variante="pericolo" className="h-10 px-4" onClick={() => onElimina(posto)}>
                    Elimina
                  </Pulsante>
                  <Pulsante type="button" variante="fantasma" className="h-10 px-3" onClick={() => setConferma(false)}>
                    No
                  </Pulsante>
                </span>
              ) : (
                <button type="button" onClick={() => setConferma(true)} aria-label="Elimina posto" className="anello-focus grid size-10 place-items-center rounded-full text-tenue hover:bg-pericolo-tenue hover:text-pericolo">
                  <Trash2 className="size-[18px]" />
                </button>
              )
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Pulsante type="button" variante="fantasma" onClick={onAnnulla}>
                Annulla
              </Pulsante>
              <Pulsante type="submit" disabled={!nome.trim() || !coord || salvo}>
                {salvo ? <Loader2 className="size-4 animate-spin" /> : null}
                Salva
              </Pulsante>
            </div>
          </div>
        </form>
    </Foglio>
  );
}

function MascheraVisita({
  posto,
  visita,
  membri,
  coloreDi,
  userId,
  famigliaId,
  fotoAttuale,
  giaStati,
  onAnnulla,
  onSalva,
  onElimina,
}: {
  posto: Locale;
  visita: Visita | null;
  giaStati: boolean;
  membri: MembroCasa[];
  coloreDi: (id: string) => string;
  userId: string;
  famigliaId: string;
  fotoAttuale: string | null;
  onAnnulla: () => void;
  onSalva: (v: Visita, file: File | null, togliFoto: boolean) => Promise<void>;
  onElimina: (v: Visita) => void;
}) {
  const [data, setData] = useState(visita?.data ?? new Date().toLocaleDateString("sv-SE"));
  const [voti, setVoti] = useState<Record<string, number>>(visita?.voti ?? {});
  const [presenti, setPresenti] = useState<string[]>(visita?.presenti?.length ? visita.presenti : membri.map((m) => m.id));
  const [cosa, setCosa] = useState(visita?.cosa ?? "");
  const [note, setNote] = useState(visita?.note ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [anteprima, setAnteprima] = useState<string | null>(fotoAttuale);
  const [togli, setTogli] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [conferma, setConferma] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  function scegliFoto(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setFile(f);
    setTogli(false);
    setAnteprima(URL.createObjectURL(f));
  }

  async function invia(e: FormEvent) {
    e.preventDefault();
    setSalvo(true);
    const pulite = Object.fromEntries(Object.entries(voti).filter(([k, n]) => n > 0 && presenti.includes(k)));
    const tutti = membri.every((m) => presenti.includes(m.id));
    await onSalva(
      {
        id: visita?.id ?? crypto.randomUUID(),
        famiglia_id: famigliaId,
        posto_id: posto.id,
        data,
        voti: pulite,
        presenti: tutti ? null : presenti,
        cosa: cosa.trim() || null,
        note: note.trim() || null,
        foto_path: visita?.foto_path ?? null,
        creata_da: visita?.creata_da ?? userId,
        creata_il: visita?.creata_il ?? new Date().toISOString(),
      },
      file,
      togli,
    );
    setSalvo(false);
  }

  return (
    <Foglio onChiudi={onAnnulla} etichetta={posto.nome}>
      <form onSubmit={invia}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[1.0625rem] font-bold">{visita ? "La visita" : giaStati ? "Aggiungi visita" : "Ci siamo stati"}</p>
            <p className="text-[0.875rem] text-tenue">{posto.nome}</p>
          </div>
          <button type="button" onClick={onAnnulla} aria-label="Chiudi" className="anello-focus grid size-9 place-items-center rounded-full bg-superficie-2 text-tenue hover:text-inchiostro">
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-4 text-[0.875rem] text-tenue">
          <label className="flex flex-col gap-1">
            Quando
            <input type="date" value={data} max={new Date().toLocaleDateString("sv-SE")} onChange={(e) => setData(e.target.value)} className="campo-linea numeri h-11 text-[1rem] text-inchiostro" />
          </label>

          {/* Chi c'era: i posti visti da uno solo dei due prendono il suo colore sulla mappa */}
          {membri.length > 1 ? (
            <div className="flex flex-col gap-1.5">
              Chi c&apos;era
              <div className="flex flex-wrap gap-2">
                {membri.map((m) => {
                  const on = presenti.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPresenti((x) => (on ? (x.length > 1 ? x.filter((y) => y !== m.id) : x) : [...x, m.id]))}
                      className={cn(
                        "anello-focus flex h-10 items-center gap-2 rounded-full pl-1 pr-3.5 text-[0.875rem] transition",
                        on ? "font-semibold text-inchiostro" : "bg-superficie-2 text-tenue opacity-60",
                      )}
                      style={on ? { background: `color-mix(in srgb, ${coloreDi(m.id)} 18%, white)`, boxShadow: `inset 0 0 0 1.5px ${coloreDi(m.id)}` } : undefined}
                    >
                      <Avatar nome={m.nome} colore={m.colore} className="size-8" />
                      {m.nome.split(" ")[0]}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-1">
            Voti
            {membri.filter((m) => presenti.includes(m.id)).map((m) => (
              <div key={m.id} className="flex items-center gap-3 border-b border-linea py-1.5 last:border-b-0">
                <Avatar nome={m.nome} colore={m.colore} className="size-8" />
                <span className="flex-1 text-[0.9375rem] text-inchiostro">{m.nome.split(" ")[0]}</span>
                <Stelle grandi valore={voti[m.id] ?? 0} onCambia={(n) => setVoti((v) => ({ ...v, [m.id]: n }))} />
              </div>
            ))}
          </div>

          <label className="flex flex-col gap-1">
            {posto.tipo === "visitare" ? "Cosa avete visto" : "Cosa avete preso"}
            <input value={cosa} onChange={(e) => setCosa(e.target.value)} maxLength={300} className="campo-linea h-11 text-[1rem] text-inchiostro" />
          </label>
          <label className="flex flex-col gap-1">
            Note
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="campo-linea h-11 text-[1rem] text-inchiostro" />
          </label>

          <div className="flex items-center gap-3">
            {anteprima && !togli ? (
              <span className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={anteprima} alt="" className="size-20 rounded-[14px] object-cover" />
                <button
                  type="button"
                  onClick={() => (setFile(null), setTogli(true), setAnteprima(null))}
                  aria-label="Togli la foto"
                  className="anello-focus absolute -right-2 -top-2 grid size-7 place-items-center rounded-full bg-dorso text-su-dorso"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            ) : null}
            <Pulsante type="button" variante="secondario" onClick={() => input.current?.click()} className="h-10 px-4">
              {anteprima && !togli ? <Camera className="size-4" /> : <ImagePlus className="size-4" />} Foto
            </Pulsante>
            <input ref={input} type="file" accept="image/*" onChange={scegliFoto} className="hidden" />
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-2">
          {visita ? (
            conferma ? (
              <span className="flex items-center gap-1">
                <Pulsante type="button" variante="pericolo" className="h-10 px-4" onClick={() => onElimina(visita)}>
                  Elimina
                </Pulsante>
                <Pulsante type="button" variante="fantasma" className="h-10 px-3" onClick={() => setConferma(false)}>
                  No
                </Pulsante>
              </span>
            ) : (
              <button type="button" onClick={() => setConferma(true)} aria-label="Elimina visita" className="anello-focus grid size-10 place-items-center rounded-full text-tenue hover:bg-pericolo-tenue hover:text-pericolo">
                <Trash2 className="size-[18px]" />
              </button>
            )
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Pulsante type="button" variante="fantasma" onClick={onAnnulla}>
              Annulla
            </Pulsante>
            <Pulsante type="submit" disabled={salvo || !data}>
              {salvo ? <Loader2 className="size-4 animate-spin" /> : null}
              Salva
            </Pulsante>
          </div>
        </div>
      </form>
    </Foglio>
  );
}
