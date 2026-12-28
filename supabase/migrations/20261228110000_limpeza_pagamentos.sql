-- =====================================================================
-- Migration 48 · Limpeza dos restos do antigo módulo de Pagamentos (28/12/2026)
-- Sai do banco o que nunca foi usado:
--   • módulo "Pagamentos" da lista de telas (sempre esteve indisponível)
--   • campo pagamento_ref_externa de planilha_itens e atracao_custos (vazio)
-- NÃO mexe nas tarefas nem nas situações de Pagamento (Contratado →
-- Pagamento solicitado → Concluído): elas continuam em uso.
-- As visões da planilha (e a v_cronograma, que lê uma delas) são refeitas iguais, só sem esse campo.
-- Se houver algum dado no campo ou algum evento com o módulo, para tudo.
-- =====================================================================
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM planilha_itens WHERE pagamento_ref_externa IS NOT NULL)
     OR EXISTS (SELECT 1 FROM atracao_custos WHERE pagamento_ref_externa IS NOT NULL) THEN
    RAISE EXCEPTION 'Há referência de pagamento preenchida: nada foi apagado.';
  END IF;
END $$;

-- As ligações com eventos e modelos (FK) barram a remoção se alguém usar o módulo
DELETE FROM modulos WHERE codigo = 'pagamentos';

-- Sem CASCADE de propósito: se algo mais depender delas, a migration falha inteira
DROP VIEW r_v_planilha;
DROP FUNCTION fn_r_v_planilha();
DROP VIEW v_planilha;
DROP VIEW v_cronograma;
DROP VIEW r_planilha_itens;

ALTER TABLE planilha_itens DROP COLUMN pagamento_ref_externa;
ALTER TABLE atracao_custos DROP COLUMN pagamento_ref_externa;

CREATE VIEW v_planilha WITH (security_invoker = true) AS
SELECT
  pi.id, pi.evento_id, pi.catalogo_item_id, pi.tipo_memoria, pi.descritivo, pi.observacao, pi.fornecedor_id,
  pi.responsavel_id, pi.unidade, pi.quantidade, pi.valor_unitario, pi.frequencia, pi.status_producao,
  pi.ordem, pi.arquivado, pi.criado_em, pi.atualizado_em, pi.fornecedor_nome, pi.situacao, pi.valor_estimado,
  pi.criado_por, pi.atracao_id,
  c.nome     AS item_nome,
  cat.id     AS categoria_id,
  cat.nome   AS categoria_nome,
  cat.ordem  AS categoria_ordem,
  COALESCE(mr.quantidade, pi.quantidade) AS quantidade_final,
  t.valor_total,
  (pi.fornecedor_nome IS NOT NULL AND pi.fornecedor_id IS NULL) AS fornecedor_sem_cadastro,
  CASE WHEN pi.situacao = 'estimado' THEN t.valor_total ELSE pi.valor_estimado END AS valor_estimado_ref,
  c.artistico
FROM planilha_itens pi
JOIN catalogo_itens c ON c.id = pi.catalogo_item_id
JOIN categorias cat   ON cat.id = c.categoria_id
LEFT JOIN v_memoria_resultado mr ON mr.planilha_item_id = pi.id
CROSS JOIN LATERAL (
  SELECT COALESCE(mr.valor, COALESCE(mr.quantidade, pi.quantidade) * pi.frequencia * pi.valor_unitario)::NUMERIC(14,2) AS valor_total
) t
WHERE NOT pi.arquivado;
GRANT ALL ON v_planilha TO anon, authenticated;   -- como era; quem filtra é o RLS das tabelas

-- Freelancer: planilha sem valores (migration 42)
CREATE VIEW r_planilha_itens WITH (security_barrier = true) AS
SELECT
  id, evento_id, catalogo_item_id, tipo_memoria, descritivo, observacao, fornecedor_id, responsavel_id, unidade,
  quantidade, NULL::numeric AS valor_unitario, frequencia, status_producao,
  ordem, arquivado, criado_em, atualizado_em, fornecedor_nome, situacao, NULL::numeric AS valor_estimado, criado_por,
  atracao_id
FROM planilha_itens WHERE fn_acesso_evento(evento_id);
REVOKE ALL ON r_planilha_itens FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON r_planilha_itens TO authenticated;
CREATE TRIGGER trg_r_gravar INSTEAD OF UPDATE ON r_planilha_itens FOR EACH ROW
  EXECUTE FUNCTION fn_r_gravar('planilha_itens', 'valor_unitario,valor_estimado');

CREATE VIEW v_cronograma WITH (security_invoker = true) AS
SELECT l.evento_id, s.id AS setor_id, s.nome AS setor, s.ordem AS setor_ordem,
  l.id AS linha_id, l.linha_pai_id, l.ordem AS linha_ordem, COALESCE(l.titulo, c.nome) AS titulo,
  l.planilha_item_id, m.dia_relativo, e.data_evento + m.dia_relativo AS data, m.periodo, m.fase
FROM cronograma_linhas l
JOIN setores s ON s.id = l.setor_id
JOIN eventos e ON e.id = l.evento_id
LEFT JOIN r_planilha_itens pi ON pi.id = l.planilha_item_id
LEFT JOIN catalogo_itens c ON c.id = pi.catalogo_item_id
LEFT JOIN cronograma_marcacoes m ON m.linha_id = l.id;
GRANT ALL ON v_cronograma TO anon, authenticated;

CREATE FUNCTION fn_r_v_planilha() RETURNS SETOF v_planilha
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.* FROM v_planilha v
  CROSS JOIN LATERAL jsonb_populate_record(v, '{"valor_unitario": null, "valor_estimado": null, "valor_total": null, "valor_estimado_ref": null}') r
  WHERE fn_acesso_evento(v.evento_id)
$$;
REVOKE ALL ON FUNCTION fn_r_v_planilha() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_r_v_planilha() TO authenticated;
CREATE VIEW r_v_planilha WITH (security_invoker = true) AS SELECT * FROM fn_r_v_planilha();
REVOKE ALL ON r_v_planilha FROM PUBLIC, anon, authenticated;
GRANT SELECT ON r_v_planilha TO authenticated;
