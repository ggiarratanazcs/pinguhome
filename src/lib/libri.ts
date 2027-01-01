import type { Libro } from "@/lib/database.types";

export type LibroTrovato = { titolo: string; autore: string | null; pagine: number | null; copertina: string | null };

/** Misure della foto della stanza: tutte le posizioni qui sotto sono in questi punti */
export const STANZA = { w: 1920, h: 1080 };
/** Apertura del camino nella foto */
export const CAMINO = { x: 1336, y: 500, w: 286, h: 182 };

/** Il mobile intero: è quello che gira su sé stesso. occhio è l'altezza di chi guarda */
export const MOBILE = { x: 527, w: 736, h: 789, spessore: 78, occhio: 500 };
/** Il pulsante sul muro, tra la libreria e il camino */
export const PULSANTE_MURO = { x: 1284, y: 404, w: 30, h: 46 };
/** L'interruttore che apre l'elenco, accanto al pulsante */
export const INTERRUTTORE = { x: 1334, y: 406, w: 62, h: 42 };
/** La scritta luminosa sul muro sopra l'ulivo, quando si vede il retro */
export const SCRITTA = { x: 327, y: 150, w: 200 };
/** I libri appoggiati sul comodino */
export const COMODINO = { x: 1790, y: 664, w: 140, h: 100 };

const COLONNE = [
  { x: 540, w: 224 },
  { x: 785, w: 222 },
  { x: 1031, w: 220 },
];
// Dove poggiano i libri, dall'alto in basso
const RIPIANI = [193, 343, 494, 637, 779];

type Vano = { x: number; w: number; base: number };
const VANI: Vano[] = RIPIANI.flatMap((base) => COLONNE.map((c) => ({ ...c, base })));

export type Dorso = {
  libro: Libro;
  x: number;
  base: number;
  w: number;
  h: number;
  /** Gradi: l'ultimo libro di un vano mezzo vuoto si appoggia agli altri */
  inclina: number;
  tinta: { fondo: string; testo: string };
  stile: number;
};

const TINTE = [
  { fondo: "#efe6d6", testo: "#3b2f25" },
  { fondo: "#b8573a", testo: "#fbeee0" },
  { fondo: "#7f9077", testo: "#f7f4ea" },
  { fondo: "#26364f", testo: "#efe3c8" },
  { fondo: "#d3a03f", testo: "#33240f" },
  { fondo: "#23211f", testo: "#ecdfc9" },
  { fondo: "#f6f1e7", testo: "#a3432b" },
  { fondo: "#6d2c33", testo: "#f3ddc9" },
  { fondo: "#3f5f5b", testo: "#f0ead9" },
  { fondo: "#c9b79c", testo: "#33291f" },
  { fondo: "#8aa0ad", testo: "#1d2730" },
  { fondo: "#d98f78", testo: "#3a1d14" },
];

function impronta(t: string) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

function aspetto(l: Libro) {
  const n = impronta(l.id);
  const pagine = l.pagine ?? 160 + (n % 320);
  return {
    w: Math.round(Math.min(36, Math.max(18, 14 + pagine / 26))),
    h: 88 + ((n >>> 5) % 23),
    tinta: TINTE[(n >>> 10) % TINTE.length],
    stile: (n >>> 16) % 4,
  };
}

/** Mette in fila i libri nei vani; quelli che non ci stanno vanno in una seconda parete, e così via */
export function disponi(libri: Libro[]): Dorso[][] {
  const vani = VANI;
  const pareti: Dorso[][] = [];
  let parete: Dorso[] = [];
  let v = 0;
  let x = 0;
  for (const libro of libri) {
    const a = aspetto(libro);
    if (x + a.w > vani[v].w) {
      x = 0;
      v++;
      if (v === vani.length) {
        pareti.push(parete);
        parete = [];
        v = 0;
      }
    }
    parete.push({ libro, ...a, x: vani[v].x + x, base: vani[v].base, inclina: 0 });
    x += a.w + 1;
  }
  // L'ultimo della fila, se ha spazio, si appoggia agli altri
  const ultimo = parete.at(-1);
  if (ultimo && x > 60 && x + 24 < vani[v].w) {
    ultimo.inclina = -7;
    ultimo.x += Math.round(ultimo.h * 0.122);
  }
  if (parete.length || !pareti.length) pareti.push(parete);
  return pareti;
}

/** Dal primo letto all'ultimo; chi non ha la data va in ordine di inserimento */
export function perData(a: Libro, b: Libro) {
  return (a.letto_il ?? a.creato_il.slice(0, 10)).localeCompare(b.letto_il ?? b.creato_il.slice(0, 10)) || a.creato_il.localeCompare(b.creato_il);
}

export async function cercaLibro(q: string, segnale?: AbortSignal): Promise<LibroTrovato[]> {
  const r = await fetch(`/api/libri/cerca?q=${encodeURIComponent(q)}`, { signal: segnale });
  if (!r.ok) throw new Error("ricerca");
  return ((await r.json()) as { risultati: LibroTrovato[] }).risultati;
}

/** I quindici vani del mobile, per avvicinarsi a uno scaffale toccandolo */
export const SCAFFALI = RIPIANI.flatMap((base, riga) => COLONNE.map((c, colonna) => ({ riga, colonna, x: c.x - 10, w: c.w + 22, y: base - 128, h: 142 })));
/** Il centro di ogni colonna */
export const CENTRI_COLONNE = [650, 895.5, 1141];
