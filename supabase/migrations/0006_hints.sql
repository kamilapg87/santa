-- Анонимные подсказки от Санты подопечному. Автор виден только самому автору,
-- получателю доступен только текст — через get_my_hints(), без santa_id.
create table if not exists public.hints (
  id uuid primary key default gen_random_uuid(),
  draw_generation integer not null,
  santa_id uuid not null references public.profiles (id) on delete cascade,
  giftee_id uuid not null references public.profiles (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.hints enable row level security;
revoke all on public.hints from anon, authenticated;

create policy "hints_select_own_sent" on public.hints
  for select
  to authenticated
  using (santa_id = auth.uid());

create policy "hints_insert_own_capped" on public.hints
  for insert
  to authenticated
  with check (
    santa_id = auth.uid()
    and public.is_santa_of(giftee_id)
    and draw_generation = public.current_draw_generation()
    and (
      select count(*) from public.hints h
      where h.santa_id = auth.uid()
        and h.draw_generation = public.current_draw_generation()
    ) < 5
  );

grant select, insert on public.hints to authenticated;

create or replace function public.get_my_hints()
returns table (text text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select h.text, h.created_at
  from public.hints h
  where h.giftee_id = auth.uid()
    and h.draw_generation = public.current_draw_generation()
  order by h.created_at asc;
$$;

revoke all on function public.get_my_hints() from public;
grant execute on function public.get_my_hints() to authenticated;

create or replace function public.my_hints_sent_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.hints
  where santa_id = auth.uid() and draw_generation = public.current_draw_generation();
$$;

revoke all on function public.my_hints_sent_count() from public;
grant execute on function public.my_hints_sent_count() to authenticated;
