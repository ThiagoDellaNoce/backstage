-- docs/banco/funcoes.sql
SELECT '-- Funções do banco como estão hoje. Gerado por `npm run banco:retrato`: não edite, crie uma migration.
-- "Usada por": gatilhos que chamam a função (as outras são chamadas pelo site, por agendamento ou por outra função).';
SELECT concat_ws(E'\n', '', '-- ' || replace(obj_description(p.oid, 'pg_proc'), E'\n', E'\n-- '),
  '-- Usada por: ' || (SELECT string_agg(g.tgrelid::regclass || '.' || g.tgname, ', ' ORDER BY g.tgrelid::regclass::text, g.tgname) FROM pg_trigger g WHERE g.tgfoid = p.oid AND NOT g.tgisinternal),
  rtrim(pg_get_functiondef(p.oid), E'\n') || ';')
FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p')
  AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
ORDER BY p.proname, pg_get_function_identity_arguments(p.oid);
