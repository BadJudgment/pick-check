#!/usr/bin/env bash
# Starts a throwaway Postgres in $1 with a stand-in for Supabase's auth, then loads schema.sql.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; dir="$1"; bin="$(ls -d /usr/lib/postgresql/*/bin | tail -1)"
run() { if [ "$(id -u)" = 0 ]; then chown -R postgres "$dir"; su postgres -c "$*"; else bash -c "$*"; fi; }
run "'$bin/initdb' -D '$dir/data' -A trust -U postgres >/dev/null"
run "'$bin/pg_ctl' -D '$dir/data' -w -o '-k $dir -p 54331 -c listen_addresses= -c fsync=off' -l '$dir/log' start >/dev/null"
psql -h "$dir" -p 54331 -U postgres -qt -v ON_ERROR_STOP=1 <<'SQL'
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, pw text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated; -- like older Supabase projects
SQL
psql -h "$dir" -p 54331 -U postgres -qt -v ON_ERROR_STOP=1 -f "$here/../schema.sql"
