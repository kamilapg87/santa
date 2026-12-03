import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdventTasks, getChatMessages, getDayCounts, getMySubmissionDays } from "@/lib/advent-server";
import { DAY_STATE_LABELS, formatTaskDate, pluralize } from "@/lib/advent";
import GeneralChat from "@/components/advent/general-chat";

export default async function AdventChatPage() {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const [messages, tasks, counts, myDays] = await Promise.all([
    getChatMessages(supabase),
    getAdventTasks(supabase),
    getDayCounts(supabase),
    getMySubmissionDays(supabase, profile.id),
  ]);

  // Открытые дни — от свежих к старым; будущие — отдельным списком в конце.
  const opened = tasks.filter((t) => t.state !== "future").reverse();
  const upcoming = tasks.filter((t) => t.state === "future");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-3xl text-snow-100">Общий чат адвента</h1>
        <p className="mt-1 text-sm text-snow-200/70">
          Болтайте с коллегами в любое время, а ниже — обсуждения заданий по дням: выполнения участников, реакции и
          комментарии.
        </p>
      </div>

      <GeneralChat messages={messages} viewerId={profile.id} isAdmin={profile.role === "admin"} />

      <h2 className="mt-2 font-heading text-2xl text-snow-100">Обсуждения по дням</h2>

      {opened.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-snow-200/60">
          Обсуждения заданий появятся с первым заданием{upcoming[0] ? ` — ${formatTaskDate(upcoming[0].task_date)}` : ""}. А пока — пишите в болталку выше ✨
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {opened.map((t) => {
            const count = counts.get(t.day_number) ?? 0;
            return (
              <li key={t.day_number}>
                <Link
                  href={`/advent/day/${t.day_number}`}
                  className={`flex items-start gap-4 rounded-2xl border bg-night-900/50 p-4 transition-colors hover:border-gold-400/60 sm:p-5 ${
                    t.state === "today" ? "border-gold-500/50" : "border-white/10"
                  }`}
                >
                  <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-cranberry-600/60 text-snow-100">
                    <span className="font-heading text-xl leading-none">{t.day_number}</span>
                    <span className="text-[10px] uppercase">дек</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-snow-100">{t.title}</span>
                      {(t.state === "today" || t.state === "yesterday") && (
                        <span className="rounded-full bg-gold-500/15 px-2 py-0.5 text-[11px] text-gold-300">
                          {DAY_STATE_LABELS[t.state]}
                        </span>
                      )}
                      {myDays.has(t.day_number) && <span className="text-xs text-pine-600">✓ вы выполнили</span>}
                    </span>
                    <span className="mt-1 line-clamp-2 block text-sm text-snow-200/70">{t.content}</span>
                    <span className="mt-2 block text-xs text-snow-200/50">
                      {count} {pluralize(count, "выполнение", "выполнения", "выполнений")}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {upcoming.length > 0 && (
        <details className="rounded-2xl border border-white/10 bg-night-900/40 p-4 sm:p-5">
          <summary className="cursor-pointer text-sm text-snow-200/80">
            Скоро откроются · {upcoming.length} {pluralize(upcoming.length, "день", "дня", "дней")}
          </summary>
          <ul className="mt-3 divide-y divide-white/5 text-sm">
            {upcoming.map((t) => (
              <li key={t.day_number}>
                <Link
                  href={`/advent/day/${t.day_number}`}
                  className="flex justify-between gap-3 py-2 text-snow-200/70 hover:text-gold-300"
                >
                  <span>{t.title}</span>
                  <span className="shrink-0 text-snow-200/40">{formatTaskDate(t.task_date)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
