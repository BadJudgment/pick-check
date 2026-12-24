-- Pick Check database. In a NEW Supabase project (not Gym Log's): SQL Editor -> New query -> paste all -> Run.
-- Run it once. The result shows your owner code.

create table public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  role text not null default 'member' check (role in ('owner', 'member')),
  active boolean not null default true,
  joined_at timestamptz not null default now()
);
create table public.invites (
  code text primary key,
  role text not null default 'member' check (role in ('owner', 'member')),
  expires_at timestamptz,
  used_by uuid
);
create table public.entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  placed timestamptz not null,
  data jsonb not null check (pg_column_size(data) < 50000)
);
create index entries_placed on public.entries (placed desc);
-- Weekly limit and usual payouts. Only you can read yours.
create table public.settings (
  user_id uuid primary key default auth.uid() references public.members(user_id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 10000)
);
create table public.takes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.members(user_id) on delete cascade,
  body text not null check (char_length(body) between 1 and 12000),
  created_at timestamptz not null default now()
);
create table public.checks (
  game_id text primary key,
  sport text not null,
  starts_at timestamptz not null,
  body jsonb not null check (pg_column_size(body) < 3000000),
  checked_by uuid references public.members(user_id) on delete set null,
  checked_at timestamptz not null default now()
);
create table public.credit_use (
  id bigint generated always as identity primary key,
  user_id uuid references public.members(user_id) on delete set null,
  credits int not null check (credits between 0 and 100),
  credits_left int,
  used_at timestamptz not null default now()
);

create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = auth.uid() and active);
$$;
create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = auth.uid() and active and role = 'owner');
$$;

create function public.join_group(p_code text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare inv public.invites;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if public.is_member() then raise exception 'ALREADY_MEMBER'; end if;
  select * into inv from public.invites
    where code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')) and used_by is null and (expires_at is null or expires_at > now())
    for update;
  if inv.code is null then raise exception 'BAD_CODE'; end if;
  insert into public.members (user_id, name, role) values (auth.uid(), btrim(p_name), inv.role)
    on conflict (user_id) do update set name = excluded.name, role = excluded.role, active = true;
  update public.invites set used_by = auth.uid() where code = inv.code;
end $$;

create function public.make_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare c text := upper(left(replace(gen_random_uuid()::text, '-', ''), 12));
begin
  if not public.is_owner() then raise exception 'OWNER_ONLY'; end if;
  delete from public.invites where role = 'member' and used_by is null; -- only the newest invite works
  insert into public.invites (code, expires_at) values (c, now() + interval '7 days');
  return c;
end $$;

create function public.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'OWNER_ONLY'; end if;
  if p_user = auth.uid() then raise exception 'CANNOT_REMOVE_SELF'; end if;
  update public.members set active = false where user_id = p_user;
end $$;

create function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_owner() and exists (select 1 from public.members where active and user_id <> auth.uid()) then raise exception 'OWNER_HAS_MEMBERS'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Used by the odds function. Returns a recent shared check, or null if a new one is needed.
create function public.odds_begin(p_game text, p_max_age int) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'NOT_MEMBER'; end if;
  return (select jsonb_build_object('body', body, 'at', checked_at, 'by', checked_by) from public.checks
    where game_id = p_game and checked_at > now() - make_interval(secs => greatest(0, least(p_max_age, 3600))));
end $$;
create function public.odds_save(p_sport text, p_game text, p_body jsonb, p_credits int, p_left int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'NOT_MEMBER'; end if;
  insert into public.credit_use (user_id, credits, credits_left) values (auth.uid(), p_credits, p_left);
  insert into public.checks (game_id, sport, starts_at, body, checked_by)
    values (p_game, p_sport, (p_body->>'commence_time')::timestamptz, p_body, auth.uid())
    on conflict (game_id) do update set starts_at = excluded.starts_at, body = excluded.body, checked_by = excluded.checked_by, checked_at = now();
  delete from public.checks where starts_at < now() - interval '1 day';
end $$;

alter table public.members enable row level security;
alter table public.invites enable row level security; -- no rules: only the functions above can touch it
alter table public.entries enable row level security;
alter table public.settings enable row level security;
alter table public.takes enable row level security;
alter table public.checks enable row level security;
alter table public.credit_use enable row level security;

create policy members_read on public.members for select to authenticated using (public.is_member());
create policy entries_read on public.entries for select to authenticated using (public.is_member());
create policy entries_add on public.entries for insert to authenticated with check (user_id = auth.uid() and public.is_member());
create policy entries_edit on public.entries for update to authenticated using (user_id = auth.uid() and public.is_member()) with check (user_id = auth.uid());
create policy entries_delete on public.entries for delete to authenticated using (user_id = auth.uid() and public.is_member());
create policy settings_own on public.settings for all to authenticated using (user_id = auth.uid() and public.is_member()) with check (user_id = auth.uid() and public.is_member());
create policy takes_read on public.takes for select to authenticated using (public.is_member());
create policy takes_add on public.takes for insert to authenticated with check (user_id = auth.uid() and public.is_member());
create policy takes_delete on public.takes for delete to authenticated using (user_id = auth.uid() and public.is_member());
create policy checks_read on public.checks for select to authenticated using (public.is_member());
create policy credit_read on public.credit_use for select to authenticated using (public.is_member());

-- Supabase projects differ in what they allow by default, so start from nothing.
revoke all on public.members, public.invites, public.entries, public.settings, public.takes, public.checks, public.credit_use from anon, authenticated;
grant select on public.members, public.checks, public.credit_use to authenticated;
grant select, insert, update, delete on public.entries, public.settings to authenticated;
grant select, insert, delete on public.takes to authenticated;
revoke execute on function public.is_member(), public.is_owner(), public.join_group(text, text), public.make_invite(), public.remove_member(uuid),
  public.delete_me(), public.odds_begin(text, int), public.odds_save(text, text, jsonb, int, int) from public, anon;
grant execute on function public.is_member(), public.is_owner(), public.join_group(text, text), public.make_invite(), public.remove_member(uuid),
  public.delete_me(), public.odds_begin(text, int), public.odds_save(text, text, jsonb, int, int) to authenticated;

insert into public.invites (code, role) values (upper(left(replace(gen_random_uuid()::text, '-', ''), 12)), 'owner');
select code as "Your owner code (use it once in the app)" from public.invites where role = 'owner';
