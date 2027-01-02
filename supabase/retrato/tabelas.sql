-- docs/banco/tabelas.md: listas fixas e, por tabela, colunas, regras, índices, gatilhos e permissões
SELECT '# Tabelas do banco

Gerado por `npm run banco:retrato` a partir das migrations. **Não edite**: para mudar o banco, crie uma migration e gere de novo.
Visões em [visoes.sql](visoes.sql) e funções em [funcoes.sql](funcoes.sql). Quem pode o quê, em palavras: [permissoes.md](../permissoes.md).

## Listas fixas (enums)

| Lista | Valores, na ordem |
|---|---|';
SELECT format('| `%s` | %s |', t.typname, string_agg(e.enumlabel, ' · ' ORDER BY e.enumsortorder))
FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid WHERE t.typnamespace = 'public'::regnamespace GROUP BY t.typname ORDER BY t.typname;

WITH tab AS (
  SELECT c.oid, c.relname, c.relrowsecurity, obj_description(c.oid, 'pg_class') AS nota
  FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
), txt AS (
  SELECT t.*,
    (SELECT string_agg(format('| `%s` | %s | %s | %s |', a.attname, format_type(a.atttypid, a.atttypmod), CASE WHEN a.attnotnull THEN 'sim' ELSE '' END,
        replace(regexp_replace(concat_ws(' · ',
          CASE WHEN a.attidentity <> '' THEN 'numeração automática' END,
          CASE WHEN a.attgenerated <> '' THEN 'calculada: `' || pg_get_expr(d.adbin, d.adrelid) || '`' WHEN d.oid IS NOT NULL THEN 'padrão `' || pg_get_expr(d.adbin, d.adrelid) || '`' END,
          col_description(t.oid, a.attnum)), '\s+', ' ', 'g'), '|', '\|')), E'\n' ORDER BY a.attnum)
     FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum WHERE a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped) AS colunas,
    (SELECT string_agg(format('- `%s`: `%s`', conname, pg_get_constraintdef(k.oid)), E'\n' ORDER BY array_position('{p,u,f,c}'::"char"[], contype), conname)
     FROM pg_constraint k WHERE conrelid = t.oid AND contype IN ('p', 'u', 'f', 'c')) AS regras,
    (SELECT string_agg(format('- `%s`', regexp_replace(pg_get_indexdef(i.indexrelid), ' ON public\.\w+ USING', ' USING')), E'\n' ORDER BY i.indexrelid::regclass::text)
     FROM pg_index i WHERE i.indrelid = t.oid AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conindid = i.indexrelid AND k.contype IN ('p', 'u'))) AS indices,
    (SELECT string_agg(format('- `%s`', regexp_replace(pg_get_triggerdef(g.oid), 'CREATE (CONSTRAINT )?TRIGGER ', '')), E'\n' ORDER BY g.tgname)
     FROM pg_trigger g WHERE g.tgrelid = t.oid AND NOT g.tgisinternal) AS gatilhos,
    (SELECT string_agg(format('- **%s** `%s`%s%s', CASE p.polcmd WHEN 'r' THEN 'ler' WHEN 'a' THEN 'criar' WHEN 'w' THEN 'alterar' WHEN 'd' THEN 'apagar' ELSE 'tudo' END, p.polname,
        regexp_replace(' · linha: `' || pg_get_expr(p.polqual, p.polrelid) || '`', '\s+', ' ', 'g') , regexp_replace(' · ao gravar: `' || pg_get_expr(p.polwithcheck, p.polrelid) || '`', '\s+', ' ', 'g')), E'\n' ORDER BY p.polcmd, p.polname)
     FROM pg_policy p WHERE p.polrelid = t.oid) AS politicas
  FROM tab t
)
SELECT concat_ws(E'\n\n', E'\n## ' || relname, nota, E'| Coluna | Tipo | Obrigatória | Observação |\n|---|---|---|---|\n' || colunas,
  E'Regras:\n' || regras, E'Índices:\n' || indices, E'Gatilhos:\n' || gatilhos,
  CASE WHEN NOT relrowsecurity THEN 'Permissões: **sem RLS**.' WHEN politicas IS NULL THEN 'Permissões: RLS ligado e nenhuma regra (só o próprio banco acessa).' ELSE E'Permissões (RLS):\n' || politicas END)
FROM txt ORDER BY relname;
