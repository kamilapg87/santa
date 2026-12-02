-- Пары Санта → подопечный. Это самая секретная таблица в проекте.
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  draw_generation integer not null,
  santa_id uuid not null references public.profiles (id) on delete cascade,
  giftee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'not_started' check (status in ('not_started', 'bought', 'wrapped', 'ready')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assignments_not_self check (santa_id <> giftee_id),
  constraint assignments_unique_santa unique (draw_generation, santa_id),
  constraint assignments_unique_giftee unique (draw_generation, giftee_id)
);

alter table public.assignments enable row level security;

revoke all on public.assignments from anon, authenticated;

create or replace function public.is_santa_of(target_giftee uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.assignments
    where santa_id = auth.uid()
      and giftee_id = target_giftee
      and draw_generation = public.current_draw_generation()
  );
$$;

create or replace function public.is_giftee_of_revealed(target_santa uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.santas_revealed() and exists (
    select 1 from public.assignments
    where giftee_id = auth.uid()
      and santa_id = target_santa
      and draw_generation = public.current_draw_generation()
  );
$$;

revoke all on function public.is_santa_of(uuid) from public;
revoke all on function public.is_giftee_of_revealed(uuid) from public;
grant execute on function public.is_santa_of(uuid) to authenticated;
grant execute on function public.is_giftee_of_revealed(uuid) to authenticated;

-- SELECT: свою пару как Санта — всегда; свою пару как подопечный и админ — только после раскрытия.
create policy "assignments_select_own_or_revealed" on public.assignments
  for select
  to authenticated
  using (
    santa_id = auth.uid()
    or (giftee_id = auth.uid() and public.santas_revealed())
    or (public.is_admin() and public.santas_revealed())
  );

-- UPDATE: только статус подготовки подарка, и только тот, кто дарит.
create policy "assignments_update_status_by_santa" on public.assignments
  for update
  to authenticated
  using (santa_id = auth.uid())
  with check (santa_id = auth.uid());

grant select on public.assignments to authenticated;
grant update (status) on public.assignments to authenticated;
-- INSERT/DELETE нет вообще — строки создаёт и удаляет только apply_draw().
