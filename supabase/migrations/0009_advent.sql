-- Адвент-календарь: 31 дверца. correct_answer у загадок не должен попадать клиенту
-- ни при каких условиях — проверка ответа идёт только через submit_riddle_guess().
create table if not exists public.advent_days (
  day_number integer primary key check (day_number between 1 and 31),
  type text not null check (type in ('task', 'riddle')),
  title text not null,
  content text not null,
  points_value integer not null default 10,
  correct_answer text,
  created_at timestamptz not null default now(),
  constraint advent_days_riddle_has_answer check (
    (type = 'riddle' and correct_answer is not null) or (type = 'task' and correct_answer is null)
  )
);

alter table public.advent_days enable row level security;
revoke all on public.advent_days from anon, authenticated;

create policy "advent_days_select_all" on public.advent_days
  for select
  to authenticated
  using (true);

-- Явный список колонок — correct_answer сюда не входит.
grant select (day_number, type, title, content, points_value, created_at)
  on public.advent_days to authenticated;

create table if not exists public.advent_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day_number integer not null references public.advent_days (day_number),
  completed boolean not null default false,
  points_awarded integer not null default 0,
  attempts integer not null default 0,
  completed_at timestamptz,
  primary key (user_id, day_number)
);

alter table public.advent_progress enable row level security;
revoke all on public.advent_progress from anon, authenticated;

create policy "advent_progress_select_own_or_admin" on public.advent_progress
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

grant select on public.advent_progress to authenticated;
-- Нет insert/update policy — писать можно только через complete_task()/submit_riddle_guess().

create or replace function public.complete_task(p_day integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day record;
  v_today_day integer;
  v_today_month integer;
begin
  select * into v_day from public.advent_days where day_number = p_day;
  if v_day is null or v_day.type <> 'task' then
    raise exception 'day % is not a task', p_day;
  end if;

  v_today_day := extract(day from (now() at time zone 'Asia/Tashkent'))::integer;
  v_today_month := extract(month from (now() at time zone 'Asia/Tashkent'))::integer;
  if v_today_month <> 12 or p_day > v_today_day then
    raise exception 'this door is not open yet';
  end if;

  insert into public.advent_progress (user_id, day_number, completed, points_awarded, attempts, completed_at)
  values (auth.uid(), p_day, true, v_day.points_value, 1, now())
  on conflict (user_id, day_number) do update
    set completed = true,
        points_awarded = v_day.points_value,
        completed_at = coalesce(public.advent_progress.completed_at, now());

  return true;
end;
$$;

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
  select * into v_day from public.advent_days where day_number = p_day;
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

revoke all on function public.complete_task(integer) from public;
revoke all on function public.submit_riddle_guess(integer, text) from public;
grant execute on function public.complete_task(integer) to authenticated;
grant execute on function public.submit_riddle_guess(integer, text) to authenticated;
