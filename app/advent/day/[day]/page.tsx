import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdventCalendar, getAdventTask, getAdventTasks, getDayFeed, parseDayParam } from "@/lib/advent-server";
import { DAY_STATE_LABELS, SUBMISSION_TYPE_LABELS, formatTaskDate, pluralize } from "@/lib/advent";
import MySubmissionPanel from "@/components/advent/my-submission-panel";
import PostCard from "@/components/advent/post-card";

export default async function AdventDayPage({
  params,
  searchParams,
}: {
  params: Promise<{ day: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireProfile();
  const day = parseDayParam((await params).day);
  if (day === null) notFound();
  const startInForm = (await searchParams).do === "1";

  const supabase = await createSupabaseServerClient();
  const [task, feed, allTasks] = await Promise.all([
    getAdventTask(supabase, day),
    getDayFeed(supabase, day),
    getAdventTasks(supabase),
  ]);
  if (!task) {
    // Задание существует, но его текст ещё закрыт (позже, чем завтра).
    const cell = (await getAdventCalendar(supabase)).find((c) => c.day_number === day);
    if (!cell) notFound();
    return (
      <div className="rounded-2xl border border-white/10 bg-night-900/50 p-8 text-center">
        <h1 data-no-candy className="font-heading text-2xl text-snow-100">{formatTaskDate(cell.task_date)} 🔒</h1>
        <p className="mt-2 text-sm text-snow-200/70">
          Задание пока секрет — его можно будет прочитать с {formatTaskDate(cell.open_from)}.
        </p>
        <Link href="/advent" className="mt-4 inline-block text-sm text-gold-300 hover:text-gold-400">
          ← К календарю
        </Link>
      </div>
    );
  }

  const mine = feed.find((p) => p.user_id === profile.id) ?? null;
  const index = allTasks.findIndex((t) => t.day_number === day);
  const prev = index > 0 ? allTasks[index - 1] : null;
  const next = index >= 0 && index < allTasks.length - 1 ? allTasks[index + 1] : null;
  const isAdmin = profile.role === "admin";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-2 text-sm">
        <Link href="/advent" className="text-snow-200/70 hover:text-gold-300">
          ← Все дни
        </Link>
        <div className="flex gap-3">
          {prev && (
            <Link href={`/advent/day/${prev.day_number}`} className="text-snow-200/70 hover:text-gold-300">
              ‹ {formatTaskDate(prev.task_date)}
            </Link>
          )}
          {next && (
            <Link href={`/advent/day/${next.day_number}`} className="text-snow-200/70 hover:text-gold-300">
              {formatTaskDate(next.task_date)} ›
            </Link>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-gold-500/30 bg-night-900/60 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wide">
          <span className="rounded-full bg-cranberry-600/70 px-3 py-1 text-snow-100">{formatTaskDate(task.task_date)}</span>
          <span className="rounded-full border border-white/10 px-3 py-1 text-snow-200/70">
            {DAY_STATE_LABELS[task.state]}
          </span>
          <span className="rounded-full border border-white/10 px-3 py-1 text-snow-200/70">
            {SUBMISSION_TYPE_LABELS[task.submission_type]}
          </span>
        </div>
        <h1 data-no-candy className="mt-3 font-heading text-2xl text-gold-300 sm:text-3xl">{task.title}</h1>
        <p className="mt-3 whitespace-pre-wrap text-snow-200/85">{task.content}</p>
        {task.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={task.imageUrl}
            alt={`Иллюстрация к заданию «${task.title}»`}
            className="mt-4 max-h-72 w-full rounded-xl border border-white/10 object-cover"
          />
        )}
      </section>

      <section id="my" className="scroll-mt-24 rounded-2xl border border-white/10 bg-night-900/50 p-5 sm:p-6">
        <h2 className="mb-4 font-heading text-xl text-gold-300">Моё выполнение</h2>
        <MySubmissionPanel
          day={day}
          userId={profile.id}
          state={task.state}
          submissionType={task.submission_type}
          mine={mine}
          startInForm={startInForm}
        />
      </section>

      <section aria-labelledby="feed-title" className="flex flex-col gap-4">
        <h2 id="feed-title" className="font-heading text-xl text-snow-100">
          Выполнения участников{" "}
          <span className="text-base text-snow-200/50">
            · {feed.length} {pluralize(feed.length, "выполнение", "выполнения", "выполнений")}
          </span>
        </h2>
        {feed.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-snow-200/60">
            {task.state === "future"
              ? "Публикации появятся, когда задание откроется ❄"
              : "Пока никто не выполнил это задание — станьте первым! 🎄"}
          </p>
        ) : (
          feed.map((post) => <PostCard key={post.id} post={post} viewerId={profile.id} isAdmin={isAdmin} />)
        )}
      </section>
    </div>
  );
}
