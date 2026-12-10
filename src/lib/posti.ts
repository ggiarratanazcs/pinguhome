import type { Locale, Visita } from "@/lib/database.types";

/** Tipi di cucina proposti (si può scrivere anche altro) */
export const CUCINE = ["Pizza", "Trattoria", "Pesce", "Carne", "Sushi", "Giapponese", "Cinese", "Etnico", "Street food", "Hamburger", "Vegetariano", "Bar", "Gelateria", "Pasticceria", "Vino"] as const;

export type StatoPosto = "stati" | "provare";

export function statoPosto(id: string, visite: Visita[]): StatoPosto {
  return visite.some((v) => v.posto_id === id) ? "stati" : "provare";
}

/** Visite del posto, dalla più recente */
export function visiteDi(id: string, visite: Visita[]) {
  return visite.filter((v) => v.posto_id === id).sort((a, b) => b.data.localeCompare(a.data) || b.creata_il.localeCompare(a.creata_il));
}

/** Media di tutti i voti dati in tutte le visite (null se nessun voto) */
export function mediaVoti(vs: Visita[], persona?: string) {
  const voti = vs.flatMap((v) => Object.entries(v.voti ?? {}).filter(([k, n]) => (!persona || k === persona) && Number(n) > 0).map(([, n]) => Number(n)));
  return voti.length ? voti.reduce((a, b) => a + b, 0) / voti.length : null;
}

export function votoBreve(n: number | null) {
  return n === null ? "" : n.toLocaleString("it-IT", { maximumFractionDigits: 1 });
}

export function dataBreve(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
}

export function dataLunga(d: string) {
  const data = new Date(`${d}T12:00:00`);
  const quest = data.getFullYear() === new Date().getFullYear();
  return data.toLocaleDateString("it-IT", { day: "numeric", month: "long", ...(quest ? {} : { year: "numeric" }) });
}

/** Navigazione verso il posto (Google Maps; sull'iPhone propone l'app) */
export function linkPortami(p: Pick<Locale, "lat" | "lng" | "nome">) {
  return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
}

export type Risultato = { nome: string; indirizzo: string | null; citta: string | null; lat: number; lng: number; tipo: string | null };

type FeaturePhoton = {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; street?: string; housenumber?: string; city?: string; town?: string; village?: string; county?: string; osm_value?: string; country?: string };
};

function daPhoton(f: FeaturePhoton): Risultato {
  const p = f.properties;
  const via = p.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ""}` : null;
  return {
    nome: p.name ?? via ?? "",
    indirizzo: via,
    citta: p.city ?? p.town ?? p.village ?? p.county ?? null,
    lat: f.geometry.coordinates[1],
    lng: f.geometry.coordinates[0],
    tipo: p.osm_value ?? null,
  };
}

/** Ricerca su OpenStreetMap (Photon), vicino a dove si sta guardando la mappa */
export async function cercaPosti(testo: string, vicino?: { lat: number; lng: number }, segnale?: AbortSignal): Promise<Risultato[]> {
  const q = new URLSearchParams({ q: testo, limit: "8" });
  if (vicino) {
    q.set("lat", String(vicino.lat));
    q.set("lon", String(vicino.lng));
  }
  const r = await fetch(`https://photon.komoot.io/api/?${q}`, { signal: segnale });
  if (!r.ok) return [];
  const j = (await r.json()) as { features?: FeaturePhoton[] };
  return (j.features ?? []).map(daPhoton).filter((x) => x.nome);
}

/** Indirizzo del punto (per «Sono qui» e per i link di Google Maps senza nome) */
export async function indirizzoDi(lat: number, lng: number): Promise<Risultato | null> {
  try {
    const r = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&limit=1`);
    if (!r.ok) return null;
    const j = (await r.json()) as { features?: FeaturePhoton[] };
    return j.features?.[0] ? { ...daPhoton(j.features[0]), lat, lng } : null;
  } catch {
    return null;
  }
}

/** Legge posizione e nome da un link lungo di Google Maps */
export function leggiLinkGoogle(url: string): { lat: number; lng: number; nome: string | null } | null {
  let u = url;
  try {
    // Pagina del consenso di Google: il vero indirizzo è in «continue»
    const x = new URL(url);
    const cont = x.searchParams.get("continue");
    if (cont) u = cont;
  } catch {}
  const dec = decodeURIComponent(u);
  const nome = dec.match(/\/place\/([^/@]+)/)?.[1]?.replace(/\+/g, " ").trim() ?? null;
  const preciso = dec.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  const centro = dec.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  const q = dec.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  const c = preciso ?? q ?? centro;
  if (!c) return null;
  return { lat: Number(c[1]), lng: Number(c[2]), nome };
}

export function eLinkGoogle(testo: string) {
  return /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(testo.trim());
}
