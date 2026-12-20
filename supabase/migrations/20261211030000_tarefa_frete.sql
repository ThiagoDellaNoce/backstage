-- =====================================================================
-- Backstage · migration 31 (11/12/2026)
-- Tarefa automática do frete (design: docs/superpowers/specs/2026-12-11-tarefa-frete-design.md)
--
-- Uma tarefa por evento, ligada ao evento (sem item de planilha), em duas fases:
--   criar  → "Crie a lista de frete do evento X"              (prazo D-15)
--   fazer  → "Faça o frete do evento X · 3 de 9 itens saíram" (prazo D-1)
-- Nasce quando a tela Lista de frete é ligada no checklist, acompanha a lista e as saídas,
-- e conclui sozinha quando todos os itens do estoque da lista saíram.
-- Responsável: o produtor geral da equipe (o primeiro em ordem alfabética); sem ele, o Planejamento.
-- =====================================================================

-- Automática ligada ao evento, sem item de planilha
ALTER TABLE tarefas DROP CONSTRAINT tarefas_check1;
ALTER TABLE tarefas ADD CONSTRAINT tarefas_check1 CHECK (
  tipo = 'manual' OR (evento_id IS NOT NULL AND (tipo = 'frete' OR planilha_item_id IS NOT NULL)));
ALTER TABLE tarefas ADD COLUMN frete_fase TEXT CHECK (frete_fase IN ('criar', 'fazer'));
COMMENT ON COLUMN tarefas.frete_fase IS 'Só na tarefa de frete: em que fase ela está (criar a lista ou fazer o frete)';

-- Produtor geral do evento (o primeiro em ordem alfabética, se houver mais de um)
CREATE OR REPLACE FUNCTION fn_produtor_geral_evento(p_evento BIGINT) RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT eq.usuario_id FROM evento_equipe eq JOIN usuarios u ON u.id = eq.usuario_id
   WHERE eq.evento_id = p_evento AND eq.papel = 'produtor_geral' AND u.ativo
   ORDER BY u.nome, u.id LIMIT 1
$$;

-- Como está a lista do evento: itens do estoque, quantos já saíram por inteiro e quantos avulsos
CREATE OR REPLACE FUNCTION fn_frete_contagem(p_evento BIGINT)
RETURNS TABLE (itens INT, saidos INT, avulsos INT)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT count(*) FILTER (WHERE estoque_item_id IS NOT NULL)::INT,
         count(*) FILTER (WHERE estoque_item_id IS NOT NULL AND saiu >= quantidade)::INT,
         count(*) FILTER (WHERE estoque_item_id IS NULL)::INT
    FROM v_frete_itens WHERE evento_id = p_evento
$$;

