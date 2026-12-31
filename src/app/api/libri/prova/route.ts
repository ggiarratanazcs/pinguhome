import { NextResponse } from "next/server";
import { cercaLibri } from "@/lib/ricerca-libri";
export const dynamic = "force-dynamic";
/** Prova temporanea: ricerche fisse, senza dati della casa */
export async function GET() {
  const Q = ["l'amica gen", "la portalettere", "il nome della rosa", "tutto chiede salv", "zerocalcare", "le otto montagne cognetti"];
  const r = [];
  for (const q of Q) {
    const t = Date.now();
    const e = await cercaLibri(q);
    r.push({ q, ms: Date.now() - t, errori: e.errori, trovati: e.risultati.map((l) => `${l.titolo} — ${l.autore} ${l.copertina ? "[" + new URL(l.copertina).host.slice(0, 9) + "]" : ""}`) });
  }
  return NextResponse.json(r);
}
