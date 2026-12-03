/**
 * Встроенный Postgres (PGlite, WASM) с минимальными заглушками того, что
 * в реальном проекте даёт Supabase: роли anon/authenticated, auth.uid(),
 * схема storage. Позволяет проверять миграции, RLS и SQL-функции адвента
 * в `npm test` без Docker и без `supabase start`.
 *
 * Это не замена `npm run test:rls` на настоящем стеке Supabase — PostgREST,
 * GoTrue и Storage API здесь не участвуют, только сама база.
 */
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const ROOT = path.resolve(__dirname, "../..");
const MIGRATIONS_DIR = path.join(ROOT, "supabase/migrations");

const SUPABASE_STUBS = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema storage;
create schema extensions;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth, storage, public to anon, authenticated, service_role;
create table storage.buckets (
  id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text, name text, owner_id text, created_at timestamptz default now()
);
alter table storage.objects enable row level security;
grant select, insert, delete on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
`;

function migrationFiles() {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

function readSql(file: string) {
  // pgcrypto не собран в PGlite; gen_random_uuid() встроен в Postgres 13+.
  return fs.readFileSync(file, "utf8").replace(/create extension if not exists pgcrypto;/i, "");
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>;

/**
 * @param beforeMigration — хук, который выполняется перед указанной миграцией
 *   (например, чтобы наполнить базу «старыми» данными и проверить апгрейд).
 */
export async function createTestDb(opts: {
  seed?: boolean;
  beforeMigration?: Record<string, (db: PGlite) => Promise<void>>;
} = {}) {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);

  for (const file of migrationFiles()) {
    const hook = opts.beforeMigration?.[file];
    if (hook) await hook(db);
    await db.exec(readSql(path.join(MIGRATIONS_DIR, file)));
  }
  if (opts.seed !== false) {
    await db.exec(readSql(path.join(ROOT, "supabase/seed.sql")));
  }

  // «Сегодня» по Ташкенту подменяется в тестах через настройку test.today.
  await db.exec(`
    create or replace function public.tashkent_today() returns date language sql stable as $$
      select coalesce(
        nullif(current_setting('test.today', true), '')::date,
        (now() at time zone 'Asia/Tashkent')::date
      )
    $$;
  `);

  async function createUser(email: string, profile: { first_name?: string; role?: "admin" } = {}) {
    await asSuperuser();
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email) values ($1) returning id",
      [email]
    );
    const id = rows[0].id;
    await db.query(
      "update public.profiles set first_name = $2, last_name = 'Тест', department = 'QA', role = $3 where id = $1",
      [id, profile.first_name ?? email, profile.role ?? "participant"]
    );
    return id;
  }

  async function asSuperuser() {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }

  /** Дальнейшие запросы выполняются как залогиненный пользователь (роль authenticated). */
  async function asUser(id: string) {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
    await db.exec("set role authenticated");
  }

  async function setToday(date: string | null) {
    await db.query("select set_config('test.today', $1, false)", [date ?? ""]);
  }

  /** Имитирует загрузку файла в бакет advent (как сделал бы Storage API). */
  async function uploadObject(ownerId: string, name: string) {
    await asUser(ownerId);
    await db.query("insert into storage.objects (bucket_id, name, owner_id) values ('advent', $1, $2)", [
      name,
      ownerId,
    ]);
  }

  return { db, createUser, asUser, asSuperuser, setToday, uploadObject };
}
