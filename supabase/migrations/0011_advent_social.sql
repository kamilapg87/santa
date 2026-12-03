-- Адвент 2.0: 27 заданий 5–31 декабря с публикациями, общим чатом по дням,
-- комментариями, реакциями и внутренними уведомлениями.
--
-- Принципы (те же, что в 0001–0010):
--   * таблицы закрыты `revoke all`, права выдаются явно;
--   * всё, что зависит от времени или чужих данных, проверяется в
--     SECURITY DEFINER функциях, а не на клиенте;
--   * «сегодня» — дата по Asia/Tashkent, вычисленная на стороне БД.
--
-- Существующие данные не удаляются: advent_days расширяется новыми колонками,
-- дни, не входящие в новый период, скрываются флагом is_active (см. seed.sql),
-- advent_progress продолжает хранить очки для Деревни и лидерборда.

-- ---------------------------------------------------------------------------
-- 1. Расширение advent_days
-- ---------------------------------------------------------------------------

alter table public.advent_days
  add column if not exists task_date date,
  add column if not exists submission_type text not null default 'text',
  add column if not exists image_path text,
  add column if not exists is_active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'advent_days_submission_type_check'
  ) then
    alter table public.advent_days
      add constraint advent_days_submission_type_check
      check (submission_type in ('photo', 'text', 'link', 'image'));
  end if;
end;
$$;

-- Год события. Одно событие на один деплой (см. README, «Известные ограничения»).
create or replace function public.advent_event_year()
returns integer
language sql
immutable
as $$
  select 2026;
$$;

update public.advent_days
set task_date = make_date(public.advent_event_year(), 12, day_number)
where task_date is null;

create or replace function public.advent_days_fill_task_date()
returns trigger
language plpgsql
as $$
begin
  if new.task_date is null then
    new.task_date := make_date(public.advent_event_year(), 12, new.day_number);
  end if;
  return new;
end;
$$;

drop trigger if exists advent_days_fill_task_date on public.advent_days;
create trigger advent_days_fill_task_date
  before insert on public.advent_days
  for each row execute function public.advent_days_fill_task_date();

alter table public.advent_days alter column task_date set not null;
create unique index if not exists advent_days_task_date_key on public.advent_days (task_date);

-- Скрытые дни видит только админ.
drop policy if exists "advent_days_select_all" on public.advent_days;
drop policy if exists "advent_days_select_active_or_admin" on public.advent_days;
create policy "advent_days_select_active_or_admin" on public.advent_days
  for select
  to authenticated
  using (is_active or public.is_admin());

grant select (task_date, submission_type, image_path, is_active, updated_at)
  on public.advent_days to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Время: «сегодня» по Ташкенту и состояние дня
-- ---------------------------------------------------------------------------

create or replace function public.tashkent_today()
returns date
language sql
stable
as $$
  select (now() at time zone 'Asia/Tashkent')::date;
$$;

-- Чистая функция (без now()), поэтому её легко проверить тестами.
--   future    — день ещё не наступил: можно читать, нельзя публиковать;
--   today     — можно публиковать и редактировать;
--   yesterday — можно опубликовать, если ещё не опубликовано, и редактировать;
--   past      — только просмотр (обсуждать и реагировать можно).
-- После 31 декабря года задания все декабрьские дни становятся past.
create or replace function public.advent_day_state(p_task_date date, p_today date)
returns text
language sql
immutable
as $$
  select case
    when p_today < p_task_date then 'future'
    when p_today > make_date(extract(year from p_task_date)::integer, 12, 31) then 'past'
    when p_today = p_task_date then 'today'
    when p_today = p_task_date + 1 then 'yesterday'
    else 'past'
  end;
$$;

