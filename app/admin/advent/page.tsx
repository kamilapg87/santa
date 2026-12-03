import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getDayCounts, signImageUrls } from "@/lib/advent-server";
import { DAY_STATE_LABELS, adventDayState, type SubmissionType } from "@/lib/advent";
import TaskEditor from "./task-editor";

type AdminDayRow = {
  day_number: number;
  type: "task" | "riddle";
  title: string;
  content: string;
  submission_type: SubmissionType;
  image_path: string | null;
  task_date: string;
  visible_from: string | null;
  is_active: boolean;
};

export default async function AdminAdventPage() {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  // RLS отдаёт админу и скрытые дни (advent_days_select_active_or_admin).
  const [{ data }, counts] = await Promise.all([
    supabase
      .from("advent_days")
      .select("day_number, type, title, content, submission_type, image_path, task_date, visible_from, is_active")
      .order("day_number"),
    getDayCounts(supabase),
  ]);
  const days = (data ?? []) as AdminDayRow[];
  const urls = await signImageUrls(
    supabase,
    days.map((d) => d.image_path).filter((p): p is string => Boolean(p))
  );
  const existing = new Set(days.map((d) => d.day_number));
  const freeDays = Array.from({ length: 31 }, (_, i) => i + 1).filter((d) => !existing.has(d));
  const totalPosts = [...counts.values()].reduce((a, b) => a + b, 0);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link href="/admin" className="text-sm text-snow-200/70 hover:text-gold-300">
        ← Админ-панель
      </Link>
      <h1 className="mt-2 font-heading text-3xl text-snow-100">Задания адвента</h1>
      <p className="mt-1 text-sm text-snow-200/70">
        Активных: {days.filter((d) => d.is_active).length} · публикаций всего: {totalPosts}. Неподходящие публикации и
        комментарии удаляются прямо в ленте дня — у админа там есть кнопка «Удалить 🛡️».
      </p>

      {freeDays.length > 0 && (
        <section className="mt-6 rounded-2xl border border-gold-500/30 bg-night-900/50 p-5">
          <h2 className="font-heading text-lg text-gold-300">Новое задание</h2>
          <div className="mt-3">
            <TaskEditor task={null} imageUrl={null} freeDays={freeDays} />
          </div>
        </section>
      )}

      <ul className="mt-6 flex flex-col gap-3">
        {days.map((d) => {
          const count = counts.get(d.day_number) ?? 0;
          return (
            <li key={d.day_number}>
              <details className="rounded-2xl border border-white/10 bg-night-900/50 p-4 sm:p-5">
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-heading text-lg text-gold-300">{d.day_number}</span>
                  <span className={d.is_active ? "text-snow-100" : "text-snow-200/40 line-through"}>{d.title}</span>
                  <span className="text-xs text-snow-200/50">
                    {d.is_active ? DAY_STATE_LABELS[adventDayState(d.task_date)] : "скрыт"}
                    {d.type === "riddle" && " · загадка (старый формат)"} · публикаций: {count}
                  </span>
                  {d.is_active && (
                    <Link
                      href={`/advent/day/${d.day_number}`}
                      className="ml-auto text-xs text-snow-200/60 hover:text-gold-300"
                    >
                      Открыть ленту →
                    </Link>
                  )}
                </summary>
                <div className="mt-4">
                  {d.type === "riddle" && (
                    <p className="mb-3 text-xs text-cranberry-400">
                      Сохранение превратит загадку в обычное задание с публикацией.
                    </p>
                  )}
                  <TaskEditor
                    task={d}
                    imageUrl={d.image_path ? (urls.get(d.image_path) ?? null) : null}
                  />
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
