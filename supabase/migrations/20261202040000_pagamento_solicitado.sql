-- =====================================================================
-- Backstage · migration 18 (02/12/2026)
-- "Pagamento solicitado": concluir a tarefa Pagamento muda o item para
-- pagamento_solicitado (e mudar na planilha conclui a tarefa). É o fim do ciclo.
-- Mesma trava do Aprovado/Contratado; o produtor passa Contratado → Pagamento solicitado.
-- Rode depois da 17. (CREATE OR REPLACE mantém as permissões da migration 16.)
-- =====================================================================

CREATE OR REPLACE FUNCTION fn_planilha_situacao() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_admin BOOLEAN := auth.uid() IS NULL OR fn_sou_admin();
  v_fechado BOOLEAN;
  v_so_contrato BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado') AND NOT v_admin THEN
      RAISE EXCEPTION 'Item aprovado: só gestor e planejamento podem apagar.' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado') AND NOT v_admin THEN
      RAISE EXCEPTION 'Só gestor e planejamento aprovam itens.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  v_fechado := OLD.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado');
  v_so_contrato := OLD.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado') AND NEW.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado');

  IF v_fechado AND NOT v_admin AND (
       (NEW.situacao IS DISTINCT FROM OLD.situacao AND NOT v_so_contrato)
    OR NEW.quantidade IS DISTINCT FROM OLD.quantidade
    OR NEW.frequencia IS DISTINCT FROM OLD.frequencia OR NEW.valor_unitario IS DISTINCT FROM OLD.valor_unitario
    OR NEW.arquivado IS DISTINCT FROM OLD.arquivado) THEN
    RAISE EXCEPTION 'Item aprovado: só gestor e planejamento alteram valor ou situação.' USING ERRCODE = '42501';
  END IF;
  IF NEW.situacao = 'aprovado' AND OLD.situacao NOT IN ('aprovado', 'contratado', 'pagamento_solicitado') AND NOT v_admin THEN
    RAISE EXCEPTION 'Só gestor e planejamento aprovam itens.' USING ERRCODE = '42501';
  END IF;
  IF NEW.situacao = 'contratado' AND OLD.situacao NOT IN ('aprovado', 'contratado', 'pagamento_solicitado') AND NOT v_admin THEN
    RAISE EXCEPTION 'Só item aprovado pode ser contratado.' USING ERRCODE = '42501';
  END IF;
  IF NEW.situacao = 'pagamento_solicitado' AND OLD.situacao NOT IN ('contratado', 'pagamento_solicitado') AND NOT v_admin THEN
    RAISE EXCEPTION 'Só item contratado pode ter o pagamento solicitado.' USING ERRCODE = '42501';
  END IF;

  -- Guarda a estimativa ao sair de "estimado"; ao voltar para "estimado", a estimativa é o valor atual
  IF OLD.situacao = 'estimado' AND NEW.situacao <> 'estimado' THEN
    NEW.valor_estimado := fn_valor_item(OLD.id, OLD.quantidade, OLD.frequencia, OLD.valor_unitario);
  ELSIF NEW.situacao = 'estimado' THEN
    NEW.valor_estimado := NULL;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION fn_memoria_trava_aprovado() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_item BIGINT := CASE WHEN TG_OP = 'DELETE' THEN OLD.planilha_item_id ELSE NEW.planilha_item_id END;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT fn_sou_admin() AND (
       EXISTS (SELECT 1 FROM planilha_itens WHERE id = v_item AND situacao IN ('aprovado', 'contratado', 'pagamento_solicitado'))
    OR (TG_OP = 'UPDATE' AND OLD.planilha_item_id <> NEW.planilha_item_id
        AND EXISTS (SELECT 1 FROM planilha_itens WHERE id = OLD.planilha_item_id AND situacao IN ('aprovado', 'contratado', 'pagamento_solicitado')))) THEN
    RAISE EXCEPTION 'Item aprovado: só gestor e planejamento alteram a memória de cálculo.' USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

CREATE OR REPLACE FUNCTION fn_ultimo_valor_orcado()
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
    AND pi.situacao IN ('orcado', 'aprovado', 'contratado', 'pagamento_solicitado')
    AND NOT pi.arquivado
    AND fn_valor_item(pi.id, pi.quantidade, pi.frequencia, pi.valor_unitario) > 0
  ORDER BY pi.catalogo_item_id, e.data_evento DESC, pi.atualizado_em DESC
