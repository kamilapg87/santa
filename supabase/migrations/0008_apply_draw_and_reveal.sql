-- apply_draw(): принимает пары {santa_id, giftee_id}, посчитанные на сервере
-- (случайная перестановка в один цикл), и заново проверяет на стороне БД, что:
--   1) вызывающий — админ;
--   2) результаты ещё не раскрыты (santas_revealed = false) — иначе перезапуск запрещён;
--   3) пары покрывают ровно пул участников (is_participant and is_active), без пропусков/дублей;
--   4) никто не назначен себе;
--   5) пары образуют РОВНО ОДИН цикл длиной в число участников
--      (это гарантирует отсутствие self-пар и пар A↔B — мы перепроверяем это
--      даже если перестановка уже была построена как один цикл на клиенте/сервере).
-- При успехе предыдущие hints/guesses/assignments текущего поколения удаляются
-- (на случай переигровки), поколение увеличивается, пары вставляются.

create or replace function public.apply_draw(p_pairs jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event record;
  v_pool_count integer;
  v_pairs_count integer;
  v_distinct_santas integer;
  v_distinct_giftees integer;
  v_start uuid;
  v_current uuid;
  v_visited_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'only admin can run the draw';
  end if;

  select * into v_event from public.event_state limit 1 for update;

  if v_event.santas_revealed then
    raise exception 'cannot re-run the draw after santas have been revealed';
  end if;

  select count(*) into v_pool_count
  from public.profiles
  where is_participant and is_active;

  if v_pool_count < 3 then
    raise exception 'need at least 3 participants to run the draw (have %)', v_pool_count;
  end if;

  select count(*) into v_pairs_count from jsonb_array_elements(p_pairs);

  if v_pairs_count <> v_pool_count then
    raise exception 'pairs count (%) does not match participant pool (%)', v_pairs_count, v_pool_count;
  end if;

  select
    count(distinct (elem ->> 'santa_id')::uuid),
    count(distinct (elem ->> 'giftee_id')::uuid)
  into v_distinct_santas, v_distinct_giftees
  from jsonb_array_elements(p_pairs) elem;

  if v_distinct_santas <> v_pool_count or v_distinct_giftees <> v_pool_count then
    raise exception 'pairs must cover each participant exactly once as santa and as giftee';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_pairs) elem
    where (elem ->> 'santa_id') = (elem ->> 'giftee_id')
  ) then
    raise exception 'a participant cannot be assigned to themselves';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_pairs) elem
    where not exists (
      select 1 from public.profiles p
      where p.id = (elem ->> 'santa_id')::uuid and p.is_participant and p.is_active
    )
    or not exists (
      select 1 from public.profiles p
      where p.id = (elem ->> 'giftee_id')::uuid and p.is_participant and p.is_active
    )
  ) then
    raise exception 'pairs reference a profile outside the current participant pool';
  end if;

  -- Проверка, что пары образуют ровно один цикл длиной v_pool_count.
  select (p_pairs -> 0 ->> 'santa_id')::uuid into v_start;
  v_current := v_start;
  loop
    v_visited_count := v_visited_count + 1;
    if v_visited_count > v_pool_count then
      raise exception 'pairs do not form a single cycle';
    end if;

    select (elem ->> 'giftee_id')::uuid into v_current
    from jsonb_array_elements(p_pairs) elem
    where (elem ->> 'santa_id')::uuid = v_current;

    exit when v_current = v_start;
  end loop;

  if v_visited_count <> v_pool_count then
    raise exception 'pairs do not form a single cycle covering all % participants (visited %)',
      v_pool_count, v_visited_count;
  end if;

  delete from public.hints where draw_generation = v_event.draw_generation;
  delete from public.guesses where draw_generation = v_event.draw_generation;
  delete from public.assignments where draw_generation = v_event.draw_generation;

  insert into public.assignments (draw_generation, santa_id, giftee_id)
  select v_event.draw_generation + 1, (elem ->> 'santa_id')::uuid, (elem ->> 'giftee_id')::uuid
  from jsonb_array_elements(p_pairs) elem;

  update public.event_state
  set draw_generation = v_event.draw_generation + 1,
      draw_status = 'run',
      updated_at = now()
  where singleton = true;
end;
$$;

create or replace function public.reveal_santas()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'only admin can reveal santas';
  end if;

  update public.event_state
  set santas_revealed = true,
      revealed_at = now()
  where draw_status = 'run';

  if not found then
    raise exception 'draw has not been run yet';
  end if;
end;
$$;

revoke all on function public.apply_draw(jsonb) from public;
revoke all on function public.reveal_santas() from public;
grant execute on function public.apply_draw(jsonb) to authenticated;
grant execute on function public.reveal_santas() to authenticated;
