import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import VillageMap from "./village-map";

export default async function VillagePage() {
  await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { data: houses } = await supabase.rpc("village_map");

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="font-heading text-3xl text-snow-100">Новогодняя деревня</h1>
      <p className="mt-1 text-sm text-snow-200/70">
        Свет в окнах и дым из трубы показывают готовность подарка — но не говорят, кто его дарит 🎄
      </p>
      <div className="mt-6">
        <VillageMap houses={houses ?? []} />
      </div>
    </div>
  );
}
