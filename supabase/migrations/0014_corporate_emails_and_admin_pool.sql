-- 1) Регистрация — только с корпоративных почт (@uzum.com, @kapitalbank.uz),
--    без «+»-алиасов (name+2@uzum.com), чтобы нельзя было завести несколько
--    аккаунтов. Проверяется и в приложении (понятное сообщение), и здесь —
--    на случай обхода через API Supabase Auth. Уже существующих пользователей
--    правило не затрагивает (триггер только на INSERT).
-- 2) Администраторы не участвуют в тайном Санте: роль admin автоматически
--    снимает is_participant (жеребьёвка, Деревня, счётчики берут только
--    is_participant and is_active).

-- ---------------------------------------------------------------------------
-- 1. Корпоративные почты
-- ---------------------------------------------------------------------------

create or replace function public.is_corporate_email(p_email text)
returns boolean
language sql
immutable
as $$
  select p_email is not null
    and position('+' in split_part(lower(btrim(p_email)), '@', 1)) = 0
    and split_part(lower(btrim(p_email)), '@', 2) in ('uzum.com', 'kapitalbank.uz');
$$;

grant execute on function public.is_corporate_email(text) to authenticated, anon;

create or replace function public.enforce_corporate_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_corporate_email(new.email) then
    raise exception 'Регистрация только с корпоративной почты @uzum.com или @kapitalbank.uz'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_corporate_signup on auth.users;
create trigger enforce_corporate_signup
  before insert on auth.users
  for each row execute function public.enforce_corporate_signup();

-- ---------------------------------------------------------------------------
-- 2. Админ не участвует в обмене
-- ---------------------------------------------------------------------------

create or replace function public.profiles_admin_not_participant()
returns trigger
language plpgsql
as $$
begin
  if new.role = 'admin' then
    new.is_participant := false;
  elsif tg_op = 'UPDATE' and old.role = 'admin' and new.role <> 'admin' then
    -- Снятого с админки возвращаем в пул участников.
    new.is_participant := true;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_admin_not_participant on public.profiles;
create trigger profiles_admin_not_participant
  before insert or update of role, is_participant on public.profiles
  for each row execute function public.profiles_admin_not_participant();

update public.profiles set is_participant = false where role = 'admin' and is_participant;
