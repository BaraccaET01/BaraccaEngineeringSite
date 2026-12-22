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

alter table public.staff_profiles
  add column if not exists can_manage_sponsors boolean not null default false;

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

create table if not exists public.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  tier text not null check (tier in ('main', 'medium', 'low')),
  image_path text not null,
  website_url text,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sponsors_website_url_http check (website_url is null or website_url ~ '^https?://')
);

create index if not exists sponsors_public_order_idx
  on public.sponsors (active, tier, sort_order, name);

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

drop trigger if exists sponsors_touch_updated_at on public.sponsors;
create trigger sponsors_touch_updated_at
  before update on public.sponsors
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

create or replace function public.can_manage_sponsors()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_profiles p
    where p.id = (select auth.uid())
      and p.active
      and (p.role = 'admin' or p.can_manage_sponsors)
  );
$$;

revoke all on function public.is_active_staff() from public;
revoke all on function public.is_staff_admin() from public;
revoke all on function public.can_manage_sponsors() from public;
grant execute on function public.is_active_staff() to authenticated;
grant execute on function public.is_active_staff() to anon;
grant execute on function public.is_staff_admin() to authenticated;
grant execute on function public.can_manage_sponsors() to authenticated;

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
alter table public.sponsors enable row level security;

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

drop policy if exists "Active sponsors are public" on public.sponsors;
create policy "Active sponsors are public"
  on public.sponsors for select to anon, authenticated
  using (active);

drop policy if exists "Sponsor managers can read all sponsors" on public.sponsors;
create policy "Sponsor managers can read all sponsors"
  on public.sponsors for select to authenticated
  using ((select public.can_manage_sponsors()));

drop policy if exists "Sponsor managers can create sponsors" on public.sponsors;
create policy "Sponsor managers can create sponsors"
  on public.sponsors for insert to authenticated
  with check ((select public.can_manage_sponsors()));

drop policy if exists "Sponsor managers can update sponsors" on public.sponsors;
create policy "Sponsor managers can update sponsors"
  on public.sponsors for update to authenticated
  using ((select public.can_manage_sponsors()))
  with check ((select public.can_manage_sponsors()));

drop policy if exists "Sponsor managers can delete sponsors" on public.sponsors;
create policy "Sponsor managers can delete sponsors"
  on public.sponsors for delete to authenticated
  using ((select public.can_manage_sponsors()));

revoke all on public.sponsors from anon, authenticated;
grant select on public.sponsors to anon, authenticated;
grant insert, update, delete on public.sponsors to authenticated;

-- Sponsor logos are uploaded from the staff portal; public URLs are read-only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sponsor-images', 'sponsor-images', true, 8388608, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 8388608,
      allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "Public can read BET sponsor images" on storage.objects;
create policy "Public can read BET sponsor images"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'sponsor-images');

drop policy if exists "Sponsor managers can upload images" on storage.objects;
create policy "Sponsor managers can upload images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'sponsor-images' and (select public.can_manage_sponsors()));

drop policy if exists "Sponsor managers can update images" on storage.objects;
create policy "Sponsor managers can update images"
  on storage.objects for update to authenticated
  using (bucket_id = 'sponsor-images' and (select public.can_manage_sponsors()))
  with check (bucket_id = 'sponsor-images' and (select public.can_manage_sponsors()));

drop policy if exists "Sponsor managers can delete images" on storage.objects;
create policy "Sponsor managers can delete images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'sponsor-images' and (select public.can_manage_sponsors()));

-- Enable live news and sponsor updates when the Supabase Realtime publication exists.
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
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'sponsors'
     ) then
    execute 'alter publication supabase_realtime add table public.sponsors';
  end if;
end;
$$;

-- Bootstrap the first admin only after creating their account in
-- Authentication > Users > Add user. Replace the email, then run:
-- update public.staff_profiles
-- set role = 'admin', active = true
-- where id = (select id from auth.users where lower(email) = lower('admin@example.com'));
