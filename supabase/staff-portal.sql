-- BET staff portal: schema and Row Level Security.
-- Run this file once in Supabase Dashboard > SQL Editor.

create table if not exists public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'staff' check (role in ('admin', 'staff')),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null default '',
  body text not null default '',
  category text not null default 'BET / NEWS',
  image_url text,
  created_at date not null default current_date,
  published boolean not null default true,
  author_id uuid not null references public.staff_profiles(id),
  updated_at timestamptz not null default now(),
  constraint articles_image_url_http check (image_url is null or image_url ~ '^https?://')
);

create index if not exists articles_publication_date_idx
  on public.articles (published, created_at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists staff_profiles_touch_updated_at on public.staff_profiles;
create trigger staff_profiles_touch_updated_at
  before update on public.staff_profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists articles_touch_updated_at on public.articles;
create trigger articles_touch_updated_at
  before update on public.articles
  for each row execute function public.touch_updated_at();

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_profiles p
    where p.id = (select auth.uid()) and p.active
  );
$$;

create or replace function public.is_staff_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_profiles p
    where p.id = (select auth.uid()) and p.active and p.role = 'admin'
  );
$$;

revoke all on function public.is_active_staff() from public;
revoke all on function public.is_staff_admin() from public;
grant execute on function public.is_active_staff() to authenticated;
grant execute on function public.is_active_staff() to anon;
grant execute on function public.is_staff_admin() to authenticated;

create or replace function public.create_staff_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.staff_profiles (id, full_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_staff_profile on auth.users;
create trigger on_auth_user_created_staff_profile
  after insert on auth.users
  for each row execute function public.create_staff_profile_for_auth_user();

-- Safely initialize profiles for Auth users that existed before this script.
-- They remain inactive until an admin explicitly enables them.
insert into public.staff_profiles (id, full_name)
select
  u.id,
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(u.email, ''), '@', 1))
from auth.users u
on conflict (id) do nothing;

alter table public.staff_profiles enable row level security;
alter table public.articles enable row level security;

drop policy if exists "Staff can read allowed profiles" on public.staff_profiles;
create policy "Staff can read allowed profiles"
  on public.staff_profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff_admin()));

drop policy if exists "Published articles are public" on public.articles;
create policy "Published articles are public"
  on public.articles for select to anon, authenticated
  using (published or (select public.is_active_staff()));

drop policy if exists "Active staff can create articles" on public.articles;
create policy "Active staff can create articles"
  on public.articles for insert to authenticated
  with check ((select public.is_active_staff()) and author_id = (select auth.uid()));

drop policy if exists "Authors and admins can update articles" on public.articles;
create policy "Authors and admins can update articles"
  on public.articles for update to authenticated
  using (
    (select public.is_active_staff())
    and (author_id = (select auth.uid()) or (select public.is_staff_admin()))
  )
  with check (
    (select public.is_active_staff())
    and (author_id = (select auth.uid()) or (select public.is_staff_admin()))
  );

drop policy if exists "Admins can delete articles" on public.articles;
drop policy if exists "Authors and admins can delete articles" on public.articles;
create policy "Authors and admins can delete articles"
  on public.articles for delete to authenticated
  using (
    (select public.is_active_staff())
    and (author_id = (select auth.uid()) or (select public.is_staff_admin()))
  );

revoke all on public.staff_profiles from anon, authenticated;
grant select on public.staff_profiles to authenticated;
revoke all on public.articles from anon, authenticated;
grant select on public.articles to anon, authenticated;
grant insert, update, delete on public.articles to authenticated;

-- Enable live news updates on Home/News when the Supabase Realtime publication exists.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'articles'
     ) then
    execute 'alter publication supabase_realtime add table public.articles';
  end if;
end;
$$;

-- Bootstrap the first admin only after creating their account in
-- Authentication > Users > Add user. Replace the email, then run:
-- update public.staff_profiles
-- set role = 'admin', active = true
-- where id = (select id from auth.users where lower(email) = lower('admin@example.com'));
