/**
 * Игра v2: приватность, премодерация подсказок, догадка после подарка,
 * раскрытие по согласию, поздние участники, сброс.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./helpers/pg-supabase";

let t: TestDb;
let admin: string;
const p: string[] = [];

async function rows<T>(sql: string, params: unknown[] = []) {
  return (await t.db.query<T>(sql, params)).rows;
}
async function game(user: string) {
  await t.asUser(user);
  return (await rows<Record<string, unknown>>("select * from public.get_my_game()"))[0];
}
async function pairOf(santa: string) {
  await t.asUser(admin);
  return (await rows<{ id: string; giftee_id: string }>("select id, giftee_id from public.assignments where santa_id = $1", [santa]))[0];
}
async function santaOf(giftee: string) {
  await t.asUser(admin);
  return (await rows<{ id: string; santa_id: string }>("select id, santa_id from public.assignments where giftee_id = $1", [giftee]))[0];
}

async function drawCycle(ids: string[]) {
  await t.asUser(admin);
  await t.db.query("select public.apply_draw($1::jsonb)", [
    JSON.stringify(ids.map((id, i) => ({ santa_id: id, giftee_id: ids[(i + 1) % ids.length] }))),
  ]);
}

beforeAll(async () => {
  t = await createTestDb();
  admin = await t.createUser("boss@uzum.com", { first_name: "Админ", role: "admin" });
  for (const n of ["anna", "boris", "vera", "gleb"]) {
    p.push(await t.createUser(`${n}@uzum.com`, { first_name: n[0].toUpperCase() + n.slice(1) }));
  }
  await t.asSuperuser();
  await t.db.query("update public.profiles set department = 'АБС (Тестеры)' where id = $1", [p[0]]);
  await drawCycle(p);
}, 60_000);

describe("приватность", () => {
  it("деревня — без статусов подарков", async () => {
    await t.asUser(p[0]);
    const [house] = await rows<Record<string, unknown>>("select * from public.village_map()");
    expect(Object.keys(house)).not.toContain("gift_status");
  });

  it("игрок видит только свою пару как Санта, свою входящую — нет", async () => {
    await t.asUser(p[1]);
    const visible = await rows<{ santa_id: string }>("select santa_id from public.assignments");
    expect(visible).toEqual([{ santa_id: p[1] }]);
  });

  it("глобальное «раскрыть всех» недоступно", async () => {
    await t.asUser(admin);
    await expect(t.db.query("select public.reveal_santas()")).rejects.toThrow(/permission denied/);
  });
});

describe("подсказки", () => {
  it("автопроверка отклоняет подсказку с именем или отделом Санты", async () => {
    const { giftee_id } = await pairOf(p[0]);
    await t.asUser(p[0]);
    const [{ g }] = await rows<{ g: number }>("select public.current_draw_generation() as g");
    const insert = (text: string) =>
      t.db.query("insert into public.hints (santa_id, giftee_id, draw_generation, text) values ($1, $2, $3, $4)", [
        p[0],
        giftee_id,
        g,
        text,
      ]);
    await expect(insert("Меня зовут Anna")).rejects.toThrow(/Слишком явная/);
    await expect(insert("я из абс (тестеры)")).rejects.toThrow(/Слишком явная/);
    await insert("люблю мандарины");
  });

  it("Санта не может сам одобрить подсказку; подопечный видит только одобренные", async () => {
    const { giftee_id } = await pairOf(p[0]);
    await t.asUser(p[0]);
    await expect(
      t.db.query("insert into public.hints (santa_id, giftee_id, draw_generation, text, status) values ($1, $2, 1, 'x', 'approved')", [
        p[0],
        giftee_id,
      ])
    ).rejects.toThrow(/permission denied/);

    await t.asUser(giftee_id);
    expect(await rows("select * from public.get_my_hints()")).toHaveLength(0);

    await t.asUser(admin);
    const [hint] = await rows<{ id: string; status: string }>("select id, status from public.hints");
    expect(hint.status).toBe("pending");
    await t.db.query("select public.admin_review_hint($1, true)", [hint.id]);

    await t.asUser(giftee_id);
    const got = await rows<Record<string, unknown>>("select * from public.get_my_hints()");
    expect(got).toHaveLength(1);
    expect(Object.keys(got[0])).not.toContain("santa_id");
    const notes = await rows<{ type: string; actor_id: string | null }>("select type, actor_id from public.notifications");
    expect(notes).toEqual([{ type: "game_hint_received", actor_id: null }]);
  });
});

describe("угадай и раскрытие", () => {
  it("угадывать можно только после получения подарка, и догадка ничего не раскрывает", async () => {
    const giftee = p[2];
    const { santa_id } = await santaOf(giftee);
    await t.asUser(giftee);
    const [{ g }] = await rows<{ g: number }>("select public.current_draw_generation() as g");
    const guess = (who: string) =>
      t.db.query("insert into public.guesses (giftee_id, draw_generation, guessed_santa_id) values ($1, $2, $3)", [
        giftee,
        g,
        who,
      ]);
    await expect(guess(santa_id)).rejects.toThrow(/row-level security/);

    await t.db.query("select public.confirm_gift_received()");
    await guess(santa_id);
    const state = await game(giftee);
    expect(state).toMatchObject({ gift_received: true, santa_name: null, guess_matched: null, reveal_status: null });
  });

  it("раскрытие: запрос → вопрос Санте → согласие → админ раскрывает", async () => {
    const giftee = p[2];
    const pair = await santaOf(giftee);
    await t.asUser(giftee);
    await t.db.query("select public.request_santa_reveal()");
    await expect(t.db.query("select public.request_santa_reveal()")).rejects.toThrow(/уже отправлен/);

    await t.asUser(admin);
    const [req] = await rows<{ id: string }>("select id from public.reveal_requests");
    await expect(t.db.query("select public.admin_reveal_santa($1)", [req.id])).rejects.toThrow(/согласия/);
    await t.db.query("select public.admin_ask_santa($1)", [req.id]);

    expect((await game(pair.santa_id)).reveal_question).toBe(true);
    // Другой игрок ответить за Санту не может.
    await t.asUser(p[0]);
    await expect(t.db.query("select public.santa_answer_reveal(true)")).rejects.toThrow(/Вопроса о раскрытии нет/);

    await t.asUser(pair.santa_id);
    await t.db.query("select public.santa_answer_reveal(true)");
    expect((await game(giftee)).santa_name).toBeNull();

    await t.asUser(admin);
    await t.db.query("select public.admin_reveal_santa($1)", [req.id]);
    const after = await game(giftee);
    expect(after.reveal_status).toBe("revealed");
    expect(after.guess_matched).toBe(true);
    expect(after.santa_name).toBeTruthy();

    await t.asUser(giftee);
    await expect(
      t.db.query("update public.guesses set guessed_santa_id = $1 where giftee_id = $2", [p[0], giftee])
    ).rejects.toThrow(/менять нельзя/);
  });

  it("Санта может отказаться — подопечный узнаёт только об отказе", async () => {
    const giftee = p[3];
    const pair = await santaOf(giftee);
    await t.asUser(giftee);
    await t.db.query("select public.confirm_gift_received()");
    await t.db.query("select public.request_santa_reveal()");
    await t.asUser(admin);
    const [req] = await rows<{ id: string }>("select id from public.reveal_requests where status = 'requested'");
    await t.db.query("select public.admin_ask_santa($1)", [req.id]);
    await t.asUser(pair.santa_id);
    await t.db.query("select public.santa_answer_reveal(false)");
    expect(await game(giftee)).toMatchObject({ reveal_status: "declined", santa_name: null });
    await t.asUser(admin);
    await expect(t.db.query("select public.admin_reveal_santa($1)", [req.id])).rejects.toThrow(/согласия/);
  });
});

describe("поздние участники и сброс", () => {
  it("лист ожидания может заполнять анкету, игрок в игре — нет", async () => {
    const late = await t.createUser("late1@uzum.com", { first_name: "Поздний" });
    await t.asUser(late);
    const upd = await t.db.query("update public.profiles set wishes = 'книги' where id = $1 returning id", [late]);
    expect(upd.rows).toHaveLength(1);
    await t.asUser(p[0]);
    await expect(
      t.db.query("update public.profiles set wishes = 'x' where id = $1 returning id", [p[0]])
    ).rejects.toThrow(/row-level security/);
  });

  it("отдельный круг требует 4 новичков и не трогает старые пары", async () => {
    await t.asUser(admin);
    const before = await rows<{ santa_id: string; giftee_id: string }>(
      "select santa_id, giftee_id from public.assignments order by santa_id"
    );
    const [late1] = await rows<{ id: string }>("select id from public.profiles where email = 'late1@uzum.com'");
    await expect(
      t.db.query("select public.admin_add_late_participants($1::uuid[], 'circle')", [[late1.id]])
    ).rejects.toThrow(/минимум 4/);

    const extra = [late1.id];
    for (const n of [2, 3, 4]) extra.push(await t.createUser(`late${n}@uzum.com`, { first_name: `Late${n}` }));
    await t.asUser(admin);
    await t.db.query("select public.admin_add_late_participants($1::uuid[], 'circle')", [extra]);
    const after = await rows<{ santa_id: string; giftee_id: string }>("select santa_id, giftee_id from public.assignments");
    expect(after).toHaveLength(8);
    for (const old of before) expect(after).toContainEqual(old);
    await expect(
      t.db.query("select public.admin_add_late_participants($1::uuid[], 'circle')", [extra])
    ).rejects.toThrow(/листа ожидания/);
  });

  it("встраивание меняет подопечного у одного не начавшего Санты и сохраняет единый круг", async () => {
    const late = await t.createUser("late5@uzum.com", { first_name: "Late5" });
    await t.asUser(admin);
    await t.db.query("select public.admin_add_late_participants($1::uuid[], 'splice')", [[late]]);
    const all = await rows<{ santa_id: string; giftee_id: string }>("select santa_id, giftee_id from public.assignments");
    expect(all).toHaveLength(9);
    expect(new Set(all.map((a) => a.santa_id)).size).toBe(9);
    expect(new Set(all.map((a) => a.giftee_id)).size).toBe(9);
    await t.asSuperuser();
    const notes = await rows<{ type: string }>("select type from public.notifications where type = 'game_giftee_changed'");
    expect(notes).toHaveLength(1);
  });

  it("сброс очищает игру; не-админ сбросить не может", async () => {
    await t.asUser(p[0]);
    await expect(t.db.query("select public.admin_reset_game()")).rejects.toThrow(/администратора/);
    await t.asUser(admin);
    await t.db.query("select public.admin_reset_game()");
    for (const table of ["assignments", "hints", "guesses", "reveal_requests"]) {
      expect(await rows(`select 1 from public.${table}`)).toHaveLength(0);
    }
    const [ev] = await rows<{ draw_status: string; santas_revealed: boolean }>(
      "select draw_status, santas_revealed from public.event_state"
    );
    expect(ev).toEqual({ draw_status: "not_run", santas_revealed: false });
  });
});

describe("исключение из игры", () => {
  it("сшивает круг, сбрасывает Санте статусы, человек выбывает; вернуть — в лист ожидания", async () => {
    await t.asUser(admin);
    await t.db.query("select public.admin_reset_game()");
    const ids: string[] = [];
    for (const n of ["r1", "r2", "r3", "r4"]) ids.push(await t.createUser(`${n}@uzum.com`, { first_name: n }));
    await t.asSuperuser();
    await t.db.query("update public.profiles set is_participant = false where not (id = any($1::uuid[])) and role <> 'admin'", [ids]);
    await drawCycle(ids);

    const x = ids[1];
    const s = (await santaOf(x)).santa_id;
    const g = (await pairOf(x)).giftee_id;
    await t.asSuperuser();
    await t.db.query("update public.assignments set status = 'bought' where santa_id = $1", [s]);

    await t.asUser(x);
    await expect(t.db.query("select public.admin_remove_from_game($1)", [x])).rejects.toThrow(/администратора/);

    await t.asUser(admin);
    await t.db.query("select public.admin_remove_from_game($1)", [x]);
    const rows = await t.db.query<{ santa_id: string; giftee_id: string; status: string }>(
      "select santa_id, giftee_id, status from public.assignments"
    );
    expect(rows.rows).toHaveLength(3);
    expect(rows.rows.find((r) => r.santa_id === s)).toMatchObject({ giftee_id: g, status: "not_started" });
    expect(rows.rows.some((r) => r.santa_id === x || r.giftee_id === x)).toBe(false);

    // Круг из трёх: ещё одно исключение оставило бы двоих — запрещено.
    await expect(t.db.query("select public.admin_remove_from_game($1)", [s])).rejects.toThrow(/2 человека/);

    await t.db.query("select public.admin_return_to_game($1)", [x]);
    await t.asSuperuser();
    const [p] = (await t.db.query<{ is_participant: boolean }>("select is_participant from public.profiles where id = $1", [x])).rows;
    expect(p.is_participant).toBe(true);
  });
});
