import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
/** Prova temporanea: ricerche fisse, senza dati della casa */
export async function GET() {
  const Q = ["miss bee e il giardino avvelenato", "miss bee giard", "miss bee alessia gazzola"];
  const F: Record<string, (q: string) => string> = {
    apple: (q) => `https://itunes.apple.com/search?${new URLSearchParams({ term: q, country: "IT", media: "ebook", entity: "ebook", limit: "6", lang: "it_it" })}`,
    audio: (q) => `https://itunes.apple.com/search?${new URLSearchParams({ term: q, country: "IT", media: "audiobook", limit: "4" })}`,
    sbn: (q) => `https://opac.sbn.it/opacmobilegw/search.json?${new URLSearchParams({ any: q, type: "0", start: "0", rows: "6" })}`,
    google: (q) => `https://www.googleapis.com/books/v1/volumes?${new URLSearchParams({ q, maxResults: "5", country: "IT" })}`,
    openlib: (q) => `https://openlibrary.org/search.json?${new URLSearchParams({ q, limit: "5", fields: "title,author_name,cover_i" })}`,
  };
  const esiti = await Promise.all(
    Q.flatMap((q) =>
      Object.entries(F).map(async ([f, u]) => {
        const t = Date.now();
        try {
          const r = await fetch(u(q), { headers: { "user-agent": "Uchi/1.0 (app di casa privata; https://pinguhome.vercel.app)" }, signal: AbortSignal.timeout(9000), cache: "no-store" });
          const x = (await r.text()).replace(/"description":"(\\.|[^"\\])*",?/g, "");
          return { q, f, stato: r.status, ms: Date.now() - t, testo: x.slice(0, f === "sbn" || f === "apple" ? 3500 : 500) };
        } catch (e) {
          return { q, f, errore: String(e), ms: Date.now() - t };
        }
      }),
    ),
  );
  return NextResponse.json(esiti);
}
