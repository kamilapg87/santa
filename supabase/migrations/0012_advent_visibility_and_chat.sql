-- 1) Задания адвента видны участникам только до «завтра» включительно
--    (по Asia/Tashkent). Более поздние дни календарь показывает замком —
--    номер и дата отдаются через advent_calendar(), а текст задания закрыт RLS.
-- 2) Общий чат адвента: сообщения в любое время, не привязаны к заданиям.

-- ---------------------------------------------------------------------------
-- 1. Видимость заданий
-- ---------------------------------------------------------------------------

drop policy if exists "advent_days_select_active_or_admin" on public.advent_days;
drop policy if exists "advent_days_select_open_or_admin" on public.advent_days;
create policy "advent_days_select_open_or_admin" on public.advent_days
  for select
  to authenticated
  using (
    (is_active and task_date <= public.tashkent_today() + 1)
    or public.is_admin()
  );

-- Сетка календаря: все активные дни без текста заданий.
create or replace function public.advent_calendar()
returns table (day_number integer, task_date date, is_open boolean)
language sql
stable
security definer
set search_path = public
as $$
  select d.day_number, d.task_date, d.task_date <= public.tashkent_today() + 1
  from public.advent_days d
  where d.is_active
  order by d.day_number;
$$;

revoke all on function public.advent_calendar() from public;
grant execute on function public.advent_calendar() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Общий чат
-- ---------------------------------------------------------------------------

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_created_idx on public.chat_messages (created_at desc);
create index if not exists chat_messages_user_created_idx on public.chat_messages (user_id, created_at desc);

alter table public.chat_messages enable row level security;
revoke all on public.chat_messages from anon, authenticated;

drop policy if exists "chat_messages_select_all" on public.chat_messages;
create policy "chat_messages_select_all" on public.chat_messages
  for select to authenticated using (true);

drop policy if exists "chat_messages_insert_own" on public.chat_messages;
create policy "chat_messages_insert_own" on public.chat_messages
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "chat_messages_delete_own_or_admin" on public.chat_messages;
create policy "chat_messages_delete_own_or_admin" on public.chat_messages
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

grant select, delete on public.chat_messages to authenticated;
grant insert (user_id, body) on public.chat_messages to authenticated;

-- Защита от флуда: не больше 15 сообщений в минуту от одного человека.
create or replace function public.chat_messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.body := btrim(new.body);
  if (
    select count(*) from public.chat_messages m
    where m.user_id = new.user_id and m.created_at > now() - interval '1 minute'
  ) >= 15 then
    raise exception 'Слишком много сообщений подряд — передохните минутку'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists chat_messages_before_insert on public.chat_messages;
create trigger chat_messages_before_insert
  before insert on public.chat_messages
  for each row execute function public.chat_messages_before_insert();
