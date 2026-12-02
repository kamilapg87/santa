import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import HintSender from "./hint-sender";
import HintsAndGuess from "./hints-and-guess";
import RevealResult from "./reveal-result";

export default async function GuessSantaPage() {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const [
    { data: eventState },
    { data: sentHints },
    { data: receivedHints },
    { data: myGuess },
    { data: roster },
  ] = await Promise.all([
    supabase.from("event_state").select("draw_status, santas_revealed").single(),
    supabase.from("hints").select("text, created_at").eq("santa_id", profile.id).order("created_at"),
    supabase.rpc("get_my_hints"),
    supabase.from("guesses").select("guessed_santa_id").eq("giftee_id", profile.id).maybeSingle(),
    supabase.rpc("village_map"),
  ]);

  const drawDone = eventState?.draw_status === "run";
  const revealed = eventState?.santas_revealed ?? false;

  let result: { real_santa_name: string; matched: boolean } | null = null;
  if (revealed) {
    const { data } = await supabase.rpc("get_my_result");
    result = data?.[0] ?? null;
  }

  const rosterOptions = (roster ?? [])
    .filter((p: { id: string }) => p.id !== profile.id)
    .map((p: { id: string; first_name: string | null; last_name: string | null }) => ({
      id: p.id,
      name: `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || "—",
    }));

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-heading text-3xl text-snow-100">Угадай своего Санту</h1>

      {!drawDone ? (
        <p className="mt-4 text-snow-200/75">Жеребьёвка пока не проведена.</p>
      ) : revealed ? (
        <RevealResult result={result} />
      ) : (
        <div className="mt-6 flex flex-col gap-8">
          <section className="rounded-2xl border border-white/10 bg-night-900/50 p-6">
            <h2 className="font-heading text-xl text-gold-300">Подсказки для подопечного</h2>
            <p className="mt-1 text-xs text-snow-200/50">
              Отправлено: {sentHints?.length ?? 0} / 5. Автор подсказки не виден получателю.
            </p>
            <HintSender sentCount={sentHints?.length ?? 0} sentHints={sentHints ?? []} />
          </section>

          <section className="rounded-2xl border border-white/10 bg-night-900/50 p-6">
            <h2 className="font-heading text-xl text-gold-300">Подсказки от вашего Санты</h2>
            <p className="mt-1 text-xs text-snow-200/50">
              Сделайте догадку — её можно менять до раскрытия всех Сант.
            </p>
            <HintsAndGuess
              hints={receivedHints ?? []}
              roster={rosterOptions}
              currentGuess={myGuess?.guessed_santa_id ?? null}
            />
          </section>
        </div>
      )}
    </div>
  );
}