grant execute on function public.tashkent_today() to authenticated;
grant execute on function public.advent_day_state(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Публикации (выполнения заданий) и вложения
-- ---------------------------------------------------------------------------

create table if not exists public.advent_submissions (
  id uuid primary key default gen_random_uuid(),
  day_number integer not null references public.advent_days (day_number),
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text check (body is null or char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint advent_submissions_one_per_user_day unique (user_id, day_number)
);

create index if not exists advent_submissions_day_created_idx
  on public.advent_submissions (day_number, created_at desc);

create table if not exists public.advent_submission_images (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.advent_submissions (id) on delete cascade,
  storage_path text not null unique,
  position smallint not null check (position between 0 and 4),
  created_at timestamptz not null default now()
);

create index if not exists advent_submission_images_submission_idx
  on public.advent_submission_images (submission_id, position);

alter table public.advent_submissions enable row level security;
alter table public.advent_submission_images enable row level security;
revoke all on public.advent_submissions from anon, authenticated;
revoke all on public.advent_submission_images from anon, authenticated;

-- Все публикации видны всем зарегистрированным. Запись — только через функции ниже.
drop policy if exists "advent_submissions_select_all" on public.advent_submissions;
create policy "advent_submissions_select_all" on public.advent_submissions
  for select to authenticated using (true);
drop policy if exists "advent_submission_images_select_all" on public.advent_submission_images;
create policy "advent_submission_images_select_all" on public.advent_submission_images
  for select to authenticated using (true);

grant select on public.advent_submissions to authenticated;
grant select on public.advent_submission_images to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Комментарии
-- ---------------------------------------------------------------------------

create table if not exists public.advent_comments (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.advent_submissions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists advent_comments_submission_created_idx
  on public.advent_comments (submission_id, created_at);
create index if not exists advent_comments_user_created_idx
  on public.advent_comments (user_id, created_at desc);

alter table public.advent_comments enable row level security;
revoke all on public.advent_comments from anon, authenticated;

drop policy if exists "advent_comments_select_all" on public.advent_comments;
create policy "advent_comments_select_all" on public.advent_comments
  for select to authenticated using (true);

drop policy if exists "advent_comments_insert_own" on public.advent_comments;
create policy "advent_comments_insert_own" on public.advent_comments
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "advent_comments_update_own" on public.advent_comments;
create policy "advent_comments_update_own" on public.advent_comments
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "advent_comments_delete_own_or_admin" on public.advent_comments;
create policy "advent_comments_delete_own_or_admin" on public.advent_comments
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

grant select, delete on public.advent_comments to authenticated;
grant insert (submission_id, user_id, body) on public.advent_comments to authenticated;
grant update (body) on public.advent_comments to authenticated;

-- Защита от флуда: не больше 10 комментариев в минуту от одного человека.
create or replace function public.advent_comments_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.body := btrim(new.body);
    if (
      select count(*) from public.advent_comments c
      where c.user_id = new.user_id and c.created_at > now() - interval '1 minute'
    ) >= 10 then
      raise exception 'Слишком много комментариев подряд — передохните минутку'
        using errcode = 'P0001';
    end if;
  elsif tg_op = 'UPDATE' then
    new.body := btrim(new.body);
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists advent_comments_before_write on public.advent_comments;
create trigger advent_comments_before_write
  before insert or update on public.advent_comments
  for each row execute function public.advent_comments_before_write();

-- ---------------------------------------------------------------------------
-- 5. Реакции: одна активная реакция одного человека на одну публикацию
-- ---------------------------------------------------------------------------

create table if not exists public.advent_reactions (
  submission_id uuid not null references public.advent_submissions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reaction text not null check (reaction in ('heart', 'tree', 'laugh')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (submission_id, user_id)
);

alter table public.advent_reactions enable row level security;
revoke all on public.advent_reactions from anon, authenticated;

-- Видно всем — чтобы можно было посмотреть, кто поставил реакцию.
drop policy if exists "advent_reactions_select_all" on public.advent_reactions;
create policy "advent_reactions_select_all" on public.advent_reactions
  for select to authenticated using (true);

grant select on public.advent_reactions to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Уведомления (внутри сайта). Общая таблица: type расширяется по мере надобности.
-- ---------------------------------------------------------------------------

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete cascade,
  type text not null check (type in (
    'advent_comment_on_my_post',
    'advent_reaction_on_my_post',
    'advent_comment_in_thread'
  )),
  submission_id uuid references public.advent_submissions (id) on delete cascade,
  comment_id uuid references public.advent_comments (id) on delete cascade,
  reaction text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_not_self check (actor_id is null or actor_id <> user_id)
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Новый комментарий → автору публикации и всем, кто ранее комментировал.
-- Сам себе человек уведомлений не получает.
create or replace function public.advent_comments_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
begin
  select user_id into v_author from public.advent_submissions where id = new.submission_id;

  if v_author is not null and v_author <> new.user_id then
    insert into public.notifications (user_id, actor_id, type, submission_id, comment_id)
    values (v_author, new.user_id, 'advent_comment_on_my_post', new.submission_id, new.id);
  end if;

  insert into public.notifications (user_id, actor_id, type, submission_id, comment_id)
  select distinct c.user_id, new.user_id, 'advent_comment_in_thread', new.submission_id, new.id
  from public.advent_comments c
  where c.submission_id = new.submission_id
    and c.id <> new.id
    and c.user_id <> new.user_id
    and c.user_id is distinct from v_author;

  return new;
end;
$$;

drop trigger if exists advent_comments_notify on public.advent_comments;
create trigger advent_comments_notify
  after insert on public.advent_comments
  for each row execute function public.advent_comments_notify();

-- ---------------------------------------------------------------------------
-- 7. Storage: приватный бакет для фото
--    <user_id>/<uuid>.<ext> — фото публикаций, пишет только владелец папки;
--    tasks/<...>            — картинки к заданиям, пишет только админ.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'advent', 'advent', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Сколько файлов пользователь загрузил за последний час (для лимита на загрузку).
create or replace function public.advent_recent_upload_count()
returns integer
language sql
stable
security definer
set search_path = public, storage
as $$
  select count(*)::integer
  from storage.objects o
  where o.bucket_id = 'advent'
    and o.owner_id = auth.uid()::text
    and o.created_at > now() - interval '1 hour';
$$;

revoke all on function public.advent_recent_upload_count() from public;
grant execute on function public.advent_recent_upload_count() to authenticated;

drop policy if exists "advent_objects_select" on storage.objects;
create policy "advent_objects_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'advent');

drop policy if exists "advent_objects_insert" on storage.objects;
create policy "advent_objects_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'advent'
    and (
      ((storage.foldername(name))[1] = auth.uid()::text and public.advent_recent_upload_count() < 40)
      or ((storage.foldername(name))[1] = 'tasks' and public.is_admin())
    )
  );

drop policy if exists "advent_objects_delete" on storage.objects;
create policy "advent_objects_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'advent'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- ---------------------------------------------------------------------------
-- 8. Функции записи публикаций
-- ---------------------------------------------------------------------------

-- Общая проверка списка картинок: ≤ 5, без дублей, только из своей папки
-- и только реально загруженные в бакет advent.
create or replace function public.advent_validate_image_paths(p_user uuid, p_paths text[])
returns text[]
language plpgsql
stable
security definer
set search_path = public, storage
as $$
declare
  v_paths text[] := coalesce(p_paths, array[]::text[]);
  v_path text;
begin
  if cardinality(v_paths) > 5 then
    raise exception 'Можно прикрепить не больше 5 изображений' using errcode = 'P0001';
  end if;
  if cardinality(v_paths) <> (select count(distinct x) from unnest(v_paths) x) then
    raise exception 'Одно и то же изображение прикреплено дважды' using errcode = 'P0001';
  end if;
  foreach v_path in array v_paths loop
    if v_path is null or v_path not like p_user::text || '/%' or v_path like '%..%' then
      raise exception 'Недопустимый путь к изображению' using errcode = 'P0001';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'advent' and o.name = v_path) then
      raise exception 'Изображение не найдено — загрузите его ещё раз' using errcode = 'P0001';
    end if;
  end loop;
  return v_paths;
end;
$$;

revoke all on function public.advent_validate_image_paths(uuid, text[]) from public;

create or replace function public.advent_require_open_day(p_day integer)
returns public.advent_days
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_day public.advent_days;
  v_state text;
begin
  select * into v_day from public.advent_days where day_number = p_day and is_active;
  if v_day.day_number is null then
    raise exception 'Такого задания нет' using errcode = 'P0001';
  end if;
  v_state := public.advent_day_state(v_day.task_date, public.tashkent_today());
  if v_state = 'future' then
    raise exception 'Это задание ещё не открылось — загляните в его день' using errcode = 'P0001';
  end if;
  if v_state = 'past' then
    raise exception 'Время для выполнения этого задания уже прошло' using errcode = 'P0001';
  end if;
  return v_day;
end;
$$;

revoke all on function public.advent_require_open_day(integer) from public;

create or replace function public.advent_create_submission(p_day integer, p_body text, p_image_paths text[])
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_day public.advent_days;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_paths text[];
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Нужно войти' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and is_active) then
    raise exception 'Профиль неактивен' using errcode = 'P0001';
  end if;

  v_day := public.advent_require_open_day(p_day);
  v_paths := public.advent_validate_image_paths(v_uid, p_image_paths);

  if v_body is null and cardinality(v_paths) = 0 then
    raise exception 'Добавьте текст или хотя бы одну фотографию' using errcode = 'P0001';
  end if;
  if v_body is not null and char_length(v_body) > 4000 then
    raise exception 'Текст слишком длинный (максимум 4000 символов)' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.advent_submissions where user_id = v_uid and day_number = p_day) then
    raise exception 'Вы уже выполнили это задание — его можно отредактировать' using errcode = 'P0001';
  end if;

  insert into public.advent_submissions (day_number, user_id, body)
  values (p_day, v_uid, v_body)
  returning id into v_id;

  insert into public.advent_submission_images (submission_id, storage_path, position)
  select v_id, path, (ord - 1)::smallint
  from unnest(v_paths) with ordinality as t (path, ord);

  -- Очки за выполнение — в существующий advent_progress (Деревня, лидерборд).
  insert into public.advent_progress (user_id, day_number, completed, points_awarded, attempts, completed_at)
  values (v_uid, p_day, true, v_day.points_value, 1, now())
  on conflict (user_id, day_number) do update
    set completed = true,
        points_awarded = v_day.points_value,
        completed_at = coalesce(public.advent_progress.completed_at, now());

  return v_id;
end;
$$;

-- Возвращает пути картинок, которые больше не используются (их удаляет из
-- Storage серверный код после успешного обновления).
create or replace function public.advent_update_submission(p_submission_id uuid, p_body text, p_image_paths text[])
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sub public.advent_submissions;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_paths text[];
  v_removed text[];
begin
  if v_uid is null then
    raise exception 'Нужно войти' using errcode = 'P0001';
  end if;

  select * into v_sub from public.advent_submissions where id = p_submission_id for update;
  if v_sub.id is null or v_sub.user_id <> v_uid then
    raise exception 'Публикация не найдена' using errcode = 'P0001';
  end if;

  perform public.advent_require_open_day(v_sub.day_number);
  v_paths := public.advent_validate_image_paths(v_uid, p_image_paths);

  if v_body is null and cardinality(v_paths) = 0 then
    raise exception 'Добавьте текст или хотя бы одну фотографию' using errcode = 'P0001';
  end if;
  if v_body is not null and char_length(v_body) > 4000 then
    raise exception 'Текст слишком длинный (максимум 4000 символов)' using errcode = 'P0001';
  end if;

  -- Картинка не может «переехать» из чужой публикации.
  if exists (
    select 1 from public.advent_submission_images i
    where i.storage_path = any (v_paths) and i.submission_id <> v_sub.id
  ) then
    raise exception 'Недопустимое изображение' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(storage_path), array[]::text[]) into v_removed
  from public.advent_submission_images
  where submission_id = v_sub.id and not (storage_path = any (v_paths));

  delete from public.advent_submission_images where submission_id = v_sub.id;
  insert into public.advent_submission_images (submission_id, storage_path, position)
  select v_sub.id, path, (ord - 1)::smallint
  from unnest(v_paths) with ordinality as t (path, ord);

  update public.advent_submissions
  set body = v_body, updated_at = now()
  where id = v_sub.id;

  return v_removed;
