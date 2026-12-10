/** Ricerca dei posti lato server: Photon (OpenStreetMap), e se non trova niente Nominatim. */

export type Trovato = { nome: string; indirizzo: string | null; citta: string | null; lat: number; lng: number; tipo: string | null };

const UA = "Uchi/1.0 (app di casa privata; https://pinguhome.vercel.app)";

async function conTempo(url: string, ms = 6000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { headers: { "user-agent": UA, "accept-language": "it" }, signal: ctrl.signal, cache: "no-store" });
  } finally {
    clearTimeout(t);
  }
}

type FeaturePhoton = {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; street?: string; housenumber?: string; city?: string; town?: string; village?: string; county?: string; osm_value?: string };
};

function daPhoton(f: FeaturePhoton): Trovato {
  const p = f.properties;
  const via = p.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ""}` : null;
  return { nome: p.name ?? via ?? "", indirizzo: via, citta: p.city ?? p.town ?? p.village ?? p.county ?? null, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], tipo: p.osm_value ?? null };
}

type RisultatoNominatim = {
  lat: string;
  lon: string;
  name?: string;
  type?: string;
  address?: { road?: string; pedestrian?: string; house_number?: string; city?: string; town?: string; village?: string; county?: string };
};

function daNominatim(r: RisultatoNominatim): Trovato {
  const a = r.address ?? {};
  const strada = a.road ?? a.pedestrian;
  const via = strada ? `${strada}${a.house_number ? ` ${a.house_number}` : ""}` : null;
  return { nome: r.name || via || "", indirizzo: via, citta: a.city ?? a.town ?? a.village ?? a.county ?? null, lat: Number(r.lat), lng: Number(r.lon), tipo: r.type ?? null };
}

export async function cerca(q: string, vicino?: { lat: number; lng: number }): Promise<{ risultati: Trovato[]; fonte: string; errori: string[] }> {
  const errori: string[] = [];
  try {
    const u = new URLSearchParams({ q, limit: "8" });
    if (vicino) {
      u.set("lat", String(vicino.lat));
      u.set("lon", String(vicino.lng));
    }
    const r = await conTempo(`https://photon.komoot.io/api/?${u}`);
    if (r.ok) {
      const j = (await r.json()) as { features?: FeaturePhoton[] };
      const risultati = (j.features ?? []).map(daPhoton).filter((x) => x.nome);
      if (risultati.length) return { risultati, fonte: "photon", errori };
    } else errori.push(`photon ${r.status}`);
  } catch (e) {
    errori.push(`photon ${(e as Error).name}`);
  }
  try {
    const u = new URLSearchParams({ q, format: "jsonv2", addressdetails: "1", limit: "8", countrycodes: "it,fr,es,de,at,ch,gb,pt,gr,nl,be" });
    if (vicino) u.set("viewbox", `${vicino.lng - 0.6},${vicino.lat + 0.4},${vicino.lng + 0.6},${vicino.lat - 0.4}`);
    const r = await conTempo(`https://nominatim.openstreetmap.org/search?${u}`);
    if (r.ok) {
      const j = (await r.json()) as RisultatoNominatim[];
      return { risultati: j.map(daNominatim).filter((x) => x.nome), fonte: "nominatim", errori };
    }
    errori.push(`nominatim ${r.status}`);
  } catch (e) {
    errori.push(`nominatim ${(e as Error).name}`);
  }
  return { risultati: [], fonte: "nessuna", errori };
}

export async function indirizzo(lat: number, lng: number): Promise<Trovato | null> {
  try {
    const r = await conTempo(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&limit=1`);
    if (r.ok) {
      const j = (await r.json()) as { features?: FeaturePhoton[] };
      if (j.features?.[0]) return { ...daPhoton(j.features[0]), lat, lng };
    }
  } catch {}
  try {
    const r = await conTempo(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=jsonv2&addressdetails=1`);
    if (r.ok) return { ...daNominatim((await r.json()) as RisultatoNominatim), lat, lng };
  } catch {}
  return null;
}
