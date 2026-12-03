-- Админ видит всё, чтобы вовремя замечать ошибки: анкеты, пары, догадки
-- (уже были доступны) и теперь — подсказки Сант подопечным (с автором).
-- Обычным участникам по-прежнему видны только свои отправленные подсказки,
-- получатель читает текст через get_my_hints() без santa_id.

drop policy if exists "hints_select_admin" on public.hints;
create policy "hints_select_admin" on public.hints
  for select
  to authenticated
  using (public.is_admin());
