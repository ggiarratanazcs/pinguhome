/** Ricerca dei libri lato server: Google Books e Open Library insieme. */
import type { LibroTrovato } from "@/lib/libri";

async function json<T>(url: string, ms = 6000): Promise<T> {
  const r = await fetch(url, {
    headers: { "user-agent": "Uchi/1.0 (app di casa privata; https://pinguhome.vercel.app)" },
    signal: AbortSignal.timeout(ms),
    next: { revalidate: 86400 },
  });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

type Volumi = { items?: { volumeInfo: { title?: string; authors?: string[]; pageCount?: number; imageLinks?: { thumbnail?: string } } }[] };

async function daGoogle(q: string): Promise<LibroTrovato[]> {
  const u = new URLSearchParams({ q, maxResults: "12", country: "IT", printType: "books", langRestrict: "it" });
  const j = await json<Volumi>(`https://www.googleapis.com/books/v1/volumes?${u}`);
  return (j.items ?? []).map(({ volumeInfo: v }) => ({
    titolo: v.title ?? "",
    autore: v.authors?.slice(0, 2).join(", ") ?? null,
    pagine: v.pageCount || null,
    copertina: v.imageLinks?.thumbnail?.replace(/^http:/, "https:").replace("&edge=curl", "") ?? null,
  }));
}

type Opere = { docs?: { title?: string; author_name?: string[]; cover_i?: number; number_of_pages_median?: number }[] };

async function daOpenLibrary(q: string): Promise<LibroTrovato[]> {
  const u = new URLSearchParams({ q, limit: "10", lang: "it", fields: "title,author_name,cover_i,number_of_pages_median" });
  const j = await json<Opere>(`https://openlibrary.org/search.json?${u}`);
  return (j.docs ?? []).map((d) => ({
    titolo: d.title ?? "",
    autore: d.author_name?.slice(0, 2).join(", ") ?? null,
    pagine: d.number_of_pages_median || null,
    copertina: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
  }));
}

export async function cercaLibri(q: string): Promise<{ risultati: LibroTrovato[]; errori: string[] }> {
  const errori: string[] = [];
  const [g, o] = await Promise.allSettled([daGoogle(q), daOpenLibrary(q)]);
  if (g.status === "rejected") errori.push(`google ${(g.reason as Error).message}`);
  if (o.status === "rejected") errori.push(`openlibrary ${(o.reason as Error).message}`);
  const visti = new Map<string, LibroTrovato>();
  for (const r of [...(g.status === "fulfilled" ? g.value : []), ...(o.status === "fulfilled" ? o.value : [])]) {
    if (!r.titolo) continue;
    const chiave = `${r.titolo}|${r.autore?.split(",")[0].split(" ").at(-1) ?? ""}`.toLowerCase();
    const gia = visti.get(chiave);
    // Stesso libro da due fonti: si tengono i dati che mancavano
    if (gia) visti.set(chiave, { ...gia, copertina: gia.copertina ?? r.copertina, pagine: gia.pagine ?? r.pagine });
    else visti.set(chiave, r);
  }
  // Prima quelli con la copertina, a parità resta l'ordine delle fonti
  const risultati = [...visti.values()].sort((a, b) => Number(Boolean(b.copertina)) - Number(Boolean(a.copertina))).slice(0, 8);
  return { risultati, errori };
}
