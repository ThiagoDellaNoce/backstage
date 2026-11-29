-- =====================================================================
-- Backstage · migration 5 (29/11/2026)
-- Situação do valor do item da planilha (substitui status_contrato):
--   sem_valor → estimado (liberado para negociar) → orcado (esperando
--   aprovação) → aprovado (fechado/contratado) · cancelado (não soma).
-- Regras (no banco):
--   • só gestor/planejamento aprovam;
--   • item aprovado: só gestor/planejamento mudam situação, quantidade,
--     frequência, valor unitário, arquivam ou apagam;
--   • ao sair de "estimado", o valor da estimativa fica guardado em
--     valor_estimado (para comparar estimado × fechado).
-- Comandos sem usuário (SQL Editor, service role) passam pelas regras.
-- =====================================================================

CREATE TYPE situacao_valor AS ENUM ('sem_valor', 'estimado', 'orcado', 'aprovado', 'cancelado');

ALTER TABLE planilha_itens
  ADD COLUMN situacao situacao_valor NOT NULL DEFAULT 'sem_valor',
  ADD COLUMN valor_estimado NUMERIC(14,2);

-- Valor do item como a planilha calcula (memória com R$, ou qtd × freq × unitário)
CREATE OR REPLACE FUNCTION fn_valor_item(p_id BIGINT, p_qtd NUMERIC, p_freq NUMERIC, p_unit NUMERIC) RETURNS NUMERIC
LANGUAGE sql STABLE AS $$
  SELECT coalesce(mr.valor, coalesce(mr.quantidade, p_qtd) * p_freq * p_unit)::NUMERIC(14,2)
  FROM (SELECT 1) x LEFT JOIN v_memoria_resultado mr ON mr.planilha_item_id = p_id
$$;

-- Dados que já existem: aproveita o status de contrato
UPDATE planilha_itens SET situacao = CASE status_contrato
  WHEN 'concluido'    THEN 'aprovado'::situacao_valor
  WHEN 'em_andamento' THEN 'orcado'::situacao_valor
  WHEN 'cancelado'    THEN 'cancelado'::situacao_valor
  ELSE CASE WHEN fn_valor_item(id, quantidade, frequencia, valor_unitario) > 0 THEN 'estimado'::situacao_valor ELSE 'sem_valor'::situacao_valor END
END;

CREATE OR REPLACE FUNCTION fn_planilha_situacao() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_admin BOOLEAN := auth.uid() IS NULL OR fn_sou_admin();
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.situacao = 'aprovado' AND NOT v_admin THEN
      RAISE EXCEPTION 'Item aprovado: só gestor e planejamento podem apagar.' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.situacao = 'aprovado' AND NOT v_admin THEN
      RAISE EXCEPTION 'Só gestor e planejamento aprovam itens.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  IF OLD.situacao = 'aprovado' AND NOT v_admin AND (
       NEW.situacao IS DISTINCT FROM OLD.situacao OR NEW.quantidade IS DISTINCT FROM OLD.quantidade
    OR NEW.frequencia IS DISTINCT FROM OLD.frequencia OR NEW.valor_unitario IS DISTINCT FROM OLD.valor_unitario
    OR NEW.arquivado IS DISTINCT FROM OLD.arquivado) THEN
    RAISE EXCEPTION 'Item aprovado: só gestor e planejamento alteram valor ou situação.' USING ERRCODE = '42501';
  END IF;
  IF NEW.situacao = 'aprovado' AND OLD.situacao <> 'aprovado' AND NOT v_admin THEN
    RAISE EXCEPTION 'Só gestor e planejamento aprovam itens.' USING ERRCODE = '42501';
  END IF;

  -- Guarda a estimativa ao sair de "estimado"; ao voltar para "estimado", a estimativa é o valor atual
  IF OLD.situacao = 'estimado' AND NEW.situacao <> 'estimado' THEN
    NEW.valor_estimado := fn_valor_item(OLD.id, OLD.quantidade, OLD.frequencia, OLD.valor_unitario);
  ELSIF NEW.situacao = 'estimado' THEN
    NEW.valor_estimado := NULL;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_planilha_situacao
  BEFORE INSERT OR UPDATE OR DELETE ON planilha_itens
  FOR EACH ROW EXECUTE FUNCTION fn_planilha_situacao();

-- Recria a visão (sem status_contrato; com a situação e a estimativa)
DROP VIEW v_planilha;
ALTER TABLE planilha_itens DROP COLUMN status_contrato;

CREATE VIEW v_planilha WITH (security_invoker = true) AS
SELECT
  pi.*,
  c.nome  AS item_nome,
  cat.id  AS categoria_id,
  cat.nome AS categoria_nome,
  cat.ordem AS categoria_ordem,
  coalesce(mr.quantidade, pi.quantidade) AS quantidade_final,
  t.valor_total,
  (pi.fornecedor_nome IS NOT NULL AND pi.fornecedor_id IS NULL) AS fornecedor_sem_cadastro,
  -- estimativa do item: o valor atual enquanto "estimado"; depois, o valor guardado
  CASE WHEN pi.situacao = 'estimado' THEN t.valor_total ELSE pi.valor_estimado END AS valor_estimado_ref
FROM planilha_itens pi
JOIN catalogo_itens c ON c.id = pi.catalogo_item_id
JOIN categorias cat   ON cat.id = c.categoria_id
LEFT JOIN v_memoria_resultado mr ON mr.planilha_item_id = pi.id
CROSS JOIN LATERAL (
  SELECT coalesce(mr.valor, coalesce(mr.quantidade, pi.quantidade) * pi.frequencia * pi.valor_unitario)::NUMERIC(14,2) AS valor_total
) t
WHERE NOT pi.arquivado;

GRANT SELECT ON v_planilha TO authenticated;
