# Banco de teste, usado por rodar.sh e retrato.sh (source). Precisa do PostgreSQL 16.
# Com PGHOST definido usa esse servidor (só de teste!); sem ele, liga um temporário e desliga no fim.
# Deixa pronto: $TMP (pasta que some no fim), $SUF (prefixo dos bancos) e o banco ${SUF}_base (stub → migrations → seed).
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
