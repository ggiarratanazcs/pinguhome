import { NextResponse } from "next/server";
import { cercaLibri } from "@/lib/ricerca-libri";
export const dynamic = "force-dynamic";
/** Prova temporanea: ricerca fissa, senza dati della casa */
export async function GET() {
  return NextResponse.json(await cercaLibri("il nome della rosa eco"));
}
