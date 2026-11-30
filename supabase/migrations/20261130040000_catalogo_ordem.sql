-- =====================================================================
-- Backstage · migration 11 (30/11/2026)
-- Ordem manual dos itens do catálogo (dentro de cada categoria).
-- 0 = ainda não ordenado (fica no fim, por nome). Quem pode mudar: gestor/planejamento (RLS do catálogo).
-- =====================================================================

ALTER TABLE catalogo_itens ADD COLUMN ordem INT NOT NULL DEFAULT 0;
