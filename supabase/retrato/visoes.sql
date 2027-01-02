-- docs/banco/visoes.sql
SELECT '-- Visões do banco como estão hoje. Gerado por `npm run banco:retrato`: não edite, crie uma migration.
-- As r_* são as mesmas tabelas e visões, com os valores em R$ vazios para quem não pode ver (docs/permissoes.md).
-- Em produção, v_tarefas e r_v_tarefas têm uma coluna a mais: cronograma_linha_id, antes de frete_fase (CLAUDE.md, Mão de obra).';
SELECT concat_ws(E'\n', '', '-- ' || replace(obj_description(oid, 'pg_class'), E'\n', E'\n-- '),
  format('CREATE VIEW %s%s AS', relname, ' WITH (' || array_to_string(reloptions, ', ') || ')'), pg_get_viewdef(oid))
FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('v', 'm') ORDER BY relname;
