-- =====================================================================
-- Backstage · migration 47 (28/12/2026) · Agentes, blocos 2 a 4
-- Especificação: docs/agentes.md. Desfazer: supabase/desfazer/20261228100000_agentes_blocos.sql
--
-- Continua valendo: o agente SUGERE, uma pessoa APROVA; conta é regra fixa aqui, nunca IA.
--
--  • agente_sugestoes.acao   novas ações (o que acontece ao aprovar), aplicadas por fn_sugestao_aplicar.
--  • fn_agente_rodar         agentes só com regras: dimensionamento, cronograma, fechamento, documentacao (vencimentos).
--  • fn_agente_registrar     agentes que leem arquivo (copiar e colar no Claude da assinatura, sem API): documentacao, briefing, rider, check.
--  • gatilho em eventos      mudança de data: sugere mover hospedagem, transporte, show e passagem de som.
--  • fn_sugestoes_decidir    aprova ou recusa várias de uma vez.
--  • catalogo_precos         preço unitário fechado em cada evento (agente Fechamento).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabelas
-- ---------------------------------------------------------------------
ALTER TABLE agente_sugestoes DROP CONSTRAINT agente_sugestoes_acao_check;
ALTER TABLE agente_sugestoes ADD CONSTRAINT agente_sugestoes_acao_check CHECK (acao IN (
  'ponto_atencao', 'mover_datas', 'documento_dados', 'ligar_modulo', 'item_criar', 'item_atualizar',
  'banheiro_linha', 'cronograma_linha', 'conferencia', 'preco_catalogo'));

CREATE TABLE catalogo_precos (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id        BIGINT NOT NULL REFERENCES empresas(id),
  catalogo_item_id  BIGINT NOT NULL REFERENCES catalogo_itens(id) ON DELETE CASCADE,
  evento_id         BIGINT REFERENCES eventos(id) ON DELETE SET NULL,   -- apagou o evento, o preço fica
  evento_nome       TEXT NOT NULL,
  data_evento       DATE NOT NULL,
  valor_unitario    NUMERIC(12,2) NOT NULL CHECK (valor_unitario > 0),
  quantidade        NUMERIC NOT NULL CHECK (quantidade > 0),
  fornecedor_nome   TEXT,
  confirmado_por    UUID REFERENCES usuarios(id) DEFAULT auth.uid(),
  confirmado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (catalogo_item_id, evento_id)
);
CREATE INDEX catalogo_precos_item ON catalogo_precos (catalogo_item_id, data_evento DESC);
COMMENT ON TABLE catalogo_precos IS 'Preço unitário fechado do item em cada evento, confirmado por uma pessoa (agente Fechamento). Grava só por fn_sugestao_decidir.';
ALTER TABLE catalogo_precos ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON catalogo_precos FOR SELECT USING (empresa_id = fn_minha_empresa() AND (SELECT fn_ve_valores()));
REVOKE ALL ON catalogo_precos FROM anon, authenticated;
GRANT SELECT ON catalogo_precos TO authenticated;
CREATE TRIGGER trg_hist_catalogo_precos AFTER INSERT OR UPDATE OR DELETE ON catalogo_precos
  FOR EACH ROW EXECUTE FUNCTION fn_historico();

