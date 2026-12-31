-- =====================================================================
-- Migration 49 · Agentes: medidas direto na memória e corrigir antes de aprovar (docs/agentes.md)
--  • fn_agente_medidas()      ao aprovar um item com medida, cria a linha da memória; o banco faz a conta (6 tendas 10 × 10 = 600 m²)
--  • fn_sugestao_corrigir()   muda quantidade, medida ou descritivo da sugestão; ela continua pendente
--  • ler de novo o mesmo arquivo não apaga a correção
-- As tarefas não mudam: o item aprovado é criado em nome de quem aprovou e o gatilho da planilha abre a "Negociar" (docs/tarefas.md).
-- Só recria funções; nenhuma tabela muda. Desfazer: supabase/desfazer/20261231000000_agentes_correcao.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Medidas → linha da memória. m = {peca, quantidade, largura, comprimento, altura}
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_agente_medidas(p_evento BIGINT, p_item BIGINT, m JSONB) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_peca  TEXT := m->>'peca';
  q       NUMERIC := coalesce((m->>'quantidade')::NUMERIC, 1);
  l       NUMERIC := (m->>'largura')::NUMERIC;
  c       NUMERIC := (m->>'comprimento')::NUMERIC;
  a       NUMERIC := (m->>'altura')::NUMERIC;
  v_mem   tipo_memoria := CASE
            WHEN v_peca IN ('tenda', 'balcao', 'gradil', 'fechamento_lona') THEN 'gradil_tenda'
            WHEN v_peca IN ('piso', 'escada', 'arquibancada', 'rampa', 'fechamento') THEN 'piso_fechamento'
            WHEN v_peca = 'painel' THEN 'painel_led' END;
BEGIN
  IF v_mem IS NULL OR NOT EXISTS (SELECT 1 FROM planilha_itens WHERE id = p_item AND evento_id = p_evento AND tipo_memoria = v_mem)
     OR NOT coalesce(q > 0 AND CASE
          WHEN v_peca IN ('balcao', 'gradil') THEN true
          WHEN v_peca = 'fechamento'          THEN c > 0
          WHEN v_peca = 'fechamento_lona'     THEN l > 0
          WHEN v_peca = 'painel'              THEN l > 0 AND a > 0
          ELSE l > 0 AND c > 0 END, false)
     OR greatest(q, l, c, a) > 100000 THEN
    RAISE EXCEPTION 'A medida desta sugestão não serve para o item. Corrija ou recuse.' USING ERRCODE = '22023';
  END IF;

  IF v_mem = 'gradil_tenda' THEN
    INSERT INTO mem_gradil_tenda (evento_id, planilha_item_id, item, estilo, quantidade, largura, comprimento, altura)
    VALUES (p_evento, p_item, v_peca::item_gradil_tenda,
            CASE v_peca WHEN 'gradil' THEN 'gradil' WHEN 'balcao' THEN 'balcao' WHEN 'fechamento_lona' THEN 'lona' END::estilo_gradil_tenda, q,
            CASE WHEN v_peca IN ('tenda', 'fechamento_lona') THEN l END, CASE WHEN v_peca = 'tenda' THEN c END,
            CASE WHEN v_peca = 'fechamento_lona' THEN 2.7 END);
  ELSIF v_mem = 'piso_fechamento' THEN
    INSERT INTO mem_piso_fechamento (evento_id, planilha_item_id, item, quantidade, largura, comprimento, area_m2, metragem_linear)
    VALUES (p_evento, p_item, v_peca::item_piso, q, CASE WHEN v_peca <> 'fechamento' THEN l END, c,
            CASE WHEN v_peca <> 'fechamento' THEN round(q * l * c, 2) END, CASE WHEN v_peca = 'fechamento' THEN round(q * c, 2) END);
  ELSE   -- um painel por linha: a memória não tem quantidade
    IF q <> trunc(q) OR q > 50 THEN RAISE EXCEPTION 'São no máximo 50 painéis por sugestão, em número inteiro.' USING ERRCODE = '22023'; END IF;
    INSERT INTO mem_painel_led (evento_id, planilha_item_id, local, largura, altura, ordem)
    SELECT p_evento, p_item, 'Painel ' || n, l, a, n FROM generate_series(1, q::INT) n;
  END IF;

  -- a memória precisa aparecer no evento
  INSERT INTO evento_modulos (evento_id, modulo, ativo, alterado_por) VALUES (p_evento, v_mem::TEXT, true, auth.uid())
  ON CONFLICT (evento_id, modulo) DO UPDATE SET ativo = true, alterado_por = auth.uid(), alterado_em = now() WHERE NOT evento_modulos.ativo;
