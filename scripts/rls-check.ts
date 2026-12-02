/**
 * Проверка RLS на реальной (локальной) базе Supabase. Не юнит-тест —
 * требует запущенного `supabase start` (см. README) и переменных окружения
 * NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY.
 *
 * Сценарий на трёх участниках A→B→C→A (один цикл):
 *   1. Создаёт трёх пользователей через service role.
 *   2. Проводит жеребьёвку (apply_draw) от имени service role.
 *   3. Входит как A и убеждается, что видно ТОЛЬКО A→B, но не B→C и не C→A.
 *   4. До raskрытия — B не видит, кто его Санта (A→B).
 *   5. После reveal_santas — B видит A→B (кто его Санта), но всё ещё не видит
 *      чужую пару B→C... от третьего лица (т.е. не видит C→A).
 *   6. A отправляет подсказку B; проверяем, что B не может прочитать santa_id
 *      напрямую из таблицы hints, только через get_my_hints().
 *   7. advent_days.correct_answer недоступен обычному клиенту.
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
  const users = ["a", "b", "c"].map((letter) => ({
    letter,
    email: `rls-check-${letter}-${stamp}@example.com`,
    password: "correct-horse-battery-staple-1!",
  }));

  console.log("Создаю трёх тестовых пользователей…");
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
    .update({ first_name: "Тест", last_name: "A", department: "QA", role: "admin" })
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
  const clientA = await signInAs(users[0].email, users[0].password);
  const clientB = await signInAs(users[1].email, users[1].password);

  console.log("Провожу жеребьёвку A→B→C→A через apply_draw (сессия админа A)…");
  const { error: drawError } = await clientA.rpc("apply_draw", {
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

  console.log("\n1) A видит только свою пару (A→B), не видит B→C и C→A:");
  const { data: aRows } = await clientA.from("assignments").select("santa_id, giftee_id");
  check("A видит ровно 1 строку", (aRows?.length ?? 0) === 1, aRows);
  check(
    "эта строка — именно A→B",
    aRows?.[0]?.santa_id === created.a && aRows?.[0]?.giftee_id === created.b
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

  const { data: myHints } = await clientB.rpc("get_my_hints");
  check("B видит текст своей подсказки через get_my_hints()", (myHints?.length ?? 0) === 1, myHints);

  console.log("\n4) advent_days.correct_answer недоступен клиенту:");
  const { error: answerError } = await clientA.from("advent_days").select("correct_answer").limit(1);
  check("прямой select correct_answer запрещён", Boolean(answerError), answerError);

  console.log("\n5) Админ раскрывает Сант (reveal_santas):");
  const { error: revealError } = await clientA.rpc("reveal_santas");
  check("reveal_santas() выполнен", !revealError, revealError);

  console.log("\n6) После раскрытия B видит СВОЮ входящую пару, но не чужую (C→A):");
  const { data: bAfterReveal } = await clientB.from("assignments").select("santa_id, giftee_id");
  check(
    "у B видно ровно 2 строки (B как giftee у A, B как santa у C)",
    (bAfterReveal?.length ?? 0) === 2,
    bAfterReveal
  );
  const sees3rdPartyPair = bAfterReveal?.some((r) => r.santa_id === created.c && r.giftee_id === created.a);
  check("B НЕ видит пару C→A", !sees3rdPartyPair, bAfterReveal);

  const { data: resultAfter } = await clientB.rpc("get_my_result");
  check(
    "get_my_result() после раскрытия возвращает настоящего Санту A",
    resultAfter?.[0]?.real_santa_id === created.a,
    resultAfter
  );

  console.log(`\nИтого: ${passed} пройдено, ${failed} провалено.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("\nОшибка выполнения проверки:", err);
  process.exit(1);
});
