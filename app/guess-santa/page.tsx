import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import HintSender from "./hint-sender";
import HintsAndGuess from "./hints-and-guess";
import RevealQuestion from "./reveal-question";

type MyGame = {
  is_santa: boolean;
  has_santa: boolean;
  gift_received: boolean;
  guessed_santa_id: string | null;
  reveal_status: string | null;
  santa_name: string | null;
  guess_matched: boolean | null;
  reveal_question: boolean;
};

const section = "rounded-2xl border border-white/10 bg-night-900/50 p-6";

export default async function GuessSantaPage() {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  if (profile.role === "admin") {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="font-heading text-3xl text-snow-100">Угадай своего Санту</h1>
        <p className="mt-4 text-snow-200/75">
          Админ в игре не участвует. Проверка подсказок и просьбы о раскрытии —{" "}
          <Link href="/admin" className="text-gold-300 underline underline-offset-2">
            в админ-панели
          </Link>
          .
        </p>
      </div>
    );
  }

  const [{ data: eventState }, { data: gameRows }] = await Promise.all([
    supabase.from("event_state").select("draw_status").single(),
    supabase.rpc("get_my_game"),
  ]);
  const game = (gameRows?.[0] ?? null) as MyGame | null;
  const inGame = Boolean(game?.is_santa || game?.has_santa);

  if (!inGame) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="font-heading text-3xl text-snow-100">Угадай своего Санту</h1>
        <p className="mt-4 text-snow-200/75">
          {!profile.is_participant
            ? "Сейчас вы не участвуете в обмене подарками. Если это ошибка — напишите админу."
            : eventState?.draw_status === "run"
            ? "Жеребьёвка уже прошла, и вы в листе ожидания. Заполните анкету в профиле — админ добавит вас в игру, и здесь появится ваш подопечный."
            : "Жеребьёвка пока не проведена — загляните чуть позже 🎄"}
        </p>
      </div>
    );
  }

  const [{ data: sentHints }, { data: receivedHints }, { data: roster }, { data: myPair }] = await Promise.all([
    supabase.from("hints").select("text, status, created_at").eq("santa_id", profile.id).order("created_at"),
    supabase.rpc("get_my_hints"),
    supabase.rpc("village_map"),
    supabase.from("assignments").select("giftee_id").eq("santa_id", profile.id).maybeSingle(),
  ]);

  // В списке для догадки — все игроки, кроме вас и вашего подопечного (он точно не ваш Санта).
  const rosterOptions = ((roster ?? []) as { id: string; first_name: string | null; last_name: string | null }[])
    .filter((p) => p.id !== profile.id && p.id !== myPair?.giftee_id)
    .map((p) => ({ id: p.id, name: `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || "—" }));

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-heading text-3xl text-snow-100">Угадай своего Санту</h1>

      <details className="mt-4 rounded-2xl border border-white/10 bg-night-900/40 p-4 text-sm text-snow-200/75">
        <summary className="cursor-pointer text-snow-100">Как это работает?</summary>
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          <li>Вы — Санта для своего подопечного и можете отправить ему до 5 анонимных подсказок.</li>
          <li>Подсказки сначала проверяет админ — слишком явные (имя, отдел, внешность) не пройдут.</li>
          <li>Когда получите свой подарок, нажмите «Я получил(а) подарок» — откроется догадка.</li>
          <li>Догадка ничего не раскрывает. Узнать Санту можно, только если он сам согласится.</li>
        </ol>
      </details>

      <div className="mt-6 flex flex-col gap-8">
        {game?.is_santa && (
          <section className={section}>
            <h2 className="font-heading text-xl text-gold-300">Я — Санта: подсказки подопечному</h2>
            <p className="mt-1 text-xs text-snow-200/50">
              Автор подсказки скрыт. Намекайте на интересы, а не на себя: без имени, отдела, внешности и места, где вы
              сидите. Каждую подсказку перед отправкой проверяет админ.
            </p>
            {game.reveal_question && (
              <div className="mt-4">
                <RevealQuestion />
              </div>
            )}
            <HintSender sentHints={(sentHints ?? []) as { text: string; status: string }[]} />
          </section>
        )}

        {game?.has_santa && (
          <section className={section}>
            <h2 className="font-heading text-xl text-gold-300">Мой тайный Санта</h2>
            <HintsAndGuess
              hints={(receivedHints ?? []) as { text: string }[]}
              roster={rosterOptions}
              giftReceived={game.gift_received}
              currentGuess={game.guessed_santa_id}
              revealStatus={game.reveal_status}
              santaName={game.santa_name}
              guessMatched={game.guess_matched}
            />
          </section>
        )}
      </div>
    </div>
  );
}
