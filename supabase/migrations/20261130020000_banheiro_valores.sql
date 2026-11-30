-- =====================================================================
-- Backstage · migration 9 (30/11/2026)
-- Banheiros químicos passam a ter valor na memória:
--  • valor unitário do banheiro normal e do PNE, por linha;
--  • valor normais = qtd × unit. normal · valor PNE = qtd PNE × unit. PNE · valor total = normais + PNE;
--  • a planilha recebe o valor total (soma das linhas); a quantidade continua sendo o total de unidades.
-- =====================================================================

ALTER TABLE mem_banheiro
  ADD COLUMN valor_unit_normal NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (valor_unit_normal >= 0),
  ADD COLUMN valor_unit_pne    NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (valor_unit_pne >= 0),
  ADD COLUMN valor_normal NUMERIC(14,2) GENERATED ALWAYS AS (quantidade * valor_unit_normal) STORED,
  ADD COLUMN valor_pne    NUMERIC(14,2) GENERATED ALWAYS AS (quantidade_pne * valor_unit_pne) STORED,
  ADD COLUMN valor_total  NUMERIC(14,2) GENERATED ALWAYS AS (quantidade * valor_unit_normal + quantidade_pne * valor_unit_pne) STORED;

-- Linhas que já existem: aproveita o unitário × frequência que estava no item da planilha,
-- para o valor do item continuar o mesmo (inclusive em itens aprovados; o SQL Editor passa pela trava).
UPDATE mem_banheiro m SET valor_unit_normal = p.valor_unitario * p.frequencia, valor_unit_pne = p.valor_unitario * p.frequencia
FROM planilha_itens p
WHERE p.id = m.planilha_item_id AND p.valor_unitario > 0;

CREATE OR REPLACE VIEW v_memoria_resultado WITH (security_invoker = true) AS
SELECT planilha_item_id, sum(m2) AS quantidade, sum(valor_total) AS valor FROM mem_com_visual GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(m2), sum(total) FROM mem_forracao GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(quantidade), sum(total) FROM mem_cenografia GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(area_m2), sum(valor) FROM mem_piso_fechamento GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(tendas_m2), sum(valor_final) FROM mem_gradil_tenda GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(total), sum(valor_total) FROM mem_banheiro GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(quantidade), NULL FROM mem_barricada GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(metros_totais), NULL FROM mem_painel_led GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(mesas + cadeiras), NULL FROM mem_mesas_cadeiras GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(quantidade), NULL FROM mem_mobilia GROUP BY 1;
