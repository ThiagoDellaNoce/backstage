-- =====================================================================
-- Backstage · migration 28 (11/12/2026) · Agentes, parte 1: base + Vigia
-- Branch `agentes` (experimental). Especificação: docs/agentes.md.
--
-- Só ACRESCENTA: tabelas e funções novas. Nada do que já existe é alterado.
-- Para desfazer tudo: supabase/desfazer/20261211000000_agentes_base.sql
--
-- Regra de todos os agentes: o agente SUGERE e uma pessoa APROVA.
-- Conta (quantidade, prazo, valor) é sempre regra fixa no banco, nunca IA.
--
--  • agente_execucoes   cada vez que um agente roda: quem pediu, quando, modelo, tokens,
--                       erro, o que ele olhou (entrada) e o que respondeu (saida).
--  • agente_sugestoes   o que o agente propõe. Nada muda no evento até alguém aprovar.
--                       A mesma sugestão (mesma chave) nunca volta, nem depois de recusada.
--  • fn_vigia_fatos()   o que o Vigia olha, só com regras, nos eventos que a pessoa vê.
--  • fn_vigia_registrar() grava a execução e as sugestões novas (chamada pela Edge Function).
--  • fn_sugestao_decidir() aprovar (aplica a sugestão) ou recusar.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabelas
-- ---------------------------------------------------------------------
CREATE TABLE agente_execucoes (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id      BIGINT NOT NULL REFERENCES empresas(id),
  usuario_id      UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  agente          TEXT NOT NULL CHECK (agente ~ '^[a-z_]+$'),
  evento_id       BIGINT REFERENCES eventos(id) ON DELETE CASCADE,   -- vazio = vários eventos (Vigia)
  dia             DATE NOT NULL DEFAULT fn_hoje(),
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT now(),
  ok              BOOLEAN NOT NULL DEFAULT true,
  erro            TEXT,
  modelo          TEXT,               -- vazio = resumo automático, sem IA
  tokens_entrada  INT CHECK (tokens_entrada >= 0),
  tokens_saida    INT CHECK (tokens_saida >= 0),
  entrada         JSONB NOT NULL DEFAULT '{}',
  saida           JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX agente_execucoes_usuario ON agente_execucoes (usuario_id, agente, dia DESC, criado_em DESC);
COMMENT ON TABLE agente_execucoes IS 'Agentes (branch agentes): cada execução de um agente. Grava só por fn_vigia_registrar().';

CREATE TABLE agente_sugestoes (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id    BIGINT NOT NULL REFERENCES empresas(id),
  evento_id     BIGINT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  agente        TEXT NOT NULL CHECK (agente ~ '^[a-z_]+$'),
  chave         TEXT NOT NULL,        -- identifica o fato (ex.: tarefa_atrasada:12)
  acao          TEXT NOT NULL CHECK (acao IN ('ponto_atencao')),   -- o que acontece ao aprovar
  titulo        TEXT NOT NULL CHECK (length(btrim(titulo)) > 0),
  motivo        TEXT,
  dados         JSONB NOT NULL DEFAULT '{}',   -- o que será gravado ao aprovar
  status        TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovada', 'recusada')),
  execucao_id   BIGINT REFERENCES agente_execucoes(id) ON DELETE SET NULL,
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  decidido_por  UUID REFERENCES usuarios(id),
  decidido_em   TIMESTAMPTZ,
  resultado_id  BIGINT,               -- ex.: id do ponto de atenção criado
  UNIQUE (evento_id, agente, chave)
);
CREATE INDEX agente_sugestoes_status ON agente_sugestoes (empresa_id, status, criado_em DESC);
COMMENT ON TABLE agente_sugestoes IS 'Agentes (branch agentes): sugestões esperando aprovação. Muda só pelas funções fn_vigia_registrar e fn_sugestao_decidir.';

-- Quem vê: a própria execução (planejamento vê todas, para acompanhar o custo);
-- sugestões de quem tem acesso ao evento. Ninguém grava direto: só pelas funções.
ALTER TABLE agente_execucoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON agente_execucoes FOR SELECT
  USING (usuario_id = auth.uid() OR (empresa_id = fn_minha_empresa() AND fn_sou_planejamento()));
ALTER TABLE agente_sugestoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON agente_sugestoes FOR SELECT USING (fn_acesso_evento(evento_id));
-- (o Supabase dá todos os direitos às tabelas novas; aqui fica só leitura, e o RLS confere)
REVOKE ALL ON agente_execucoes, agente_sugestoes FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON agente_execucoes, agente_sugestoes FROM authenticated;
GRANT SELECT ON agente_execucoes, agente_sugestoes TO authenticated;

-- Histórico: decisões (aprovar/recusar) entram no "quem mudou o quê"
CREATE TRIGGER trg_hist_agente_sugestoes AFTER UPDATE OR DELETE ON agente_sugestoes
  FOR EACH ROW EXECUTE FUNCTION fn_historico();

-- ---------------------------------------------------------------------
-- 2. Vigia: os fatos (só regras, sem IA)
--    gravidade: alta (sugere ponto de atenção) · media · info
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_vigia_fato(
  p_chave TEXT, p_tipo TEXT, p_gravidade TEXT, p_texto TEXT,
  p_sugerir BOOLEAN DEFAULT false, p_prioridade INT DEFAULT NULL, p_item BIGINT DEFAULT NULL
) RETURNS JSONB
LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object(
    'chave', p_chave, 'tipo', p_tipo, 'gravidade', p_gravidade, 'texto', p_texto,
    'sugerir', p_sugerir, 'prioridade', p_prioridade, 'planilha_item_id', p_item))
