-- 1) Адвент: дата, с которой задание можно прочитать. По умолчанию — накануне
--    (task_date - 1), админ может открыть раньше. Первое задание (5 декабря)
--    открыто заранее, чтобы его было видно с начала декабря.
-- 2) Исключение участника из игры и возврат в неё (только админ).

-- ---------------------------------------------------------------------------
-- 1. visible_from
-- ---------------------------------------------------------------------------

alter table public.advent_days add column if not exists visible_from date;
grant select (visible_from) on public.advent_days to authenticated;

drop policy if exists "advent_days_select_open_or_admin" on public.advent_days;
create policy "advent_days_select_open_or_admin" on public.advent_days
  for select
  to authenticated
  using (
    (is_active and public.tashkent_today() >= coalesce(visible_from, task_date - 1))
    or public.is_admin()
  );

drop function if exists public.advent_calendar();
create function public.advent_calendar()
returns table (day_number integer, task_date date, is_open boolean, open_from date)
language sql
stable
security definer
set search_path = public
as $$
  select
    d.day_number,
    d.task_date,
    public.tashkent_today() >= coalesce(d.visible_from, d.task_date - 1),
    coalesce(d.visible_from, d.task_date - 1)
  from public.advent_days d
  where d.is_active
  order by d.day_number;
$$;

revoke all on function public.advent_calendar() from public;
grant execute on function public.advent_calendar() to authenticated;

create or replace function public.admin_set_advent_visible_from(p_day integer, p_date date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task_date date;
begin
  if not public.is_admin() then
    raise exception 'Только для администратора' using errcode = 'P0001';
  end if;
  select task_date into v_task_date from public.advent_days where day_number = p_day;
  if v_task_date is null then
    raise exception 'Задание не найдено' using errcode = 'P0001';
  end if;
  if p_date is not null and p_date > v_task_date then
    raise exception 'Открыть для просмотра можно не позже дня задания' using errcode = 'P0001';
  end if;
  -- Совпадает со значением по умолчанию → храним null.
  update public.advent_days
  set visible_from = case when p_date = v_task_date - 1 then null else p_date end,
      updated_at = now()
  where day_number = p_day;
end;
$$;

revoke all on function public.admin_set_advent_visible_from(integer, date) from public;
grant execute on function public.admin_set_advent_visible_from(integer, date) to authenticated;

-- Первое задание открыто заранее (то же самое делает seed.sql, если дней ещё нет).
update public.advent_days set visible_from = date '2026-12-01'
where day_number = 5 and visible_from is null;

-- ---------------------------------------------------------------------------
-- 2. Исключить из игры / вернуть
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'advent_comment_on_my_post',
  'advent_reaction_on_my_post',
  'advent_comment_in_thread',
  'game_added',
  'game_giftee_changed',
  'game_hint_received',
  'game_hint_rejected',
  'game_reveal_question',
  'game_santa_revealed',
  'game_reveal_declined',
  'game_removed'
));

-- Исключение. Если человек уже в круге S → X → G, круг «сшивается»: S дарит G.
-- У S меняется подопечный (уведомление, статусы подготовки сбрасываются),
-- подсказки и догадки, связанные с X и G, удаляются. Если в круге после
-- исключения останется двое, они сразу вычислят друг друга, поэтому это запрещено.
create or replace function public.admin_remove_from_game(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gen integer := public.current_draw_generation();
  v_profile record;
  v_in record;   -- S → X
  v_out record;  -- X → G
  v_cur uuid;
  v_len integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Только для администратора' using errcode = 'P0001';
  end if;
  select * into v_profile from public.profiles where id = p_user;
  if v_profile.id is null then
    raise exception 'Участник не найден' using errcode = 'P0001';
  end if;
  if v_profile.role = 'admin' then
    raise exception 'Администратор и так не участвует в игре' using errcode = 'P0001';
  end if;

  if public.in_current_draw(p_user) then
    select * into v_in from public.assignments where giftee_id = p_user and draw_generation = v_gen for update;
    select * into v_out from public.assignments where santa_id = p_user and draw_generation = v_gen for update;

    v_cur := p_user;
    loop
      select giftee_id into v_cur from public.assignments where santa_id = v_cur and draw_generation = v_gen;
      v_len := v_len + 1;
      exit when v_cur is null or v_cur = p_user or v_len > 100000;
    end loop;
    if v_len <= 3 then
      raise exception 'В круге этого участника останется 2 человека — они сразу узнают друг друга. Сначала добавьте в игру новичков или сбросьте игру.'
        using errcode = 'P0001';
    end if;

    delete from public.hints
    where draw_generation = v_gen and (santa_id = p_user or giftee_id = p_user);
    delete from public.guesses
    where draw_generation = v_gen and giftee_id in (p_user, v_out.giftee_id);
    delete from public.reveal_requests where assignment_id = v_in.id;
    delete from public.assignments where id = v_out.id;
    update public.assignments
    set giftee_id = v_out.giftee_id,
        status = 'not_started',
        delivery_status = 'none',
        delivery_updated_at = null,
        revealed_at = null,
        updated_at = now()
    where id = v_in.id;

    perform public.game_notify(v_in.santa_id, 'game_giftee_changed');
  end if;

  update public.profiles set is_participant = false, updated_at = now() where id = p_user;
  perform public.game_notify(p_user, 'game_removed');
end;
$$;

-- Вернуть в игру: снова в пуле (до жеребьёвки) или в листе ожидания (после).
create or replace function public.admin_return_to_game(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Только для администратора' using errcode = 'P0001';
  end if;
  update public.profiles set is_participant = true, updated_at = now()
  where id = p_user and role <> 'admin' and not is_participant;
  if not found then
    raise exception 'Этого участника нельзя вернуть в игру' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.admin_remove_from_game(uuid) from public;
revoke all on function public.admin_return_to_game(uuid) from public;
grant execute on function public.admin_remove_from_game(uuid) to authenticated;
grant execute on function public.admin_return_to_game(uuid) to authenticated;
