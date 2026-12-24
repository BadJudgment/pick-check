#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; dir="$(mktemp -d)"; chmod 755 "$dir"
trap 'bash "$here/stop.sh" "$dir"; rm -rf "$dir"' EXIT
bash "$here/start.sh" "$dir"; psql -h "$dir" -p 54331 -U postgres -qt -v ON_ERROR_STOP=1 -f "$here/rules.sql"
