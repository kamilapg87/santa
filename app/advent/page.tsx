import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdventCalendar, getAdventTasks, getDayCounts, getMySubmissionDays } from "@/lib/advent-server";
import { adventDayState, formatTaskDate } from "@/lib/advent";
import { tashkentDateKey } from "@/lib/time";
import AdventCalendar from "./advent-calendar";
import DayDiscussions from "@/components/advent/day-discussions";

export default async function AdventPage() {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const [calendar, tasks, counts, myDays, { data: progress }] = await Promise.all([
    getAdventCalendar(supabase),
    getAdventTasks(supabase),
    getDayCounts(supabase),
    getMySubmissionDays(supabase, profile.id),
    supabase.from("advent_progress").select("points_awarded").eq("user_id", profile.id),
  ]);

  const today = tashkentDateKey();
  const taskByDay = new Map(tasks.map((t) => [t.day_number, t]));
  const totalPoints = (progress ?? []).reduce((sum, p) => sum + (p.points_awarded ?? 0), 0);
  const first = calendar[0];
  const last = calendar[calendar.length - 1];

  let intro: string;
  if (!first) intro = "Задания скоро появятся.";
  else if (today < first.task_date) intro = `Адвент стартует ${formatTaskDate(first.task_date)}.`;
  else if (today > last.task_date) intro = "Адвент завершён — спасибо всем! Публикации и обсуждения остаются открытыми.";
  else intro = `Сегодня ${formatTaskDate(today)} по времени Ташкента.`;

  return (
    <div>
      <h1 className="font-heading text-3xl text-snow-100">Адвент-календарь</h1>
      <p className="mt-1 text-sm text-snow-200/70">
        {first && last && `${formatTaskDate(first.task_date)} — ${formatTaskDate(last.task_date)}. `}
        {intro} Задание обычно можно прочитать накануне, выполнить — в свой день или на следующий. Выполнено:{" "}
        <strong className="text-gold-300">{myDays.size}</strong> из {calendar.length} · очки:{" "}
        <strong className="text-gold-300">{totalPoints}</strong>
      </p>
      <div className="mt-6">
        {calendar.length === 0 ? (
          <p className="rounded-2xl border border-white/10 bg-night-900/50 p-6 text-sm text-snow-200/70">
            Эльфы ещё раскладывают задания по дверцам — загляните чуть позже 🎄
          </p>
        ) : (
          <AdventCalendar
            tasks={calendar.map((cell) => {
              const t = taskByDay.get(cell.day_number);
              return {
                day_number: cell.day_number,
                task_date: cell.task_date,
                open_from: cell.open_from,
                locked: !t,
                title: t?.title ?? "",
                content: t?.content ?? "",
                submission_type: t?.submission_type ?? "text",
                state: t?.state ?? adventDayState(cell.task_date),
                count: counts.get(cell.day_number) ?? 0,
                done: myDays.has(cell.day_number),
              };
            })}
          />
        )}
      </div>
      {calendar.length > 0 && (
        <div className="mt-10">
          <DayDiscussions tasks={tasks} counts={counts} myDays={myDays} />
        </div>
      )}
    </div>
  );
}
