/**
 * Пары и вручение подарков: админ видит все пары без раскрытия и сам в обмене
 * не участвует, участники видят только свою пару; статус вручения меняет
 * только админ; публичная статистика — только числа; регистрация — только
 * с корпоративных почт.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./helpers/pg-supabase";

let t: TestDb;
let admin: string;
let a: string;
let b: string;
let c: string;

async function rows<T>(sql: string, params: unknown[] = []) {
  return (await t.db.query<T>(sql, params)).rows;
}

beforeAll(async () => {
  t = await createTestDb();
  admin = await t.createUser("admin@uzum.com", { first_name: "Админ", role: "admin" });
  a = await t.createUser("a@uzum.com", { first_name: "А" });
  b = await t.createUser("b@kapitalbank.uz", { first_name: "Б" });
  c = await t.createUser("c@uzum.com", { first_name: "В" });

  await t.asUser(admin);
  await t.db.query("select public.apply_draw($1::jsonb)", [
    JSON.stringify([
      { santa_id: a, giftee_id: b },
      { santa_id: b, giftee_id: c },
      { santa_id: c, giftee_id: a },
    ]),
  ]);
}, 60_000);

describe("админ не участвует в обмене", () => {
  it("роль admin снимает is_participant, и вернуть его нельзя", async () => {
    await t.asSuperuser();
    const [row] = await rows<{ is_participant: boolean }>("select is_participant from public.profiles where id = $1", [
      admin,
    ]);
    expect(row.is_participant).toBe(false);

    await t.db.query("update public.profiles set is_participant = true where id = $1", [admin]);
    const [still] = await rows<{ is_participant: boolean }>(
      "select is_participant from public.profiles where id = $1",
      [admin]
    );
    expect(still.is_participant).toBe(false);
  });

  it("снятый с админки возвращается в пул", async () => {
    const tmp = await t.createUser("tmp@uzum.com", { role: "admin" });
    await t.asSuperuser();
    await t.db.query("update public.profiles set role = 'participant' where id = $1", [tmp]);
    const [row] = await rows<{ is_participant: boolean }>("select is_participant from public.profiles where id = $1", [
      tmp,
    ]);
    expect(row.is_participant).toBe(true);
    await t.db.query("delete from auth.users where id = $1", [tmp]);
  });
});

describe("регистрация только с корпоративных почт", () => {
  it.each([
    ["ivan@uzum.com", true],
    ["Ivan@UZUM.com", true],
    ["ivan@kapitalbank.uz", true],
    ["ivan@gmail.com", false],
    ["ivan@uzum.com.evil.io", false],
    ["ivan@sub.uzum.com", false],
    ["ivan+2@uzum.com", false],
  ])("%s → %s", async (email, allowed) => {
    await t.asSuperuser();
    const [row] = await rows<{ ok: boolean }>("select public.is_corporate_email($1) as ok", [email]);
    expect(row.ok).toBe(allowed);
  });

  it("новый пользователь с личной почтой не создаётся", async () => {
    await t.asSuperuser();
    await expect(t.db.query("insert into auth.users (email) values ('someone@gmail.com')")).rejects.toThrow(
      /корпоративной почты/
    );
  });
});

describe("видимость пар", () => {
  it("админ видит все пары ещё до раскрытия", async () => {
    await t.asUser(admin);
    expect(await rows("select id from public.assignments")).toHaveLength(3);
  });

  it("участник видит только свою пару как Санта", async () => {
    await t.asUser(a);
    const mine = await rows<{ santa_id: string; giftee_id: string }>(
      "select santa_id, giftee_id from public.assignments"
    );
    expect(mine).toEqual([{ santa_id: a, giftee_id: b }]);
  });
});

describe("подсказки", () => {
  it("админ видит все подсказки с автором, подопечный — нет", async () => {
    await t.asUser(a);
    const [{ g }] = await rows<{ g: number }>("select public.current_draw_generation() as g");
    await t.db.query("insert into public.hints (santa_id, giftee_id, draw_generation, text) values ($1, $2, $3, 'люблю чай')", [
      a,
      b,
      g,
    ]);

    await t.asUser(admin);
    const all = await rows<{ santa_id: string; text: string }>("select santa_id, text from public.hints");
    expect(all).toEqual([{ santa_id: a, text: "люблю чай" }]);

    await t.asUser(b);
    expect(await rows("select id from public.hints")).toHaveLength(0);
  });
});

describe("статус вручения", () => {
  it("меняет только админ; участник не может ни через функцию, ни напрямую", async () => {
    await t.asUser(admin);
    const [pair] = await rows<{ id: string }>("select id from public.assignments where santa_id = $1", [a]);

    await t.asUser(a);
    await expect(t.db.query("select public.admin_set_delivery_status($1, 'gift_given')", [pair.id])).rejects.toThrow(
      /Только для администратора/
    );
    await expect(
      t.db.query("update public.assignments set delivery_status = 'gift_given' where id = $1", [pair.id])
    ).rejects.toThrow(/permission denied/);

    await t.asUser(admin);
    await t.db.query("select public.admin_set_delivery_status($1, 'confirmed')", [pair.id]);
    await expect(t.db.query("select public.admin_set_delivery_status($1, 'lost')", [pair.id])).rejects.toThrow(
      /Неизвестный статус/
    );
    const [row] = await rows<{ delivery_status: string }>(
      "select delivery_status from public.assignments where id = $1",
      [pair.id]
    );
    expect(row.delivery_status).toBe("confirmed");
  });
});

describe("публичная статистика", () => {
  it("доступна любому участнику и содержит только накопительные числа", async () => {
    await t.asUser(admin);
    const pairs = await rows<{ id: string; santa_id: string }>("select id, santa_id from public.assignments");
    const byS = new Map(pairs.map((p) => [p.santa_id, p.id]));
    await t.db.query("select public.admin_set_delivery_status($1, 'gift_given')", [byS.get(b)]);
    await t.db.query("select public.admin_set_delivery_status($1, 'notified')", [byS.get(c)]);

    await t.asUser(b);
    const [stats] = await rows<Record<string, number>>("select * from public.get_public_stats()");
    expect(stats).toMatchObject({ pairs_total: 3, notified: 3, confirmed: 2, gifts_given: 1 });
    expect(Object.keys(stats).some((k) => k.includes("id") || k.includes("name"))).toBe(false);
  });
});
