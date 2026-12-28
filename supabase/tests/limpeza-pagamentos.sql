-- Limpeza dos restos de Pagamentos (migration 48). Rodar depois de stub + migrations + seed.
SELECT 'P1 módulo fora da lista' AS teste, NOT EXISTS (SELECT 1 FROM modulos WHERE codigo = 'pagamentos') AS ok;
SELECT 'P2 nenhuma tabela ou visão com o campo antigo' AS teste, NOT EXISTS (SELECT 1 FROM information_schema.columns
  WHERE table_schema = 'public' AND column_name = 'pagamento_ref_externa') AS ok;
SELECT 'P3 visões do freelancer: só leitura (e gravar no item)' AS teste,
  has_table_privilege('authenticated', 'r_v_planilha', 'SELECT') AND NOT has_table_privilege('authenticated', 'r_v_planilha', 'INSERT,UPDATE,DELETE')
  AND has_table_privilege('authenticated', 'r_planilha_itens', 'UPDATE') AND NOT has_table_privilege('authenticated', 'r_planilha_itens', 'INSERT,DELETE')
  AND NOT has_table_privilege('anon', 'r_v_planilha', 'SELECT') AND NOT has_function_privilege('anon', 'fn_r_v_planilha()', 'EXECUTE') AS ok;
SELECT 'P4 visões abertas seguem o RLS de quem lê' AS teste, count(*) = 3 AS ok FROM pg_class
  WHERE relname IN ('v_planilha', 'r_v_planilha', 'v_cronograma') AND 'security_invoker=true' = ANY (reloptions);
SELECT 'P5 situações e tarefas de Pagamento continuam' AS teste,
  'pagamento_solicitado' = ANY (enum_range(NULL::situacao_valor)::text[]) AND 'pagamento' = ANY (enum_range(NULL::tipo_tarefa)::text[]) AS ok;
