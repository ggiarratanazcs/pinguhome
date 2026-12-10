import { createClient } from "@/lib/supabase/server";
import { getContesto } from "@/lib/sessione";
import { AppPosti } from "@/components/posti/app-posti";

export const metadata = { title: "Posti" };

export default async function PaginaPosti() {
  const { profilo, famiglia, membri } = await getContesto();
  const supabase = await createClient();
  const [{ data: posti }, { data: visite }] = await Promise.all([
    supabase.from("posti").select("*").eq("famiglia_id", famiglia.id),
    supabase.from("visite").select("*").eq("famiglia_id", famiglia.id),
  ]);
  return <AppPosti famigliaId={famiglia.id} userId={profilo.id} membri={membri} iniziali={{ posti: posti ?? [], visite: visite ?? [] }} />;
}