END $$;

-- ---------------------------------------------------------------------
-- 2. Aprovar: igual à migration 47, mais as medidas
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_sugestao_decidir(p_id BIGINT, p_aprovar BOOLEAN) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s     agente_sugestoes%ROWTYPE;
  v_res BIGINT;
BEGIN
  SELECT * INTO s FROM agente_sugestoes WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT fn_acesso_evento(s.evento_id) THEN
    RAISE EXCEPTION 'Sugestão não encontrada.' USING ERRCODE = '42501';
  END IF;
  IF NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'O Vigia e as sugestões são do gestor e do planejamento.' USING ERRCODE = '42501';
  END IF;
  IF s.status <> 'pendente' THEN
    RAISE EXCEPTION 'Essa sugestão já foi decidida.' USING ERRCODE = '22023';
  END IF;

  IF p_aprovar THEN
    v_res := fn_sugestao_aplicar(s);
    IF s.acao = 'item_criar' AND s.dados ? 'medidas' THEN PERFORM fn_agente_medidas(s.evento_id, v_res, s.dados->'medidas'); END IF;
  END IF;

  UPDATE agente_sugestoes
     SET status = CASE WHEN p_aprovar THEN 'aprovada' ELSE 'recusada' END,
         decidido_por = auth.uid(), decidido_em = now(), resultado_id = v_res
   WHERE id = s.id;
  RETURN jsonb_build_object('id', s.id, 'status', CASE WHEN p_aprovar THEN 'aprovada' ELSE 'recusada' END, 'resultado_id', v_res);
END $$;

