-- Топ по очкам адвента, исправленный:
--   * только те, у кого есть очки (раньше в топ попадали все участники с нулём,
--     и надпись «пока никто не открыл ни одной дверцы» не показывалась);
--   * общие места при равных очках (1, 1, 3), а не порядковый номер;
--   * при равенстве выше тот, кто набрал очки раньше;
--   * считаются только выполненные задания; tasks_done — их число;
--   * текущий игрок всегда видит свою строку, даже если он не в топ-20.

drop function if exists public.advent_leaderboard();
create function public.advent_leaderboard()
returns table (
  user_id uuid,
  first_name text,
  last_name text,
  department text,
  points integer,
  tasks_done integer,
  place integer
)
language sql
stable
security definer
set search_path = public
as $$
  with totals as (
    select
      p.id,
      p.first_name,
      p.last_name,
      p.department,
      sum(ap.points_awarded)::integer as points,
      count(*)::integer as tasks_done,
      max(ap.completed_at) as last_at
    from public.profiles p
    join public.advent_progress ap on ap.user_id = p.id and ap.completed
    where p.is_participant and p.is_active and p.first_name is not null
    group by p.id
    having sum(ap.points_awarded) > 0
  ), ranked as (
    select t.*, rank() over (order by t.points desc)::integer as place
    from totals t
  )
  select id, first_name, last_name, department, points, tasks_done, place
  from ranked
  where place <= 20 or id = auth.uid()
  order by place, last_at, last_name;
$$;

revoke all on function public.advent_leaderboard() from public;
grant execute on function public.advent_leaderboard() to authenticated;
