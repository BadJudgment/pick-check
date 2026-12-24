#!/usr/bin/env bash
bin="$(ls -d /usr/lib/postgresql/*/bin | tail -1)"; cmd="'$bin/pg_ctl' -D '$1/data' stop -m immediate"
if [ "$(id -u)" = 0 ]; then su postgres -c "$cmd"; else bash -c "$cmd"; fi >/dev/null 2>&1 || true
rm -rf "$1/data"
