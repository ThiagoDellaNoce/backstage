#!/usr/bin/env bash
# Escreve em docs/banco/ como o banco está hoje, depois de todas as migrations. É só para leitura: mudar o banco continua sendo criar uma migration.
#   npm run banco:retrato              escreve
#   npm run banco:retrato -- --conferir   só confere se docs/banco/ está em dia (roda no GitHub)
set -uo pipefail
cd "$(dirname "$0")"
. tests/ligar.sh
mkdir "$TMP/novo"
for parte in tabelas.md visoes.sql funcoes.sql; do
  psql -d "${SUF}_base" -XAtq -v ON_ERROR_STOP=1 -f "retrato/${parte%.*}.sql" >"$TMP/novo/$parte" || exit 1
done
[ -z "$LIGOU" ] && psql -d postgres -qc "DROP DATABASE ${SUF}_base"
if [ "${1:-}" = --conferir ]; then
  diff -r "$TMP/novo" ../docs/banco || { echo "docs/banco/ está desatualizado: rode npm run banco:retrato e inclua o resultado no commit"; exit 1; }
  echo "docs/banco/ em dia"
else
  mkdir -p ../docs/banco && cp "$TMP"/novo/* ../docs/banco/
fi
