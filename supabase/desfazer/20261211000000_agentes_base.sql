-- =====================================================================
-- DESFAZ a migration 28 (20261211000000_agentes_base.sql) · Agentes, parte 1
-- Rode no SQL Editor do Supabase se decidir não seguir com os agentes.
-- Apaga só o que a migration 28 criou. Nada do sistema antigo é tocado.
--
-- Fica para trás (de propósito): os pontos de atenção que alguém APROVOU
-- a partir de uma sugestão. Eles viraram pontos normais do evento, com o
-- comentário "Sugerido pelo agente…"; apague na tela se quiser.
--
-- Depois, no terminal (se a Edge Function foi publicada):
--   supabase functions delete agente-vigia
--   supabase secrets unset ANTHROPIC_API_KEY AGENTE_MODELO
-- =====================================================================

BEGIN;

DROP FUNCTION IF EXISTS fn_sugestao_decidir(BIGINT, BOOLEAN);
DROP FUNCTION IF EXISTS fn_vigia_registrar(JSONB, TEXT, INT, INT, TEXT);
DROP FUNCTION IF EXISTS fn_vigia_fatos(INT);
DROP FUNCTION IF EXISTS fn_vigia_lista(TEXT[], INT);
DROP FUNCTION IF EXISTS fn_vigia_fato(TEXT, TEXT, TEXT, TEXT, BOOLEAN, INT, BIGINT);

DROP TABLE IF EXISTS agente_sugestoes;   -- leva junto o gatilho de histórico
DROP TABLE IF EXISTS agente_execucoes;

-- Linhas de histórico das decisões sobre sugestões
DELETE FROM historico WHERE tabela = 'agente_sugestoes';

COMMIT;
