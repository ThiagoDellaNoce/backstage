-- =====================================================================
-- Backstage · migration 12 (30/11/2026)
-- Último valor orçado: passa a trazer também a quantidade final (a da memória,
-- quando o item tem memória), para a tela mostrar o valor por unidade.
-- =====================================================================

DROP FUNCTION IF EXISTS fn_ultimo_valor_orcado();

CREATE FUNCTION fn_ultimo_valor_orcado()
RETURNS TABLE (
  catalogo_item_id  BIGINT,
  valor_total       NUMERIC,
  valor_unitario    NUMERIC,
  quantidade        NUMERIC,
  frequencia        NUMERIC,
  quantidade_final  NUMERIC,
  situacao          situacao_valor,
  fornecedor_nome   TEXT,
  evento_nome       TEXT,
  data_evento       DATE
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT ON (pi.catalogo_item_id)
         pi.catalogo_item_id,
         fn_valor_item(pi.id, pi.quantidade, pi.frequencia, pi.valor_unitario),
         pi.valor_unitario, pi.quantidade, pi.frequencia,
         coalesce(mr.quantidade, pi.quantidade),
         pi.situacao,
         coalesce(f.nome, pi.fornecedor_nome), e.nome, e.data_evento
  FROM planilha_itens pi
  JOIN eventos e ON e.id = pi.evento_id
  LEFT JOIN fornecedores f ON f.id = pi.fornecedor_id
  LEFT JOIN v_memoria_resultado mr ON mr.planilha_item_id = pi.id
  WHERE e.empresa_id = fn_minha_empresa()
    AND pi.situacao IN ('orcado', 'aprovado')
    AND NOT pi.arquivado
    AND fn_valor_item(pi.id, pi.quantidade, pi.frequencia, pi.valor_unitario) > 0
  ORDER BY pi.catalogo_item_id, e.data_evento DESC, pi.atualizado_em DESC
$$;

REVOKE ALL ON FUNCTION fn_ultimo_valor_orcado() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_ultimo_valor_orcado() TO authenticated;
