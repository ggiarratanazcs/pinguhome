/** Ricerca dei libri lato server: Apple Books, catalogo delle biblioteche italiane (SBN) e Open Library insieme. */
import type { LibroTrovato } from "@/lib/libri";

async function json<T>(url: string, ms = 3000): Promise<T> {
  const r = await fetch(url, {
    headers: { "user-agent": "Uchi/1.0 (app di casa privata; https://pinguhome.vercel.app)" },
    signal: AbortSignal.timeout(ms),
    next: { revalidate: 86400 },
  });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

type Apple = { results?: { trackName?: string; artistName?: string; artworkUrl100?: string }[] };

async function daApple(q: string): Promise<LibroTrovato[]> {
  const u = new URLSearchParams({ term: q, country: "IT", media: "ebook", entity: "ebook", limit: "20" });
  const j = await json<Apple>(`https://itunes.apple.com/search?${u}`);
  return (j.results ?? []).map((l) => ({
    titolo: l.trackName ?? "",
    autore: l.artistName?.replaceAll(" & ", ", ") ?? null,
    pagine: null,
    copertina: l.artworkUrl100?.replace("100x100bb", "600x600bb") ?? null,
  }));
}

type Sbn = { briefRecords?: { titolo?: string; autorePrincipale?: string; isbn?: string; tipo?: string }[] };

async function daBiblioteche(q: string): Promise<LibroTrovato[]> {
  const u = new URLSearchParams({ any: q, type: "0", start: "0", rows: "20" });
  const j = await json<Sbn>(`https://opac.sbn.it/opacmobilegw/search.json?${u}`);
  return (j.briefRecords ?? [])
    .filter((r) => !r.tipo || r.tipo === "Testo a stampa")
    .map((r) => {
      // "Miss Bee e il giardino avvelenato : romanzo / di Alessia Gazzola" -> solo il titolo
      const titolo = (r.titolo ?? "").replaceAll("*", "").split(" / ")[0].split(" : ")[0].trim();
      // "Gazzola, Alessia <1982- >" -> "Alessia Gazzola"
      const [cognome, nome] = (r.autorePrincipale ?? "").replace(/<.*?>/g, "").split(",").map((x) => x.trim());
      const isbn = r.isbn?.replace(/[^0-9X]/gi, "");
      return {
        titolo,
        autore: cognome ? (nome ? `${nome} ${cognome}` : cognome) : null,
        pagine: null,
        copertina: isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false` : null,
      };
    });
}

type Opere = { docs?: { title?: string; author_name?: string[]; cover_i?: number; number_of_pages_median?: number }[] };

async function daOpenLibrary(q: string): Promise<LibroTrovato[]> {
  const u = new URLSearchParams({ q, limit: "15", lang: "it", fields: "title,author_name,cover_i,number_of_pages_median" });
  const j = await json<Opere>(`https://openlibrary.org/search.json?${u}`);
  return (j.docs ?? []).map((d) => ({
    titolo: d.title ?? "",
    autore: d.author_name?.slice(0, 2).join(", ") ?? null,
    pagine: d.number_of_pages_median || null,
    copertina: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
  }));
}

const GUIDE = /analisi del libro|guida alla lettura|book analysis|study guide|supersummary|bright ?summaries|quicklet|riassunto/i;

const FONTI = { apple: daApple, biblioteche: daBiblioteche, openlibrary: daOpenLibrary };

const VUOTE = new Set("a ad al alla allo ai agli alle con col d da dal dalla de dei del della delle degli dello di e ed gli i il in l la le lo nel nella o per su sul sulla un una uno the of and".split(" "));

function parole(t: string) {
  return t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Quante delle parole cercate ci sono nel libro (da 0 a 1); l'ultima può essere scritta a metà */
function somiglianza(cercate: string[], l: LibroTrovato) {
  const ha = parole(`${l.titolo} ${l.autore ?? ""}`);
  const trovate = cercate.filter((p, i) => ha.some((h) => h === p || (i === cercate.length - 1 && h.startsWith(p))));
  return trovate.length / cercate.length;
}

export async function cercaLibri(q: string): Promise<{ risultati: LibroTrovato[]; errori: string[] }> {
  const errori: string[] = [];
  const tutte = parole(q);
  if (!tutte.length) return { risultati: [], errori };
  const piene = tutte.filter((p, i) => !VUOTE.has(p) || i === tutte.length - 1);
  // Mentre si scrive l'ultima parola è spesso a metà: si cerca anche senza
  const domande = piene.length > 1 ? [q, q.trim().split(/\s+/).slice(0, -1).join(" ")] : [q];
  const esiti = await Promise.all(
    domande.flatMap((d) =>
      Object.entries(FONTI).map(async ([nome, fonte]) => {
        try {
          return await fonte(d);
        } catch (e) {
          errori.push(`${nome} ${(e as Error).message}`);
          return [];
        }
      }),
    ),
  );

  const visti = new Map<string, LibroTrovato>();
  for (const r of esiti.flat()) {
    // Fuori guide allo studio e riassunti: non sono il libro
    if (!r.titolo || GUIDE.test(`${r.titolo} ${r.autore ?? ""}`)) continue;
    const chiave = `${parole(r.titolo.split(/[:(]/)[0]).join(" ")}|${parole(r.autore?.split(",")[0] ?? "").at(-1) ?? ""}`;
    const gia = visti.get(chiave);
    // Stesso libro da più fonti: si tengono i dati che mancavano
    if (gia) visti.set(chiave, { ...gia, copertina: gia.copertina ?? r.copertina, pagine: gia.pagine ?? r.pagine });
    else visti.set(chiave, r);
  }

  const inizio = tutte.join(" ");
  const conAutore = new Set([...visti.keys()].filter((k) => !k.endsWith("|")).map((k) => k.split("|")[0]));
  const risultati = [...visti]
    .filter(([k]) => !k.endsWith("|") || !conAutore.has(k.slice(0, -1)))
    .map(([, l]) => l)
    .map((l) => ({ l, punti: somiglianza(piene, l) + (parole(l.titolo).join(" ").startsWith(inizio) ? 0.3 : 0) + (l.copertina ? 0.05 : 0) }))
    .filter((x) => x.punti >= 0.6)
    .sort((a, b) => b.punti - a.punti)
    .slice(0, 8)
    .map((x) => x.l);
  return { risultati, errori };
}
