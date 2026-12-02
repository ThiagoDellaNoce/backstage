-- =====================================================================
-- Backstage · migration 14 (02/12/2026) · módulo de Tarefas, parte 1
-- Nova situação do item da planilha: "contratado", depois de "aprovado".
--   Sem valor → Estimado → Orçado → Aprovado → Contratado · Cancelado
-- Fica num arquivo só dela porque o Postgres só deixa usar um valor novo
-- de enum depois que a transação que o criou termina.
-- =====================================================================

ALTER TYPE situacao_valor ADD VALUE IF NOT EXISTS 'contratado' AFTER 'aprovado';
