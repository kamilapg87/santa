-- Логика игры «Тайный Санта», версия 2.
--
-- Приватность: игрок знает только своего подопечного и его анкету. Больше ничего:
--   * Деревня/список игроков — только имена, отделы и очки адвента, без статусов
--     подарков (раньше village_map отдавал статус подарка каждого человека).
--   * Статусы подготовки и вручения — только в агрегированной статистике.
--   * Подсказки Сант проходят премодерацию админом и автопроверку на «явность».
--
-- Угадай Санту:
--   * догадку можно сделать после того, как подарок вручён (админ отметил
--     «отдал подарок» или подопечный сам нажал «Я получил подарок»);
--   * догадка ничего не раскрывает и не сообщает, верна ли она;
--   * раскрытие — индивидуально: подопечный просит → админ спрашивает Санту →
--     Санта соглашается или отказывается → только при согласии админ раскрывает.
--     Глобальная кнопка «Раскрыть всех Сант» отключена.
--
-- Поздние участники: зарегистрировавшиеся после жеребьёвки ждут в «листе
-- ожидания» (могут заполнять анкету), админ добавляет их в игру, не пересобирая
-- жеребьёвку.
--
-- Сброс игры: admin_reset_game() — для тестового режима и перезапуска.

-- ---------------------------------------------------------------------------
-- 0. Общие помощники
-- ---------------------------------------------------------------------------

create or replace function public.in_current_draw(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.assignments
    where draw_generation = public.current_draw_generation()
      and (santa_id = p_user or giftee_id = p_user)
  );
$$;

revoke all on function public.in_current_draw(uuid) from public;
grant execute on function public.in_current_draw(uuid) to authenticated;

-- Уведомления по игре: без actor_id, чтобы никогда не выдать Санту.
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
  'game_reveal_declined'
));

create or replace function public.game_notify(p_user uuid, p_type text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.notifications (user_id, type) values (p_user, p_type);
$$;

revoke all on function public.game_notify(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Раскрытие — по одной паре, а не всем сразу
-- ---------------------------------------------------------------------------

alter table public.assignments add column if not exists revealed_at timestamptz;

create or replace function public.is_giftee_of_revealed(target_santa uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.assignments
    where giftee_id = auth.uid()
      and santa_id = target_santa
      and revealed_at is not null
      and draw_generation = public.current_draw_generation()
  );
$$;

drop policy if exists "assignments_select_own_or_revealed" on public.assignments;
drop policy if exists "assignments_select_own_revealed_or_admin" on public.assignments;
create policy "assignments_select_own_revealed_or_admin" on public.assignments
  for select
  to authenticated
  using (
    santa_id = auth.uid()
    or (giftee_id = auth.uid() and revealed_at is not null)
    or public.is_admin()
  );

-- Старое «раскрыть всех» больше не вызывается из приложения.
revoke execute on function public.reveal_santas() from authenticated;

-- ---------------------------------------------------------------------------
-- 2. Анкета: редактируется, пока человек не в игре (лист ожидания тоже)
-- ---------------------------------------------------------------------------

drop policy if exists "profiles_update_self_before_draw" on public.profiles;
drop policy if exists "profiles_update_self_until_in_game" on public.profiles;
create policy "profiles_update_self_until_in_game" on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and not public.in_current_draw(auth.uid()));

-- ---------------------------------------------------------------------------
-- 3. Список игроков без статусов подарков
-- ---------------------------------------------------------------------------

drop function if exists public.village_map();
create function public.village_map()
returns table (
  id uuid,
  first_name text,
  last_name text,
  department text,
  advent_points integer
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
    coalesce((select sum(points_awarded) from public.advent_progress ap where ap.user_id = p.id), 0)::integer
  from public.profiles p
  where p.is_participant and p.is_active and p.first_name is not null
  order by p.first_name, p.last_name;
$$;

revoke all on function public.village_map() from public;
grant execute on function public.village_map() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Подсказки: премодерация + автопроверка
-- ---------------------------------------------------------------------------

alter table public.hints add column if not exists status text not null default 'approved';
alter table public.hints alter column status set default 'pending';
alter table public.hints drop constraint if exists hints_status_check;
alter table public.hints add constraint hints_status_check check (status in ('pending', 'approved', 'rejected'));
alter table public.hints add column if not exists reviewed_at timestamptz;

-- Санта не может сам выставить статус: вставка только этих колонок.
revoke insert on public.hints from authenticated;
grant insert (santa_id, giftee_id, draw_generation, text) on public.hints to authenticated;

create or replace function public.hints_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_santa record;
  v_text text := lower(new.text);
  v_word text;
begin
  new.status := 'pending';
  new.reviewed_at := null;

  select first_name, last_name, department, email into v_santa from public.profiles where id = new.santa_id;
  foreach v_word in array array[
    v_santa.first_name,
    v_santa.last_name,
    split_part(coalesce(v_santa.email, ''), '@', 1),
    case when v_santa.department in ('Другое') then null else v_santa.department end
  ] loop
    if v_word is not null and char_length(btrim(v_word)) >= 3
       and position(lower(btrim(v_word)) in v_text) > 0 then
      raise exception 'Слишком явная подсказка: в ней есть ваше имя, фамилия, почта или отдел'
        using errcode = 'P0001';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists hints_before_insert on public.hints;
create trigger hints_before_insert
  before insert on public.hints
  for each row execute function public.hints_before_insert();

-- Лимит 5 — без учёта отклонённых.
drop policy if exists "hints_insert_own_capped" on public.hints;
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
        and h.status <> 'rejected'
    ) < 5
  );

