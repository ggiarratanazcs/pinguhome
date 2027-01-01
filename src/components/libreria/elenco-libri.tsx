"use client";

import { X } from "lucide-react";
import type { Libro } from "@/lib/database.types";
import type { MembroCasa } from "@/lib/sessione";
import { perData } from "@/lib/libri";
import { Avatar } from "@/components/ui";
import { Foglio, Stelle } from "@/components/foglio";
import { cn } from "@/lib/utils";
import { Copertina } from "./copertina";

/** I libri di un lato della libreria, uno per riga: gli ultimi in cima */
export function ElencoLibri({
  lato,
  libri,
  membri,
  filtri,
  filtro,
  onFiltro,
  onScegli,
  onChiudi,
}: {
  lato: Libro["stato"];
  libri: Libro[];
  membri: MembroCasa[];
  /** Solo telefono: su PC i filtri sono già nella stanza */
  filtri: { id: string; nome: string }[];
  filtro: string;
  onFiltro: (f: string) => void;
  onScegli: (id: string) => void;
  onChiudi: () => void;
}) {
  const titolo = lato === "letto" ? "Letti" : "Da leggere";
  const ordinati = [...libri].sort((a, b) => perData(b, a));
  return (
    <Foglio onChiudi={onChiudi} etichetta={titolo} largo>
      <div className="sticky -top-5 z-10 -mx-5 -mt-5 flex items-center justify-between gap-3 bg-superficie px-5 pb-3 pt-5">
        <p className="text-[1.25rem] font-bold">
          {titolo} <span className="numeri ml-1 text-[0.9375rem] font-normal text-tenue">{libri.length}</span>
        </p>
        <button onClick={onChiudi} aria-label="Chiudi" className="anello-focus grid size-9 place-items-center rounded-full bg-superficie-2 text-tenue hover:text-inchiostro">
          <X className="size-4" />
        </button>
      </div>
      {filtri.length ? (
        <div className="mb-2 flex w-fit gap-1 rounded-full bg-superficie-2 p-1 lg:hidden">
          {filtri.map((f) => (
            <button
              key={f.id}
              onClick={() => onFiltro(f.id)}
              aria-pressed={filtro === f.id}
              className={cn("anello-focus h-9 rounded-full px-3.5 text-[0.875rem] transition-colors", filtro === f.id ? "bg-superficie font-semibold shadow-sm" : "text-tenue")}
            >
              {f.nome}
            </button>
          ))}
        </div>
      ) : null}
      <ul className="flex flex-col">
        {ordinati.map((l) => (
          <li key={l.id} className="border-b border-linea last:border-b-0">
            <button onClick={() => onScegli(l.id)} className="anello-focus -mx-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded-[14px] px-2 py-2.5 text-left hover:bg-superficie-2">
              <Copertina titolo="" autore={null} url={l.copertina_url} className="w-11 rounded-[4px] shadow-[0_4px_10px_-4px_rgba(0,0,0,.4)]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.9375rem] font-semibold">{l.titolo}</span>
                <span className="block truncate text-[0.8125rem] text-tenue">
                  {[l.autore, l.letto_il ? new Date(`${l.letto_il}T12:00:00`).toLocaleDateString("it-IT", { month: "short", year: "numeric" }) : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              {l.stato === "letto" ? (
                <span className="flex shrink-0 flex-col gap-1">
                  {membri
                    .filter((m) => !l.letto_da?.length || l.letto_da.includes(m.id))
                    .map((m) => (
                      <span key={m.id} className="flex items-center gap-2">
                        <Avatar nome={m.nome} colore={m.colore} className="size-5 text-[0.5625rem]" />
                        <span className="w-[78px]">{l.voti[m.id] ? <Stelle valore={l.voti[m.id]} /> : null}</span>
                      </span>
                    ))}
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </Foglio>
  );
}