-- ---------------------------------------------------------------------
-- 3. Gravar a leitura: igual à migration 47, mas não apaga a correção
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_agente_gravar(
  p_agente TEXT, p_evento BIGINT, p_sugestoes JSONB, p_saida JSONB, p_modelo TEXT DEFAULT NULL,
  p_tokens_entrada INT DEFAULT NULL, p_tokens_saida INT DEFAULT NULL, p_erro TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_empresa  BIGINT := (SELECT empresa_id FROM eventos WHERE id = p_evento);
  v_exec     BIGINT;
  s          JSONB;
  v_nova     BOOLEAN;
  v_novas    INT := 0;
  v_iguais   INT := 0;
  v_decid    INT := 0;
BEGIN
  INSERT INTO agente_execucoes (empresa_id, usuario_id, agente, evento_id, ok, erro, modelo, tokens_entrada, tokens_saida, entrada, saida)
  VALUES (v_empresa, auth.uid(), p_agente, p_evento, p_erro IS NULL, left(p_erro, 1000), left(p_modelo, 80),
          p_tokens_entrada, p_tokens_saida, '{}', coalesce(p_saida, '{}'))
  RETURNING id INTO v_exec;

  FOR s IN SELECT * FROM jsonb_array_elements(coalesce(p_sugestoes, '[]')) LOOP
    v_nova := NULL;
    INSERT INTO agente_sugestoes AS a (empresa_id, evento_id, agente, chave, acao, titulo, motivo, dados, execucao_id)
    VALUES (v_empresa, p_evento, p_agente, left(s->>'chave', 200), s->>'acao', left(s->>'titulo', 400), left(s->>'motivo', 1000),
            coalesce(s->'dados', '{}'), v_exec)
    ON CONFLICT (evento_id, agente, chave) DO UPDATE
       SET acao = EXCLUDED.acao, titulo = EXCLUDED.titulo, motivo = EXCLUDED.motivo, execucao_id = EXCLUDED.execucao_id,
           dados = CASE WHEN a.dados ? 'corrigido' THEN a.dados ELSE EXCLUDED.dados END   -- quem corrigiu manda
     WHERE a.status = 'pendente'
    RETURNING (xmax = 0) INTO v_nova;
    IF v_nova IS NULL THEN v_decid := v_decid + 1;
    ELSIF v_nova THEN v_novas := v_novas + 1;
    ELSE v_iguais := v_iguais + 1; END IF;
  END LOOP;

  RETURN jsonb_build_object('execucao_id', v_exec, 'novas', v_novas, 'ja_pendentes', v_iguais, 'ja_decididas', v_decid, 'saida', coalesce(p_saida, '{}'));
END $$;

-- ---------------------------------------------------------------------
-- 4. Corrigir antes de aprovar. p_mudancas só com os campos que mudaram; devolve a sugestão, ainda pendente.
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_sugestao_corrigir(p_id BIGINT, p_mudancas JSONB) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s       agente_sugestoes%ROWTYPE;
  d       JSONB;
  v_atual JSONB;
  k       TEXT;
  v       JSONB;
  v_num   BOOLEAN;
  v_med   BOOLEAN;   -- o item leva medida para a memória
BEGIN
  SELECT * INTO s FROM agente_sugestoes WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT fn_acesso_evento(s.evento_id) THEN
    RAISE EXCEPTION 'Sugestão não encontrada.' USING ERRCODE = '42501';
  END IF;
  IF NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'As sugestões são do gestor e do planejamento.' USING ERRCODE = '42501';
  END IF;
  IF s.status <> 'pendente' THEN
    RAISE EXCEPTION 'Essa sugestão já foi decidida.' USING ERRCODE = '22023';
  END IF;
  d := s.dados;
  v_med := s.acao = 'item_criar' AND d ? 'medidas';
  IF s.acao = 'item_atualizar' THEN
    SELECT to_jsonb(p) INTO v_atual FROM planilha_itens p WHERE p.id = (d->>'planilha_item_id')::BIGINT AND p.evento_id = s.evento_id;
  END IF;

  FOR k, v IN SELECT * FROM jsonb_each(CASE WHEN jsonb_typeof(p_mudancas) = 'object' THEN p_mudancas ELSE '{}' END) LOOP
    IF NOT (CASE s.acao
         WHEN 'item_criar'     THEN k IN ('quantidade', 'descritivo') OR (v_med AND k IN ('largura', 'comprimento', 'altura') AND d->'medidas' ? k)
         WHEN 'item_atualizar' THEN k IN ('quantidade', 'observacao')
         WHEN 'banheiro_linha' THEN k = 'quantidade'
         ELSE false END) THEN
      RAISE EXCEPTION 'Não dá para corrigir esse campo nesta sugestão.' USING ERRCODE = '22023';
    END IF;
    v_num := k NOT IN ('descritivo', 'observacao');
    IF v_num AND jsonb_typeof(v) = 'null' AND s.acao = 'item_criar' AND NOT v_med THEN
      d := d - k;   -- sem quantidade: entra o padrão da planilha
      CONTINUE;
    END IF;
    IF v_num THEN
      IF jsonb_typeof(v) <> 'number' THEN RAISE EXCEPTION 'Use um número maior que zero.' USING ERRCODE = '22023'; END IF;
      IF v::NUMERIC <= 0 OR v::NUMERIC > 1000000 THEN RAISE EXCEPTION 'Use um número maior que zero.' USING ERRCODE = '22023'; END IF;
      IF v::NUMERIC <> trunc(v::NUMERIC) AND (s.acao = 'banheiro_linha' OR (k = 'quantidade' AND d->'medidas'->>'peca' = 'painel')) THEN
        RAISE EXCEPTION 'Aqui a quantidade é um número inteiro.' USING ERRCODE = '22023';
      END IF;
    ELSE
      v := to_jsonb(left(btrim(coalesce(v #>> '{}', '')), 500));
    END IF;

    IF s.acao = 'item_atualizar' THEN
      -- "antes" confere, na aprovação, se alguém mexeu no item depois
      IF NOT coalesce(d->'antes' ? k, false) THEN d := jsonb_set(d, '{antes}', coalesce(d->'antes', '{}') || jsonb_build_object(k, v_atual->k)); END IF;
      d := jsonb_set(d, '{depois}', coalesce(d->'depois', '{}') || jsonb_build_object(k, v));
    ELSIF v_med AND v_num THEN d := jsonb_set(d, ARRAY['medidas', k], v);
    ELSE d := d || jsonb_build_object(k, v); END IF;
  END LOOP;

  UPDATE agente_sugestoes SET dados = d || '{"corrigido":true}' WHERE id = s.id RETURNING * INTO s;
  RETURN jsonb_build_object('id', s.id, 'status', s.status, 'dados', s.dados);
END $$;

REVOKE ALL ON FUNCTION fn_agente_medidas(BIGINT, BIGINT, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION fn_sugestao_corrigir(BIGINT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_sugestao_corrigir(BIGINT, JSONB) TO authenticated;