-- ---------------------------------------------------------------------
-- 2. Ajudas
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_agente_nome(p TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce((jsonb_build_object('vigia', 'Vigia', 'mudanca_data', 'Mudança de data', 'documentacao', 'Documentação',
    'briefing', 'Briefing', 'dimensionamento', 'Dimensionamento', 'cronograma', 'Cronograma reverso', 'rider', 'Rider',
    'check', 'Check', 'fechamento', 'Fechamento'))->>p, initcap(p))
$$;

-- Uma sugestão no formato que fn_agente_gravar espera
CREATE FUNCTION fn_agente_sug(p_chave TEXT, p_acao TEXT, p_titulo TEXT, p_motivo TEXT, p_dados JSONB) RETURNS JSONB
LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object('chave', p_chave, 'acao', p_acao, 'titulo', p_titulo, 'motivo', p_motivo, 'dados', p_dados)
$$;

-- Número sem zeros à toa, com vírgula
CREATE FUNCTION fn_agente_num(p NUMERIC) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT replace(trim_scale(round(p, 2))::TEXT, '.', ',')
$$;

-- Último dia do evento e se ele termina de madrugada (mesma regra de periodoEvento() em util.js)
CREATE FUNCTION fn_agente_dia_final(p_evento BIGINT, OUT ultimo INT, OUT madrugada BOOLEAN)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT coalesce(data_fim, data_evento) - data_evento,
         coalesce(data_fim, data_evento) = data_evento AND coalesce(hora_fim <= hora_inicio, false)
    FROM eventos WHERE id = p_evento
$$;

CREATE FUNCTION fn_agente_conferir(p_evento BIGINT) RETURNS VOID
LANGUAGE plpgsql STABLE SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT fn_acesso_evento(p_evento) OR NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Os agentes do evento são do gestor e do planejamento.' USING ERRCODE = '42501';
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 3. Gravar a execução e as sugestões
--    Pendente com a mesma chave é atualizada; decidida nunca volta.
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_agente_gravar(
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

-- ---------------------------------------------------------------------
-- 4. Regras de cada agente: devolvem {sugestoes, saida}
-- ---------------------------------------------------------------------

-- Dimensionamento: o público manda (mesma conta da Visão geral, arredondando para cima)
CREATE FUNCTION fn_agente_dimensionamento(p_evento BIGINT) RETURNS JSONB
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  e        eventos%ROWTYPE;
  r        RECORD;
  v_n      INT;
  v_tem    NUMERIC;
  v_item   BIGINT;
  v_cat    BIGINT;
  v_itens  INT;
  v_fechado BOOLEAN;
  v_conta  TEXT;
  s        JSONB := '[]';
  v_linhas JSONB := '[]';
BEGIN
  SELECT * INTO e FROM eventos WHERE id = p_evento;
  IF coalesce(e.publico_estimado, 0) = 0 THEN
    RETURN jsonb_build_object('sugestoes', s, 'saida', jsonb_build_object('aviso', 'Informe o público estimado em Editar evento para dimensionar.'));
  END IF;

  FOR r IN SELECT * FROM parametros_dimensionamento WHERE empresa_id = e.empresa_id ORDER BY ordem LOOP
    v_n := ceil(e.publico_estimado / r.pessoas_por_unidade);
    v_conta := format('Público de %s, 1 para cada %s pessoas.', replace(to_char(e.publico_estimado, 'FM999,999,999'), ',', '.'), fn_agente_num(r.pessoas_por_unidade));
    v_tem := NULL;

    IF r.codigo = 'banheiros' THEN
      SELECT min(p.id), count(*), sum(p.quantidade_final), bool_or(p.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido'))
        INTO v_item, v_itens, v_tem, v_fechado
        FROM v_planilha p WHERE p.evento_id = p_evento AND NOT p.arquivado AND p.tipo_memoria = 'banheiro' AND p.situacao <> 'cancelado';
      IF coalesce(v_tem, 0) = 0 AND NOT coalesce(v_fechado, false) AND v_itens <= 1 THEN
        SELECT id INTO v_cat FROM catalogo_itens WHERE empresa_id = e.empresa_id AND tipo_memoria = 'banheiro' AND ativo ORDER BY id LIMIT 1;
        IF v_item IS NOT NULL OR v_cat IS NOT NULL THEN
          s := s || jsonb_build_array(fn_agente_sug('banheiros:' || v_n, 'banheiro_linha', format('Lançar %s banheiros químicos na memória', v_n),
                 v_conta || ' Inclui os PNE: separe na memória quantos são.', jsonb_strip_nulls(jsonb_build_object('planilha_item_id', v_item, 'catalogo_item_id', v_cat, 'quantidade', v_n))));
        END IF;
      ELSIF v_tem < v_n THEN
        s := s || jsonb_build_array(fn_agente_sug(format('banheiros_faltam:%s:%s', v_n, v_tem), 'ponto_atencao',
               format('Banheiros: %s lançados, o público pede %s', fn_agente_num(v_tem), v_n), v_conta,
               jsonb_build_object('mensagem', format('Banheiros químicos: %s na planilha, o público de %s pede %s', fn_agente_num(v_tem), e.publico_estimado, v_n), 'prioridade', 70, 'planilha_item_id', v_item)));
      END IF;

    ELSIF r.codigo = 'segurancas' THEN
      SELECT id INTO v_cat FROM catalogo_itens
       WHERE empresa_id = e.empresa_id AND ativo AND (mao_obra = 'seguranca' OR nome = 'Seguranças')
       ORDER BY (mao_obra = 'seguranca') DESC NULLS LAST, id LIMIT 1;
      -- com a aba Mão de obra preenchida, vale o dia com mais gente; sem ela, a quantidade digitada
      SELECT min(p.id), count(*), bool_or(p.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido')),
             greatest(coalesce((SELECT max(x.q) FROM (SELECT sum(d.quantidade) AS q FROM mao_obra_dias d
                                  JOIN planilha_itens pi ON pi.id = d.planilha_item_id
                                 WHERE d.evento_id = p_evento AND pi.catalogo_item_id = v_cat AND NOT pi.arquivado AND pi.situacao <> 'cancelado'
                                 GROUP BY d.dia_relativo) x), 0),
                      coalesce(sum(p.quantidade) FILTER (WHERE NOT EXISTS (SELECT 1 FROM mao_obra_dias d WHERE d.planilha_item_id = p.id)), 0))
        INTO v_item, v_itens, v_fechado, v_tem
        FROM v_planilha p WHERE p.evento_id = p_evento AND NOT p.arquivado AND p.catalogo_item_id = v_cat AND p.situacao <> 'cancelado';
      IF v_cat IS NOT NULL AND v_itens = 0 THEN
        s := s || jsonb_build_array(fn_agente_sug('segurancas:' || v_n, 'item_criar', format('Pôr %s seguranças na planilha', v_n), v_conta,
               jsonb_build_object('catalogo_item_id', v_cat, 'quantidade', v_n)));
      ELSIF v_itens = 1 AND v_tem = 0 AND NOT v_fechado THEN
        s := s || jsonb_build_array(fn_agente_sug('segurancas:' || v_n, 'item_atualizar', format('Seguranças: quantidade %s', v_n), v_conta,
               jsonb_build_object('planilha_item_id', v_item, 'antes', jsonb_build_object('quantidade', 0), 'depois', jsonb_build_object('quantidade', v_n))));
      ELSIF v_tem < v_n AND v_itens > 0 THEN
        s := s || jsonb_build_array(fn_agente_sug(format('segurancas_faltam:%s:%s', v_n, v_tem), 'ponto_atencao',
               format('Seguranças: %s previstos, o público pede %s', fn_agente_num(v_tem), v_n), v_conta,
               jsonb_build_object('mensagem', format('Seguranças: %s na planilha, o público de %s pede %s', fn_agente_num(v_tem), e.publico_estimado, v_n), 'prioridade', 70, 'planilha_item_id', v_item)));
      END IF;
    END IF;

    v_linhas := v_linhas || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('nome', r.nome, 'necessario', v_n, 'unidade', r.unidade,
                  'lancado', CASE WHEN r.codigo IN ('banheiros', 'segurancas') THEN coalesce(v_tem, 0) END)));
  END LOOP;
  RETURN jsonb_build_object('sugestoes', s, 'saida', jsonb_build_object('publico', e.publico_estimado, 'medidas', v_linhas));
END $$;

-- Cronograma reverso: do dia 0 para trás (e para a frente), só estruturas que ainda não têm linha
CREATE FUNCTION fn_agente_cronograma(p_evento BIGINT) RETURNS JSONB
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  e       eventos%ROWTYPE;
  v_ult   INT;
  v_madr  BOOLEAN;
  v_min   INT;
  p       RECORD;
  hst     RECORD;
  v_ini   INT; v_fim INT; v_desm INT;
  v_setor BIGINT; v_setor_nome TEXT;
  v_marc  JSONB;
  v_pq    TEXT;
  s       JSONB := '[]';
BEGIN
  SELECT * INTO e FROM eventos WHERE id = p_evento;
  IF NOT EXISTS (SELECT 1 FROM evento_modulos WHERE evento_id = p_evento AND modulo = 'cronograma' AND ativo) THEN
    RETURN jsonb_build_object('sugestoes', s, 'saida', jsonb_build_object('aviso', 'Ligue a tela Cronograma em Editar evento para usar este agente.'));
  END IF;
  SELECT ultimo, madrugada INTO v_ult, v_madr FROM fn_agente_dia_final(p_evento);
  IF e.data_evento + v_ult < fn_hoje() THEN
    RETURN jsonb_build_object('sugestoes', s, 'saida', jsonb_build_object('aviso', 'O evento já aconteceu.'));
  END IF;
  v_min := greatest(-120, fn_hoje() - e.data_evento);   -- nada no passado

  FOR p IN
    SELECT v.id, v.item_nome, v.descritivo, v.catalogo_item_id, v.categoria_nome, v.tipo_memoria
      FROM v_planilha v JOIN categorias c ON c.id = v.categoria_id
     WHERE v.evento_id = p_evento AND NOT v.arquivado AND v.situacao <> 'cancelado' AND v.atracao_id IS NULL AND c.entra_no_cronograma
       AND NOT EXISTS (SELECT 1 FROM cronograma_linhas l WHERE l.planilha_item_id = v.id)
     ORDER BY v.categoria_ordem, v.ordem, v.id
     LIMIT 80
  LOOP
    -- 1º os outros eventos da empresa (mediana); sem histórico, o padrão da categoria
    SELECT count(*) AS n, percentile_disc(0.5) WITHIN GROUP (ORDER BY x.ini) AS ini, percentile_disc(0.5) WITHIN GROUP (ORDER BY x.fim) AS fim,
           percentile_disc(0.5) WITHIN GROUP (ORDER BY x.desm) AS desm
      INTO hst
      FROM (SELECT ev.id,
                   min(m.dia_relativo) FILTER (WHERE m.fase = 'montagem') AS ini, max(m.dia_relativo) FILTER (WHERE m.fase = 'montagem') AS fim,
                   max(m.dia_relativo) FILTER (WHERE m.fase = 'desmontagem') - (coalesce(ev.data_fim, ev.data_evento) - ev.data_evento) AS desm
              FROM eventos ev JOIN planilha_itens pi ON pi.evento_id = ev.id AND pi.catalogo_item_id = p.catalogo_item_id
              JOIN cronograma_linhas l ON l.planilha_item_id = pi.id JOIN cronograma_marcacoes m ON m.linha_id = l.id
             WHERE ev.empresa_id = e.empresa_id AND ev.id <> p_evento AND ev.status <> 'cancelado'
             GROUP BY ev.id) x
     WHERE x.ini IS NOT NULL;
    IF hst.n > 0 THEN
      v_ini := hst.ini; v_fim := hst.fim; v_desm := greatest(1, coalesce(hst.desm, 1));
      v_pq := CASE WHEN hst.n = 1 THEN 'Como foi no outro evento com este item.' ELSE format('Pelo costume de %s eventos com este item.', hst.n) END;
    ELSE
      SELECT d.ini, d.fim, d.desm INTO v_ini, v_fim, v_desm
        FROM (VALUES ('Estrutura geral', -3, -1, 2), ('Estrutura eventual', -2, -1, 1), ('Técnica', -2, -1, 1), ('Cenografia', -2, -1, 1)) AS d(cat, ini, fim, desm)
       WHERE d.cat = p.categoria_nome;
      IF NOT FOUND THEN v_ini := -1; v_fim := -1; v_desm := 1; END IF;
      v_pq := format('Padrão da categoria %s (ainda não há outro evento para comparar).', p.categoria_nome);
    END IF;
    v_ini := greatest(v_ini, v_min);
    v_fim := greatest(v_fim, v_ini);

    SELECT coalesce(jsonb_agg(jsonb_build_object('dia', x.dia, 'periodo', x.periodo, 'fase', x.fase) ORDER BY x.dia, x.periodo), '[]') INTO v_marc
      FROM (
        SELECT d AS dia, per::periodo_dia AS periodo, 'montagem' AS fase
          FROM generate_series(v_ini, least(v_fim, -1)) d, unnest(ARRAY['manha', 'tarde']) per
        UNION ALL
        SELECT d, per::periodo_dia, 'operacao' FROM generate_series(greatest(0, v_min), v_ult) d, unnest(ARRAY['manha', 'tarde', 'noite']) per
         WHERE per <> 'manha' OR e.hora_inicio < TIME '12:00'
        UNION ALL   -- terminou de madrugada: a desmontagem começa à tarde
        SELECT d, per::periodo_dia, 'desmontagem' FROM generate_series(v_ult + 1, least(60, v_ult + v_desm)) d, unnest(ARRAY['manha', 'tarde']) per
         WHERE NOT (v_madr AND d = v_ult + 1 AND per = 'manha')
      ) x;

    -- setor: o da memória do item; sem ele, "Geral"
    v_setor := NULL; v_setor_nome := 'Geral';
    IF p.tipo_memoria <> 'nenhuma' THEN
      EXECUTE format('SELECT s.id, s.nome FROM mem_%s m JOIN setores s ON s.id = m.setor_id WHERE m.planilha_item_id = $1 ORDER BY m.ordem, m.id LIMIT 1', p.tipo_memoria)
        INTO v_setor, v_setor_nome USING p.id;
      v_setor_nome := coalesce(v_setor_nome, 'Geral');
    END IF;

    s := s || jsonb_build_array(fn_agente_sug('linha:' || p.id, 'cronograma_linha',
           format('%s%s · %s: %s%sdesmonta %s', p.item_nome, coalesce(' (' || nullif(btrim(p.descritivo), '') || ')', ''), v_setor_nome,
                  CASE WHEN v_ini <= -1 THEN format('monta D%s%s, ', v_ini, CASE WHEN least(v_fim, -1) > v_ini THEN ' a D' || least(v_fim, -1) ELSE '' END) ELSE '' END,
                  CASE WHEN v_ult = 0 THEN 'opera D0, ' ELSE format('opera D0 a D+%s, ', v_ult) END,
                  CASE WHEN v_desm = 1 THEN 'D+' || (v_ult + 1) ELSE format('D+%s a D+%s', v_ult + 1, v_ult + v_desm) END),
           v_pq, jsonb_strip_nulls(jsonb_build_object('planilha_item_id', p.id, 'setor_id', v_setor, 'setor', v_setor_nome, 'marcacoes', v_marc))));
  END LOOP;
  RETURN jsonb_build_object('sugestoes', s, 'saida',
    CASE WHEN s = '[]' THEN jsonb_build_object('aviso', 'Todas as estruturas da planilha já estão no cronograma.') ELSE '{}' END);
END $$;

-- Fechamento: evento terminado. Estimado × fechado, preço de volta ao catálogo e o que ficou aberto
CREATE FUNCTION fn_agente_fechamento(p_evento BIGINT) RETURNS JSONB
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  e        eventos%ROWTYPE;
  v_n      INT;
  v_nomes  TEXT[];
  s        JSONB := '[]';
  c_fechado CONSTANT situacao_valor[] := ARRAY['aprovado', 'contratado', 'pagamento_solicitado', 'concluido']::situacao_valor[];
  v_saida  JSONB;
BEGIN
  SELECT * INTO e FROM eventos WHERE id = p_evento;
  IF e.status <> 'encerrado' AND coalesce(e.data_fim, e.data_evento) >= fn_hoje() THEN
    RETURN jsonb_build_object('sugestoes', s, 'saida', jsonb_build_object('aviso', 'O Fechamento roda depois que o evento termina.'));
  END IF;

  -- preço unitário médio do item no evento (linhas iguais somadas; diárias contam)
  SELECT coalesce(jsonb_agg(fn_agente_sug(format('preco:%s:%s', x.catalogo_item_id, x.unit), 'preco_catalogo',
           format('%s: R$ %s por %s', x.item_nome, translate(to_char(x.unit, 'FM999,999,990.00'), ',.', '.,'), x.unidade),
           format('Fechado em R$ %s neste evento (%s %s%s).', translate(to_char(x.valor, 'FM999,999,999,990.00'), ',.', '.,'), fn_agente_num(x.qtd), x.unidade,
                  coalesce(', ' || x.forn, '')),
           jsonb_strip_nulls(jsonb_build_object('catalogo_item_id', x.catalogo_item_id, 'valor_unitario', x.unit, 'quantidade', x.qtd, 'fornecedor_nome', x.forn)))
           ORDER BY x.cat_ordem, x.item_nome), '[]')
    INTO s
    FROM (SELECT v.catalogo_item_id, min(v.item_nome) AS item_nome, min(v.categoria_ordem) AS cat_ordem, coalesce(min(v.unidade), 'un') AS unidade,
                 sum(v.valor_total) AS valor, sum(q.qtd) AS qtd, round(sum(v.valor_total) / nullif(sum(q.qtd), 0), 2) AS unit,
                 CASE WHEN count(DISTINCT fn_nome_chave(v.fornecedor_nome)) = 1 THEN min(v.fornecedor_nome) END AS forn
            FROM v_planilha v
            CROSS JOIN LATERAL (SELECT CASE WHEN EXISTS (SELECT 1 FROM v_memoria_resultado mr WHERE mr.planilha_item_id = v.id AND mr.valor IS NOT NULL)
                                            THEN v.quantidade_final ELSE v.quantidade_final * v.frequencia END AS qtd) q
           WHERE v.evento_id = p_evento AND NOT v.arquivado AND v.atracao_id IS NULL AND v.situacao = ANY (c_fechado) AND v.valor_total > 0 AND q.qtd > 0
           GROUP BY v.catalogo_item_id) x
   WHERE x.unit > 0
     AND NOT EXISTS (SELECT 1 FROM catalogo_precos cp WHERE cp.catalogo_item_id = x.catalogo_item_id AND cp.evento_id = p_evento AND cp.valor_unitario = x.unit);

  SELECT count(*), array_agg(v.item_nome ORDER BY v.categoria_ordem, v.ordem, v.id) INTO v_n, v_nomes
    FROM v_planilha v WHERE v.evento_id = p_evento AND NOT v.arquivado AND v.situacao IN ('sem_valor', 'estimado', 'orcado');
  IF v_n > 0 THEN
    s := jsonb_build_array(fn_agente_sug('abertos:' || v_n, 'ponto_atencao',
           format('%s item(ns) ficaram sem valor fechado: %s', v_n, fn_vigia_lista(v_nomes, 6)),
           'Aprove o valor ou cancele o item, para o total do evento ficar certo.',
           jsonb_build_object('mensagem', format('Fechamento: %s item(ns) sem valor fechado: %s', v_n, fn_vigia_lista(v_nomes, 6)), 'prioridade', 60))) || s;
  END IF;

  -- só itens fechados que tinham estimativa (comparar igual com igual)
  WITH c AS (SELECT v.item_nome, v.categoria_nome, v.categoria_ordem, v.valor_estimado AS est, v.valor_total AS fec
               FROM v_planilha v WHERE v.evento_id = p_evento AND NOT v.arquivado AND v.situacao = ANY (c_fechado) AND v.valor_estimado > 0)
  SELECT jsonb_build_object(
      'fechado_total', (SELECT coalesce(sum(valor_total), 0) FROM v_planilha WHERE evento_id = p_evento AND NOT arquivado AND situacao = ANY (c_fechado)),
      'estimado', (SELECT coalesce(sum(est), 0) FROM c), 'fechado', (SELECT coalesce(sum(fec), 0) FROM c),
      'categorias', coalesce((SELECT jsonb_agg(jsonb_build_object('nome', x.categoria_nome, 'estimado', x.est, 'fechado', x.fec) ORDER BY x.ordem)
         FROM (SELECT categoria_nome, min(categoria_ordem) AS ordem, sum(est) AS est, sum(fec) AS fec FROM c GROUP BY 1) x), '[]'),
      'estouros', coalesce((SELECT jsonb_agg(jsonb_build_object('item', x.item_nome, 'estimado', x.est, 'fechado', x.fec) ORDER BY x.fec - x.est DESC)
         FROM (SELECT * FROM c WHERE fec > est * 1.10 ORDER BY fec - est DESC LIMIT 8) x), '[]')) INTO v_saida;
  RETURN jsonb_build_object('sugestoes', s, 'saida', v_saida);
END $$;

-- Documentação: documento com validade que não cobre o evento inteiro
CREATE FUNCTION fn_agente_vencimentos(p_evento BIGINT) RETURNS JSONB
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT jsonb_build_object('saida', '{}'::JSONB, 'sugestoes', coalesce(jsonb_agg(fn_agente_sug(
           format('vence:%s:%s:%s', d.id, d.validade, f.fim), 'ponto_atencao',
           format('%s vence em %s, antes do fim do evento (%s)', coalesce(t.nome, d.descricao, 'Documento'), to_char(d.validade, 'DD/MM/YYYY'), to_char(f.fim, 'DD/MM/YYYY')),
           'A validade não cobre todos os dias do evento.',
           jsonb_build_object('mensagem', format('%s vence em %s, antes do fim do evento', coalesce(t.nome, d.descricao, 'Documento'), to_char(d.validade, 'DD/MM/YYYY')), 'prioridade', 90)) ORDER BY d.validade, d.id), '[]'))
    FROM documentos d JOIN eventos e ON e.id = d.evento_id LEFT JOIN tipos_documento t ON t.id = d.tipo_id
    CROSS JOIN LATERAL (SELECT e.data_evento + x.ultimo + CASE WHEN x.madrugada THEN 1 ELSE 0 END AS fim FROM fn_agente_dia_final(e.id) x) f
   WHERE d.evento_id = p_evento AND d.validade < f.fim
$$;

-- ---------------------------------------------------------------------
-- 5. Entradas: rodar (regras) e registrar (leituras da Edge Function)
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_agente_rodar(p_agente TEXT, p_evento BIGINT) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_r JSONB;
BEGIN
  PERFORM fn_agente_conferir(p_evento);
  v_r := CASE p_agente
    WHEN 'dimensionamento' THEN fn_agente_dimensionamento(p_evento)
    WHEN 'cronograma'      THEN fn_agente_cronograma(p_evento)
    WHEN 'fechamento'      THEN fn_agente_fechamento(p_evento)
    WHEN 'documentacao'    THEN fn_agente_vencimentos(p_evento) END;
  IF v_r IS NULL THEN RAISE EXCEPTION 'Agente desconhecido.' USING ERRCODE = '22023'; END IF;
  -- pendente que a regra não sugere mais sai da lista (ex.: o público mudou)
  IF p_agente <> 'documentacao' THEN
    DELETE FROM agente_sugestoes a WHERE a.evento_id = p_evento AND a.agente = p_agente AND a.status = 'pendente'
       AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_r->'sugestoes') x WHERE x->>'chave' = a.chave);
  ELSE
    DELETE FROM agente_sugestoes a WHERE a.evento_id = p_evento AND a.agente = p_agente AND a.status = 'pendente' AND a.chave LIKE 'vence:%'
       AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_r->'sugestoes') x WHERE x->>'chave' = a.chave);
  END IF;
  RETURN fn_agente_gravar(p_agente, p_evento, v_r->'sugestoes', v_r->'saida');
