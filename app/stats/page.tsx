import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { departmentColor } from "@/components/house";

export default async function StatsPage() {
  await requireProfile();
  const supabase = await createSupabaseServerClient();

  const [{ data: statsRows }, { data: leaderboard }] = await Promise.all([
    supabase.rpc("get_stats"),
    supabase.rpc("advent_leaderboard"),
  ]);

  const stats = statsRows?.[0];
  const departments = Object.entries(
    (stats?.department_breakdown as Record<string, number>) ?? {}
  ).sort((a, b) => b[1] - a[1]);
  const maxDeptCount = Math.max(1, ...departments.map(([, count]) => count));
  const maxPoints = Math.max(1, ...(leaderboard ?? []).map((l: { points: number }) => l.points));

  const tiles = [
    { label: "Участников", value: stats?.participant_count ?? 0 },
    { label: "Подарков готово", value: `${stats?.pct_gifts_ready ?? 0}%` },
    { label: "Подсказок отправлено", value: stats?.hints_sent_count ?? 0 },
    { label: "Догадок сделано", value: stats?.guesses_made_count ?? 0 },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-heading text-3xl text-snow-100">Статистика</h1>

      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border border-white/10 bg-night-900/50 p-4 text-center">
            <p className="font-heading text-2xl text-gold-300">{t.value}</p>
            <p className="mt-1 text-xs text-snow-200/60">{t.label}</p>
          </div>
        ))}
      </section>

      <section className="mt-8 rounded-2xl border border-white/10 bg-night-900/50 p-6">
        <h2 className="font-heading text-xl text-gold-300">По отделам</h2>
        {departments.length === 0 ? (
          <p className="mt-3 text-sm text-snow-200/60">Пока нет данных.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-2.5">
            {departments.map(([dept, count]) => (
              <li key={dept} title={`${dept}: ${count} человек`} className="flex items-center gap-3">
                <span className="w-28 shrink-0 truncate text-sm text-snow-200/80 sm:w-36">{dept}</span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(6, (count / maxDeptCount) * 100)}%`,
                      backgroundColor: departmentColor(dept),
                    }}
                  />
                </div>
                <span className="w-8 shrink-0 text-right text-sm text-snow-200/70">{count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8 rounded-2xl border border-white/10 bg-night-900/50 p-6">
        <h2 className="font-heading text-xl text-gold-300">Топ по очкам адвента</h2>
        {!leaderboard || leaderboard.length === 0 ? (
          <p className="mt-3 text-sm text-snow-200/60">Пока никто не открыл ни одной дверцы.</p>
        ) : (
          <ol className="mt-4 flex flex-col gap-2.5">
            {leaderboard.map(
              (l: { first_name: string | null; last_name: string | null; points: number }, i: number) => (
                <li key={i} className="flex items-center gap-3">
                  <span className="w-6 shrink-0 text-sm text-snow-200/50">{i + 1}.</span>
                  <span className="w-28 shrink-0 truncate text-sm text-snow-100 sm:w-36">
                    {l.first_name} {l.last_name}
                  </span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-gold-500"
                      style={{ width: `${Math.max(6, (l.points / maxPoints) * 100)}%` }}
                    />
                  </div>
                  <span className="w-10 shrink-0 text-right text-sm text-snow-200/70">{l.points}</span>
                </li>
              )
            )}
          </ol>
        )}
      </section>
    </div>
  );
}
