/**
 * Бизнес-правила адвента на уровне базы: временные окна по Ташкенту,
 * одна публикация на день, права на редактирование/удаление, реакции,
 * комментарии, уведомления, RLS и политика Storage.
 * Выполняется на встроенном Postgres (см. tests/helpers/pg-supabase.ts).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./helpers/pg-supabase";

let t: TestDb;
let alice: string;
let bob: string;
let carol: string;
let admin: string;

async function rejects(promise: Promise<unknown>, pattern: RegExp) {
  await expect(promise).rejects.toThrow(pattern);
}

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await t.db.query<T>(sql, params);
  return rows[0];
}

async function createSubmission(user: string, day: number, body: string | null, paths: string[] = []) {
  await t.asUser(user);
  const row = await one<{ id: string }>(
    "select public.advent_create_submission($1, $2, $3::text[]) as id",
    [day, body, paths]
  );
  return row.id;
}

async function notificationsOf(user: string) {
  await t.asUser(user);
  const { rows } = await t.db.query<{ type: string; actor_id: string; reaction: string | null }>(
    "select type, actor_id, reaction from public.notifications order by created_at"
  );
  return rows;
}

beforeAll(async () => {
  t = await createTestDb({
    beforeMigration: {
      // Апгрейд «живой» базы: до 0011 уже есть старые дни и чужой прогресс.
      "0011_advent_social.sql": async (db) => {
        await db.exec(`
          insert into public.advent_days (day_number, type, title, content, points_value, correct_answer)
          values (1, 'task', 'Старое', 'Старое задание', 10, null),
                 (2, 'riddle', 'Загадка', 'Что это?', 15, 'ёлка');
          insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', 'old@example.com');
          insert into public.advent_progress (user_id, day_number, completed, points_awarded, attempts, completed_at)
          values ('00000000-0000-0000-0000-0000000000aa', 1, true, 10, 1, now());
        `);
      },
    },
  });
  alice = await t.createUser("alice@uzum.com", { first_name: "Алиса" });
  bob = await t.createUser("bob@uzum.com", { first_name: "Боб" });
  carol = await t.createUser("carol@uzum.com", { first_name: "Кэрол" });
  admin = await t.createUser("admin@uzum.com", { first_name: "Админ", role: "admin" });
}, 60_000);

describe("миграция и seed", () => {
  it("27 активных заданий 5–31 декабря, дни 1–4 скрыты, старый прогресс сохранён", async () => {
    await t.asSuperuser();
    const days = await one<{ active: number; first: number; last: number; total: number }>(
      `select count(*) filter (where is_active)::int as active,
              min(day_number) filter (where is_active) as first,
              max(day_number) filter (where is_active) as last,
              count(*)::int as total
       from public.advent_days`
    );
    expect(days).toEqual({ active: 27, first: 5, last: 31, total: 31 });

    const progress = await one<{ n: number }>("select count(*)::int as n from public.advent_progress");
    expect(progress.n).toBe(1);

    const dates = await one<{ bad: number }>(
      "select count(*)::int as bad from public.advent_days where task_date <> make_date(2026, 12, day_number)"
    );
    expect(dates.bad).toBe(0);
  });

  it("seed безопасен при повторном запуске", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    await t.asSuperuser();
    await t.db.exec(fs.readFileSync(path.resolve(__dirname, "../supabase/seed.sql"), "utf8"));
    const n = await one<{ n: number }>("select count(*)::int as n from public.advent_days");
    expect(n.n).toBe(31);
  });

  it("обычный участник не видит скрытые дни и ответы на загадки", async () => {
    await t.setToday("2026-12-31");
    await t.asUser(alice);
    const visible = await one<{ n: number }>("select count(*)::int as n from public.advent_days");
    expect(visible.n).toBe(27);
    await rejects(t.db.query("select correct_answer from public.advent_days"), /permission denied/);

    await t.asUser(admin);
    const forAdmin = await one<{ n: number }>("select count(*)::int as n from public.advent_days");
    expect(forAdmin.n).toBe(31);
  });

  it("задания видны максимум до завтрашнего; календарь отдаёт закрытые дни без текста", async () => {
    await t.setToday("2026-12-09");
    await t.asUser(alice);
    const visible = await t.db.query<{ day_number: number }>(
      "select day_number from public.advent_days order by day_number"
    );
    expect(visible.rows.map((r) => r.day_number)).toEqual([5, 6, 7, 8, 9, 10]);
    const hidden = await one<{ n: number }>("select count(*)::int as n from public.advent_days where day_number = 11");
    expect(hidden.n).toBe(0);

    const cal = await t.db.query<{ day_number: number; is_open: boolean }>(
      "select day_number, is_open from public.advent_calendar()"
    );
    expect(cal.rows).toHaveLength(27);
    expect(cal.rows.filter((r) => r.is_open).map((r) => r.day_number)).toEqual([5, 6, 7, 8, 9, 10]);

    // Первое задание (5 декабря) открыто заранее — с 1 декабря.
    await t.setToday("2026-11-30");
    const november = await one<{ n: number }>("select count(*)::int as n from public.advent_days");
    expect(november.n).toBe(0);
    await t.setToday("2026-12-03");
    const early = await t.db.query<{ day_number: number }>("select day_number from public.advent_days");
    expect(early.rows.map((r) => r.day_number)).toEqual([5]);

    await t.asUser(admin);
    const forAdmin = await one<{ n: number }>("select count(*)::int as n from public.advent_days");
    expect(forAdmin.n).toBe(31);

    // Админ может открыть задание раньше, но не позже дня задания; участник — не может.
    await t.db.query("select public.admin_set_advent_visible_from(10, '2026-12-02')");
    await expect(t.db.query("select public.admin_set_advent_visible_from(10, '2026-12-11')")).rejects.toThrow(
      /не позже дня задания/
    );
    await t.asUser(alice);
    await expect(t.db.query("select public.admin_set_advent_visible_from(6, '2026-12-01')")).rejects.toThrow(
      /администратора/
    );
    const opened = await t.db.query<{ day_number: number }>("select day_number from public.advent_days order by 1");
    expect(opened.rows.map((r) => r.day_number)).toEqual([5, 10]);
    await t.asUser(admin);
    await t.db.query("select public.admin_set_advent_visible_from(10, null)");
  });
});

describe("общий чат", () => {
  it("писать можно в любой день, только от своего имени", async () => {
    await t.setToday("2026-12-03");
    await t.asUser(alice);
    const msg = await one<{ id: string; body: string }>(
      "insert into public.chat_messages (user_id, body) values ($1, '  Привет всем!  ') returning id, body",
      [alice]
    );
    expect(msg.body).toBe("Привет всем!");
    await rejects(
      t.db.query("insert into public.chat_messages (user_id, body) values ($1, 'от Боба')", [bob]),
      /row-level security/
    );
    await rejects(
      t.db.query("insert into public.chat_messages (user_id, body) values ($1, '   ')", [alice]),
      /check constraint/
    );

    await t.asUser(bob);
    const seen = await one<{ n: number }>("select count(*)::int as n from public.chat_messages");
    expect(seen.n).toBe(1);
    const del = await t.db.query("delete from public.chat_messages where id = $1", [msg.id]);
    expect(del.affectedRows).toBe(0);

    await t.asUser(admin);
    const adminDel = await t.db.query("delete from public.chat_messages where id = $1", [msg.id]);
    expect(adminDel.affectedRows).toBe(1);
  });

  it("не больше 15 сообщений в минуту", async () => {
    await t.asUser(carol);
    for (let i = 0; i < 15; i += 1) {
      await t.db.query("insert into public.chat_messages (user_id, body) values ($1, $2)", [carol, `сообщение ${i}`]);
    }
    await rejects(
      t.db.query("insert into public.chat_messages (user_id, body) values ($1, 'ещё')", [carol]),
      /Слишком много сообщений/
    );
  });
});

describe("состояние дня по Ташкенту", () => {
  it.each([
    ["2026-12-05", "2026-12-04", "future"],
    ["2026-12-05", "2026-12-05", "today"],
    ["2026-12-05", "2026-12-06", "yesterday"],
    ["2026-12-05", "2026-12-07", "past"],
    ["2026-12-31", "2026-12-31", "today"],
    ["2026-12-31", "2027-01-01", "past"],
    ["2026-12-30", "2027-01-01", "past"],
  ])("задание %s, сегодня %s → %s", async (taskDate, today, expected) => {
    await t.asSuperuser();
    const row = await one<{ s: string }>("select public.advent_day_state($1::date, $2::date) as s", [
      taskDate,
      today,
    ]);
    expect(row.s).toBe(expected);
  });

  it("полночь по Ташкенту: 18:59 UTC — ещё вчера, 19:00 UTC — уже сегодня", async () => {
    await t.asSuperuser();
    const row = await one<{ before: string; after: string }>(
      `select (timestamptz '2026-12-09 18:59:59+00' at time zone 'Asia/Tashkent')::date::text as before,
              (timestamptz '2026-12-09 19:00:00+00' at time zone 'Asia/Tashkent')::date::text as after`
    );
    expect(row).toEqual({ before: "2026-12-09", after: "2026-12-10" });
  });
});

describe("публикации", () => {
  it("нельзя выполнить будущее задание", async () => {
    await t.setToday("2026-12-09");
    await rejects(createSubmission(alice, 10, "рано"), /ещё не открылось/);
  });

  it("сегодняшнее задание: только текст, начисляются очки", async () => {
    await t.setToday("2026-12-10");
    const id = await createSubmission(alice, 10, "  Боб — лучший коллега  ");
    expect(id).toBeTruthy();

    await t.asUser(alice);
    const sub = await one<{ body: string }>("select body from public.advent_submissions where id = $1", [id]);
    expect(sub.body).toBe("Боб — лучший коллега");
    const progress = await one<{ points_awarded: number }>(
      "select points_awarded from public.advent_progress where user_id = $1 and day_number = 10",
      [alice]
    );
    expect(progress.points_awarded).toBe(10);
  });

  it("вторая публикация за тот же день запрещена", async () => {
    await rejects(createSubmission(alice, 10, "ещё раз"), /уже выполнили/);
  });

  it("вчерашнее задание можно выполнить, позавчерашнее — нет", async () => {
    await t.setToday("2026-12-10");
    await expect(createSubmission(bob, 9, "котик")).resolves.toBeTruthy();
    await rejects(createSubmission(bob, 8, "песня"), /уже прошло/);
  });

  it("пустую публикацию отправить нельзя", async () => {
    await rejects(createSubmission(carol, 10, "   "), /текст или хотя бы одну фотографию/);
  });

  it("только фото: проверяются папка владельца, существование и лимит 5 штук", async () => {
    await t.setToday("2026-12-10");
    await t.uploadObject(carol, `${carol}/a.jpg`);
    await t.uploadObject(alice, `${alice}/alien.jpg`);

    await rejects(createSubmission(carol, 10, null, [`${alice}/alien.jpg`]), /Недопустимый путь/);
    await rejects(createSubmission(carol, 10, null, [`${carol}/missing.jpg`]), /не найдено/);
    await rejects(
      createSubmission(carol, 10, null, [1, 2, 3, 4, 5, 6].map((i) => `${carol}/${i}.jpg`)),
      /не больше 5/
    );

    const id = await createSubmission(carol, 10, null, [`${carol}/a.jpg`]);
    await t.asUser(carol);
    const img = await one<{ n: number }>(
      "select count(*)::int as n from public.advent_submission_images where submission_id = $1",
      [id]
    );
    expect(img.n).toBe(1);
  });

  it("текст и фото вместе; редактирование возвращает удалённые картинки", async () => {
    await t.setToday("2026-12-11");
    await t.uploadObject(bob, `${bob}/tea1.jpg`);
    await t.uploadObject(bob, `${bob}/tea2.jpg`);
    const id = await createSubmission(bob, 11, "Какао", [`${bob}/tea1.jpg`, `${bob}/tea2.jpg`]);

    await t.asUser(bob);
    const removed = await one<{ r: string[] }>(
      "select public.advent_update_submission($1, $2, $3::text[]) as r",
      [id, "Какао с зефиром", [`${bob}/tea2.jpg`]]
    );
    expect(removed.r).toEqual([`${bob}/tea1.jpg`]);
    const sub = await one<{ body: string }>("select body from public.advent_submissions where id = $1", [id]);
    expect(sub.body).toBe("Какао с зефиром");
  });

  it("чужую публикацию редактировать нельзя; прямой insert в таблицу запрещён", async () => {
    await t.asUser(alice);
    const bobs = await one<{ id: string }>(
      "select id from public.advent_submissions where user_id = $1 and day_number = 11",
      [bob]
    );
    await rejects(
      t.db.query("select public.advent_update_submission($1, 'взлом', '{}'::text[])", [bobs.id]),
      /не найдена/
    );
    await rejects(
      t.db.query("insert into public.advent_submissions (day_number, user_id, body) values (11, $1, 'x')", [
        alice,
      ]),
      /permission denied/
    );
  });

  it("после окна (позавчера) редактировать и удалять своё нельзя", async () => {
    await t.setToday("2026-12-12");
    await t.asUser(alice);
    const own = await one<{ id: string }>(
      "select id from public.advent_submissions where user_id = $1 and day_number = 10",
      [alice]
    );
    await rejects(
      t.db.query("select public.advent_update_submission($1, 'правка', '{}'::text[])", [own.id]),
      /уже прошло/
    );
    await rejects(t.db.query("select public.advent_delete_submission($1)", [own.id]), /уже прошло/);
  });

  it("после 1 января декабрьские задания закрыты", async () => {
    await t.setToday("2027-01-01");
    await rejects(createSubmission(alice, 31, "Счастье"), /уже прошло/);
    await t.setToday("2026-12-31");
    await expect(createSubmission(alice, 31, "Счастье")).resolves.toBeTruthy();
  });

  it("старый complete_task() больше не засчитывает задания без публикации", async () => {
    await t.asUser(carol);
    await rejects(t.db.query("select public.complete_task(31)"), /публикацией/);
  });
});

describe("реакции", () => {
  let bobPost: string;

  beforeAll(async () => {
    await t.asSuperuser();
    bobPost = (await one<{ id: string }>(
      "select id from public.advent_submissions where user_id = $1 and day_number = 11",
      [bob]
    )).id;
  });

  async function toggle(user: string, reaction: string) {
    await t.asUser(user);
    return (await one<{ r: string | null }>("select public.advent_toggle_reaction($1, $2) as r", [
      bobPost,
      reaction,
    ])).r;
  }

  it("нельзя реагировать на свою публикацию и неизвестной реакцией", async () => {
    await rejects(toggle(bob, "heart"), /свою публикацию/);
    await rejects(toggle(alice, "poop"), /Неизвестная реакция/);
  });

  it("поставить, сменить и снять реакцию без дублей; одно уведомление на человека", async () => {
    expect(await toggle(alice, "heart")).toBe("heart");
    expect(await toggle(alice, "tree")).toBe("tree");
    expect(await toggle(carol, "laugh")).toBe("laugh");

    await t.asUser(bob);
    const counts = await t.db.query<{ reaction: string; n: number }>(
      "select reaction, count(*)::int as n from public.advent_reactions where submission_id = $1 group by 1 order by 1",
      [bobPost]
    );
    expect(counts.rows).toEqual([
      { reaction: "laugh", n: 1 },
      { reaction: "tree", n: 1 },
    ]);

    let notes = (await notificationsOf(bob)).filter((n) => n.type === "advent_reaction_on_my_post");
    expect(notes).toHaveLength(2);
    expect(notes.find((n) => n.actor_id === alice)?.reaction).toBe("tree");

    expect(await toggle(alice, "tree")).toBeNull();
    notes = (await notificationsOf(bob)).filter((n) => n.type === "advent_reaction_on_my_post");
    expect(notes).toHaveLength(1);
  });

  it("агрегаты ленты: счётчики реакций, комментариев и моя реакция", async () => {
    await toggle(alice, "heart");
    await t.asUser(alice);
    const stats = await one<{ heart: number; tree: number; laugh: number; my_reaction: string; comment_count: number }>(
      "select heart, tree, laugh, my_reaction, comment_count from public.advent_post_stats(array[$1]::uuid[])",
      [bobPost]
    );
    expect(stats).toEqual({ heart: 1, tree: 0, laugh: 1, my_reaction: "heart", comment_count: 0 });
    const counts = await t.db.query<{ day_number: number; submissions: number }>(
      "select * from public.advent_day_counts() where day_number = 11"
    );
    expect(counts.rows).toEqual([{ day_number: 11, submissions: 1 }]);
    await toggle(alice, "heart");
  });

  it("прямая запись в таблицу реакций запрещена", async () => {
    await t.asUser(alice);
    await rejects(
      t.db.query("insert into public.advent_reactions (submission_id, user_id, reaction) values ($1, $2, 'heart')", [
        bobPost,
        alice,
      ]),
      /permission denied/
    );
  });
});

describe("комментарии и уведомления", () => {
  let bobPost: string;

  beforeAll(async () => {
    await t.asSuperuser();
    await t.db.exec("delete from public.notifications");
    bobPost = (await one<{ id: string }>(
      "select id from public.advent_submissions where user_id = $1 and day_number = 11",
      [bob]
    )).id;
  });

  async function comment(user: string, body: string) {
    await t.asUser(user);
    return (await one<{ id: string }>(
      "insert into public.advent_comments (submission_id, user_id, body) values ($1, $2, $3) returning id",
      [bobPost, user, body]
    )).id;
  }

  it("нельзя комментировать от чужого имени", async () => {
    await t.asUser(alice);
    await rejects(
      t.db.query("insert into public.advent_comments (submission_id, user_id, body) values ($1, $2, 'x')", [
        bobPost,
        carol,
      ]),
      /row-level security/
    );
  });

  it("автор и участники обсуждения получают уведомления, но не о своих действиях", async () => {
    await comment(alice, "Красиво!");
    await comment(bob, "Спасибо!");
    await comment(carol, "Хочу так же");

    const bobNotes = await notificationsOf(bob);
    expect(bobNotes.map((n) => n.type)).toEqual(["advent_comment_on_my_post", "advent_comment_on_my_post"]);

    const aliceNotes = await notificationsOf(alice);
    expect(aliceNotes.map((n) => [n.type, n.actor_id])).toEqual([
      ["advent_comment_in_thread", bob],
      ["advent_comment_in_thread", carol],
    ]);

    expect(await notificationsOf(carol)).toEqual([]);
  });

  it("свои комментарии можно редактировать и удалять, чужие — нет; админ удаляет любые", async () => {
    const id = await comment(carol, "Опечтка");
    await t.asUser(carol);
    await t.db.query("update public.advent_comments set body = 'Опечатка' where id = $1", [id]);
    const edited = await one<{ body: string; edited: boolean }>(
      "select body, updated_at > created_at as edited from public.advent_comments where id = $1",
      [id]
    );
    expect(edited.body).toBe("Опечатка");

    await t.asUser(alice);
    const upd = await t.db.query("update public.advent_comments set body = 'взлом' where id = $1", [id]);
    expect(upd.affectedRows).toBe(0);
    const del = await t.db.query("delete from public.advent_comments where id = $1", [id]);
    expect(del.affectedRows).toBe(0);

    await t.asUser(admin);
    const adminDel = await t.db.query("delete from public.advent_comments where id = $1", [id]);
    expect(adminDel.affectedRows).toBe(1);
  });

  it("уведомления видны только владельцу; можно отметить прочитанными", async () => {
    await t.asUser(alice);
    const all = await one<{ n: number }>("select count(*)::int as n from public.notifications");
    const mine = await one<{ n: number }>("select count(*)::int as n from public.notifications where user_id = $1", [
      alice,
    ]);
    expect(all.n).toBe(mine.n);

    await t.db.query("update public.notifications set read_at = now() where read_at is null");
    const unread = await one<{ n: number }>("select count(*)::int as n from public.notifications where read_at is null");
    expect(unread.n).toBe(0);

    await t.asUser(bob);
    const bobUnread = await one<{ n: number }>(
      "select count(*)::int as n from public.notifications where read_at is null"
    );
    expect(bobUnread.n).toBeGreaterThan(0);
  });

  it("не больше 10 комментариев в минуту", async () => {
    await t.asUser(carol);
    const { rows } = await t.db.query<{ n: number }>(
      "select count(*)::int as n from public.advent_comments where user_id = $1 and created_at > now() - interval '1 minute'",
      [carol]
    );
    for (let i = rows[0].n; i < 10; i += 1) await comment(carol, `флуд ${i}`);
    await rejects(comment(carol, "одиннадцатый"), /Слишком много/);
  });
});

describe("удаление публикации", () => {
  it("каскадно удаляет комментарии, реакции, уведомления и очки; возвращает файлы", async () => {
    await t.setToday("2026-12-11");
    await t.asSuperuser();
    const post = (await one<{ id: string }>(
      "select id from public.advent_submissions where user_id = $1 and day_number = 11",
      [bob]
    )).id;

    await t.asUser(bob);
    const paths = await one<{ p: string[] }>("select public.advent_delete_submission($1) as p", [post]);
    expect(paths.p).toEqual([`${bob}/tea2.jpg`]);

    await t.asSuperuser();
    const left = await one<{ c: number; r: number; n: number; i: number; pr: number }>(
      `select (select count(*)::int from public.advent_comments where submission_id = $1) as c,
              (select count(*)::int from public.advent_reactions where submission_id = $1) as r,
              (select count(*)::int from public.notifications where submission_id = $1) as n,
              (select count(*)::int from public.advent_submission_images where submission_id = $1) as i,
              (select count(*)::int from public.advent_progress where user_id = $2 and day_number = 11) as pr`,
      [post, bob]
    );
    expect(left).toEqual({ c: 0, r: 0, n: 0, i: 0, pr: 0 });
  });

  it("чужую публикацию удаляет только админ — даже после окна", async () => {
    await t.setToday("2026-12-20");
    await t.asSuperuser();
    const post = (await one<{ id: string }>(
      "select id from public.advent_submissions where user_id = $1 and day_number = 9",
      [bob]
    )).id;

    await t.asUser(alice);
    await rejects(t.db.query("select public.advent_delete_submission($1)", [post]), /только свои/);

    await t.asUser(admin);
    await expect(t.db.query("select public.advent_delete_submission($1)", [post])).resolves.toBeTruthy();
  });
});

describe("администрирование заданий", () => {
  it("редактировать задания может только админ", async () => {
    await t.asUser(alice);
    await rejects(
      t.db.query("select public.admin_upsert_advent_day(6, 'x', 'y', 'text', null, true)"),
      /Только для администратора/
    );

    await t.asUser(admin);
    await t.db.query(
      "select public.admin_upsert_advent_day(6, 'Привет из детства!', 'Новое описание', 'photo', 'tasks/6.jpg', true)"
    );
    const day = await one<{ title: string; submission_type: string; image_path: string }>(
      "select title, submission_type, image_path from public.advent_days where day_number = 6"
    );
    expect(day).toEqual({ title: "Привет из детства!", submission_type: "photo", image_path: "tasks/6.jpg" });

    await rejects(
      t.db.query("select public.admin_upsert_advent_day(6, 'x', 'y', 'text', '../etc', true)"),
      /Недопустимый путь/
    );
  });
});

describe("Storage: бакет advent", () => {
  it("участник пишет только в свою папку, в tasks/ — только админ", async () => {
    await rejects(t.uploadObject(alice, `${bob}/fake.jpg`), /row-level security/);
    await rejects(t.uploadObject(alice, "tasks/x.jpg"), /row-level security/);
    await expect(t.uploadObject(admin, "tasks/x.jpg")).resolves.toBeUndefined();
    await expect(t.uploadObject(alice, `${alice}/ok.jpg`)).resolves.toBeUndefined();
  });
});
