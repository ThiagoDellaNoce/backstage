-- =====================================================================
-- DESFAZ a migration 47 (20261228100000_agentes_blocos.sql) · Agentes, blocos 2 a 4
-- O Vigia (migration 28) continua funcionando. O que já foi aprovado fica (datas, itens, linhas do cronograma…).
-- Apaga: preços fechados do catálogo e as sugestões e execuções dos agentes novos.
-- Depois, no terminal: supabase functions delete agente-leitor
-- =====================================================================
BEGIN;
DROP TRIGGER IF EXISTS trg_evento_mudou_data ON eventos;
DROP FUNCTION IF EXISTS fn_sugestoes_decidir(BIGINT[], BOOLEAN), fn_agente_registrar(TEXT, BIGINT, JSONB, JSONB, TEXT, INT, INT, TEXT),
  fn_agente_rodar(TEXT, BIGINT), fn_evento_mudou_data(), fn_agente_vencimentos(BIGINT), fn_agente_fechamento(BIGINT), fn_agente_cronograma(BIGINT),
  fn_agente_dimensionamento(BIGINT), fn_agente_gravar(TEXT, BIGINT, JSONB, JSONB, TEXT, INT, INT, TEXT), fn_agente_conferir(BIGINT),
  fn_agente_dia_final(BIGINT), fn_agente_sug(TEXT, TEXT, TEXT, TEXT, JSONB), fn_agente_num(NUMERIC), fn_agente_mudou(JSONB, JSONB);

-- fn_sugestao_decidir volta a ser a da migration 28
CREATE OR REPLACE FUNCTION fn_sugestao_decidir(p_id BIGINT, p_aprovar BOOLEAN) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s       agente_sugestoes%ROWTYPE;
  v_res   BIGINT;
BEGIN
  SELECT * INTO s FROM agente_sugestoes WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT fn_acesso_evento(s.evento_id) THEN
    RAISE EXCEPTION 'Sugestão não encontrada.' USING ERRCODE = '42501';
  END IF;
  IF s.status <> 'pendente' THEN
    RAISE EXCEPTION 'Essa sugestão já foi decidida.' USING ERRCODE = '22023';
  END IF;

  IF p_aprovar THEN
    IF s.acao = 'ponto_atencao' THEN
      INSERT INTO pontos_atencao (evento_id, planilha_item_id, mensagem, prioridade)
      VALUES (s.evento_id,
              (SELECT pi.id FROM planilha_itens pi WHERE pi.id = (s.dados->>'planilha_item_id')::BIGINT AND pi.evento_id = s.evento_id),
              coalesce(nullif(btrim(s.dados->>'mensagem'), ''), s.titulo),
              least(100, greatest(0, coalesce((s.dados->>'prioridade')::INT, 70))))
      RETURNING id INTO v_res;
      INSERT INTO pontos_atencao_comentarios (ponto_id, texto)
      VALUES (v_res, format('Sugerido pelo agente %s em %s e aprovado aqui.',
                            initcap(s.agente), to_char(s.criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM')));
    END IF;
  END IF;

  UPDATE agente_sugestoes
     SET status = CASE WHEN p_aprovar THEN 'aprovada' ELSE 'recusada' END,
         decidido_por = auth.uid(), decidido_em = now(), resultado_id = v_res
   WHERE id = s.id;

  RETURN jsonb_build_object('status', CASE WHEN p_aprovar THEN 'aprovada' ELSE 'recusada' END, 'resultado_id', v_res);
END $$;
DROP FUNCTION IF EXISTS fn_sugestao_aplicar(agente_sugestoes);
DROP FUNCTION IF EXISTS fn_agente_nome(TEXT);
DROP TABLE IF EXISTS catalogo_precos;
DELETE FROM agente_sugestoes WHERE agente <> 'vigia';
DELETE FROM agente_execucoes WHERE agente <> 'vigia';
ALTER TABLE agente_sugestoes DROP CONSTRAINT agente_sugestoes_acao_check;
ALTER TABLE agente_sugestoes ADD CONSTRAINT agente_sugestoes_acao_check CHECK (acao IN ('ponto_atencao'));
COMMIT;
