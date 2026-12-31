"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Search, Trash2, X } from "lucide-react";
import type { Libro } from "@/lib/database.types";
import type { MembroCasa } from "@/lib/sessione";
import { cercaLibro, type LibroTrovato } from "@/lib/libri";
import { Avatar, Pulsante } from "@/components/ui";
import { Foglio, Stelle } from "@/components/foglio";
import { cn } from "@/lib/utils";
import { Copertina } from "./copertina";

const STATI: { id: Libro["stato"]; nome: string }[] = [
  { id: "letto", nome: "Letto" },
  { id: "da_leggere", nome: "Da leggere" },
];

export function MascheraLibro({
  libro,
  oraLetto = false,
  statoIniziale,
  membri,
  userId,
  famigliaId,
  onAnnulla,
  onSalva,
  onElimina,
}: {
  libro: Libro | null;
  /** Aperta da "Letto" su un libro da leggere */
  oraLetto?: boolean;
  /** Per un libro nuovo: dipende dal lato della libreria che si sta guardando */
  statoIniziale: Libro["stato"];
  membri: MembroCasa[];
  userId: string;
  famigliaId: string;
  onAnnulla: () => void;
  onSalva: (l: Libro) => Promise<void>;
  onElimina: (l: Libro) => Promise<void>;
}) {
  const oggi = new Date().toLocaleDateString("sv-SE");
  const [titolo, setTitolo] = useState(libro?.titolo ?? "");
  const [autore, setAutore] = useState(libro?.autore ?? "");
  const [copertina, setCopertina] = useState(libro?.copertina_url ?? null);
  const [pagine, setPagine] = useState(libro?.pagine ?? null);
  const [stato, setStato] = useState<Libro["stato"]>(oraLetto ? "letto" : libro?.stato ?? statoIniziale);
  const [lettori, setLettori] = useState<string[]>(libro?.stato === "letto" ? (libro.letto_da?.length ? libro.letto_da : membri.map((m) => m.id)) : [userId]);
  const [voti, setVoti] = useState<Record<string, number>>(libro?.voti ?? {});
  const [quando, setQuando] = useState(libro?.stato === "letto" ? libro.letto_il ?? "" : oggi);
  const [note, setNote] = useState(libro?.note ?? "");
  const [salvo, setSalvo] = useState(false);
  const [conferma, setConferma] = useState(false);
  // Ricerca: parte mentre si scrive il titolo, si ferma quando si sceglie un libro
  const [cerca, setCerca] = useState("");
  const [esito, setEsito] = useState<{ q: string; libri: LibroTrovato[]; errore?: boolean } | null>(null);

  useEffect(() => {
    if (cerca.length < 3) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      cercaLibro(cerca, ctrl.signal)
        .then((l) => setEsito({ q: cerca, libri: l }))
        .catch(() => {
          if (!ctrl.signal.aborted) setEsito({ q: cerca, libri: [], errore: true });
        });
    }, 400);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [cerca]);

  const cercando = cerca.length >= 3 && esito?.q !== cerca;
  const trovati = cerca.length >= 3 ? esito?.libri ?? [] : [];

  function prendi(l: LibroTrovato) {
    setTitolo(l.titolo.slice(0, 200));
    setAutore((l.autore ?? "").slice(0, 200));
    setCopertina(l.copertina);
    setPagine(l.pagine);
    setCerca("");
  }

  async function invia(e: FormEvent) {
    e.preventDefault();
    if (!titolo.trim()) return;
    setSalvo(true);
    const letto = stato === "letto";
    await onSalva({
      id: libro?.id ?? crypto.randomUUID(),
      famiglia_id: famigliaId,
      titolo: titolo.trim(),
      autore: autore.trim() || null,
      copertina_url: copertina,
      pagine,
      stato,
      letto_da: letto && !membri.every((m) => lettori.includes(m.id)) ? lettori : null,
      voti: letto ? Object.fromEntries(Object.entries(voti).filter(([k, n]) => n > 0 && lettori.includes(k))) : {},
      letto_il: letto ? quando || null : null,
      note: note.trim() || null,
      aggiunto_da: libro ? libro.aggiunto_da : userId,
      creato_il: libro?.creato_il ?? new Date().toISOString(),
    });
    setSalvo(false);
  }

  return (
    <Foglio onChiudi={onAnnulla} etichetta={libro ? "Modifica libro" : "Aggiungi libro"} largo>
      <form onSubmit={invia}>
        <div className="flex items-start justify-between gap-3">
          <p className="text-[1.0625rem] font-bold">{libro ? "Modifica libro" : "Aggiungi libro"}</p>
          <button type="button" onClick={onAnnulla} aria-label="Chiudi" className="anello-focus grid size-9 place-items-center rounded-full bg-superficie-2 text-tenue hover:text-inchiostro">
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 flex gap-5">
          <div className="relative w-28 shrink-0 self-start">
            <Copertina titolo={titolo} autore={autore} url={copertina} />
            {copertina ? (
              <button type="button" onClick={() => setCopertina(null)} aria-label="Togli la copertina" className="anello-focus absolute -right-2 -top-2 grid size-7 place-items-center rounded-full bg-dorso text-su-dorso">
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-4 text-[0.875rem] text-tenue">
            <div className="relative">
              <label className="flex flex-col gap-1">
                Titolo
                <span className="relative">
                  <input
                    value={titolo}
                    onChange={(e) => (setTitolo(e.target.value), setCerca(e.target.value.trim()))}
                    autoFocus={!libro}
                    required
                    maxLength={200}
                    autoComplete="off"
                    className="campo-linea h-11 w-full pr-8 text-[1rem] text-inchiostro"
                  />
                  <span aria-hidden className="absolute right-1 top-3">{cercando ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}</span>
                </span>
              </label>
              {trovati.length ? (
                <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-[18px] bg-superficie p-1.5 shadow-[0_18px_44px_-12px_rgba(0,0,0,.35)] ring-1 ring-linea">
                  {trovati.map((l, i) => (
                    <li key={i}>
                      <button type="button" onClick={() => prendi(l)} className="anello-focus flex w-full items-center gap-3 rounded-[12px] p-2 text-left hover:bg-superficie-2">
                        <Copertina titolo="" autore={null} url={l.copertina} className="w-9 rounded-[3px] shadow-none" />
                        <span className="min-w-0">
                          <span className="block truncate text-[0.9375rem] font-semibold text-inchiostro">{l.titolo}</span>
                          <span className="block truncate text-[0.8125rem]">{l.autore}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <label className="flex flex-col gap-1">
              Autore
              <input value={autore} onChange={(e) => setAutore(e.target.value)} maxLength={200} autoComplete="off" className="campo-linea h-11 text-[1rem] text-inchiostro" />
            </label>
            <div className="flex w-fit gap-1 rounded-full bg-superficie-2 p-1">
              {STATI.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={stato === s.id}
                  onClick={() => setStato(s.id)}
                  className={cn("anello-focus h-9 rounded-full px-4 transition-colors", stato === s.id ? "bg-superficie font-semibold text-inchiostro shadow-sm" : "hover:text-inchiostro")}
                >
                  {s.nome}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-4 text-[0.875rem] text-tenue">
          {stato === "letto" ? (
            <>
              <div className="flex flex-col gap-1">
                Chi l&apos;ha letto
                {membri.map((m) => {
                  const on = lettori.includes(m.id);
                  return (
                    <div key={m.id} className="flex h-12 items-center gap-3 border-b border-linea last:border-b-0">
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setLettori((x) => (on ? (x.length > 1 ? x.filter((y) => y !== m.id) : x) : [...x, m.id]))}
                        className={cn("anello-focus flex flex-1 items-center gap-3 rounded-full text-left text-[0.9375rem] transition", on ? "font-semibold text-inchiostro" : "opacity-45")}
                      >
                        <Avatar nome={m.nome} colore={m.colore} className="size-8" />
                        {m.nome.split(" ")[0]}
                      </button>
                      {on ? <Stelle grandi valore={voti[m.id] ?? 0} onCambia={(n) => setVoti((v) => ({ ...v, [m.id]: n }))} /> : null}
                    </div>
                  );
                })}
              </div>
              <label className="flex flex-col gap-1">
                Quando
                <input type="date" value={quando} max={oggi} onChange={(e) => setQuando(e.target.value)} className="campo-linea numeri h-11 text-[1rem] text-inchiostro" />
              </label>
            </>
          ) : null}
          <label className="flex flex-col gap-1">
            Note
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} className="campo-linea resize-none py-2 text-[1rem] text-inchiostro" />
          </label>
        </div>

        <div className="mt-6 flex items-center justify-between gap-2">
          {libro ? (
            conferma ? (
              <span className="flex items-center gap-1">
                <Pulsante type="button" variante="pericolo" className="h-10 px-4" onClick={() => onElimina(libro)}>
                  Elimina
                </Pulsante>
                <Pulsante type="button" variante="fantasma" className="h-10 px-3" onClick={() => setConferma(false)}>
                  No
                </Pulsante>
              </span>
            ) : (
              <button type="button" onClick={() => setConferma(true)} aria-label="Elimina libro" className="anello-focus grid size-10 place-items-center rounded-full text-tenue hover:bg-pericolo-tenue hover:text-pericolo">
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
            <Pulsante type="submit" disabled={salvo || !titolo.trim()}>
              {salvo ? <Loader2 className="size-4 animate-spin" /> : null}
              Salva
            </Pulsante>
          </div>
        </div>
      </form>
    </Foglio>
  );
}
