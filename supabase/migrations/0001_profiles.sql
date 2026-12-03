-- Профили участников. Строка создаётся автоматически триггером при регистрации в auth.users.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  first_name text,
  last_name text,
  department text,
  wishes text,
  dont_gift text,
  message_to_santa text,
  role text not null default 'participant' check (role in ('participant', 'admin')),
  is_participant boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
-- ВАЖНО: не включать FORCE ROW LEVEL SECURITY — это сломает SECURITY DEFINER
-- функции (is_admin и т.п.), которые опираются на обход RLS владельцем таблицы.

-- По умолчанию Supabase выдаёт широкие права anon/authenticated на public-схему.
-- Отзываем всё и выдаём только то, что нужно явно (см. также 0005_profiles_rls.sql).
revoke all on public.profiles from anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
