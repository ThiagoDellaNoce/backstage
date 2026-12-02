-- =====================================================================
-- Backstage · migration 16 (02/12/2026) · módulo de Tarefas, parte 3
-- O Supabase dá EXECUTE em funções novas para anon e authenticated.
-- fn_tarefas_sync é interna (só os gatilhos da planilha chamam): ninguém
-- chama direto pela API. fn_tarefa_responder: só quem fez login.
-- =====================================================================

REVOKE EXECUTE ON FUNCTION fn_tarefas_sync(BIGINT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION fn_tarefa_responder(BIGINT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_tarefa_responder(BIGINT, TEXT, TEXT) TO authenticated;