END $$;

CREATE FUNCTION fn_agente_registrar(
  p_agente TEXT, p_evento BIGINT, p_sugestoes JSONB, p_saida JSONB, p_modelo TEXT,
  p_tokens_entrada INT DEFAULT NULL, p_tokens_saida INT DEFAULT NULL, p_erro TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_pode TEXT[] := CASE p_agente
    WHEN 'documentacao' THEN ARRAY['documento_dados']
    WHEN 'briefing'     THEN ARRAY['ligar_modulo', 'item_criar']
    WHEN 'rider'        THEN ARRAY['item_criar', 'item_atualizar']
    WHEN 'check'        THEN ARRAY['conferencia'] END;
BEGIN
  PERFORM fn_agente_conferir(p_evento);
  IF v_pode IS NULL OR jsonb_typeof(coalesce(p_sugestoes, '[]')) <> 'array' OR jsonb_array_length(coalesce(p_sugestoes, '[]')) > 100
     OR length(coalesce(p_sugestoes, '[]')::TEXT) > 200000 OR length(coalesce(p_saida, '{}')::TEXT) > 20000
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_sugestoes, '[]')) x
                 WHERE NOT coalesce(x->>'acao' = ANY (v_pode), false) OR coalesce(btrim(x->>'titulo'), '') = '' OR coalesce(btrim(x->>'chave'), '') = '') THEN
    RAISE EXCEPTION 'Resposta do agente inválida.' USING ERRCODE = '22023';
  END IF;
  RETURN fn_agente_gravar(p_agente, p_evento, p_sugestoes, p_saida, p_modelo, p_tokens_entrada, p_tokens_saida, p_erro);