-- Подопечный видит только одобренные подсказки и без автора.
create or replace function public.get_my_hints()
returns table (text text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select h.text, coalesce(h.reviewed_at, h.created_at)
  from public.hints h
  where h.giftee_id = auth.uid()
    and h.status = 'approved'
    and h.draw_generation = public.current_draw_generation()
  order by coalesce(h.reviewed_at, h.created_at) asc;
$$;

create or replace function public.admin_review_hint(p_hint_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hint record;
begin
  if not public.is_admin() then
    raise exception 'Только для администратора' using errcode = 'P0001';
  end if;
  update public.hints
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewed_at = now()
  where id = p_hint_id and status = 'pending'
  returning * into v_hint;
  if not found then
    raise exception 'Подсказка уже проверена или удалена' using errcode = 'P0001';
  end if;
  if p_approve then
    perform public.game_notify(v_hint.giftee_id, 'game_hint_received');
  else
    perform public.game_notify(v_hint.santa_id, 'game_hint_rejected');
  end if;
end;
$$;

revoke all on function public.admin_review_hint(uuid, boolean) from public;
grant execute on function public.admin_review_hint(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Подарок получен → можно угадывать
-- ---------------------------------------------------------------------------

create or replace function public.my_gift_received()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.assignments
    where giftee_id = auth.uid()
      and draw_generation = public.current_draw_generation()
      and delivery_status = 'gift_given'
  );
$$;

revoke all on function public.my_gift_received() from public;
grant execute on function public.my_gift_received() to authenticated;

create or replace function public.confirm_gift_received()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.assignments
  set delivery_status = 'gift_given', delivery_updated_at = now()
  where giftee_id = auth.uid()
    and draw_generation = public.current_draw_generation();
  if not found then
    raise exception 'Вы пока не участвуете в игре' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.confirm_gift_received() from public;
grant execute on function public.confirm_gift_received() to authenticated;

drop policy if exists "guesses_insert_own_before_reveal" on public.guesses;
drop policy if exists "guesses_update_own_before_reveal" on public.guesses;
drop policy if exists "guesses_insert_after_gift" on public.guesses;
drop policy if exists "guesses_update_after_gift" on public.guesses;

create policy "guesses_insert_after_gift" on public.guesses
  for insert
  to authenticated
  with check (
    giftee_id = auth.uid()
    and draw_generation = public.current_draw_generation()
    and public.my_gift_received()
  );

create policy "guesses_update_after_gift" on public.guesses
  for update
  to authenticated
  using (giftee_id = auth.uid() and public.my_gift_received())
  with check (
    giftee_id = auth.uid()
    and draw_generation = public.current_draw_generation()
    and public.my_gift_received()
  );

-- После раскрытия догадку не меняют (иначе можно «исправить» на правильную).
create or replace function public.guesses_lock_after_reveal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.assignments
    where giftee_id = new.giftee_id
      and draw_generation = new.draw_generation
      and revealed_at is not null
  ) then
    raise exception 'Санта уже раскрыт — догадку менять нельзя' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists guesses_lock_after_reveal on public.guesses;
create trigger guesses_lock_after_reveal
  before insert or update on public.guesses
  for each row execute function public.guesses_lock_after_reveal();

-- ---------------------------------------------------------------------------
-- 6. Запросы на раскрытие
-- ---------------------------------------------------------------------------

create table if not exists public.reveal_requests (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references public.assignments (id) on delete cascade,
  status text not null default 'requested'
    check (status in ('requested', 'asked', 'agreed', 'declined', 'revealed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.reveal_requests enable row level security;
revoke all on public.reveal_requests from anon, authenticated;
grant select on public.reveal_requests to authenticated;

drop policy if exists "reveal_requests_select_admin" on public.reveal_requests;
create policy "reveal_requests_select_admin" on public.reveal_requests
  for select
  to authenticated
  using (public.is_admin());

-- Подопечный: «Хочу узнать, кто мой Санта». Только после получения подарка.
create or replace function public.request_santa_reveal()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment uuid;
begin
  select id into v_assignment from public.assignments
  where giftee_id = auth.uid()
    and draw_generation = public.current_draw_generation()
    and delivery_status = 'gift_given';
  if v_assignment is null then
    raise exception 'Попросить раскрыть Санту можно после получения подарка' using errcode = 'P0001';
  end if;
  insert into public.reveal_requests (assignment_id) values (v_assignment)
  on conflict (assignment_id) do nothing;
  if not found then
    raise exception 'Запрос уже отправлен' using errcode = 'P0001';
  end if;
end;
$$;

-- Админ спрашивает Санту, согласен ли он раскрыться.
create or replace function public.admin_ask_santa(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_santa uuid;
begin
  if not public.is_admin() then
    raise exception 'Только для администратора' using errcode = 'P0001';
  end if;
  update public.reveal_requests r
  set status = 'asked', updated_at = now()
  where r.id = p_request_id and r.status = 'requested';
  if not found then
    raise exception 'Запрос уже обработан' using errcode = 'P0001';
  end if;
  select a.santa_id into v_santa
  from public.reveal_requests r join public.assignments a on a.id = r.assignment_id
  where r.id = p_request_id;
  perform public.game_notify(v_santa, 'game_reveal_question');
end;
$$;

-- Санта отвечает (видит вопрос только про свою пару).
create or replace function public.santa_answer_reveal(p_agree boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_giftee uuid;
begin
  update public.reveal_requests r
  set status = case when p_agree then 'agreed' else 'declined' end, updated_at = now()
  from public.assignments a
  where a.id = r.assignment_id
    and a.santa_id = auth.uid()
    and a.draw_generation = public.current_draw_generation()
    and r.status = 'asked'
  returning a.giftee_id into v_giftee;
  if v_giftee is null then
    raise exception 'Вопроса о раскрытии нет' using errcode = 'P0001';
  end if;
  if not p_agree then
    perform public.game_notify(v_giftee, 'game_reveal_declined');
  end if;
end;
$$;

-- Админ раскрывает — только если Санта согласился.
create or replace function public.admin_reveal_santa(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment record;
begin
  if not public.is_admin() then
    raise exception 'Только для администратора' using errcode = 'P0001';
  end if;
  update public.reveal_requests set status = 'revealed', updated_at = now()
  where id = p_request_id and status = 'agreed';
  if not found then
    raise exception 'Раскрыть можно только после согласия Санты' using errcode = 'P0001';
  end if;
  update public.assignments a set revealed_at = now()
  from public.reveal_requests r
  where r.id = p_request_id and a.id = r.assignment_id
  returning a.* into v_assignment;
  -- Хотя бы одна пара раскрыта → пересобрать жеребьёвку нельзя (только сброс).
  update public.event_state set santas_revealed = true, revealed_at = coalesce(revealed_at, now())
  where singleton = true;
  perform public.game_notify(v_assignment.giftee_id, 'game_santa_revealed');
end;
$$;

revoke all on function public.request_santa_reveal() from public;
revoke all on function public.admin_ask_santa(uuid) from public;
revoke all on function public.santa_answer_reveal(boolean) from public;
revoke all on function public.admin_reveal_santa(uuid) from public;
grant execute on function public.request_santa_reveal() to authenticated;
grant execute on function public.admin_ask_santa(uuid) to authenticated;
grant execute on function public.santa_answer_reveal(boolean) to authenticated;
grant execute on function public.admin_reveal_santa(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Всё, что игроку нужно про игру, — одним вызовом и только про себя
-- ---------------------------------------------------------------------------

create or replace function public.get_my_game()
returns table (
  is_santa boolean,           -- у меня есть подопечный
  has_santa boolean,          -- у меня есть Санта
  gift_received boolean,
  guessed_santa_id uuid,
  reveal_status text,         -- мой запрос на раскрытие: null | requested | asked | agreed | declined | revealed
  santa_name text,            -- только после раскрытия
  guess_matched boolean,      -- только после раскрытия
  reveal_question boolean     -- меня как Санту спрашивают, согласен ли я раскрыться
)
language sql
stable
security definer
set search_path = public
as $$
  with mine_as_giftee as (
    select a.* from public.assignments a
    where a.giftee_id = auth.uid() and a.draw_generation = public.current_draw_generation()
  ), mine_as_santa as (
    select a.* from public.assignments a
    where a.santa_id = auth.uid() and a.draw_generation = public.current_draw_generation()
  ), my_guess as (
    select g.guessed_santa_id from public.guesses g
    where g.giftee_id = auth.uid() and g.draw_generation = public.current_draw_generation()
  )
  select
    exists (select 1 from mine_as_santa),
    exists (select 1 from mine_as_giftee),
    coalesce((select delivery_status = 'gift_given' from mine_as_giftee), false),
    (select guessed_santa_id from my_guess),
    (select r.status from public.reveal_requests r join mine_as_giftee a on a.id = r.assignment_id),
    (
      select trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, ''))
      from mine_as_giftee a join public.profiles p on p.id = a.santa_id
      where a.revealed_at is not null
    ),
    (
      select (select guessed_santa_id from my_guess) = a.santa_id
      from mine_as_giftee a where a.revealed_at is not null
    ),
    exists (
      select 1 from public.reveal_requests r join mine_as_santa a on a.id = r.assignment_id
      where r.status = 'asked'
    );
$$;

revoke all on function public.get_my_game() from public;
grant execute on function public.get_my_game() to authenticated;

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
    and a.revealed_at is not null;
$$;

-- ---------------------------------------------------------------------------
-- 8. Поздние участники
-- ---------------------------------------------------------------------------
-- p_mode = 'circle' — отдельный круг только из новичков (от 4 человек, чтобы
--   внутри круга нельзя было вычислить своего Санту). Уже играющих не трогает.
-- p_mode = 'splice' — новички встраиваются в общий круг цепочкой в одном месте:
--   у ОДНОГО Санты, который ещё не начал готовить подарок, меняется подопечный
--   (он получает уведомление). Работает для любого числа новичков и лучше
--   прячет, кто чей Санта.

create or replace function public.admin_add_late_participants(p_ids uuid[], p_mode text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gen integer := public.current_draw_generation();
  v_ids uuid[];
  v_n integer;
  v_pair record;
  i integer;
begin
  if not public.is_admin() then
    raise exception 'Только для администратора' using errcode = 'P0001';
  end if;
  if (select draw_status from public.event_state limit 1) <> 'run' then
    raise exception 'Жеребьёвка ещё не проведена — просто запустите её' using errcode = 'P0001';
  end if;

  select array_agg(id order by random()) into v_ids
  from (select distinct unnest(p_ids) as id) x;
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n = 0 then
    raise exception 'Выберите участников' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from unnest(v_ids) as x(id)
    left join public.profiles p on p.id = x.id
    where p.id is null or not p.is_participant or not p.is_active or p.role = 'admin'
       or p.first_name is null or public.in_current_draw(x.id)
  ) then
    raise exception 'Можно добавить только участников из листа ожидания с заполненной анкетой' using errcode = 'P0001';
  end if;

  if p_mode = 'circle' then
    if v_n < 4 then
      raise exception 'Для отдельного круга нужно минимум 4 новичка' using errcode = 'P0001';
    end if;
    for i in 1..v_n loop
      insert into public.assignments (draw_generation, santa_id, giftee_id)
      values (v_gen, v_ids[i], v_ids[(i % v_n) + 1]);
    end loop;
  elsif p_mode = 'splice' then
    select a.* into v_pair from public.assignments a
    where a.draw_generation = v_gen
      and a.status = 'not_started'
      and a.delivery_status = 'none'
      and a.revealed_at is null
    order by random()
    limit 1
    for update;
    if v_pair.id is null then
      raise exception 'Нет Санты, который ещё не начал готовить подарок, — встроить некуда' using errcode = 'P0001';
    end if;
    -- Подсказки, которые Санта успел написать прежнему подопечному, удаляем.
    delete from public.hints where santa_id = v_pair.santa_id and draw_generation = v_gen;
    update public.assignments set giftee_id = v_ids[1], updated_at = now() where id = v_pair.id;
    for i in 1..v_n loop
      insert into public.assignments (draw_generation, santa_id, giftee_id)
      values (v_gen, v_ids[i], case when i < v_n then v_ids[i + 1] else v_pair.giftee_id end);
    end loop;
    perform public.game_notify(v_pair.santa_id, 'game_giftee_changed');
  else
    raise exception 'Неизвестный режим' using errcode = 'P0001';
  end if;

  for i in 1..v_n loop
    perform public.game_notify(v_ids[i], 'game_added');
  end loop;
end;
$$;

revoke all on function public.admin_add_late_participants(uuid[], text) from public;
grant execute on function public.admin_add_late_participants(uuid[], text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Сброс игры
-- ---------------------------------------------------------------------------

create or replace function public.admin_reset_game()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Только для администратора' using errcode = 'P0001';
  end if;
  delete from public.reveal_requests where true;
  delete from public.hints where true;
  delete from public.guesses where true;
  delete from public.assignments where true;
  delete from public.notifications where type like 'game\_%';
  update public.event_state
  set draw_status = 'not_run',
      santas_revealed = false,
      revealed_at = null,
      draw_generation = draw_generation + 1,
      updated_at = now()
  where singleton = true;
end;
$$;

revoke all on function public.admin_reset_game() from public;
grant execute on function public.admin_reset_game() to authenticated;

-- Флаг santas_revealed теперь значит «хотя бы одна пара раскрыта». Старое
-- глобальное раскрытие не проставляло revealed_at по парам — выравниваем.
update public.event_state
set santas_revealed = exists (select 1 from public.assignments where revealed_at is not null)
where singleton = true;
