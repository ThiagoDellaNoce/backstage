-- =====================================================================
-- Backstage · migration 8 (30/11/2026)
-- Gradil e tendas: no FECHAMENTO EM LONA o valor total pode ser digitado.
--  • valor_manual: preenchido = vale no lugar do cálculo; vazio = volta ao cálculo (m² × unitário).
--  • valor_final: o que vale de fato (é o que sobe para a planilha).
-- Só a lona aceita valor digitado (CHECK). A trava de item aprovado continua valendo.
-- =====================================================================

ALTER TABLE mem_gradil_tenda
  ADD COLUMN valor_manual NUMERIC(14,2)
    CHECK (valor_manual IS NULL OR (valor_manual >= 0 AND item = 'fechamento_lona')),
  ADD COLUMN valor_final NUMERIC(14,2) GENERATED ALWAYS AS (
    coalesce(valor_manual, CASE item
      WHEN 'fechamento_lona' THEN quantidade * coalesce(largura,0) * 2.70 * valor_unitario
      WHEN 'gradil'          THEN quantidade * 2 * valor_unitario
      ELSE quantidade * valor_unitario END)) STORED;

-- Mesmas colunas de antes; só a linha do Gradil e tendas passa a somar valor_final
CREATE OR REPLACE VIEW v_memoria_resultado WITH (security_invoker = true) AS
SELECT planilha_item_id, sum(m2) AS quantidade, sum(valor_total) AS valor FROM mem_com_visual GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(m2), sum(total) FROM mem_forracao GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(quantidade), sum(total) FROM mem_cenografia GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(area_m2), sum(valor) FROM mem_piso_fechamento GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(tendas_m2), sum(valor_final) FROM mem_gradil_tenda GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(total), NULL FROM mem_banheiro GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(quantidade), NULL FROM mem_barricada GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(metros_totais), NULL FROM mem_painel_led GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(mesas + cadeiras), NULL FROM mem_mesas_cadeiras GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(quantidade), NULL FROM mem_mobilia GROUP BY 1;
