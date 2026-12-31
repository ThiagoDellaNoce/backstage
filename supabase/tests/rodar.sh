#!/usr/bin/env bash
# Roda todos os testes do banco, cada um num banco limpo (stub → migrations → seed → teste).
# Precisa do PostgreSQL 16. Com PGHOST definido usa esse servidor (só de teste!); sem ele, liga um temporário e desliga no fim.
#   bash supabase/tests/rodar.sh            todos
#   bash supabase/tests/rodar.sh estoque    só um
set -uo pipefail
cd "$(dirname "$0")/.."
. tests/ligar.sh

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
