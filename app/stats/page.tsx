import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { departmentColor } from "@/components/house";

type LeaderRow = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  department: string | null;
  points: number;
  tasks_done: number;
  place: number;
};

const MEDALS: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

function LeaderLine({ row, max, mine }: { row: LeaderRow; max: number; mine: boolean }) {
  return (
    <li
      className={`flex items-center gap-3 rounded-lg px-2 py-1 ${mine ? "bg-gold-500/10 ring-1 ring-gold-500/40" : ""}`}
    >
      <span className="w-8 shrink-0 text-center text-sm text-snow-200/60">{MEDALS[row.place] ?? `${row.place}.`}</span>
      <span className="w-32 shrink-0 truncate text-sm text-snow-100 sm:w-44" title={row.department ?? undefined}>
        {row.first_name} {row.last_name}
        {mine && <span className="ml-1 text-xs text-gold-300">(вы)</span>}
      </span>
      <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/5">
        <div
          className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-300"
          style={{ width: `${Math.max(4, (row.points / max) * 100)}%` }}
        />
      </div>
      <span className="w-20 shrink-0 text-right text-sm text-snow-200/70">
        {row.points} <span className="text-xs text-snow-200/40">· {row.tasks_done} 🎁</span>
      </span>
    </li>
  );
}

export default async function StatsPage() {
  const me = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const [{ data: statsRows }, { data: leaderboard }, { data: publicRows }] = await Promise.all([
    supabase.rpc("get_stats"),
    supabase.rpc("advent_leaderboard"),
    supabase.rpc("get_public_stats"),
  ]);

  const stats = statsRows?.[0];
  // Только агрегаты: ни имён, ни пар (см. get_public_stats() в 0013).
  const pub = publicRows?.[0] as
    | {
        pairs_total: number;
        notified: number;
        confirmed: number;
        gifts_given: number;
        advent_submissions: number;
        advent_participants: number;
        advent_comments: number;
        chat_messages: number;
      }
    | undefined;
  const funnel = pub
    ? [
        { label: "Получили уведомление", value: pub.notified },
        { label: "Подтвердили", value: pub.confirmed },
        { label: "Подарок вручён", value: pub.gifts_given },
      ]
    : [];
  const departments = Object.entries(
    (stats?.department_breakdown as Record<string, number>) ?? {}
  ).sort((a, b) => b[1] - a[1]);
  const maxDeptCount = Math.max(1, ...departments.map(([, count]) => count));
  const board = (leaderboard ?? []) as LeaderRow[];
  const top = board.filter((l) => l.place <= 20);
  const myRow = board.find((l) => l.user_id === me.id);
  const maxPoints = Math.max(1, ...board.map((l) => l.points));

  const tiles = [
    { label: "Участников", value: stats?.participant_count ?? 0 },
    { label: "Подарков готово", value: `${stats?.pct_gifts_ready ?? 0}%` },
    { label: "Подсказок отправлено", value: stats?.hints_sent_count ?? 0 },
    { label: "Догадок сделано", value: stats?.guesses_made_count ?? 0 },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-heading text-3xl text-snow-100">Статистика</h1>
      <p className="mt-1 text-sm text-snow-200/70">
        Общие цифры для всех участников — без имён и без пар, тайна Сант не раскрывается.
      </p>

      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border border-white/10 bg-night-900/50 p-4 text-center">
            <p className="font-heading text-2xl text-gold-300">{t.value}</p>
            <p className="mt-1 text-xs text-snow-200/60">{t.label}</p>
          </div>
        ))}
      </section>

      {pub && pub.pairs_total > 0 && (
        <section className="mt-8 rounded-2xl border border-white/10 bg-night-900/50 p-6">
          <h2 className="font-heading text-xl text-gold-300">Вручение подарков</h2>
          <p className="mt-1 text-xs text-snow-200/50">Из {pub.pairs_total} пар</p>
          <ul className="mt-4 flex flex-col gap-2.5">
            {funnel.map((f) => (
              <li key={f.label} title={`${f.label}: ${f.value} из ${pub.pairs_total}`} className="flex items-center gap-3">
                <span className="w-40 shrink-0 text-sm text-snow-200/80 sm:w-48">{f.label}</span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full bg-pine-600"
                    style={{ width: `${f.value === 0 ? 0 : Math.max(4, (f.value / pub.pairs_total) * 100)}%` }}
                  />
                </div>
                <span className="w-14 shrink-0 text-right text-sm text-snow-200/70">
                  {f.value}/{pub.pairs_total}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pub && (
        <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Выполнений адвента", value: pub.advent_submissions },
            { label: "Участвуют в адвенте", value: pub.advent_participants },
            { label: "Комментариев", value: pub.advent_comments },
            { label: "Сообщений в чате", value: pub.chat_messages },
          ].map((t) => (
            <div key={t.label} className="rounded-xl border border-white/10 bg-night-900/50 p-4 text-center">
              <p className="font-heading text-2xl text-gold-300">{t.value}</p>
              <p className="mt-1 text-xs text-snow-200/60">{t.label}</p>
            </div>
          ))}
        </section>
      )}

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
        <p className="mt-1 text-xs text-snow-200/50">
          Очки за выполненные задания. При равенстве — общее место, выше тот, кто успел раньше. 🎁 — заданий выполнено.
        </p>
        {top.length === 0 ? (
          <p className="mt-3 text-sm text-snow-200/60">Пока никто не открыл ни одной дверцы — станьте первым! 🎄</p>
        ) : (
          <ol className="mt-4 flex flex-col gap-1.5">
            {top.map((l) => (
              <LeaderLine key={l.user_id} row={l} max={maxPoints} mine={l.user_id === me.id} />
            ))}
          </ol>
        )}
        {myRow && myRow.place > 20 && (
          <ol className="mt-3 border-t border-white/10 pt-3">
            <LeaderLine row={myRow} max={maxPoints} mine />
          </ol>
        )}
        {!myRow && me.role !== "admin" && top.length > 0 && (
          <p className="mt-3 text-xs text-snow-200/50">Выполните задание в адвенте, чтобы попасть в топ.</p>
        )}
      </section>
    </div>
  );
}
