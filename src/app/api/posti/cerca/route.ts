import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cerca, indirizzo } from "@/lib/geocodifica";

/** Cerca un posto per nome (q) oppure l'indirizzo di un punto (lat, lng). Solo per chi è collegato. */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ errore: "Non sei collegato." }, { status: 401 });

  const p = new URL(request.url).searchParams;
  const lat = Number(p.get("lat"));
  const lng = Number(p.get("lng"));
  const haPunto = p.has("lat") && p.has("lng") && Number.isFinite(lat) && Number.isFinite(lng);
  const q = (p.get("q") ?? "").trim().slice(0, 120);

  if (!q && haPunto) return NextResponse.json({ risultato: await indirizzo(lat, lng) });
  if (q.length < 2) return NextResponse.json({ risultati: [] });
  const esito = await cerca(q, haPunto ? { lat, lng } : undefined);
  if (esito.errori.length) console.warn("Ricerca posti", q, esito.fonte, esito.errori.join(", "));
  return NextResponse.json({ risultati: esito.risultati });
}
