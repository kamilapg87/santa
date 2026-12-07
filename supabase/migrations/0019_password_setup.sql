-- Самостоятельная установка пароля: уже зарегистрированные пользователи
-- могут задать/сменить пароль в профиле, новых просим об этом там же.
-- Напоминание о пустом пароле — через существующий колокольчик уведомлений.

create or replace function public.current_user_has_password()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(encrypted_password, '') <> ''
  from auth.users
  where id = auth.uid();
$$;

revoke all on function public.current_user_has_password() from public;
grant execute on function public.current_user_has_password() to authenticated;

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
  'game_removed',
  'password_missing'
));

-- Идемпотентно: не копит дубликаты, но если напоминание отметили прочитанным,
-- а пароль так и не задан — на следующий визит выпустит новое.
create or replace function public.ensure_password_reminder()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_user_has_password() then
    return;
  end if;
  if exists (
    select 1 from public.notifications
    where user_id = auth.uid() and type = 'password_missing' and read_at is null
  ) then
    return;
  end if;
  insert into public.notifications (user_id, type) values (auth.uid(), 'password_missing');
end;
$$;

revoke all on function public.ensure_password_reminder() from public;
grant execute on function public.ensure_password_reminder() to authenticated;
