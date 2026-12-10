import { NextResponse } from "next/server";
import { cerca } from "@/lib/geocodifica";

// Prova temporanea della ricerca (da togliere)
export async function GET() {
  return NextResponse.json(await cerca("Osteria da Tito", { lat: 43.7696, lng: 11.2558 }));
}
