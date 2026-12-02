-- =====================================================================
-- Backstage · migration 17 (02/12/2026)
-- Nova situação do item: "pagamento_solicitado", depois de "contratado".
--   Sem valor → Estimado → Orçado → Aprovado → Contratado → Pagamento solicitado · Cancelado
-- Arquivo só dela (o Postgres só usa o valor novo depois do commit). Rode antes da 18.
-- =====================================================================

ALTER TYPE situacao_valor ADD VALUE IF NOT EXISTS 'pagamento_solicitado' AFTER 'contratado';
