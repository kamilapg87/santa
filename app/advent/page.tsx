import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { tashkentDecemberDay } from "@/lib/time";
import AdventCalendar from "./advent-calendar";

export default async function AdventPage() {
  await requireProfile();
  const supabase = await createSupabaseServerClient();

  const [{ data: days }, { data: progress }] = await Promise.all([
    supabase
      .from("advent_days")
      .select("day_number, type, title, content, points_value")
      .order("day_number"),
    supabase.from("advent_progress").select("day_number, completed, points_awarded, attempts"),
  ]);

  const today = tashkentDecemberDay();
  const totalPoints = (progress ?? []).reduce((sum, p) => sum + (p.points_awarded ?? 0), 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="font-heading text-3xl text-snow-100">Адвент-календарь</h1>
      <p className="mt-1 text-sm text-snow-200/70">
        {today
          ? `Сегодня ${today} декабря по времени Ташкента.`
          : "Декабрь ещё не начался — загляните 1 декабря!"}{" "}
        Ваши очки: <strong className="text-gold-300">{totalPoints}</strong>
      </p>
      <div className="mt-6">
        <AdventCalendar days={days ?? []} progress={progress ?? []} today={today} />
      </div>
    </div>
  );
}
