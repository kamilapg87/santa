-- Догадка подопечного о том, кто его Санта. Можно менять до раскрытия.
create table if not exists public.guesses (
  giftee_id uuid not null references public.profiles (id) on delete cascade,
  draw_generation integer not null,
  guessed_santa_id uuid not null references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (giftee_id, draw_generation),
  constraint guesses_not_self check (guessed_santa_id <> giftee_id)
);

alter table public.guesses enable row level security;
revoke all on public.guesses from anon, authenticated;

create policy "guesses_select_own_or_admin" on public.guesses
  for select
  to authenticated
  using (giftee_id = auth.uid() or public.is_admin());

create policy "guesses_insert_own_before_reveal" on public.guesses
  for insert
  to authenticated
  with check (
    giftee_id = auth.uid()
    and draw_generation = public.current_draw_generation()
    and not public.santas_revealed()
  );

create policy "guesses_update_own_before_reveal" on public.guesses
  for update
  to authenticated
  using (giftee_id = auth.uid() and not public.santas_revealed())
  with check (
    giftee_id = auth.uid()
    and draw_generation = public.current_draw_generation()
    and not public.santas_revealed()
  );

grant select, insert, update on public.guesses to authenticated;

create or replace function public.get_my_result()
returns table (real_santa_id uuid, real_santa_name text, matched boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    a.santa_id,
    trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')),
    coalesce(g.guessed_santa_id = a.santa_id, false)
  from public.assignments a
  join public.profiles p on p.id = a.santa_id
  left join public.guesses g
    on g.giftee_id = auth.uid() and g.draw_generation = a.draw_generation
  where a.giftee_id = auth.uid()
    and a.draw_generation = public.current_draw_generation()
    and public.santas_revealed();
$$;

revoke all on function public.get_my_result() from public;
grant execute on function public.get_my_result() to authenticated;
