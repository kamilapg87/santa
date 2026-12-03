-- 1) Админ видит пары всегда (раньше — только после «Раскрыть всех Сант»).
--    Участники — как и прежде: свою пару как Санта, свою входящую — после раскрытия.
-- 2) Статус вручения подарка, который ведёт админ: не уведомлён → получил
--    уведомление → подтвердил → отдал подарок. Не путать с assignments.status —
--    это статус подготовки подарка, который ставит сам Санта (Деревня).
-- 3) Публичная статистика — только агрегаты, без имён и без пар.

-- ---------------------------------------------------------------------------
-- 1. Видимость пар для админа
-- ---------------------------------------------------------------------------

drop policy if exists "assignments_select_own_or_revealed" on public.assignments;
drop policy if exists "assignments_select_own_revealed_or_admin" on public.assignments;
create policy "assignments_select_own_revealed_or_admin" on public.assignments
  for select
  to authenticated
  using (
    santa_id = auth.uid()
    or (giftee_id = auth.uid() and public.santas_revealed())
    or public.is_admin()
  );

-- ---------------------------------------------------------------------------
-- 2. Статус вручения
-- ---------------------------------------------------------------------------

alter table public.assignments
  add column if not exists delivery_status text not null default 'none',
  add column if not exists delivery_updated_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'assignments_delivery_status_check') then
    alter table public.assignments
      add constraint assignments_delivery_status_check
      check (delivery_status in ('none', 'notified', 'confirmed', 'gift_given'));
  end if;
end;
$$;

-- Колоночного права на UPDATE delivery_status у участников нет (у них только
-- update(status)) — менять его можно лишь через эту функцию.
create or replace function public.admin_set_delivery_status(p_assignment_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Только для администратора' using errcode = 'P0001';
  end if;
  if p_status is null or p_status not in ('none', 'notified', 'confirmed', 'gift_given') then
    raise exception 'Неизвестный статус' using errcode = 'P0001';
  end if;

  update public.assignments
  set delivery_status = p_status,
      delivery_updated_at = now(),
      updated_at = now()
  where id = p_assignment_id
    and draw_generation = public.current_draw_generation();

  if not found then
    raise exception 'Пара не найдена' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.admin_set_delivery_status(uuid, text) from public;
grant execute on function public.admin_set_delivery_status(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Публичная статистика (только числа)
-- ---------------------------------------------------------------------------

-- Счётчики вручения накопительные: «подтвердил» входит в «получил уведомление»,
-- «отдал подарок» — в оба.
create or replace function public.get_public_stats()
returns table (
  pairs_total integer,
  notified integer,
  confirmed integer,
  gifts_given integer,
  advent_submissions integer,
  advent_participants integer,
  advent_comments integer,
  chat_messages integer
)
language sql
stable
security definer
set search_path = public
as $$
  with a as (
    select delivery_status from public.assignments
    where draw_generation = public.current_draw_generation()
  )
  select
    (select count(*) from a)::integer,
    (select count(*) from a where delivery_status in ('notified', 'confirmed', 'gift_given'))::integer,
    (select count(*) from a where delivery_status in ('confirmed', 'gift_given'))::integer,
    (select count(*) from a where delivery_status = 'gift_given')::integer,
    (select count(*) from public.advent_submissions)::integer,
    (select count(distinct user_id) from public.advent_submissions)::integer,
    (select count(*) from public.advent_comments)::integer,
    (select count(*) from public.chat_messages)::integer;
$$;

revoke all on function public.get_public_stats() from public;
grant execute on function public.get_public_stats() to authenticated;
