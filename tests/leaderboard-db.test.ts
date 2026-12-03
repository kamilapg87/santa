/** Топ по очкам адвента: без нулей, общие места, своя строка, админ не в топе. */
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./helpers/pg-supabase";

let t: TestDb;
const ids: Record<string, string> = {};

type Row = { user_id: string; points: number; tasks_done: number; place: number };

beforeAll(async () => {
  t = await createTestDb();
  ids.admin = await t.createUser("lb-admin@uzum.com", { first_name: "Админ", role: "admin" });
  for (const n of ["a", "b", "c", "zero"]) ids[n] = await t.createUser(`lb-${n}@uzum.com`, { first_name: n });
  // 21 человек с 1 очком, чтобы «c» оказался вне топ-20.
  for (let i = 0; i < 21; i++) ids[`f${i}`] = await t.createUser(`lb-f${i}@uzum.com`, { first_name: `f${i}` });

  await t.asSuperuser();
  const give = (user: string, day: number, points: number, completed = true) =>
    t.db.query(
      "insert into public.advent_progress (user_id, day_number, completed, points_awarded, completed_at) values ($1, $2, $3, $4, now())",
      [user, day, completed, points]
    );
  await give(ids.a, 5, 10);
  await give(ids.a, 6, 10);
  await give(ids.b, 5, 10);
  await give(ids.b, 6, 10);
  await give(ids.admin, 5, 10);
  await give(ids.zero, 5, 0, false);
  for (let i = 0; i < 21; i++) await give(ids[`f${i}`], 5, 2);
  await give(ids.c, 5, 0, false);
  await give(ids.c, 7, 1);
  await t.db.query("update public.advent_progress set completed_at = now() + interval '1 day' where user_id = $1", [
    ids.f0,
  ]);
}, 60_000);

async function board(user: string) {
  await t.asUser(user);
  return (await t.db.query<Row>("select user_id, points, tasks_done, place from public.advent_leaderboard()")).rows;
}

describe("advent_leaderboard", () => {
  it("равные очки — общее место, без нулей и без админа", async () => {
    const rows = await board(ids.a);
    expect(rows.slice(0, 2).map((r) => r.place)).toEqual([1, 1]);
    expect(rows[0]).toMatchObject({ points: 20, tasks_done: 2 });
    expect(rows[2].place).toBe(3);
    const users = rows.map((r) => r.user_id);
    expect(users).not.toContain(ids.zero);
    expect(users).not.toContain(ids.admin);
    expect(rows.every((r) => r.place <= 20)).toBe(true);
  });

  it("игрок вне топ-20 видит свою строку", async () => {
    const rows = await board(ids.c);
    const mine = rows.find((r) => r.user_id === ids.c);
    expect(mine).toMatchObject({ points: 1, tasks_done: 1, place: 24 });
    expect(rows.filter((r) => r.place > 20)).toHaveLength(1);
  });
});
