-- Cardiology Teaching Lab: accounts and usage tables for Supabase.
-- Run once in the Supabase dashboard: SQL Editor > New query > paste all of this > Run.
-- Safe to run again (it replaces functions and policies).

-- 1. One profile row per account: just the role. Email and password live in Supabase Auth.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'other'
    check (role in ('med_student', 'resident', 'physician', 'nurse', 'other')),
  role_other text check (char_length(role_other) <= 100),
  created_at timestamptz not null default now(),
  is_admin boolean not null default false,            -- can see the stats page
  exclude_from_stats boolean not null default false   -- set true for your own account(s)
);

-- 2. Which pages signed-in people open. No IP address, no browser details.
create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path text not null check (char_length(path) <= 200),
  at timestamptz not null default now()
);
create index if not exists page_views_at_idx on public.page_views (at);
create index if not exists page_views_user_idx on public.page_views (user_id);

-- 3. Row level security: people can read and edit only their own profile,
--    and can add page views only for themselves. Nobody can read others' rows.
alter table public.profiles enable row level security;
alter table public.page_views enable row level security;

revoke all on public.profiles from anon, authenticated;
revoke all on public.page_views from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (role, role_other) on public.profiles to authenticated;   -- not is_admin
grant insert (path) on public.page_views to authenticated;

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
drop policy if exists "own page views insert" on public.page_views;
create policy "own page views insert" on public.page_views for insert to authenticated
  with check (user_id = (select auth.uid()));

-- 4. Create the profile automatically when someone signs up (role comes from the sign-up form).
create or replace function public.ctl_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r text := new.raw_user_meta_data ->> 'role';
begin
  if r is null or r not in ('med_student', 'resident', 'physician', 'nurse', 'other') then r := 'other'; end if;
  insert into public.profiles (id, role, role_other)
  values (new.id, r, case when r = 'other' then left(nullif(trim(new.raw_user_meta_data ->> 'role_other'), ''), 100) end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists ctl_on_auth_user_created on auth.users;
create trigger ctl_on_auth_user_created after insert on auth.users
  for each row execute function public.ctl_new_user();

-- 5. Let people delete their own account (and with it, their profile and page views).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 6. Summary numbers for the stats page. Only accounts with is_admin = true may call it.
--    Accounts with exclude_from_stats = true are left out of every number.
create or replace function public.ctl_stats() returns json
language plpgsql security definer set search_path = '' stable as $$
declare result json;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'not allowed';
  end if;
  with p as (select * from public.profiles where not exclude_from_stats),
       v as (select pv.* from public.page_views pv join p on p.id = pv.user_id)
  select json_build_object(
    'generated_at', now(),
    'accounts', (select count(*) from p),
    'by_role', (select coalesce(json_agg(x order by x.n desc), '[]') from
                 (select role, count(*) n from p group by role) x),
    'other_roles', (select coalesce(json_agg(x order by x.n desc), '[]') from
                 (select lower(trim(role_other)) what, count(*) n from p
                  where role = 'other' and coalesce(trim(role_other), '') <> '' group by 1) x),
    'signups_by_week', (select coalesce(json_agg(x order by x.week), '[]') from
                 (select date_trunc('week', created_at)::date week, count(*) n from p group by 1) x),
    'active_7d', (select count(distinct user_id) from v where at > now() - interval '7 days'),
    'active_30d', (select count(distinct user_id) from v where at > now() - interval '30 days'),
    'views_30d', (select count(*) from v where at > now() - interval '30 days'),
    'by_tool_30d', (select coalesce(json_agg(x order by x.views desc), '[]') from
                 (select coalesce(nullif(split_part(path, '/', 1), ''), 'home') tool,
                         count(*) views, count(distinct user_id) people
                  from v where at > now() - interval '30 days' group by 1) x),
    'by_tool_role_30d', (select coalesce(json_agg(x), '[]') from
                 (select coalesce(nullif(split_part(v.path, '/', 1), ''), 'home') tool, p.role, count(distinct v.user_id) people
                  from v join p on p.id = v.user_id
                  where v.at > now() - interval '30 days' group by 1, 2) x),
    'top_pages_30d', (select coalesce(json_agg(x order by x.views desc), '[]') from
                 (select path, count(*) views, count(distinct user_id) people
                  from v where at > now() - interval '30 days' group by path order by 2 desc limit 25) x),
    'views_by_day_30d', (select coalesce(json_agg(x order by x.day), '[]') from
                 (select at::date day, count(*) views, count(distinct user_id) people
                  from v where at > now() - interval '30 days' group by 1) x)
  ) into result;
  return result;
end $$;
revoke all on function public.ctl_stats() from public, anon;
grant execute on function public.ctl_stats() to authenticated;

-- 7. AFTER you have signed up on the site yourself, make your account the admin and
--    leave it out of the numbers (replace the email):
-- update public.profiles set is_admin = true, exclude_from_stats = true
--   where id = (select id from auth.users where email = 'you@example.com');

-- 8. Housekeeping (run separately, as a second query): delete page history older than
--    2 years every Sunday night, as the privacy notice promises. Needs the pg_cron extension
--    (Dashboard > Integrations > Cron > enable, or the first line below).
-- create extension if not exists pg_cron;
-- select cron.schedule('ctl-prune-page-views', '0 3 * * 0',
--   $$delete from public.page_views where at < now() - interval '2 years'$$);
