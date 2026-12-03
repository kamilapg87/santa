import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { VillageHouse } from "@/lib/supabase/types";
import VillageMap from "./village-map";

export default async function VillagePage() {
  await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("village_map");
  const houses = (data ?? []) as VillageHouse[];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="font-heading text-3xl text-snow-100">Новогодняя деревня</h1>
      <p className="mt-1 text-sm text-snow-200/70">
        Все, кто уже играет в Тайного Санту: {houses.length}. Свет в окнах — активность в адвент-календаре 🎄
      </p>
      <div className="mt-6">
        <VillageMap houses={houses} />
      </div>

      <section className="mt-8 rounded-2xl border border-white/10 bg-night-900/50 p-6">
        <h2 className="font-heading text-xl text-gold-300">Кто уже играет ({houses.length})</h2>
        {houses.length === 0 ? (
          <p className="mt-3 text-sm text-snow-200/60">Пока никого — будьте первым!</p>
        ) : (
          <ul className="mt-4 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {houses.map((h) => (
              <li key={h.id} className="flex justify-between gap-3 border-b border-white/5 py-1">
                <span className="text-snow-100">
                  {h.first_name} {h.last_name}
                </span>
                <span className="text-snow-200/50">{h.department || "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
