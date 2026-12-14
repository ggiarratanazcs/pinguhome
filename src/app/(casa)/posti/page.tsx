import { createClient } from "@/lib/supabase/server";
import { getContesto } from "@/lib/sessione";
import { AppPosti } from "@/components/posti/app-posti";

export const metadata = { title: "Posti" };

export default async function PaginaPosti() {
  const { profilo, famiglia, membri } = await getContesto();
  const supabase = await createClient();
  const [{ data: posti }, { data: visite }, { data: colori }] = await Promise.all([
    supabase.from("posti").select("*").eq("famiglia_id", famiglia.id),
    supabase.from("visite").select("*").eq("famiglia_id", famiglia.id),
    supabase.from("profili").select("id, colore_posti").in("id", membri.map((m) => m.id)),
  ]);
  const coloriPosti = Object.fromEntries((colori ?? []).filter((c) => c.colore_posti).map((c) => [c.id, c.colore_posti as string]));
  return (
    <AppPosti
      famigliaId={famiglia.id}
      userId={profilo.id}
      membri={membri}
      coloriPosti={coloriPosti}
      iniziali={{ posti: posti ?? [], visite: visite ?? [] }}
    />
  );
}
