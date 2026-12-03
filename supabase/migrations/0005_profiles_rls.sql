-- RLS-политики profiles и колоночные права. Зависят от helper-функций
-- из 0003/0004, поэтому идут отдельной миграцией после assignments.

create policy "profiles_select_self_or_linked" on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_santa_of(id)
    or public.is_giftee_of_revealed(id)
    or public.is_admin()
  );

-- Редактировать анкету можно только себе и только до жеребьёвки.
create policy "profiles_update_self_before_draw" on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and public.draw_not_run());

grant select on public.profiles to authenticated;

-- Колонки role/is_participant/is_active/email/id закрыты от записи из приложения:
-- даже админ не может назначить роль через UI — только через SQL-редактор Supabase
-- (см. README, шаг про первого админа).
grant update (first_name, last_name, department, wishes, dont_gift, message_to_santa)
  on public.profiles to authenticated;
