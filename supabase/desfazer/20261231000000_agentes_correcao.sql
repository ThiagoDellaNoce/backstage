-- =====================================================================
-- DESFAZ a migration 49 (20261231000000_agentes_correcao.sql) · medidas na memória e corrigir antes de aprovar
-- Volta as funções da migration 47. O que já foi aprovado fica. Volte o site junto (o botão Corrigir chama fn_sugestao_corrigir).
-- Sugestão pendente que tinha medida passa a entrar sem ela: confira as pendentes antes.
-- =====================================================================
BEGIN;
DROP FUNCTION IF EXISTS fn_sugestao_corrigir(BIGINT, JSONB);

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

  IF p_aprovar THEN v_res := fn_sugestao_aplicar(s); END IF;

  UPDATE agente_sugestoes
     SET status = CASE WHEN p_aprovar THEN 'aprovada' ELSE 'recusada' END,
         decidido_por = auth.uid(), decidido_em = now(), resultado_id = v_res
   WHERE id = s.id;
  RETURN jsonb_build_object('id', s.id, 'status', CASE WHEN p_aprovar THEN 'aprovada' ELSE 'recusada' END, 'resultado_id', v_res);
END $$;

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
       SET acao = EXCLUDED.acao, titulo = EXCLUDED.titulo, motivo = EXCLUDED.motivo, dados = EXCLUDED.dados, execucao_id = EXCLUDED.execucao_id
     WHERE a.status = 'pendente'
    RETURNING (xmax = 0) INTO v_nova;
    IF v_nova IS NULL THEN v_decid := v_decid + 1;
    ELSIF v_nova THEN v_novas := v_novas + 1;
    ELSE v_iguais := v_iguais + 1; END IF;
  END LOOP;

  RETURN jsonb_build_object('execucao_id', v_exec, 'novas', v_novas, 'ja_pendentes', v_iguais, 'ja_decididas', v_decid, 'saida', coalesce(p_saida, '{}'));
END $$;

DROP FUNCTION IF EXISTS fn_agente_medidas(BIGINT, BIGINT, JSONB);
COMMIT;
