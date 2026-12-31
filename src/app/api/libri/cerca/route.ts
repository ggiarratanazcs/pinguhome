import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cercaLibri } from "@/lib/ricerca-libri";

/** Cerca un libro per titolo o autore. Solo per chi è collegato. */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ errore: "Non sei collegato." }, { status: 401 });

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 120);
  if (q.length < 3) return NextResponse.json({ risultati: [] });
  const esito = await cercaLibri(q);
  if (esito.errori.length) console.warn("Ricerca libri", esito.risultati.length, esito.errori.join(", "));
  return NextResponse.json({ risultati: esito.risultati });
}
