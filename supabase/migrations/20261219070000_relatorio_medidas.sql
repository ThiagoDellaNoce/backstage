-- Migration 39 · Relatório (beta): medidas físicas das memórias de cálculo (item 9 da lista do Della, 19/12/2026)
-- Uma linha por item da planilha × medida (m² de piso, metros de fechamento, m² de tenda…), com a situação do item,
-- para o Relatório do evento e a tela Relatórios somarem por evento e por período ("X m² de piso no 1º bimestre").
-- Só gestão e planejamento leem (decisão do Della). Só acrescenta: uma visão.

CREATE OR REPLACE VIEW v_relatorio_medidas WITH (security_invoker = true) AS
WITH linhas AS (
  SELECT evento_id, planilha_item_id, 'piso_m2' AS medida, area_m2 AS quantidade FROM mem_piso_fechamento WHERE item <> 'fechamento'
  UNION ALL SELECT evento_id, planilha_item_id, 'fechamento_ml', metragem_linear FROM mem_piso_fechamento WHERE item = 'fechamento'
  UNION ALL SELECT evento_id, planilha_item_id, 'tenda_m2', tendas_m2 FROM mem_gradil_tenda WHERE item = 'tenda'
  UNION ALL SELECT evento_id, planilha_item_id, 'tendas', quantidade FROM mem_gradil_tenda WHERE item = 'tenda'
  UNION ALL SELECT evento_id, planilha_item_id, 'lona_m2', lonas_m2 FROM mem_gradil_tenda WHERE item = 'fechamento_lona'
  UNION ALL SELECT evento_id, planilha_item_id, 'gradil_ml', gradil_ml FROM mem_gradil_tenda WHERE item = 'gradil'
  UNION ALL SELECT evento_id, planilha_item_id, 'balcoes', quantidade FROM mem_gradil_tenda WHERE item = 'balcao'
  UNION ALL SELECT evento_id, planilha_item_id, 'banheiros', quantidade FROM mem_banheiro
  UNION ALL SELECT evento_id, planilha_item_id, 'banheiros_pne', quantidade_pne FROM mem_banheiro
  UNION ALL SELECT evento_id, planilha_item_id, 'barricadas', quantidade FROM mem_barricada
  UNION ALL SELECT evento_id, planilha_item_id, 'led_m2', metros_totais FROM mem_painel_led
  UNION ALL SELECT evento_id, planilha_item_id, 'mesas', mesas FROM mem_mesas_cadeiras
  UNION ALL SELECT evento_id, planilha_item_id, 'cadeiras', cadeiras FROM mem_mesas_cadeiras
  UNION ALL SELECT evento_id, planilha_item_id, 'com_visual_m2', m2 FROM mem_com_visual
  UNION ALL SELECT evento_id, planilha_item_id, 'forracao_m2', m2 * coalesce(quantidade, 1) FROM mem_forracao
  UNION ALL SELECT evento_id, planilha_item_id, 'cenografia', quantidade FROM mem_cenografia
  UNION ALL SELECT evento_id, planilha_item_id, 'mobilia', quantidade FROM mem_mobilia
)
SELECT l.evento_id, l.planilha_item_id, p.situacao, l.medida, sum(l.quantidade)::NUMERIC(14, 2) AS quantidade
  FROM linhas l
  JOIN planilha_itens p ON p.id = l.planilha_item_id AND NOT p.arquivado
 WHERE fn_sou_admin()
 GROUP BY l.evento_id, l.planilha_item_id, p.situacao, l.medida
HAVING sum(l.quantidade) IS NOT NULL;

GRANT SELECT ON v_relatorio_medidas TO authenticated;
