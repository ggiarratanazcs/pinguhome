import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const AMMESSI = /^(maps\.app\.goo\.gl|goo\.gl|(www\.)?google\.[a-z.]+|maps\.google\.[a-z.]+|consent\.google\.[a-z.]+)$/i;

/** Apre i link corti di Google Maps (maps.app.goo.gl) e restituisce l'indirizzo completo, da cui si leggono posizione e nome. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ errore: "Non sei collegato." }, { status: 401 });

  let url: string;
  try {
    url = String(((await request.json()) as { url?: string }).url ?? "").trim();
  } catch {
    return NextResponse.json({ errore: "Link non valido." }, { status: 400 });
  }
  for (let i = 0; i < 5; i++) {
    let host: string;
    try {
      host = new URL(url).hostname;
    } catch {
      return NextResponse.json({ errore: "Link non valido." }, { status: 400 });
    }
    if (!AMMESSI.test(host)) return NextResponse.json({ errore: "Non è un link di Google Maps." }, { status: 400 });
    if (!/goo\.gl$/i.test(host)) return NextResponse.json({ url });
    const r = await fetch(url, { redirect: "manual", headers: { "user-agent": "Mozilla/5.0 (Uchi)" } });
    const dove = r.headers.get("location");
    if (!dove) return NextResponse.json({ url });
    url = new URL(dove, url).toString();
  }
  return NextResponse.json({ url });
}
