"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MappaLeaflet, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Locale } from "@/lib/database.types";
import type { StatoPosto } from "@/lib/posti";

/** solo: il colore di chi ci è stato da solo (i posti dove è stato uno solo dei due) */
export type PuntoMappa = Locale & { stato: StatoPosto; solo?: { nome: string; colore: string } | null };

const ITALIA: [number, number] = [42.5, 12.5];

function icona(L: typeof import("leaflet"), p: PuntoMappa, scelto: boolean) {
  const colore = p.solo ? p.solo.colore : p.stato === "stati" ? "var(--eco)" : "#2f6fe0";
  // Da visitare: una bandierina; dove mangiare: forchetta e coltello (il colore dice se ci siete stati)
  const simbolo =
    p.tipo === "visitare"
      ? '<path d="M6 21V4h9l1 2h4v9h-6l-1-2H8v8z" fill="#fff"/>'
      : '<g fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></g>';
  const lato = scelto ? 42 : 32;
  const nome = scelto ? `<span class="pin-nome">${p.nome.replace(/[<>&]/g, "")}</span>` : "";
  return L.divIcon({
    className: "pin-posto",
    iconSize: [lato, lato],
    iconAnchor: [lato / 2, lato],
    html: `<div class="pin-goccia${scelto ? " pin-scelto" : ""}" style="--c:${colore};width:${lato}px;height:${lato}px"><svg viewBox="0 0 24 24" width="${lato * 0.5}" height="${lato * 0.5}">${simbolo}</svg></div>${nome}`,
  });
}

/**
 * Mappa di OpenStreetMap con un segnaposto per posto:
 * forchetta e coltello per mangiare, bandierina per visitare;
 * verde = ci siete stati, blu = da provare.
 */
export function MappaPosti({
  punti,
  scelto,
  onScegli,
  onSposta,
  scostamento = 0,
  inquadra = 0,
  className,
}: {
  punti: PuntoMappa[];
  scelto: string | null;
  onScegli: (id: string | null) => void;
  /** Centro della mappa quando si muove (per cercare vicino) */
  onSposta?: (c: { lat: number; lng: number }) => void;
  /** Px a destra del centro dove mettere il posto scelto (su PC la scheda copre la parte destra) */
  scostamento?: number;
  /** Ogni volta che cambia, la mappa torna a mostrare tutti i posti dall'alto */
  inquadra?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mappa = useRef<MappaLeaflet | null>(null);
  const lib = useRef<typeof import("leaflet") | null>(null);
  const segnaposti = useRef(new Map<string, Marker>());
  const prima = useRef(true);
  const [versione, setVersione] = useState(0);
  const scegli = useRef(onScegli);
  const sposta = useRef(onSposta);
  useEffect(() => {
    scegli.current = onScegli;
    sposta.current = onSposta;
  });

  // Mappa creata una volta sola
  useEffect(() => {
    let vivo = true;
    import("leaflet").then((L) => {
      if (!vivo || !box.current || mappa.current) return;
      lib.current = L;
      const m = L.map(box.current, { zoomControl: false, attributionControl: true }).setView(ITALIA, 5);
      // Mappa standard di OpenStreetMap: gratuita, senza chiave (CARTO ora chiede una chiave)
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      L.control.zoom({ position: "bottomright" }).addTo(m);
      m.on("click", () => scegli.current(null));
      m.on("moveend", () => {
        const c = m.getCenter();
        sposta.current?.({ lat: c.lat, lng: c.lng });
      });
      mappa.current = m;
      // Le dimensioni del contenitore possono arrivare dopo
      setTimeout(() => m.invalidateSize(), 120);
      setVersione((v) => v + 1);
    });
    const pins = segnaposti.current;
    const osserva = new ResizeObserver(() => mappa.current?.invalidateSize());
    if (box.current) osserva.observe(box.current);
    return () => {
      vivo = false;
      osserva.disconnect();
      mappa.current?.remove();
      mappa.current = null;
      pins.clear();
    };
  }, []);

  // Segnaposti allineati ai posti
  useEffect(() => {
    const L = lib.current;
    const m = mappa.current;
    if (!L || !m) return;
    const attuali = segnaposti.current;
    for (const [id, mk] of attuali) {
      if (!punti.some((p) => p.id === id)) {
        mk.remove();
        attuali.delete(id);
      }
    }
    for (const p of punti) {
      const ic = icona(L, p, p.id === scelto);
      const gia = attuali.get(p.id);
      if (gia) {
        gia.setLatLng([p.lat, p.lng]);
        gia.setIcon(ic);
        gia.setZIndexOffset(p.id === scelto ? 1000 : 0);
      } else {
        const mk = L.marker([p.lat, p.lng], { icon: ic, title: p.nome, zIndexOffset: p.id === scelto ? 1000 : 0 }).addTo(m);
        mk.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          scegli.current(p.id);
        });
        attuali.set(p.id, mk);
      }
    }
    // La prima volta: tutti i posti in vista
    if (prima.current && punti.length) {
      prima.current = false;
      if (punti.length === 1) m.setView([punti[0].lat, punti[0].lng], 15);
      else m.fitBounds(L.latLngBounds(punti.map((p) => [p.lat, p.lng] as [number, number])), { padding: [48, 48], maxZoom: 15 });
    }
  }, [punti, scelto, versione]);

  // Posto scelto: la mappa ci va sopra
  useEffect(() => {
    const m = mappa.current;
    const p = punti.find((x) => x.id === scelto);
    if (m && p) {
      const z = Math.max(m.getZoom(), 15);
      const punto = m.project([p.lat, p.lng], z).add([scostamento, 0]);
      m.flyTo(m.unproject(punto, z), z, { duration: 0.6 });
    }
    // solo quando cambia il posto scelto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scelto, versione]);

  // Vista dall'alto con tutti i posti
  useEffect(() => {
    const L = lib.current;
    const m = mappa.current;
    if (!inquadra || !L || !m || !punti.length) return;
    if (punti.length === 1) m.flyTo([punti[0].lat, punti[0].lng], 13, { duration: 0.6 });
    else m.flyToBounds(L.latLngBounds(punti.map((p) => [p.lat, p.lng] as [number, number])), { padding: [56, 56], maxZoom: 15, duration: 0.7 });
    // solo quando si chiede di inquadrare
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inquadra]);

  return <div ref={box} className={className} />;
}
