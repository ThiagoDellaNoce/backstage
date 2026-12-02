-- =====================================================================
-- Backstage · migration 19 (02/12/2026)
-- Nova situação do item: "concluido", depois de "pagamento_solicitado".
--   Sem valor → Estimado → Orçado → Aprovado → Contratado → Pagamento solicitado → Concluído · Cancelado
-- Arquivo só dela (o Postgres só usa o valor novo depois do commit). Rode antes da 20.
-- =====================================================================

ALTER TYPE situacao_valor ADD VALUE IF NOT EXISTS 'concluido' AFTER 'pagamento_solicitado';
