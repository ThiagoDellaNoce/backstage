#!/usr/bin/env bash
# Roda todos os testes do banco, cada um num banco limpo (stub → migrations → seed → teste).
# Precisa do PostgreSQL 16. Com PGHOST definido usa esse servidor (só de teste!); sem ele, liga um temporário e desliga no fim.
#   bash supabase/tests/rodar.sh            todos
#   bash supabase/tests/rodar.sh estoque    só um
set -uo pipefail
cd "$(dirname "$0")/.."
TMP=$(mktemp -d); LIGOU=""
BIN=$(ls -d /usr/lib/postgresql/16/bin 2>/dev/null || pg_config --bindir)
como() { if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }   # o Postgres não liga como root
fim() { [ -n "$LIGOU" ] && como "'$BIN/pg_ctl' -D '$TMP/d' stop -m immediate" >/dev/null; rm -rf "$TMP"; }
trap fim EXIT

if [ -z "${PGHOST:-}" ]; then
  [ "$(id -u)" = 0 ] && chown postgres "$TMP"
  como "'$BIN/initdb' -D '$TMP/d' -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null && '$BIN/pg_ctl' -D '$TMP/d' -o \"-k '$TMP' -c listen_addresses='' -c fsync=off\" -l '$TMP/log' -w start >/dev/null" \
    || { echo "O PostgreSQL de teste não ligou"; exit 1; }
  LIGOU=1; export PGHOST="$TMP" PGUSER=postgres
fi
export PGOPTIONS='-c client_min_messages=warning'
SUF="t$$"   # nomes próprios: não encosta em outros bancos do servidor
psql -d postgres -qc "CREATE DATABASE ${SUF}_base" || exit 1
for f in tests/stub.sql migrations/*.sql seed.sql; do
  psql -d "${SUF}_base" -q -v ON_ERROR_STOP=1 -f "$f" >"$TMP/base.log" 2>&1 || { echo "FALHOU ao montar o banco: $f"; tail -5 "$TMP/base.log"; exit 1; }
done

RUINS='ERROR:|FATAL:|FALHOU|\| +f *$'   # "| f" = coluna ok que deu falso
um() {   # $1 = teste
  local banco="${SUF}_${1//-/_}" log="$TMP/$1.log" erros
  if [ "$1" = fail ]; then   # usa o evento do test.sql; cada "deve falhar" tem de dar o erro certo
    psql -d "$banco" -f tests/test.sql >"$log" 2>&1
    psql -d "$banco" -f tests/fail.sql >"$log" 2>&1
    erros=$(grep -c 'ERROR:' "$log")
    [ "$erros" = "$(grep -c 'deve falhar' tests/fail.sql)" ] && ! grep -q 'permission denied for table' "$log" && { echo "ok      $1"; return 0; }
  else
    psql -d "$banco" -f "tests/$1.sql" >"$log" 2>&1
    grep -qE "$RUINS" "$log" || { echo "ok      $1"; return 0; }
  fi
  echo "FALHOU  $1"; grep -E "$RUINS" "$log" | head -10; return 1
}

TESTES=${*:-$(ls tests/*.sql | sed 's#tests/##; s#\.sql##' | grep -v '^stub$')}
for t in $TESTES; do psql -d postgres -qc "CREATE DATABASE ${SUF}_${t//-/_} TEMPLATE ${SUF}_base" || exit 1; done
pids=(); for t in $TESTES; do um "$t" & pids+=($!); done
RUIM=0; for p in "${pids[@]}"; do wait "$p" || RUIM=1; done
[ -z "$LIGOU" ] && for t in base $TESTES; do psql -d postgres -qc "DROP DATABASE ${SUF}_${t//-/_}"; done
exit $RUIM