$$;

-- Nomes juntados: "A, B, C +2"
CREATE OR REPLACE FUNCTION fn_vigia_lista(p_nomes TEXT[], p_max INT DEFAULT 4) RETURNS TEXT
LANGUAGE sql IMMUTABLE AS $$
  SELECT array_to_string(p_nomes[1:p_max], ', ')
         || CASE WHEN cardinality(p_nomes) > p_max THEN format(' +%s', cardinality(p_nomes) - p_max) ELSE '' END
$$;

-- Eventos olhados: ativos, que ainda não terminaram e começam nos próximos p_dias.
-- O filtro fn_acesso_evento vale mesmo quando chamada de dentro de uma função SECURITY DEFINER.
CREATE OR REPLACE FUNCTION fn_vigia_fatos(p_dias INT DEFAULT 30) RETURNS JSONB
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  h        DATE := fn_hoje();
  e        RECORD;
  f        JSONB;
  v_evs    JSONB := '[]';
  v_n      INT;
  v_nomes  TEXT[];
  v_quem   TEXT[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Entre no sistema para usar o Vigia.' USING ERRCODE = '42501';
  END IF;

  FOR e IN
    SELECT ev.id, ev.nome, ev.cidade, ev.status, ev.data_evento, ev.data_fim, (ev.data_evento - h) AS dias
      FROM eventos ev
     WHERE fn_acesso_evento(ev.id)
       AND ev.status IN ('planejamento', 'montagem', 'operacao', 'desmontagem')
       AND coalesce(ev.data_fim, ev.data_evento) >= h
       AND ev.data_evento <= h + p_dias
     ORDER BY ev.data_evento, ev.id
  LOOP
    f := '[]';

    -- 1. Tarefas atrasadas do evento (até 10, as mais antigas primeiro)
    f := f || coalesce((
      SELECT jsonb_agg(fn_vigia_fato(
               'tarefa_atrasada:' || t.id, 'tarefa_atrasada',
               CASE WHEN h - t.prazo >= 3 OR e.dias <= 7 THEN 'alta' ELSE 'media' END,
               format('%s · resp. %s · atrasada há %s dia(s)', t.titulo_final, coalesce(t.responsavel_nome, 'gestão/planejamento'), h - t.prazo),
               h - t.prazo >= 3 OR e.dias <= 7, 80, t.planilha_item_id) ORDER BY t.prazo, t.id)
        FROM (SELECT * FROM v_tarefas
               WHERE evento_id = e.id AND status = 'aberta' AND prazo < h
               ORDER BY prazo, id LIMIT 10) t), '[]');

    -- 2. Documentos (só com a tela Documentação ligada): indeferido, atrasado ou vencendo em até 5 dias
    IF EXISTS (SELECT 1 FROM evento_modulos m WHERE m.evento_id = e.id AND m.modulo = 'documentacao' AND m.ativo) THEN
      f := f || coalesce((
        SELECT jsonb_agg(x.fato ORDER BY x.ordem)
          FROM (
            SELECT d.prazo AS ordem,
                   CASE
                     WHEN d.status = 'indeferido' THEN
                       fn_vigia_fato('documento_indeferido:' || d.id, 'documento', 'alta',
                                     format('%s indeferido', d.nome), true, 90)
                     WHEN d.prazo < h THEN
                       fn_vigia_fato('documento_atrasado:' || d.id, 'documento', 'alta',
                                     format('%s atrasado · prazo era %s (D%s)', d.nome, to_char(d.prazo, 'DD/MM'),
                                            CASE WHEN d.prazo_dia_relativo >= 0 THEN '+' ELSE '' END || d.prazo_dia_relativo),
                                     true, 85)
                     ELSE
                       fn_vigia_fato('documento_vence:' || d.id, 'documento', 'media',
                                     format('%s vence %s', d.nome,
                                            CASE WHEN d.prazo = h THEN 'hoje' ELSE 'em ' || (d.prazo - h) || ' dia(s), ' || to_char(d.prazo, 'DD/MM') END))
                   END AS fato
              FROM (SELECT doc.id, doc.status, doc.prazo_dia_relativo,
                           coalesce(td.nome, doc.descricao, 'Documento') AS nome,
                           e.data_evento + doc.prazo_dia_relativo AS prazo
                      FROM documentos doc
                      LEFT JOIN tipos_documento td ON td.id = doc.tipo_id
                     WHERE doc.evento_id = e.id AND doc.status <> 'aprovado') d
             WHERE d.status = 'indeferido'
                OR (d.prazo_dia_relativo IS NOT NULL AND d.prazo <= h + 5)
          ) x), '[]');
    END IF;

    -- Itens ativos da planilha (sem arquivados, cancelados e concluídos)
    -- 3. Sem fornecedor, com o evento a 15 dias ou menos (custos do artista ficam de fora)
    IF e.dias <= 15 THEN
      SELECT count(*), array_agg(p.item_nome ORDER BY p.categoria_ordem, p.ordem, p.id)
        INTO v_n, v_nomes
        FROM v_planilha p
       WHERE p.evento_id = e.id AND NOT p.arquivado AND p.atracao_id IS NULL
         AND p.situacao NOT IN ('cancelado', 'concluido')
         AND p.fornecedor_id IS NULL AND coalesce(btrim(p.fornecedor_nome), '') = '';
      IF v_n > 0 THEN
        f := f || jsonb_build_array(fn_vigia_fato('sem_fornecedor:' || e.id, 'sem_fornecedor',
               CASE WHEN e.dias <= 7 THEN 'alta' ELSE 'media' END,
               format('%s item(ns) sem fornecedor: %s', v_n, fn_vigia_lista(v_nomes)),
               e.dias <= 7, 75));
      END IF;

      -- 4. Ainda sem valor fechado (sem valor ou só estimado)
      SELECT count(*), array_agg(p.item_nome ORDER BY p.categoria_ordem, p.ordem, p.id)
        INTO v_n, v_nomes
        FROM v_planilha p
       WHERE p.evento_id = e.id AND NOT p.arquivado AND p.situacao IN ('sem_valor', 'estimado');
      IF v_n > 0 THEN
        f := f || jsonb_build_array(fn_vigia_fato('sem_valor:' || e.id, 'sem_valor',
               CASE WHEN e.dias <= 7 THEN 'alta' ELSE 'media' END,
               format('%s item(ns) ainda sem orçamento (sem valor ou estimado): %s', v_n, fn_vigia_lista(v_nomes)),
               e.dias <= 7, 70));
      END IF;
    END IF;

    -- 5. Fechados acima de R$ 2.000 sem contrato anexado (mesma regra do alerta da planilha)
    SELECT count(*), array_agg(p.item_nome ORDER BY p.categoria_ordem, p.ordem, p.id)
      INTO v_n, v_nomes
      FROM v_planilha p
     WHERE p.evento_id = e.id AND NOT p.arquivado
       AND p.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido')
       AND p.valor_total > 2000
       AND NOT EXISTS (SELECT 1 FROM anexos a WHERE a.entidade = 'planilha_item' AND a.entidade_id = p.id AND a.tipo = 'contrato');
    IF v_n > 0 THEN
      f := f || jsonb_build_array(fn_vigia_fato('sem_contrato:' || e.id, 'sem_contrato',
             CASE WHEN e.dias <= 10 THEN 'alta' ELSE 'media' END,
             format('%s item(ns) fechado(s) acima de R$ 2.000 sem contrato anexado: %s', v_n, fn_vigia_lista(v_nomes)),
             e.dias <= 10, 80));
    END IF;

    -- 6. Conferência em campo: divergentes sempre; a conferir durante montagem e operação
    SELECT count(*), array_agg(p.item_nome ORDER BY p.id) INTO v_n, v_nomes
      FROM conferencias c JOIN v_planilha p ON p.id = c.planilha_item_id
     WHERE c.evento_id = e.id AND c.status = 'divergente';
    IF v_n > 0 THEN
      f := f || jsonb_build_array(fn_vigia_fato('conferencia_divergente:' || e.id, 'conferencia', 'alta',
             format('%s conferência(s) divergente(s): %s', v_n, fn_vigia_lista(v_nomes)), true, 85));
    END IF;
    IF e.status IN ('montagem', 'operacao') THEN
      SELECT count(*) INTO v_n FROM conferencias c WHERE c.evento_id = e.id AND c.status = 'a_conferir';
      IF v_n > 0 THEN
        f := f || jsonb_build_array(fn_vigia_fato('a_conferir:' || e.id, 'conferencia', 'media',
               format('%s item(ns) ainda a conferir em campo', v_n)));
      END IF;
    END IF;

    -- 7. Planilha mexida por outras pessoas nas últimas 24 h (só informação)
    SELECT count(*), array_agg(p.item_nome ORDER BY a.alterado_em DESC),
           array_agg(DISTINCT split_part(u.nome, ' ', 1)) FILTER (WHERE u.nome IS NOT NULL)
      INTO v_n, v_nomes, v_quem
      FROM planilha_alteracoes a
      JOIN v_planilha p ON p.id = a.planilha_item_id
      LEFT JOIN usuarios u ON u.id = a.alterado_por
     WHERE a.evento_id = e.id AND a.alterado_em > now() - INTERVAL '24 hours'
       AND a.alterado_por IS DISTINCT FROM auth.uid();
    IF v_n > 0 THEN
      f := f || jsonb_build_array(fn_vigia_fato('alteracoes:' || e.id || ':' || h, 'alteracoes', 'info',
             format('%s item(ns) da planilha alterado(s) nas últimas 24 h%s: %s', v_n,
                    CASE WHEN cardinality(v_quem) > 0 THEN ' por ' || fn_vigia_lista(v_quem, 3) ELSE '' END,
                    fn_vigia_lista(v_nomes))));
    END IF;

    v_evs := v_evs || jsonb_build_array(jsonb_build_object(
      'id', e.id, 'nome', e.nome, 'cidade', e.cidade, 'status', e.status,
      'data_evento', e.data_evento, 'data_fim', e.data_fim, 'dias_para_evento', e.dias,
      'fatos', f,
      -- pontos já abertos (para o agente não repetir o que a equipe já levantou)
      'pontos_abertos', coalesce((
        SELECT jsonb_agg(jsonb_build_object('mensagem', pa.mensagem, 'prioridade', pa.prioridade) ORDER BY pa.prioridade DESC, pa.id)
          FROM (SELECT * FROM pontos_atencao WHERE evento_id = e.id AND status IN ('aberto', 'em_andamento')
                 ORDER BY prioridade DESC, id LIMIT 5) pa), '[]')));
  END LOOP;

  RETURN jsonb_build_object(
    'hoje', h,
    'usuario', (SELECT jsonb_build_object('nome', u.nome, 'papel', u.papel) FROM usuarios u WHERE u.id = auth.uid()),
    'eventos', v_evs);
END $$;

-- ---------------------------------------------------------------------
-- 3. Registrar uma execução do Vigia
--    Os fatos são recalculados aqui (não vêm de fora), então a sugestão
--    sempre nasce de uma regra do banco. Sugestão repetida é ignorada.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_vigia_registrar(
  p_saida JSONB, p_modelo TEXT DEFAULT NULL,
  p_tokens_entrada INT DEFAULT NULL, p_tokens_saida INT DEFAULT NULL, p_erro TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_empresa BIGINT := fn_minha_empresa();
  v_fatos   JSONB;
  v_exec    BIGINT;
  v_novas   INT := 0;
  ev        JSONB;
  fa        JSONB;
  v_id      BIGINT;
BEGIN
  IF auth.uid() IS NULL OR v_empresa IS NULL THEN
    RAISE EXCEPTION 'Entre no sistema para usar o Vigia.' USING ERRCODE = '42501';
  END IF;
  IF p_saida IS NULL OR jsonb_typeof(p_saida) <> 'object' OR length(p_saida::TEXT) > 20000 THEN
    RAISE EXCEPTION 'Resposta do Vigia inválida.' USING ERRCODE = '22023';
  END IF;

  v_fatos := fn_vigia_fatos();

  INSERT INTO agente_execucoes (empresa_id, usuario_id, agente, ok, erro, modelo, tokens_entrada, tokens_saida, entrada, saida)
  VALUES (v_empresa, auth.uid(), 'vigia', p_erro IS NULL, left(p_erro, 1000), left(p_modelo, 80),
          p_tokens_entrada, p_tokens_saida, v_fatos, p_saida)
  RETURNING id INTO v_exec;

  FOR ev IN SELECT * FROM jsonb_array_elements(v_fatos->'eventos') LOOP
    FOR fa IN SELECT * FROM jsonb_array_elements(ev->'fatos') LOOP
      CONTINUE WHEN NOT coalesce((fa->>'sugerir')::BOOLEAN, false);
      INSERT INTO agente_sugestoes (empresa_id, evento_id, agente, chave, acao, titulo, motivo, dados, execucao_id)
      VALUES (v_empresa, (ev->>'id')::BIGINT, 'vigia', fa->>'chave', 'ponto_atencao',
              fa->>'texto',
              'O Vigia encontrou isso na varredura de ' || to_char(fn_hoje(), 'DD/MM') || '.',
              jsonb_strip_nulls(jsonb_build_object(
                'mensagem', fa->>'texto',
                'prioridade', coalesce((fa->>'prioridade')::INT, 70),
                'planilha_item_id', (fa->>'planilha_item_id')::BIGINT)),
              v_exec)
      ON CONFLICT (evento_id, agente, chave) DO NOTHING
      RETURNING id INTO v_id;
      IF v_id IS NOT NULL THEN v_novas := v_novas + 1; v_id := NULL; END IF;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object('execucao_id', v_exec, 'sugestoes_novas', v_novas);
END $$;

-- ---------------------------------------------------------------------
-- 4. Aprovar ou recusar uma sugestão (quem tem acesso ao evento)
--    Aprovar "ponto_atencao" cria o ponto em nome de quem aprovou
--    (mesmas regras de quem levanta um ponto) e comenta de onde veio.
-- ---------------------------------------------------------------------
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

REVOKE ALL ON FUNCTION fn_vigia_registrar(JSONB, TEXT, INT, INT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION fn_sugestao_decidir(BIGINT, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION fn_vigia_fatos(INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_vigia_registrar(JSONB, TEXT, INT, INT, TEXT), fn_sugestao_decidir(BIGINT, BOOLEAN), fn_vigia_fatos(INT)
  TO authenticated;
