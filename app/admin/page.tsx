import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import DrawControls from "./draw-controls";

export default async function AdminPage() {
  const admin = await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const [{ data: eventState }, { data: participants }, { data: pairs }, { data: statsRows }] =
    await Promise.all([
      supabase.from("event_state").select("*").single(),
      supabase
        .from("profiles")
        .select("id, first_name, last_name, department, role, is_participant, is_active")
        .order("last_name"),
      supabase.from("assignments").select("santa_id, giftee_id, status"),
      supabase.rpc("get_stats"),
    ]);

  const pool = (participants ?? []).filter((p) => p.is_participant && p.is_active);
  const nameById = new Map(
    (participants ?? []).map((p) => [p.id, `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || "—"])
  );
  const statusLabel: Record<string, string> = {
    not_started: "не начато",
    bought: "куплен",
    wrapped: "упакован",
    ready: "готов",
  };
  const stats = statsRows?.[0];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-heading text-3xl text-snow-100">Админ-панель</h1>
      <p className="mt-1 text-sm text-snow-200/70">Вы вошли как {admin.email}</p>

      <section className="mt-8 rounded-2xl border border-white/10 bg-night-900/50 p-6">
        <h2 className="font-heading text-xl text-gold-300">Жеребьёвка</h2>
        <p className="mt-2 text-sm text-snow-200/75">
          Статус: <strong>{eventState?.draw_status === "run" ? "проведена" : "не проведена"}</strong>
          {eventState?.santas_revealed ? " · Санты раскрыты" : ""}
        </p>
        <p className="mt-1 text-sm text-snow-200/75">Участников в пуле: {pool.length}</p>
        <DrawControls
          canRun={pool.length >= 3}
          drawStatus={(eventState?.draw_status as "not_run" | "run") ?? "not_run"}
          revealed={eventState?.santas_revealed ?? false}
        />
        <p className="mt-3 text-xs text-snow-200/50">
          Пары не показываются даже здесь, пока вы не нажмёте «Раскрыть всех Сант».
        </p>
      </section>

      {stats && (
        <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Участников", stats.participant_count],
            ["Подарков готово", `${stats.pct_gifts_ready}%`],
            ["Подсказок отправлено", stats.hints_sent_count],
            ["Догадок сделано", stats.guesses_made_count],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-xl border border-white/10 bg-night-900/50 p-4 text-center">
              <p className="font-heading text-2xl text-gold-300">{value}</p>
              <p className="mt-1 text-xs text-snow-200/60">{label}</p>
            </div>
          ))}
        </section>
      )}

      <section className="mt-8 rounded-2xl border border-white/10 bg-night-900/50 p-6">
        <h2 className="font-heading text-xl text-gold-300">Участники ({(participants ?? []).length})</h2>
        <ul className="mt-4 max-h-96 divide-y divide-white/5 overflow-y-auto text-sm">
          {(participants ?? []).map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                {p.first_name || "—"} {p.last_name || ""} {p.role === "admin" && "👑"}
                {!p.is_participant && <span className="ml-2 text-xs text-snow-200/50">(не участвует)</span>}
              </span>
              <span className="text-snow-200/60">{p.department || "—"}</span>
            </li>
          ))}
        </ul>
      </section>

      {eventState?.santas_revealed && (
        <section className="mt-8 rounded-2xl border border-cranberry-500/30 bg-night-900/50 p-6">
          <h2 className="font-heading text-xl text-cranberry-400">Пары (раскрыто)</h2>
          <ul className="mt-4 divide-y divide-white/5 text-sm">
            {(pairs ?? []).map((pair) => (
              <li key={`${pair.santa_id}-${pair.giftee_id}`} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {nameById.get(pair.santa_id)} → {nameById.get(pair.giftee_id)}
                </span>
                <span className="text-snow-200/60">{statusLabel[pair.status] ?? pair.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
