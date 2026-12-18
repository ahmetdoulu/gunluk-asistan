#!/usr/bin/env bash
# Migration'ları geçici bir yerel PostgreSQL'e uygular ve RLS testlerini çalıştırır.
# Kullanım: bash supabase/tests/run.sh   (PostgreSQL 15+ gerekir)
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
TMP="$(mktemp -d)"
trap '"$PGBIN/pg_ctl" -D "$TMP/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
"$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$TMP/data" -o "-k $TMP -p 55432 -c listen_addresses=''" -l "$TMP/log" start >/dev/null
PSQL=(psql -h "$TMP" -p 55432 -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$DIR/tests/_shim.sql"
for f in "$DIR"/migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
for f in "$DIR"/tests/altyapi_test.sql $(ls "$DIR"/tests/*_test.sql | grep -v altyapi_test.sql); do "${PSQL[@]}" -f "$f"; done