END $$;

-- ---------------------------------------------------------------------
-- 6. Mudança de data: o que tem data de calendário acompanha o dia 0, se alguém aprovar
--    (cronograma e prazos já são relativos). Nunca impede a edição do evento.
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_evento_mudou_data() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET timezone = 'UTC' AS $$
DECLARE
  v_delta INT := NEW.data_evento - OLD.data_evento;
  v_id    TEXT := to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS');
  r       RECORD;
  c       TEXT;
  v_base  JSONB;
  v_dep   JSONB;
  v_txt   TEXT[];
BEGIN
  IF NEW.status IN ('encerrado', 'cancelado') THEN RETURN NULL; END IF;
  FOR r IN
    SELECT 'hospedagens' AS tabela, h.id, 'Hospedagem em ' || ho.nome || ' · ' || a.nome || coalesce(' (' || nullif(btrim(h.quem), '') || ')', '') AS nome,
           jsonb_strip_nulls(jsonb_build_object('checkin', h.checkin, 'checkout', h.checkout)) AS atual
      FROM hospedagens h JOIN atracoes a ON a.id = h.atracao_id JOIN hoteis ho ON ho.id = h.hotel_id WHERE a.evento_id = NEW.id
    UNION ALL
    SELECT 'transportes', t.id, 'Transporte · ' || a.nome || coalesce(' (' || nullif(concat_ws(' → ', nullif(btrim(t.origem), ''), nullif(btrim(t.destino), '')), '') || ')', ''),
           jsonb_strip_nulls(jsonb_build_object('saida_em', t.saida_em, 'chegada_em', t.chegada_em))
      FROM transportes t JOIN atracoes a ON a.id = t.atracao_id WHERE a.evento_id = NEW.id
    UNION ALL
    SELECT 'atracoes', a.id, 'Lineup · ' || a.nome,
           jsonb_strip_nulls(jsonb_build_object('passagem_som_em', a.passagem_som_em, 'show_em', a.show_em))
      FROM atracoes a WHERE a.evento_id = NEW.id
  LOOP
    CONTINUE WHEN r.atual = '{}';
    -- a data mudou de novo antes de alguém decidir: soma sobre o que já estava sugerido
    SELECT s.dados->'depois' INTO v_base FROM agente_sugestoes s
     WHERE s.evento_id = NEW.id AND s.agente = 'mudanca_data' AND s.status = 'pendente'
       AND s.dados->>'tabela' = r.tabela AND (s.dados->>'id')::BIGINT = r.id AND s.dados->'antes' = r.atual;
    v_base := coalesce(v_base, r.atual);
    DELETE FROM agente_sugestoes s WHERE s.evento_id = NEW.id AND s.agente = 'mudanca_data' AND s.status = 'pendente'
       AND s.dados->>'tabela' = r.tabela AND (s.dados->>'id')::BIGINT = r.id;

    v_dep := '{}'; v_txt := '{}';
    FOR c IN SELECT jsonb_object_keys(r.atual) LOOP
      IF r.tabela = 'hospedagens' THEN
        v_dep := v_dep || jsonb_build_object(c, (v_base->>c)::DATE + v_delta);
        v_txt := v_txt || format('%s de %s para %s', replace(replace(c, 'checkin', 'check-in'), 'checkout', 'check-out'),
                                 to_char((r.atual->>c)::DATE, 'DD/MM'), to_char((v_dep->>c)::DATE, 'DD/MM'));
      ELSE
        v_dep := v_dep || jsonb_build_object(c, (v_base->>c)::TIMESTAMPTZ + make_interval(days => v_delta));
        v_txt := v_txt || format('%s de %s para %s', (jsonb_build_object('saida_em', 'saída', 'chegada_em', 'chegada', 'show_em', 'show', 'passagem_som_em', 'passagem de som'))->>c,
                                 to_char((r.atual->>c)::TIMESTAMPTZ AT TIME ZONE 'America/Sao_Paulo', 'DD/MM HH24:MI'),
                                 to_char((v_dep->>c)::TIMESTAMPTZ AT TIME ZONE 'America/Sao_Paulo', 'DD/MM HH24:MI'));
      END IF;
    END LOOP;
    CONTINUE WHEN v_dep = r.atual;   -- voltou para a data original

    INSERT INTO agente_sugestoes (empresa_id, evento_id, agente, chave, acao, titulo, motivo, dados)
    VALUES (NEW.empresa_id, NEW.id, 'mudanca_data', format('%s:%s:%s', r.tabela, r.id, v_id), 'mover_datas',
            left(r.nome || ': ' || array_to_string(v_txt, ', '), 400),
            format('A data do evento mudou de %s para %s. Confirme com o hotel, o transporte ou a produção do artista.', to_char(OLD.data_evento, 'DD/MM/YYYY'), to_char(NEW.data_evento, 'DD/MM/YYYY')),
            jsonb_build_object('tabela', r.tabela, 'id', r.id, 'antes', r.atual, 'depois', v_dep));
  END LOOP;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Mudança de data: %', SQLERRM;   -- a edição do evento vale mesmo assim
  RETURN NULL;