end;
$$;

-- Автор — только пока задание открыто для редактирования (сегодня/вчера),
-- админ — всегда (модерация). Комментарии, реакции, вложения и уведомления
-- удаляются каскадно; очки за день снимаются. Возвращает пути файлов для Storage.
create or replace function public.advent_delete_submission(p_submission_id uuid)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sub public.advent_submissions;
  v_paths text[];
begin
  if v_uid is null then
    raise exception 'Нужно войти' using errcode = 'P0001';
  end if;

  select * into v_sub from public.advent_submissions where id = p_submission_id for update;
  if v_sub.id is null then
    raise exception 'Публикация не найдена' using errcode = 'P0001';
  end if;

  if not public.is_admin() then
    if v_sub.user_id <> v_uid then
      raise exception 'Можно удалять только свои публикации' using errcode = 'P0001';
    end if;
    perform public.advent_require_open_day(v_sub.day_number);
  end if;

  select coalesce(array_agg(storage_path), array[]::text[]) into v_paths
  from public.advent_submission_images where submission_id = v_sub.id;

  delete from public.advent_submissions where id = v_sub.id;
  delete from public.advent_progress where user_id = v_sub.user_id and day_number = v_sub.day_number;

  return v_paths;
end;
$$;

-- Повторное нажатие той же реакции снимает её, другая — заменяет.
-- Возвращает итоговую реакцию пользователя (или null).
create or replace function public.advent_toggle_reaction(p_submission_id uuid, p_reaction text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_author uuid;
  v_current text;
begin
  if v_uid is null then
    raise exception 'Нужно войти' using errcode = 'P0001';
  end if;
  if p_reaction is null or p_reaction not in ('heart', 'tree', 'laugh') then
    raise exception 'Неизвестная реакция' using errcode = 'P0001';
  end if;

  select user_id into v_author from public.advent_submissions where id = p_submission_id;
  if v_author is null then
    raise exception 'Публикация не найдена' using errcode = 'P0001';
  end if;
  if v_author = v_uid then
    raise exception 'Нельзя реагировать на свою публикацию' using errcode = 'P0001';
  end if;

  select reaction into v_current from public.advent_reactions
  where submission_id = p_submission_id and user_id = v_uid
  for update;

  -- Одно уведомление на пару (автор, реагирующий): старое заменяется.
  delete from public.notifications
  where user_id = v_author and actor_id = v_uid
    and submission_id = p_submission_id and type = 'advent_reaction_on_my_post';

  if v_current = p_reaction then
    delete from public.advent_reactions where submission_id = p_submission_id and user_id = v_uid;
    return null;
  end if;

  insert into public.advent_reactions (submission_id, user_id, reaction)
  values (p_submission_id, v_uid, p_reaction)
  on conflict (submission_id, user_id) do update
    set reaction = excluded.reaction, updated_at = now();

  insert into public.notifications (user_id, actor_id, type, submission_id, reaction)
  values (v_author, v_uid, 'advent_reaction_on_my_post', p_submission_id, p_reaction);

  return p_reaction;
end;
$$;

-- Имена авторов для ленты. profiles закрыта RLS (имена коллег видны только
-- связанным парам), поэтому здесь отдаются только безопасные поля.
create or replace function public.advent_authors(p_ids uuid[])
returns table (id uuid, first_name text, last_name text, department text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.first_name, p.last_name, p.department
  from public.profiles p
  where p.id = any (p_ids);
$$;

-- Агрегаты для ленты. Считаются в базе, чтобы не упираться в max_rows PostgREST
-- (1000 строк) при большом числе реакций и комментариев. security invoker:
-- читают только то, что и так открыто RLS.
create or replace function public.advent_day_counts()
returns table (day_number integer, submissions integer)
language sql
stable
set search_path = public
as $$
  select s.day_number, count(*)::integer
  from public.advent_submissions s
  group by s.day_number;
$$;

create or replace function public.advent_post_stats(p_ids uuid[])
returns table (
  submission_id uuid,
  comment_count integer,
  heart integer,
  tree integer,
  laugh integer,
  my_reaction text
)
language sql
stable
set search_path = public
as $$
  select
    s.id,
    (select count(*)::integer from public.advent_comments c where c.submission_id = s.id),
    (select count(*)::integer from public.advent_reactions r where r.submission_id = s.id and r.reaction = 'heart'),
    (select count(*)::integer from public.advent_reactions r where r.submission_id = s.id and r.reaction = 'tree'),
    (select count(*)::integer from public.advent_reactions r where r.submission_id = s.id and r.reaction = 'laugh'),
    (select r.reaction from public.advent_reactions r where r.submission_id = s.id and r.user_id = auth.uid())
  from public.advent_submissions s
  where s.id = any (p_ids);
$$;

revoke all on function public.advent_day_counts() from public;
revoke all on function public.advent_post_stats(uuid[]) from public;
grant execute on function public.advent_day_counts() to authenticated;
grant execute on function public.advent_post_stats(uuid[]) to authenticated;

revoke all on function public.advent_create_submission(integer, text, text[]) from public;
revoke all on function public.advent_update_submission(uuid, text, text[]) from public;
revoke all on function public.advent_delete_submission(uuid) from public;
revoke all on function public.advent_toggle_reaction(uuid, text) from public;
revoke all on function public.advent_authors(uuid[]) from public;
grant execute on function public.advent_create_submission(integer, text, text[]) to authenticated;
grant execute on function public.advent_update_submission(uuid, text, text[]) to authenticated;
grant execute on function public.advent_delete_submission(uuid) to authenticated;
grant execute on function public.advent_toggle_reaction(uuid, text) to authenticated;
grant execute on function public.advent_authors(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Администрирование заданий (через ту же роль admin)
-- ---------------------------------------------------------------------------

create or replace function public.admin_upsert_advent_day(
  p_day integer,
  p_title text,
  p_content text,
  p_submission_type text,
  p_image_path text,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_content text := btrim(coalesce(p_content, ''));
  v_image text := nullif(btrim(coalesce(p_image_path, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Только для администратора' using errcode = 'P0001';
  end if;
  if p_day is null or p_day not between 1 and 31 then
    raise exception 'День должен быть от 1 до 31' using errcode = 'P0001';
  end if;
  if char_length(v_title) not between 1 and 200 then
    raise exception 'Название: от 1 до 200 символов' using errcode = 'P0001';
  end if;
  if char_length(v_content) not between 1 and 2000 then
    raise exception 'Описание: от 1 до 2000 символов' using errcode = 'P0001';
  end if;
  if p_submission_type not in ('photo', 'text', 'link', 'image') then
    raise exception 'Неизвестный тип выполнения' using errcode = 'P0001';
  end if;
  if v_image is not null and (v_image not like 'tasks/%' or v_image like '%..%') then
    raise exception 'Недопустимый путь к картинке задания' using errcode = 'P0001';
  end if;

  insert into public.advent_days
    (day_number, type, title, content, points_value, correct_answer, submission_type, image_path, is_active, updated_at)
  values
    (p_day, 'task', v_title, v_content, 10, null, p_submission_type, v_image, coalesce(p_is_active, true), now())
  on conflict (day_number) do update set
    type = 'task',
    correct_answer = null,
    title = excluded.title,
    content = excluded.content,
    submission_type = excluded.submission_type,
    image_path = excluded.image_path,
    is_active = excluded.is_active,
    updated_at = now();
end;
$$;

revoke all on function public.admin_upsert_advent_day(integer, text, text, text, text, boolean) from public;
grant execute on function public.admin_upsert_advent_day(integer, text, text, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Старые способы выполнения адвента
-- ---------------------------------------------------------------------------
-- «Отметить выполненным» без публикации больше не поддерживается: задания
-- выполняются только публикацией (advent_create_submission). Сигнатуры
-- сохранены, чтобы старые клиенты получали понятную ошибку.

create or replace function public.complete_task(p_day integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'Задания адвента теперь выполняются публикацией' using errcode = 'P0001';
end;
$$;

-- Загадки работают как раньше, но только для активных дней.
create or replace function public.submit_riddle_guess(p_day integer, p_guess text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day record;
  v_today_day integer;
  v_today_month integer;
  v_correct boolean;
begin
  select * into v_day from public.advent_days where day_number = p_day and is_active;
  if v_day is null or v_day.type <> 'riddle' then
    raise exception 'day % is not a riddle', p_day;
  end if;

  v_today_day := extract(day from (now() at time zone 'Asia/Tashkent'))::integer;
  v_today_month := extract(month from (now() at time zone 'Asia/Tashkent'))::integer;
  if v_today_month <> 12 or p_day > v_today_day then
    raise exception 'this door is not open yet';
  end if;

  v_correct := lower(trim(p_guess)) = lower(trim(v_day.correct_answer));

  insert into public.advent_progress (user_id, day_number, completed, points_awarded, attempts, completed_at)
  values (
    auth.uid(), p_day, v_correct,
    case when v_correct then v_day.points_value else 0 end,
    1,
    case when v_correct then now() else null end
  )
  on conflict (user_id, day_number) do update
    set attempts = public.advent_progress.attempts + 1,
        completed = public.advent_progress.completed or v_correct,
        points_awarded = case
          when public.advent_progress.completed then public.advent_progress.points_awarded
          when v_correct then v_day.points_value
          else public.advent_progress.points_awarded
        end,
        completed_at = case
          when public.advent_progress.completed then public.advent_progress.completed_at
          when v_correct then now()
          else public.advent_progress.completed_at
        end;

  return v_correct;
end;
$$;
