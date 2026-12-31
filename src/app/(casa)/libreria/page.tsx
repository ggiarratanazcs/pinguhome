import { createClient } from "@/lib/supabase/server";
import { getContesto } from "@/lib/sessione";
import { AppLibreria } from "@/components/libreria/app-libreria";

export const metadata = { title: "Libreria" };

export default async function PaginaLibreria() {
  const { profilo, famiglia, membri } = await getContesto();
  const supabase = await createClient();
  const { data } = await supabase.from("libri").select("*").eq("famiglia_id", famiglia.id);
  return <AppLibreria famigliaId={famiglia.id} userId={profilo.id} membri={membri} iniziali={data ?? []} />;
}