END $$;
CREATE TRIGGER trg_evento_mudou_data AFTER UPDATE OF data_evento ON eventos
  FOR EACH ROW WHEN (OLD.data_evento IS DISTINCT FROM NEW.data_evento) EXECUTE FUNCTION fn_evento_mudou_data();

-- ---------------------------------------------------------------------
-- 7. Aplicar uma sugestão aprovada (interna; quem chama já conferiu o acesso)
--    Todo alvo é conferido: mesmo evento, catálogo da mesma empresa, valor de antes intacto.
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_agente_mudou(p_atual JSONB, p_antes JSONB) RETURNS VOID LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF NOT p_atual @> coalesce(p_antes, '{}') THEN
    RAISE EXCEPTION 'Alguém mudou isso depois da sugestão. Confira na tela e recuse esta sugestão.' USING ERRCODE = '22023';
  END IF;
END $$;

CREATE FUNCTION fn_sugestao_aplicar(s agente_sugestoes) RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET timezone = 'UTC' AS $$   -- UTC nas duas pontas: "antes" compara texto de hora
DECLARE
  d        JSONB := s.dados;
  dep      JSONB := s.dados->'depois';
  v_alvo   BIGINT := (s.dados->>'planilha_item_id')::BIGINT;
  v_cat    BIGINT := (s.dados->>'catalogo_item_id')::BIGINT;
  v_id     BIGINT;
  v_atual  JSONB;
  v_setor  BIGINT;
  e        eventos%ROWTYPE;
  c_sumiu  CONSTANT TEXT := 'O que esta sugestão mudaria não existe mais. Recuse a sugestão.';
