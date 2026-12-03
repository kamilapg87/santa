/**
 * Проверка RLS на реальной (локальной) базе Supabase. Не юнит-тест —
 * требует запущенного `supabase start` (см. README) и переменных окружения
 * NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY.
 *
 * Сценарий на трёх участниках A→B→C→A (один цикл):
 *   1. Создаёт трёх пользователей через service role.
 *   2. Проводит жеребьёвку (apply_draw) от имени service role.
 *   3. Отдельный админ (в обмене не участвует) видит все пары; участник B — только свою B→C.
 *   4. До раскрытия — B не видит, кто его Санта (A→B).
 *   5. A отправляет подсказку B; B видит её только после проверки админом
 *      и только текст — через get_my_hints(), без santa_id.
 *   6. advent_days.correct_answer недоступен; в Деревне нет статусов подарков.
 *   7. Раскрытие по согласию: B получил подарок → просит → A соглашается →
 *      админ раскрывает; B видит A→B, но не чужую пару C→A.
 *
 * Скрипт идемпотентен в рамках одного запуска локальной БД, но оставляет
 * тестовых пользователей — предназначен для чистой локальной БД
 * (`supabase start` после `supabase db reset`), не для прод-проекта.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import WebSocket from "ws";

// Node 20 не имеет встроенного WebSocket (появился в 22+), а supabase-js
// инициализирует realtime-клиент при создании любого SupabaseClient.
// Сам realtime в проекте не используется, но полифилл нужен, чтобы
// конструктор клиента не падал в этом окружении.
(globalThis as { WebSocket?: unknown }).WebSocket ??= WebSocket;

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!ANON_KEY || !SERVICE_KEY) {
  console.error(
    "Нужны NEXT_PUBLIC_SUPABASE_ANON_KEY и SUPABASE_SERVICE_ROLE_KEY в окружении.\n" +
      "Запустите `supabase start` и возьмите значения из его вывода, либо из .env."
  );
  process.exit(1);
}

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${label}`, detail !== undefined ? detail : "");
  }
}

async function signInAs(email: string, password: string): Promise<SupabaseClient> {
  const client = createClient(URL, ANON_KEY!);
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`signIn ${email}: ${error.message}`);
  return client;
}

async function main() {
  const admin = createClient(URL, SERVICE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });
  const stamp = Date.now();
  const users = ["admin", "a", "b", "c"].map((letter) => ({
    letter,
    email: `rls-check-${letter}-${stamp}@uzum.com`,
    password: "correct-horse-battery-staple-1!",
  }));

  console.log("Создаю админа и трёх тестовых участников…");
  const created: Record<string, string> = {};
  for (const u of users) {
    const { data, error } = await admin.auth.admin.createUser({
      email: u.email,
      password: u.password,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error(`createUser ${u.email}: ${error?.message}`);
    created[u.letter] = data.user.id;
  }

  await admin
    .from("profiles")
    .update({ first_name: "Тест", last_name: "Админ", department: "QA", role: "admin" })
    .eq("id", created.admin);
  await admin
    .from("profiles")
    .update({ first_name: "Тест", last_name: "A", department: "QA" })
    .eq("id", created.a);
  await admin
    .from("profiles")
    .update({ first_name: "Тест", last_name: "B", department: "QA" })
    .eq("id", created.b);
  await admin
    .from("profiles")
    .update({ first_name: "Тест", last_name: "C", department: "QA" })
    .eq("id", created.c);

  // apply_draw()/reveal_santas() проверяют is_admin() через auth.uid() — у
  // сервис-роли своего auth.uid() нет, поэтому вызываем их от имени
  // настоящего залогиненного админа (A), как это делает приложение.
  const clientAdmin = await signInAs(users[0].email, users[0].password);
  const clientA = await signInAs(users[1].email, users[1].password);
  const clientB = await signInAs(users[2].email, users[2].password);

  console.log("Провожу жеребьёвку A→B→C→A через apply_draw (сессия админа)…");
  const { error: drawError } = await clientAdmin.rpc("apply_draw", {
    p_pairs: [
      { santa_id: created.a, giftee_id: created.b },
      { santa_id: created.b, giftee_id: created.c },
      { santa_id: created.c, giftee_id: created.a },
    ],
  });
  if (drawError) {
    console.error("apply_draw завершился с ошибкой — возможно, в базе уже есть другие участники.");
    throw drawError;
  }

  console.log("\n1) Админ видит все пары сразу; участник B — только свою (B→C):");
  const { data: aRows } = await clientAdmin.from("assignments").select("santa_id, giftee_id");
  check("админ видит все 3 пары до раскрытия", (aRows?.length ?? 0) === 3, aRows);
  const { data: bOwn } = await clientB.from("assignments").select("santa_id, giftee_id");
  check("B видит ровно 1 строку", (bOwn?.length ?? 0) === 1, bOwn);
  check(
    "эта строка — именно B→C",
    bOwn?.[0]?.santa_id === created.b && bOwn?.[0]?.giftee_id === created.c
  );

  console.log("\n2) До раскрытия B не видит, кто его Санта (A→B как giftee):");
  const { data: bBeforeReveal } = await clientB
    .from("assignments")
    .select("santa_id, giftee_id")
    .eq("giftee_id", created.b);
  check("B не видит входящую пару до раскрытия", (bBeforeReveal?.length ?? 0) === 0, bBeforeReveal);

  const { data: resultBefore } = await clientB.rpc("get_my_result");
  check("get_my_result() пуст до раскрытия", (resultBefore?.length ?? 0) === 0, resultBefore);

  console.log("\n3) Санта A отправляет подсказку giftee B, автор скрыт от B:");
  const { error: hintError } = await clientA.from("hints").insert({
    santa_id: created.a,
    giftee_id: created.b,
    draw_generation: (await admin.from("event_state").select("draw_generation").single()).data!
      .draw_generation,
    text: "Я люблю горячий шоколад",
  });
  check("A может отправить подсказку своему giftee", !hintError, hintError);

  const { data: hintsDirect } = await clientB.from("hints").select("*");
  check("B не может прочитать таблицу hints напрямую (santa_id скрыт)", (hintsDirect?.length ?? 0) === 0, hintsDirect);

  const { data: hintsBeforeReview } = await clientB.rpc("get_my_hints");
  check("до проверки админом B не видит подсказку", (hintsBeforeReview?.length ?? 0) === 0, hintsBeforeReview);

  const { data: pendingHint } = await clientAdmin.from("hints").select("id, status").single();
  check("админ видит подсказку со статусом pending", pendingHint?.status === "pending", pendingHint);
  await clientAdmin.rpc("admin_review_hint", { p_hint_id: pendingHint!.id, p_approve: true });
  const { data: myHints } = await clientB.rpc("get_my_hints");
  check("после одобрения B видит текст через get_my_hints()", (myHints?.length ?? 0) === 1, myHints);

  console.log("\n4) advent_days.correct_answer недоступен клиенту:");
  const { error: answerError } = await clientB.from("advent_days").select("correct_answer").limit(1);
  check("прямой select correct_answer запрещён", Boolean(answerError), answerError);

  console.log("\n5) Деревня не показывает статусы подарков; «раскрыть всех» запрещено:");
  const { data: village } = await clientB.rpc("village_map");
  check("в village_map нет gift_status", !village?.some((h: object) => "gift_status" in h), village?.[0]);
  const { error: revealAllError } = await clientAdmin.rpc("reveal_santas");
  check("reveal_santas() недоступна", Boolean(revealAllError), revealAllError);

  console.log("\n6) Раскрытие по согласию: B получил подарок → просит → A согласен → админ раскрывает:");
  check("B не может просить раскрытие до подарка", Boolean((await clientB.rpc("request_santa_reveal")).error));
  await clientB.rpc("confirm_gift_received");
  await clientB.rpc("request_santa_reveal");
  const { data: request } = await clientAdmin.from("reveal_requests").select("id").single();
  await clientAdmin.rpc("admin_ask_santa", { p_request_id: request!.id });
  const { data: stillHidden } = await clientB.rpc("get_my_result");
  check("до согласия Санты имя скрыто", (stillHidden?.length ?? 0) === 0, stillHidden);
  await clientA.rpc("santa_answer_reveal", { p_agree: true });
  await clientAdmin.rpc("admin_reveal_santa", { p_request_id: request!.id });

  const { data: bAfterReveal } = await clientB.from("assignments").select("santa_id, giftee_id");
  check("у B видно ровно 2 строки (своя пара и раскрытая A→B)", (bAfterReveal?.length ?? 0) === 2, bAfterReveal);
  check(
    "B НЕ видит пару C→A",
    !bAfterReveal?.some((r) => r.santa_id === created.c && r.giftee_id === created.a),
    bAfterReveal
  );
  const { data: resultAfter } = await clientB.rpc("get_my_result");
  check("get_my_result() возвращает настоящего Санту A", resultAfter?.[0]?.real_santa_id === created.a, resultAfter);

  console.log(`\nИтого: ${passed} пройдено, ${failed} провалено.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("\nОшибка выполнения проверки:", err);
  process.exit(1);
});
