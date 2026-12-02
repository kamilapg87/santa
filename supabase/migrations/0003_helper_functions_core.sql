-- Базовые SECURITY DEFINER функции. Они читают profiles/event_state мимо RLS
-- (владелец функций — роль, создавшая миграцию, обычно postgres, у которой нет
-- FORCE ROW LEVEL SECURITY на этих таблицах), поэтому вызов внутри RLS-политики
-- не приводит к рекурсии.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.current_draw_generation()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select draw_generation from public.event_state limit 1;
$$;

create or replace function public.draw_not_run()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select draw_status = 'not_run' from public.event_state limit 1;
$$;

create or replace function public.santas_revealed()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select santas_revealed from public.event_state limit 1;
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.current_draw_generation() from public;
revoke all on function public.draw_not_run() from public;
revoke all on function public.santas_revealed() from public;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.current_draw_generation() to authenticated;
grant execute on function public.draw_not_run() to authenticated;
grant execute on function public.santas_revealed() to authenticated;