-- ---------------------------------------------------------------------
-- Sincronização: lista de frete → tarefa
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_frete_sync(p_evento BIGINT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  e        eventos%ROWTYPE;
  c        RECORD;
  t        tarefas%ROWTYPE;
  v_ligada BOOLEAN;
  v_fase   TEXT;
  v_resp   UUID;
  v_prazo  DATE;
  v_status status_tarefa;
  v_motivo TEXT;
BEGIN
  IF p_evento IS NULL THEN RETURN; END IF;
  SELECT * INTO e FROM eventos WHERE id = p_evento;
  IF NOT FOUND THEN RETURN; END IF;   -- evento sendo apagado
  v_ligada := EXISTS (SELECT 1 FROM evento_modulos m WHERE m.evento_id = p_evento AND m.modulo = 'frete' AND m.ativo);
  SELECT * INTO c FROM fn_frete_contagem(p_evento);
  v_fase := CASE WHEN c.itens = 0 THEN 'criar' ELSE 'fazer' END;
  -- a tarefa aberta do evento; se não houver, a última (para reabrir em vez de criar outra)
  SELECT * INTO t FROM tarefas WHERE evento_id = p_evento AND tipo = 'frete'
   ORDER BY (status = 'aberta') DESC, id DESC LIMIT 1;

  PERFORM set_config('backstage.tarefa_sistema', '1', true);

  IF NOT v_ligada OR e.status IN ('cancelado', 'encerrado') OR (c.itens > 0 AND c.saidos >= c.itens) THEN
    IF t.id IS NOT NULL AND t.status = 'aberta' THEN
      v_status := CASE WHEN v_ligada AND e.status <> 'cancelado' AND c.itens > 0 AND c.saidos >= c.itens
                       THEN 'concluida'::status_tarefa ELSE 'cancelada'::status_tarefa END;
      v_motivo := CASE
        WHEN v_status = 'concluida' THEN format('Tudo saiu: %s de %s itens do estoque.', c.saidos, c.itens)
        WHEN NOT v_ligada           THEN 'A tela Lista de frete foi desligada no evento.'
        WHEN e.status = 'cancelado' THEN 'O evento foi cancelado.'
        ELSE 'O evento foi encerrado.' END;
      PERFORM set_config('backstage.tarefa_motivo', v_motivo, true);
      UPDATE tarefas SET status = v_status, frete_fase = v_fase WHERE id = t.id;
    END IF;
  ELSE
    v_resp  := fn_produtor_geral_evento(p_evento);
    -- D-15 para montar a lista, D-1 para o frete; nunca um prazo que já nasce atrasado
    v_prazo := greatest(CASE WHEN v_fase = 'criar' THEN e.data_evento - 15 ELSE e.data_evento - 1 END, fn_hoje());
    IF t.id IS NULL THEN
      INSERT INTO tarefas (empresa_id, evento_id, tipo, responsavel_id, prazo, frete_fase)
      VALUES (e.empresa_id, e.id, 'frete', v_resp, v_prazo, v_fase);
    ELSIF t.status <> 'aberta' THEN
      PERFORM set_config('backstage.tarefa_motivo', 'A lista de frete voltou a ter o que fazer.', true);
      UPDATE tarefas SET status = 'aberta', responsavel_id = v_resp, prazo = v_prazo, frete_fase = v_fase WHERE id = t.id;
    ELSE
      IF t.frete_fase IS DISTINCT FROM v_fase THEN
        INSERT INTO tarefas_atividade (tarefa_id, sistema, texto) VALUES (t.id, true, CASE WHEN v_fase = 'fazer'
          THEN 'Lista de frete montada: agora é fazer o frete.'
          ELSE 'A lista ficou sem itens do estoque: voltou a ser criar a lista.' END);
        UPDATE tarefas SET frete_fase = v_fase, prazo = v_prazo WHERE id = t.id;
      END IF;
      IF t.responsavel_id IS DISTINCT FROM v_resp THEN
        UPDATE tarefas SET responsavel_id = v_resp WHERE id = t.id;
      END IF;
    END IF;
  END IF;

  PERFORM set_config('backstage.tarefa_sistema', '', true);
  PERFORM set_config('backstage.tarefa_motivo', '', true);
END $$;
REVOKE ALL ON FUNCTION fn_frete_sync(BIGINT) FROM PUBLIC;

-- Gatilhos: tudo o que muda a tarefa do frete
CREATE OR REPLACE FUNCTION fn_frete_sync_gatilho() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_novo  BIGINT;
  v_velho BIGINT;
BEGIN
  IF TG_TABLE_NAME = 'eventos' THEN
    IF TG_OP <> 'DELETE' THEN v_novo := NEW.id; END IF;
    IF TG_OP <> 'INSERT' THEN v_velho := OLD.id; END IF;
  ELSE
    IF TG_OP <> 'DELETE' THEN v_novo := NEW.evento_id; END IF;
    IF TG_OP <> 'INSERT' THEN v_velho := OLD.evento_id; END IF;
  END IF;
  IF v_novo IS NOT NULL THEN PERFORM fn_frete_sync(v_novo); END IF;
  IF v_velho IS NOT NULL AND v_velho IS DISTINCT FROM v_novo THEN PERFORM fn_frete_sync(v_velho); END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER trg_frete_tarefa AFTER INSERT OR UPDATE OF ativo ON evento_modulos
  FOR EACH ROW WHEN (NEW.modulo = 'frete') EXECUTE FUNCTION fn_frete_sync_gatilho();
CREATE TRIGGER trg_frete_tarefa AFTER INSERT OR UPDATE OR DELETE ON frete_itens
  FOR EACH ROW EXECUTE FUNCTION fn_frete_sync_gatilho();
CREATE TRIGGER trg_frete_tarefa AFTER INSERT OR UPDATE OR DELETE ON estoque_movimentos
  FOR EACH ROW EXECUTE FUNCTION fn_frete_sync_gatilho();
CREATE TRIGGER trg_frete_tarefa AFTER INSERT OR UPDATE OR DELETE ON evento_equipe
  FOR EACH ROW EXECUTE FUNCTION fn_frete_sync_gatilho();
CREATE TRIGGER trg_frete_tarefa AFTER UPDATE OF status, data_evento ON eventos
  FOR EACH ROW EXECUTE FUNCTION fn_frete_sync_gatilho();

-- A tarefa do frete anda sozinha: ninguém responde por ela
-- ---------------------------------------------------------------------
-- Visão: título e andamento montados na hora
-- (recriada porque tarefas ganhou uma coluna e o t.* muda a ordem)
-- ---------------------------------------------------------------------
DROP VIEW v_tarefas;
CREATE VIEW v_tarefas WITH (security_invoker = true) AS
SELECT
  t.*,
  CASE t.tipo
    WHEN 'manual'    THEN t.titulo
    WHEN 'negociar'  THEN format('Negocie o item %s no evento %s', c.nome || coalesce(' · ' || at.nome, ''), e.nome)
    WHEN 'aprovar'   THEN format('Aprove o item %s no evento %s', c.nome || coalesce(' · ' || at.nome, ''), e.nome)
    WHEN 'contratar' THEN format('Contrate o item %s no evento %s', c.nome || coalesce(' · ' || at.nome, ''), e.nome)
    WHEN 'pagamento' THEN format('Gere a solicitação de pagamento do item %s no evento %s', c.nome || coalesce(' · ' || at.nome, ''), e.nome)
    WHEN 'frete'     THEN CASE WHEN coalesce(fr.itens, 0) = 0 THEN format('Crie a lista de frete do evento %s', e.nome)
                               ELSE format('Faça o frete do evento %s · %s de %s itens saíram', e.nome, fr.saidos, fr.itens) END
  END AS titulo_final,
  (t.status = 'aberta' AND t.prazo < fn_hoje()) AS atrasada,
  e.nome            AS evento_nome,
  e.data_evento,
  (e.data_evento - fn_hoje()) AS dias_para_evento,
  u.nome            AS responsavel_nome,
  cr.nome           AS criado_por_nome,
  c.nome            AS item_nome,
  cat.nome          AS categoria_nome,
  pi.situacao       AS item_situacao,
  pi.descritivo     AS item_descritivo,
  pi.unidade        AS item_unidade,
  pi.frequencia     AS item_frequencia,
  pi.valor_unitario AS item_valor_unitario,
  pi.responsavel_id AS item_responsavel_id,
  ir.nome           AS item_responsavel_nome,
  pi.tipo_memoria,
  coalesce(f.nome, pi.fornecedor_nome) AS item_fornecedor,
  coalesce(mr.quantidade, pi.quantidade) AS item_quantidade,
  coalesce(mr.valor, coalesce(mr.quantidade, pi.quantidade) * pi.frequencia * pi.valor_unitario)::NUMERIC(14,2) AS item_valor,
  CASE WHEN pi.situacao = 'estimado'
       THEN coalesce(mr.valor, coalesce(mr.quantidade, pi.quantidade) * pi.frequencia * pi.valor_unitario)::NUMERIC(14,2)
       ELSE pi.valor_estimado END AS item_valor_estimado,
  (SELECT count(*) FROM tarefas_atividade a WHERE a.tarefa_id = t.id AND NOT a.sistema) AS comentarios,
  pi.atracao_id,
  at.nome           AS atracao_nome,
  fr.itens          AS frete_itens,
  fr.saidos         AS frete_saidos,
  fr.avulsos        AS frete_avulsos
FROM tarefas t
LEFT JOIN eventos e         ON e.id = t.evento_id
LEFT JOIN usuarios u        ON u.id = t.responsavel_id
LEFT JOIN usuarios cr       ON cr.id = t.criado_por
LEFT JOIN planilha_itens pi ON pi.id = t.planilha_item_id
LEFT JOIN usuarios ir       ON ir.id = pi.responsavel_id
LEFT JOIN catalogo_itens c  ON c.id = pi.catalogo_item_id
LEFT JOIN categorias cat    ON cat.id = c.categoria_id
LEFT JOIN fornecedores f    ON f.id = pi.fornecedor_id
LEFT JOIN v_memoria_resultado mr ON mr.planilha_item_id = pi.id
LEFT JOIN atracoes at       ON at.id = pi.atracao_id
LEFT JOIN LATERAL (SELECT * FROM fn_frete_contagem(t.evento_id) WHERE t.tipo = 'frete') fr ON true;
GRANT SELECT ON v_tarefas TO authenticated;

-- Responder: a do frete não se responde (ela segue a lista)
CREATE OR REPLACE FUNCTION fn_tarefa_responder(p_tarefa BIGINT, p_acao TEXT, p_motivo TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  t tarefas%ROWTYPE;
  v_sit situacao_valor;
BEGIN
  SELECT * INTO t FROM tarefas WHERE id = p_tarefa;   -- RLS: só vê o que pode
  IF NOT FOUND THEN RAISE EXCEPTION 'Tarefa não encontrada.' USING ERRCODE = 'P0002'; END IF;
  IF t.status <> 'aberta' THEN RAISE EXCEPTION 'Esta tarefa já foi fechada.' USING ERRCODE = '22023'; END IF;

  IF t.tipo = 'frete' THEN
    RAISE EXCEPTION 'A tarefa do frete anda sozinha: ela fecha quando todos os itens do estoque saírem.' USING ERRCODE = '42501';
  END IF;
  IF t.tipo = 'aprovar' AND NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Só gestor e planejamento respondem aprovações.' USING ERRCODE = '42501';
  END IF;
  IF t.tipo IN ('negociar', 'contratar', 'pagamento', 'manual') AND NOT fn_sou_admin()
     AND auth.uid() IS DISTINCT FROM t.responsavel_id AND auth.uid() IS DISTINCT FROM t.criado_por THEN
    RAISE EXCEPTION 'Só o responsável (ou gestor/planejamento) responde esta tarefa.' USING ERRCODE = '42501';
  END IF;

  IF p_acao = 'concluir' THEN
    v_sit := CASE t.tipo WHEN 'negociar' THEN 'orcado' WHEN 'aprovar' THEN 'aprovado' WHEN 'contratar' THEN 'contratado' WHEN 'pagamento' THEN 'pagamento_solicitado' END;
  ELSIF p_acao = 'devolver' AND t.tipo = 'aprovar' THEN
    IF length(btrim(coalesce(p_motivo, ''))) = 0 THEN
      RAISE EXCEPTION 'Diga o motivo para devolver.' USING ERRCODE = '22023';
    END IF;
    v_sit := 'estimado';
  ELSIF p_acao = 'cancelar_item' AND t.tipo = 'aprovar' THEN
    v_sit := 'cancelado';
  ELSE
    RAISE EXCEPTION 'Ação % não vale para a tarefa %.', p_acao, t.tipo USING ERRCODE = '22023';
  END IF;

  IF p_motivo IS NOT NULL AND length(btrim(p_motivo)) > 0 THEN
    INSERT INTO tarefas_atividade (tarefa_id, texto) VALUES (t.id, p_motivo);
  END IF;

  IF v_sit IS NULL THEN
    PERFORM set_config('backstage.tarefa_sistema', '1', true);
    UPDATE tarefas SET status = 'concluida' WHERE id = t.id;
    PERFORM set_config('backstage.tarefa_sistema', '', true);
  ELSE
    PERFORM set_config('backstage.tarefa_resposta',
      CASE WHEN p_acao = 'devolver' THEN 'Devolvido: ' || btrim(p_motivo) ELSE '' END, true);
    UPDATE planilha_itens SET situacao = v_sit WHERE id = t.planilha_item_id;   -- o gatilho fecha e abre as tarefas
    PERFORM set_config('backstage.tarefa_resposta', '', true);
  END IF;
END $$;
REVOKE ALL ON FUNCTION fn_tarefa_responder(BIGINT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_tarefa_responder(BIGINT, TEXT, TEXT) TO authenticated;

-- Eventos que já existem com a tela ligada ganham a tarefa agora
DO $$
DECLARE v_id BIGINT;
BEGIN
  FOR v_id IN SELECT e.id FROM eventos e JOIN evento_modulos m ON m.evento_id = e.id AND m.modulo = 'frete' AND m.ativo
               WHERE e.status NOT IN ('encerrado', 'cancelado') AND e.data_evento >= fn_hoje() - 7 LOOP
    PERFORM fn_frete_sync(v_id);
  END LOOP;
END $$;
