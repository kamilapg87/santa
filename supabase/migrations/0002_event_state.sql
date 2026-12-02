-- Единственная строка-состояние всего события: статус жеребьёвки и флаг раскрытия Сант.
create table if not exists public.event_state (
  singleton boolean primary key default true check (singleton),
  draw_generation integer not null default 0,
  draw_status text not null default 'not_run' check (draw_status in ('not_run', 'run')),
  santas_revealed boolean not null default false,
  revealed_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.event_state (singleton)
values (true)
on conflict (singleton) do nothing;

alter table public.event_state enable row level security;

revoke all on public.event_state from anon, authenticated;
grant select on public.event_state to authenticated;

-- Нет insert/update/delete policy для authenticated — состояние меняется
-- только через SECURITY DEFINER функции apply_draw() и reveal_santas().
create policy "event_state_select_all" on public.event_state
  for select
  to authenticated
  using (true);