$$;

CREATE OR REPLACE FUNCTION fn_tarefas_sync(p_item BIGINT, p_motivo TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  i        planilha_itens%ROWTYPE;
  v_aberta tarefas%ROWTYPE;
  v_tipo   tipo_tarefa;
  v_resp   UUID;
  v_ordem  CONSTANT tipo_tarefa[] := ARRAY['negociar', 'aprovar', 'contratar', 'pagamento']::tipo_tarefa[];
BEGIN
  SELECT * INTO i FROM planilha_itens WHERE id = p_item;
  IF NOT FOUND THEN RETURN; END IF;

  -- Etapa que o item pede agora
  v_tipo := CASE
    WHEN i.arquivado OR i.situacao = 'cancelado' THEN NULL
    WHEN i.situacao IN ('sem_valor', 'estimado') THEN 'negociar'
    WHEN i.situacao = 'orcado'     THEN 'aprovar'
    WHEN i.situacao = 'aprovado'   THEN 'contratar'
    WHEN i.situacao = 'contratado' THEN 'pagamento'
    ELSE NULL END;   -- pagamento_solicitado: fim do ciclo
  -- Pagamento já feito: o ciclo acabou
  IF v_tipo = 'pagamento' AND EXISTS (SELECT 1 FROM tarefas
       WHERE planilha_item_id = i.id AND tipo = 'pagamento' AND status = 'concluida') THEN
    v_tipo := NULL;
  END IF;
  v_resp := CASE WHEN v_tipo = 'aprovar' THEN NULL ELSE coalesce(i.responsavel_id, i.criado_por) END;

  PERFORM set_config('backstage.tarefa_sistema', '1', true);
  PERFORM set_config('backstage.tarefa_motivo', coalesce(p_motivo, ''), true);

  SELECT * INTO v_aberta FROM tarefas
   WHERE planilha_item_id = i.id AND tipo <> 'manual' AND status = 'aberta';

  IF FOUND AND v_aberta.tipo = v_tipo THEN
    -- mesma etapa: só acompanha o Resp.
    IF v_aberta.responsavel_id IS DISTINCT FROM v_resp THEN
      UPDATE tarefas SET responsavel_id = v_resp WHERE id = v_aberta.id;
    END IF;
  ELSE
    IF FOUND THEN
      UPDATE tarefas SET status = CASE
          WHEN v_tipo IS NOT NULL AND array_position(v_ordem, v_tipo) > array_position(v_ordem, v_aberta.tipo)
          THEN 'concluida'::status_tarefa
          WHEN v_tipo IS NULL AND i.situacao = 'pagamento_solicitado' AND NOT i.arquivado
          THEN 'concluida'::status_tarefa      -- pagamento solicitado pela planilha: a tarefa Pagamento foi feita
          ELSE 'cancelada'::status_tarefa END
       WHERE id = v_aberta.id;
    END IF;
    IF v_tipo IS NOT NULL THEN
      INSERT INTO tarefas (empresa_id, evento_id, planilha_item_id, tipo, responsavel_id, descricao)
      SELECT e.empresa_id, i.evento_id, i.id, v_tipo, v_resp, nullif(p_motivo, '')
        FROM eventos e WHERE e.id = i.evento_id;
    END IF;
  END IF;

  PERFORM set_config('backstage.tarefa_sistema', '', true);
  PERFORM set_config('backstage.tarefa_motivo', '', true);
END $$;

CREATE OR REPLACE FUNCTION fn_tarefa_responder(p_tarefa BIGINT, p_acao TEXT, p_motivo TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  t tarefas%ROWTYPE;
  v_sit situacao_valor;
BEGIN
  SELECT * INTO t FROM tarefas WHERE id = p_tarefa;   -- RLS: só vê o que pode
  IF NOT FOUND THEN RAISE EXCEPTION 'Tarefa não encontrada.' USING ERRCODE = 'P0002'; END IF;
  IF t.status <> 'aberta' THEN RAISE EXCEPTION 'Esta tarefa já foi fechada.' USING ERRCODE = '22023'; END IF;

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
    -- manual: só conclui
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
