import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { DeliveryStatus } from "@/lib/delivery";
import ActionButton from "./action-button";
import DeliveryStatusSelect from "./delivery-status-select";
import DrawControls from "./draw-controls";
import LateJoinForm from "./late-join-form";
import { askSanta, removeFromGame, returnToGame, revealSanta, reviewHint } from "./actions";

const card = "mt-8 rounded-2xl border border-white/10 bg-night-900/50 p-6";

const GIFT_STATUS: Record<string, string> = {
  not_started: "не начато",
  bought: "куплен",
  wrapped: "упакован",
  ready: "готов",
};

const HINT_STATUS: Record<string, string> = {
  pending: "⏳ на проверке",
  approved: "✓ одобрена",
  rejected: "✗ отклонена",
};

const REVEAL_STATUS: Record<string, string> = {
  requested: "Подопечный просит раскрыть Санту",
  asked: "Ждём ответа Санты",
  agreed: "Санта согласен раскрыться",
  declined: "Санта отказался — остаётся тайным",
  revealed: "Раскрыт",
};

function dateTime(iso: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Tashkent",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export default async function AdminPage() {
  const admin = await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const [
    { data: eventState },
    { data: participants },
    { data: pairRows },
    { data: statsRows },
    { data: hints },
    { data: guesses },
    { data: requests },
    { data: publicStatsRows },
  ] = await Promise.all([
    supabase.from("event_state").select("*").single(),
    supabase
      .from("profiles")
      .select(
        "id, email, first_name, last_name, department, wishes, dont_gift, message_to_santa, role, is_participant, is_active, created_at"
      )
      .order("last_name"),
    supabase
      .from("assignments")
      .select("id, santa_id, giftee_id, status, delivery_status, draw_generation, revealed_at"),
    supabase.rpc("get_stats"),
    supabase.from("hints").select("id, santa_id, giftee_id, text, status, created_at").order("created_at"),
    supabase.from("guesses").select("giftee_id, guessed_santa_id, draw_generation"),
    supabase.from("reveal_requests").select("id, assignment_id, status, created_at, updated_at").order("created_at"),
    supabase.rpc("get_public_stats"),
  ]);

  const generation = eventState?.draw_generation;
  const pairs = (pairRows ?? []).filter((p) => p.draw_generation === generation);
  const delivery = publicStatsRows?.[0] as
    | { pairs_total: number; notified: number; confirmed: number; gifts_given: number }
    | undefined;
  const stats = statsRows?.[0];

  const all = participants ?? [];
  const profileById = new Map(all.map((p) => [p.id, p]));
  const nameOf = (id: string) => {
    const p = profileById.get(id);
    return p ? `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || p.email : "—";
  };
  const pool = all.filter((p) => p.is_participant && p.is_active);
  const isComplete = (p: (typeof all)[number]) => Boolean(p.first_name && p.last_name && p.department);

  const drawRun = eventState?.draw_status === "run";
  const inPairs = new Set(pairs.flatMap((p) => [p.santa_id, p.giftee_id]));
  const waiting = drawRun ? pool.filter((p) => !inPairs.has(p.id)) : [];
  const canSplice = pairs.some((p) => p.status === "not_started" && p.delivery_status === "none" && !p.revealed_at);
  const anyRevealed = pairs.some((p) => p.revealed_at);

  /** Текст подтверждения для «Исключить из игры» — что именно произойдёт. */
  const removeConfirm = (id: string) => {
    const incoming = pairs.find((p) => p.giftee_id === id);
    const outgoing = pairs.find((p) => p.santa_id === id);
    const base = `Исключить ${nameOf(id)} из игры?`;
    if (!incoming || !outgoing) return `${base} Человек пропадёт из списка участников и жеребьёвки.`;
    const started =
      incoming.status !== "not_started" ? ` Внимание: ${nameOf(incoming.santa_id)} уже отметил(а) подарок как «${GIFT_STATUS[incoming.status]}».` : "";
    return `${base} Его Санта ${nameOf(incoming.santa_id)} будет дарить ${nameOf(outgoing.giftee_id)} (получит уведомление о новом подопечном).${started} Подсказки этой цепочки удалятся.`;
  };

  const pendingHints = (hints ?? []).filter((h) => h.status === "pending");
  const hintsByPair = new Map<string, NonNullable<typeof hints>>();
  for (const h of hints ?? []) {
    const key = `${h.santa_id}:${h.giftee_id}`;
    hintsByPair.set(key, [...(hintsByPair.get(key) ?? []), h]);
  }
  const guessByGiftee = new Map((guesses ?? []).map((g) => [g.giftee_id, g.guessed_santa_id]));
  const pairById = new Map(pairs.map((p) => [p.id, p]));
  const activeRequests = (requests ?? []).filter((r) => pairById.has(r.assignment_id));
  const requestByPair = new Map(activeRequests.map((r) => [r.assignment_id, r]));
  const openRequests = activeRequests.filter((r) => r.status !== "revealed" && r.status !== "declined");

  // Всё, что стоит проверить глазами.
  const issues: string[] = [];
  if (pendingHints.length) issues.push(`Подсказок ждут проверки: ${pendingHints.length} — см. ниже`);
  const actionable = activeRequests.filter((r) => r.status === "requested" || r.status === "agreed");
  if (actionable.length) issues.push(`Просьбы о раскрытии ждут вашего действия: ${actionable.length}`);
  if (waiting.length) issues.push(`В листе ожидания: ${waiting.length} — добавьте их в игру`);
  for (const p of pool) {
    if (!isComplete(p)) issues.push(`${nameOf(p.id)} (${p.email}): анкета не заполнена`);
    else if (!p.wishes?.trim()) issues.push(`${nameOf(p.id)}: не указаны пожелания к подарку`);
  }
  for (const pair of pairs) {
    for (const id of [pair.santa_id, pair.giftee_id]) {
      const p = profileById.get(id);
      if (!p) continue;
      if (p.role === "admin") issues.push(`${nameOf(id)}: администратор попал в пару`);
      else if (!p.is_active || !p.is_participant) issues.push(`${nameOf(id)}: в паре, но отключён или не участвует`);
    }
  }
  if (drawRun && pool.length && !waiting.length && pairs.length !== inPairs.size) {
    issues.push("Пары не образуют замкнутый круг — проверьте жеребьёвку");
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-heading text-3xl text-snow-100">Админ-панель</h1>
      <p className="mt-1 text-sm text-snow-200/70">
        Вы вошли как {admin.email}. Админ в обмене подарками не участвует и видит всё — чтобы вовремя заметить ошибку.
      </p>

      <section
        className={`mt-8 rounded-2xl border p-6 ${
          issues.length ? "border-cranberry-500/40 bg-cranberry-500/10" : "border-pine-600/40 bg-night-900/50"
        }`}
      >
        <h2 className="font-heading text-xl text-gold-300">
          {issues.length ? `Что проверить (${issues.length})` : "Всё в порядке ✓"}
        </h2>
        {issues.length > 0 ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-snow-100">
            {issues.map((issue, i) => (
              <li key={i}>{issue}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-snow-200/70">Анкеты заполнены, пары без ошибок, очередей нет.</p>
        )}
      </section>

      <section className={card}>
        <h2 className="font-heading text-xl text-gold-300">Жеребьёвка</h2>
        <p className="mt-2 text-sm text-snow-200/75">
          Статус: <strong>{drawRun ? "проведена" : "не проведена"}</strong> · участников в пуле: {pool.length}
          {drawRun && ` · пар: ${pairs.length}`}
        </p>
        <DrawControls
          poolSize={pool.length}
          drawStatus={drawRun ? "run" : "not_run"}
          anyRevealed={anyRevealed}
        />
        <p className="mt-3 text-xs text-snow-200/50">
          Жеребьёвка строит один общий круг: каждый дарит одному и получает от одного. Игрок видит только своего
          подопечного и его анкету. Санту раскрывают по одному — по просьбе подопечного и с согласия Санты.
        </p>
      </section>

      {waiting.length > 0 && (
        <section className={`${card} border-gold-500/40`}>
          <h2 className="font-heading text-xl text-gold-300">Лист ожидания ({waiting.length})</h2>
          <p className="mt-1 text-xs text-snow-200/60">
            Зарегистрировались после жеребьёвки. Пока их не добавят, они могут заполнять анкету.
          </p>
          <LateJoinForm
            canSplice={canSplice}
            people={waiting.map((p) => ({
              id: p.id,
              name: nameOf(p.id),
              department: p.department,
              ready: isComplete(p),
            }))}
          />
        </section>
      )}

      {pendingHints.length > 0 && (
        <section className={card}>
          <h2 className="font-heading text-xl text-gold-300">Подсказки на проверке ({pendingHints.length})</h2>
          <p className="mt-1 text-xs text-snow-200/60">
            Пропускайте намёки на интересы. Отклоняйте всё, что выдаёт Санту: внешность, где сидит, проект, общие
            истории.
          </p>
          <ul className="mt-4 divide-y divide-white/5 text-sm">
            {pendingHints.map((h) => (
              <li key={h.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-snow-100">«{h.text}»</p>
                  <p className="mt-0.5 text-xs text-snow-200/50">
                    {nameOf(h.santa_id)} → {nameOf(h.giftee_id)} · {dateTime(h.created_at)}
                  </p>
                </div>
                <span className="flex gap-2">
                  <ActionButton action={reviewHint.bind(null, h.id, true)} label="Пропустить" />
                  <ActionButton action={reviewHint.bind(null, h.id, false)} label="Отклонить" tone="ghost" />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {openRequests.length > 0 && (
        <section className={card}>
          <h2 className="font-heading text-xl text-gold-300">Просьбы о раскрытии ({openRequests.length})</h2>
          <p className="mt-1 text-xs text-snow-200/60">
            1) «Спросить Санту» — Санта увидит вопрос у себя. 2) Если он согласится — «Раскрыть», и подопечный увидит
            имя. Если откажется — подопечный увидит, что Санта остаётся тайным.
          </p>
          <ul className="mt-4 divide-y divide-white/5 text-sm">
            {openRequests.map((r) => {
              const pair = pairById.get(r.assignment_id)!;
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-snow-100">
                      {nameOf(pair.giftee_id)} хочет узнать Санту{" "}
                      <span className="text-snow-200/50">(Санта: {nameOf(pair.santa_id)})</span>
                    </p>
                    <p className="text-xs text-snow-200/50">
                      {REVEAL_STATUS[r.status]} · {dateTime(r.updated_at)}
                    </p>
                  </div>
                  {r.status === "requested" && (
                    <ActionButton action={askSanta.bind(null, r.id)} label="Спросить Санту" />
                  )}
                  {r.status === "agreed" && (
                    <ActionButton
                      action={revealSanta.bind(null, r.id)}
                      label="Раскрыть"
                      tone="danger"
                      confirm={`Показать ${nameOf(pair.giftee_id)} имя Санты?`}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="font-heading text-xl text-gold-300">Адвент-календарь</h2>
          <p className="mt-1 text-sm text-snow-200/75">Задания, описания, картинки и тип выполнения.</p>
        </div>
        <Link
          href="/admin/advent"
          className="rounded-full bg-pine-600 px-5 py-2.5 text-sm font-semibold text-snow-100 transition-colors hover:bg-pine-700"
        >
          Управлять заданиями
        </Link>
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

      <section className={card}>
        <h2 className="font-heading text-xl text-gold-300">Участники ({all.length})</h2>
        <p className="mt-1 text-xs text-snow-200/50">Нажмите на участника, чтобы открыть анкету целиком.</p>
        <ul className="mt-4 divide-y divide-white/5 text-sm">
          {all.map((p) => (
            <li key={p.id}>
              <details className="group py-2">
                <summary className="flex cursor-pointer list-none flex-wrap justify-between gap-2">
                  <span>
                    <span className="mr-1 inline-block text-snow-200/40 transition-transform group-open:rotate-90">
                      ▸
                    </span>
                    {nameOf(p.id)} {p.role === "admin" && "👑"}
                    {!p.is_participant && <span className="ml-2 text-xs text-snow-200/50">(не участвует)</span>}
                    {!p.is_active && <span className="ml-2 text-xs text-cranberry-400">(отключён)</span>}
                    {waiting.some((w) => w.id === p.id) && (
                      <span className="ml-2 text-xs text-gold-300">(лист ожидания)</span>
                    )}
                  </span>
                  <span className="text-snow-200/60">{p.department || "—"}</span>
                </summary>
                <dl className="mt-2 grid gap-x-4 gap-y-1.5 rounded-xl bg-night-950/40 p-3 text-xs sm:grid-cols-[10rem_1fr]">
                  <dt className="text-snow-200/50">Почта</dt>
                  <dd className="break-all text-snow-100">{p.email}</dd>
                  <dt className="text-snow-200/50">Хочет получить</dt>
                  <dd className="whitespace-pre-wrap text-snow-100">{p.wishes || "—"}</dd>
                  <dt className="text-snow-200/50">Не дарить</dt>
                  <dd className="whitespace-pre-wrap text-snow-100">{p.dont_gift || "—"}</dd>
                  <dt className="text-snow-200/50">Послание Санте</dt>
                  <dd className="whitespace-pre-wrap text-snow-100">{p.message_to_santa || "—"}</dd>
                  <dt className="text-snow-200/50">Зарегистрирован</dt>
                  <dd className="text-snow-100">{dateTime(p.created_at)}</dd>
                </dl>
                {p.role !== "admin" && (
                  <div className="mt-2 flex justify-end">
                    {p.is_participant ? (
                      <ActionButton
                        action={removeFromGame.bind(null, p.id)}
                        label="Исключить из игры"
                        tone="ghost"
                        confirm={removeConfirm(p.id)}
                      />
                    ) : (
                      <ActionButton
                        action={returnToGame.bind(null, p.id)}
                        label="Вернуть в игру"
                        confirm={`Вернуть ${nameOf(p.id)} в игру? ${drawRun ? "Человек попадёт в лист ожидания — потом добавьте его в игру." : "Человек попадёт в жеребьёвку."}`}
                      />
                    )}
                  </div>
                )}
              </details>
            </li>
          ))}
        </ul>
      </section>

      {pairs.length > 0 && (
        <section className={`${card} border-cranberry-500/30`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-heading text-xl text-cranberry-400">Пары и вручение подарков</h2>
            {delivery && (
              <span className="text-xs text-snow-200/60">
                уведомлены {delivery.notified}/{delivery.pairs_total} · подтвердили {delivery.confirmed} · вручено{" "}
                {delivery.gifts_given}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-snow-200/50">
            Санта → подопечный. Статус вручения ведёте вы (подопечный тоже может нажать «Я получил подарок»).
            Подготовку подарка отмечает сам Санта. Игрокам эти статусы не видны — только общие цифры в статистике.
          </p>
          <ul className="mt-4 divide-y divide-white/5 text-sm">
            {[...pairs]
              .sort((x, y) => nameOf(x.santa_id).localeCompare(nameOf(y.santa_id), "ru"))
              .map((pair) => {
                const giftee = profileById.get(pair.giftee_id);
                const guess = guessByGiftee.get(pair.giftee_id);
                const request = requestByPair.get(pair.id);
                return (
                  <li key={pair.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0">
                      <span className="text-snow-100">{nameOf(pair.santa_id)}</span>
                      <span className="text-snow-200/40"> → </span>
                      <span className="text-snow-100">{nameOf(pair.giftee_id)}</span>
                      <span className="ml-2 text-xs text-snow-200/50">
                        подарок: {GIFT_STATUS[pair.status] ?? pair.status}
                        {pair.revealed_at && " · раскрыт ✨"}
                      </span>
                    </span>
                    <DeliveryStatusSelect
                      assignmentId={pair.id}
                      current={(pair.delivery_status as DeliveryStatus) ?? "none"}
                    />
                    <details className="w-full text-xs">
                      <summary className="cursor-pointer text-snow-200/50 hover:text-snow-200/80">
                        пожелания, подсказки ({hintsByPair.get(`${pair.santa_id}:${pair.giftee_id}`)?.length ?? 0}),
                        догадка, раскрытие
                      </summary>
                      <div className="mt-2 space-y-2 rounded-xl bg-night-950/40 p-3">
                        <p>
                          <span className="text-snow-200/50">Подопечный хочет: </span>
                          <span className="whitespace-pre-wrap text-snow-100">{giftee?.wishes || "—"}</span>
                        </p>
                        <p>
                          <span className="text-snow-200/50">Не дарить: </span>
                          <span className="whitespace-pre-wrap text-snow-100">{giftee?.dont_gift || "—"}</span>
                        </p>
                        <div>
                          <p className="text-snow-200/50">Подсказки Санты:</p>
                          {(hintsByPair.get(`${pair.santa_id}:${pair.giftee_id}`) ?? []).length ? (
                            <ul className="mt-1 space-y-1">
                              {hintsByPair.get(`${pair.santa_id}:${pair.giftee_id}`)!.map((h) => (
                                <li key={h.id} className="text-snow-100">
                                  <span className="text-snow-200/40">
                                    {dateTime(h.created_at)} · {HINT_STATUS[h.status]} ·{" "}
                                  </span>
                                  {h.text}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-snow-200/40">пока нет</p>
                          )}
                        </div>
                        <p>
                          <span className="text-snow-200/50">Догадка подопечного: </span>
                          {guess ? (
                            <span className={guess === pair.santa_id ? "text-emerald-400" : "text-snow-100"}>
                              {nameOf(guess)} {guess === pair.santa_id ? "✓ верно" : "✗ неверно"}
                            </span>
                          ) : (
                            <span className="text-snow-200/40">ещё не делал</span>
                          )}
                        </p>
                        <p>
                          <span className="text-snow-200/50">Раскрытие: </span>
                          <span className="text-snow-100">{request ? REVEAL_STATUS[request.status] : "не просили"}</span>
                        </p>
                      </div>
                    </details>
                  </li>
                );
              })}
          </ul>
        </section>
      )}
    </div>
  );
}
