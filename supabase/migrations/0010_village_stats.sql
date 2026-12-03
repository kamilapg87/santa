-- Деревня, статистика, лидерборд — только агрегаты/безопасные колонки,
-- никогда santa_id и никогда полный список пар.

create or replace function public.village_map()
returns table (
  id uuid,
  first_name text,
  last_name text,
  department text,
  advent_points integer,
  gift_status text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.first_name,
    p.last_name,
    p.department,
    coalesce((select sum(points_awarded) from public.advent_progress ap where ap.user_id = p.id), 0)::integer,
    a.status
  from public.profiles p
  left join public.assignments a
    on a.giftee_id = p.id and a.draw_generation = public.current_draw_generation()
  where p.is_participant and p.is_active;
$$;

revoke all on function public.village_map() from public;
grant execute on function public.village_map() to authenticated;

create or replace function public.get_stats()
returns table (
  participant_count integer,
  department_breakdown jsonb,
  pct_gifts_ready numeric,
  hints_sent_count integer,
  guesses_made_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.profiles where is_participant and is_active)::integer,
    (
      select coalesce(jsonb_object_agg(department, cnt), '{}'::jsonb)
      from (
        select coalesce(department, 'Без отдела') as department, count(*) as cnt
        from public.profiles
        where is_participant and is_active
        group by department
      ) d
    ),
    (
      select case when count(*) = 0 then 0
                  else round(100.0 * count(*) filter (where status = 'ready') / count(*), 1)
             end
      from public.assignments where draw_generation = public.current_draw_generation()
    ),
    (select count(*) from public.hints where draw_generation = public.current_draw_generation())::integer,
    (select count(*) from public.guesses where draw_generation = public.current_draw_generation())::integer;
$$;

revoke all on function public.get_stats() from public;
grant execute on function public.get_stats() to authenticated;

create or replace function public.advent_leaderboard()
returns table (first_name text, last_name text, points integer)
language sql
stable
security definer
set search_path = public
as $$
  select p.first_name, p.last_name, coalesce(sum(ap.points_awarded), 0)::integer as points
  from public.profiles p
  left join public.advent_progress ap on ap.user_id = p.id
  where p.is_participant and p.is_active
  group by p.id, p.first_name, p.last_name
  order by points desc, p.last_name asc
  limit 20;
$$;

revoke all on function public.advent_leaderboard() from public;
grant execute on function public.advent_leaderboard() to authenticated;