BEGIN
  SELECT * INTO e FROM eventos WHERE id = s.evento_id;

  IF v_cat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM catalogo_itens WHERE id = v_cat AND empresa_id = e.empresa_id) THEN
    RAISE EXCEPTION '%', c_sumiu USING ERRCODE = '22023';
  END IF;
  -- (no ponto de atenção o item é opcional: sem ele, o ponto é do evento)
  IF v_alvo IS NOT NULL AND s.acao <> 'ponto_atencao'
     AND NOT EXISTS (SELECT 1 FROM planilha_itens WHERE id = v_alvo AND evento_id = s.evento_id AND NOT arquivado) THEN
    RAISE EXCEPTION '%', c_sumiu USING ERRCODE = '22023';
  END IF;

  CASE s.acao
  WHEN 'ponto_atencao' THEN
    INSERT INTO pontos_atencao (evento_id, planilha_item_id, mensagem, prioridade)
    VALUES (s.evento_id,
            (SELECT pi.id FROM planilha_itens pi WHERE pi.id = v_alvo AND pi.evento_id = s.evento_id),
            coalesce(nullif(btrim(d->>'mensagem'), ''), s.titulo),
            least(100, greatest(0, coalesce((d->>'prioridade')::INT, 70))))
    RETURNING id INTO v_id;
    INSERT INTO pontos_atencao_comentarios (ponto_id, texto)
    VALUES (v_id, format('Sugerido pelo agente %s em %s e aprovado aqui.',
                         fn_agente_nome(s.agente), to_char(s.criado_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM')));

  WHEN 'mover_datas' THEN
    v_id := (d->>'id')::BIGINT;
    IF d->>'tabela' = 'hospedagens' THEN
      SELECT to_jsonb(h) INTO v_atual FROM hospedagens h JOIN atracoes a ON a.id = h.atracao_id WHERE h.id = v_id AND a.evento_id = s.evento_id FOR UPDATE OF h;
    ELSIF d->>'tabela' = 'transportes' THEN
      SELECT to_jsonb(t) INTO v_atual FROM transportes t JOIN atracoes a ON a.id = t.atracao_id WHERE t.id = v_id AND a.evento_id = s.evento_id FOR UPDATE OF t;
    ELSIF d->>'tabela' = 'atracoes' THEN
      SELECT to_jsonb(a) INTO v_atual FROM atracoes a WHERE a.id = v_id AND a.evento_id = s.evento_id FOR UPDATE;
    END IF;
    IF v_atual IS NULL THEN RAISE EXCEPTION '%', c_sumiu USING ERRCODE = '22023'; END IF;
    PERFORM fn_agente_mudou(v_atual, d->'antes');
    IF d->>'tabela' = 'hospedagens' THEN
      UPDATE hospedagens SET checkin = coalesce((dep->>'checkin')::DATE, checkin), checkout = coalesce((dep->>'checkout')::DATE, checkout) WHERE id = v_id;
    ELSIF d->>'tabela' = 'transportes' THEN
      UPDATE transportes SET saida_em = coalesce((dep->>'saida_em')::TIMESTAMPTZ, saida_em), chegada_em = coalesce((dep->>'chegada_em')::TIMESTAMPTZ, chegada_em) WHERE id = v_id;
    ELSE
      UPDATE atracoes SET passagem_som_em = coalesce((dep->>'passagem_som_em')::TIMESTAMPTZ, passagem_som_em), show_em = coalesce((dep->>'show_em')::TIMESTAMPTZ, show_em) WHERE id = v_id;
    END IF;

  WHEN 'documento_dados' THEN
    v_id := (d->>'documento_id')::BIGINT;
    SELECT to_jsonb(x) INTO v_atual FROM documentos x WHERE x.id = v_id AND x.evento_id = s.evento_id FOR UPDATE;
    IF v_atual IS NULL THEN RAISE EXCEPTION '%', c_sumiu USING ERRCODE = '22023'; END IF;
    PERFORM fn_agente_mudou(v_atual, d->'antes');
    UPDATE documentos SET validade = coalesce((dep->>'validade')::DATE, validade), data_emissao = coalesce((dep->>'data_emissao')::DATE, data_emissao),
                          protocolo = coalesce(nullif(btrim(dep->>'protocolo'), ''), protocolo) WHERE id = v_id;

  WHEN 'ligar_modulo' THEN
    IF NOT EXISTS (SELECT 1 FROM modulos WHERE codigo = d->>'modulo' AND disponivel AND NOT sempre_ativo) THEN
      RAISE EXCEPTION 'Essa tela não existe.' USING ERRCODE = '22023';
    END IF;
    INSERT INTO evento_modulos (evento_id, modulo, ativo, alterado_por, alterado_em) VALUES (s.evento_id, d->>'modulo', true, auth.uid(), now())
    ON CONFLICT (evento_id, modulo) DO UPDATE SET ativo = true, alterado_por = auth.uid(), alterado_em = now();

  WHEN 'item_criar' THEN
    INSERT INTO planilha_itens (evento_id, catalogo_item_id, quantidade, descritivo, observacao)
    SELECT s.evento_id, c.id, coalesce((d->>'quantidade')::NUMERIC, CASE WHEN c.tipo_memoria = 'nenhuma' THEN 1 ELSE 0 END),
           left(nullif(btrim(d->>'descritivo'), ''), 500), left(nullif(btrim(d->>'observacao'), ''), 1000)
      FROM catalogo_itens c WHERE c.id = v_cat AND c.artistico IS NULL
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION '%', c_sumiu USING ERRCODE = '22023'; END IF;

  WHEN 'item_atualizar' THEN
    v_id := v_alvo;
    SELECT to_jsonb(x) INTO v_atual FROM planilha_itens x WHERE x.id = v_id FOR UPDATE;
    IF v_atual IS NULL THEN RAISE EXCEPTION '%', c_sumiu USING ERRCODE = '22023'; END IF;
    IF v_atual->>'situacao' = 'cancelado' THEN
      RAISE EXCEPTION 'O item está como cancelado (Não necessário). Mude a situação antes de aprovar.' USING ERRCODE = '22023';
    END IF;
    PERFORM fn_agente_mudou(v_atual, d->'antes');
    UPDATE planilha_itens SET quantidade = coalesce((dep->>'quantidade')::NUMERIC, quantidade),
                              observacao = coalesce(left(nullif(btrim(dep->>'observacao'), ''), 1000), observacao) WHERE id = v_id;

  WHEN 'banheiro_linha' THEN
    IF v_alvo IS NULL THEN
      SELECT id INTO v_alvo FROM planilha_itens WHERE evento_id = s.evento_id AND tipo_memoria = 'banheiro' AND NOT arquivado AND situacao <> 'cancelado' ORDER BY id LIMIT 1;
    END IF;
    IF v_alvo IS NULL THEN
      INSERT INTO planilha_itens (evento_id, catalogo_item_id, quantidade)
      SELECT s.evento_id, id, 0 FROM catalogo_itens WHERE id = v_cat AND tipo_memoria = 'banheiro' RETURNING id INTO v_alvo;
      IF v_alvo IS NULL THEN RAISE EXCEPTION '%', c_sumiu USING ERRCODE = '22023'; END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM mem_banheiro WHERE planilha_item_id = v_alvo AND total > 0) THEN
      RAISE EXCEPTION 'A memória de banheiros já foi preenchida. Confira na tela e recuse esta sugestão.' USING ERRCODE = '22023';
    END IF;
    INSERT INTO mem_banheiro (evento_id, planilha_item_id, referencial, quantidade)
    VALUES (s.evento_id, v_alvo, 'Dimensionamento pelo público', (d->>'quantidade')::INT) RETURNING id INTO v_id;
    -- a memória precisa aparecer no evento
    INSERT INTO evento_modulos (evento_id, modulo, ativo, alterado_por) VALUES (s.evento_id, 'banheiro', true, auth.uid())
    ON CONFLICT (evento_id, modulo) DO UPDATE SET ativo = true;

  WHEN 'cronograma_linha' THEN
    IF v_alvo IS NULL THEN RAISE EXCEPTION '%', c_sumiu USING ERRCODE = '22023'; END IF;
    IF EXISTS (SELECT 1 FROM cronograma_linhas WHERE planilha_item_id = v_alvo) THEN
      RAISE EXCEPTION 'Este item já está no cronograma. Recuse esta sugestão.' USING ERRCODE = '22023';
    END IF;
    SELECT id INTO v_setor FROM setores WHERE id = (d->>'setor_id')::BIGINT AND evento_id = s.evento_id;
    IF v_setor IS NULL THEN
      SELECT id INTO v_setor FROM setores WHERE evento_id = s.evento_id AND fn_nome_chave(nome) = fn_nome_chave(coalesce(d->>'setor', 'Geral')) ORDER BY id LIMIT 1;
    END IF;
    IF v_setor IS NULL THEN
      INSERT INTO setores (evento_id, nome, ordem)
      VALUES (s.evento_id, coalesce(d->>'setor', 'Geral'), (SELECT coalesce(max(ordem), 0) + 1 FROM setores WHERE evento_id = s.evento_id)) RETURNING id INTO v_setor;
    END IF;
    INSERT INTO cronograma_linhas (evento_id, setor_id, planilha_item_id, ordem)
    VALUES (s.evento_id, v_setor, v_alvo, (SELECT coalesce(max(ordem), 0) + 1 FROM cronograma_linhas WHERE evento_id = s.evento_id AND setor_id = v_setor)) RETURNING id INTO v_id;
    INSERT INTO cronograma_marcacoes (linha_id, dia_relativo, periodo, fase)
    SELECT v_id, (m->>'dia')::INT, (m->>'periodo')::periodo_dia, (m->>'fase')::fase_cronograma FROM jsonb_array_elements(d->'marcacoes') m
    ON CONFLICT DO NOTHING;

  WHEN 'conferencia' THEN
    IF v_alvo IS NULL OR d->>'status' NOT IN ('conforme', 'divergente') THEN RAISE EXCEPTION '%', c_sumiu USING ERRCODE = '22023'; END IF;
    INSERT INTO conferencias (evento_id, planilha_item_id, fase, qtd_contratada, status, observacao, conferido_por, conferido_em)
    VALUES (s.evento_id, v_alvo, coalesce(d->>'fase', 'montagem')::fase_cronograma, (SELECT quantidade_final FROM v_planilha WHERE id = v_alvo),
            (d->>'status')::status_conferencia, left(d->>'observacao', 1000), auth.uid(), now())
    ON CONFLICT (planilha_item_id, fase) DO UPDATE SET qtd_contratada = EXCLUDED.qtd_contratada, status = EXCLUDED.status, observacao = EXCLUDED.observacao,
            conferido_por = EXCLUDED.conferido_por, conferido_em = EXCLUDED.conferido_em
    RETURNING id INTO v_id;

  WHEN 'preco_catalogo' THEN
    IF v_cat IS NULL THEN RAISE EXCEPTION '%', c_sumiu USING ERRCODE = '22023'; END IF;
    INSERT INTO catalogo_precos (empresa_id, catalogo_item_id, evento_id, evento_nome, data_evento, valor_unitario, quantidade, fornecedor_nome, confirmado_por)
    VALUES (e.empresa_id, v_cat, e.id, e.nome, e.data_evento, (d->>'valor_unitario')::NUMERIC, (d->>'quantidade')::NUMERIC, d->>'fornecedor_nome', auth.uid())
    ON CONFLICT (catalogo_item_id, evento_id) DO UPDATE SET evento_nome = EXCLUDED.evento_nome, data_evento = EXCLUDED.data_evento, valor_unitario = EXCLUDED.valor_unitario,
            quantidade = EXCLUDED.quantidade, fornecedor_nome = EXCLUDED.fornecedor_nome, confirmado_por = EXCLUDED.confirmado_por, confirmado_em = now()
    RETURNING id INTO v_id;
  END CASE;
  RETURN v_id;
END $$;

-- ---------------------------------------------------------------------
-- 8. Decidir uma ou várias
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

  IF p_aprovar THEN v_res := fn_sugestao_aplicar(s); END IF;

  UPDATE agente_sugestoes
     SET status = CASE WHEN p_aprovar THEN 'aprovada' ELSE 'recusada' END,
         decidido_por = auth.uid(), decidido_em = now(), resultado_id = v_res
   WHERE id = s.id;
  RETURN jsonb_build_object('id', s.id, 'status', CASE WHEN p_aprovar THEN 'aprovada' ELSE 'recusada' END, 'resultado_id', v_res);
END $$;

-- Uma que falha não derruba as outras: volta com o erro e continua pendente
CREATE FUNCTION fn_sugestoes_decidir(p_ids BIGINT[], p_aprovar BOOLEAN) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i BIGINT; r JSONB := '[]';
BEGIN
  IF coalesce(cardinality(p_ids), 0) > 200 THEN RAISE EXCEPTION 'No máximo 200 por vez.' USING ERRCODE = '22023'; END IF;
  FOREACH i IN ARRAY coalesce(p_ids, '{}') LOOP
    BEGIN
      r := r || jsonb_build_array(fn_sugestao_decidir(i, p_aprovar));
    EXCEPTION WHEN OTHERS THEN
      r := r || jsonb_build_array(jsonb_build_object('id', i, 'erro', SQLERRM));
    END;
  END LOOP;
  RETURN r;
END $$;

-- ---------------------------------------------------------------------
-- 9. Quem pode chamar
-- ---------------------------------------------------------------------
REVOKE ALL ON FUNCTION fn_agente_nome(TEXT), fn_agente_sug(TEXT, TEXT, TEXT, TEXT, JSONB), fn_agente_num(NUMERIC), fn_agente_dia_final(BIGINT),
  fn_agente_conferir(BIGINT), fn_agente_gravar(TEXT, BIGINT, JSONB, JSONB, TEXT, INT, INT, TEXT), fn_agente_dimensionamento(BIGINT),
  fn_agente_cronograma(BIGINT), fn_agente_fechamento(BIGINT), fn_agente_vencimentos(BIGINT), fn_evento_mudou_data(), fn_agente_mudou(JSONB, JSONB),
  fn_sugestao_aplicar(agente_sugestoes) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION fn_agente_rodar(TEXT, BIGINT), fn_agente_registrar(TEXT, BIGINT, JSONB, JSONB, TEXT, INT, INT, TEXT),
  fn_sugestoes_decidir(BIGINT[], BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_agente_rodar(TEXT, BIGINT), fn_agente_registrar(TEXT, BIGINT, JSONB, JSONB, TEXT, INT, INT, TEXT),
  fn_sugestoes_decidir(BIGINT[], BOOLEAN) TO authenticated;
