-- Funções do banco como estão hoje. Gerado por `npm run banco:retrato`: não edite, crie uma migration.
-- "Usada por": gatilhos que chamam a função (as outras são chamadas pelo site, por agendamento ou por outra função).

CREATE OR REPLACE FUNCTION public.fn_aceitar_acesso(p_usuario uuid, p_papel papel_usuario, p_nome text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  p acesso_pedidos;
BEGIN
  IF NOT fn_sou_planejamento() THEN RAISE EXCEPTION 'Só o planejamento libera acesso.'; END IF;

  IF EXISTS (SELECT 1 FROM usuarios WHERE id = p_usuario) THEN
    UPDATE usuarios SET ativo = true, papel = p_papel, nome = coalesce(nullif(trim(p_nome), ''), nome), atualizado_em = now()
    WHERE id = p_usuario AND empresa_id = fn_minha_empresa();
    IF NOT FOUND THEN RAISE EXCEPTION 'Usuário de outra empresa.'; END IF;
  ELSE
    SELECT * INTO p FROM acesso_pedidos WHERE id = p_usuario;
    IF NOT FOUND THEN RAISE EXCEPTION 'Pedido de acesso não encontrado.'; END IF;
    INSERT INTO usuarios (id, empresa_id, nome, email, papel)
    VALUES (p.id, fn_minha_empresa(), coalesce(nullif(trim(p_nome), ''), p.nome, split_part(p.email, '@', 1)), p.email, p_papel);
  END IF;

  UPDATE acesso_pedidos SET status = 'aceito', decidido_por = auth.uid(), decidido_em = now() WHERE id = p_usuario;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_acesso_arquivo(p_nome text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN split_part(p_nome, '/', 1) ~ '^[0-9]+$'
              THEN fn_acesso_evento(split_part(p_nome, '/', 1)::BIGINT)
              ELSE false END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_acesso_evento(p_evento bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM eventos e
    WHERE e.id = p_evento AND e.empresa_id = fn_minha_empresa()
      AND (fn_sou_admin() OR EXISTS (
            SELECT 1 FROM evento_equipe q WHERE q.evento_id = e.id AND q.usuario_id = auth.uid())))
$function$;

CREATE OR REPLACE FUNCTION public.fn_acesso_foto_estoque(p_nome text, p_escrever boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT split_part(p_nome, '/', 1) = 'estoque'
     AND split_part(p_nome, '/', 2) ~ '^[0-9]+$'
     AND fn_estoque_item_da_empresa(split_part(p_nome, '/', 2)::BIGINT)
     AND (NOT p_escrever OR fn_sou_admin());
$function$;

CREATE OR REPLACE FUNCTION public.fn_acesso_tarefa(p_evento bigint, p_empresa bigint, p_criado uuid, p_resp uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN p_evento IS NOT NULL THEN fn_acesso_evento(p_evento)
              ELSE p_empresa = fn_minha_empresa() AND (fn_sou_admin() OR auth.uid() IN (p_criado, p_resp)) END
$function$;

CREATE OR REPLACE FUNCTION public.fn_agente_conferir(p_evento bigint)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT fn_acesso_evento(p_evento) OR NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Os agentes do evento são do gestor e do planejamento.' USING ERRCODE = '42501';
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_agente_cronograma(p_evento bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_agente_dia_final(p_evento bigint, OUT ultimo integer, OUT madrugada boolean)
 RETURNS record
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(data_fim, data_evento) - data_evento,
         coalesce(data_fim, data_evento) = data_evento AND coalesce(hora_fim <= hora_inicio, false)
    FROM eventos WHERE id = p_evento
$function$;

CREATE OR REPLACE FUNCTION public.fn_agente_dimensionamento(p_evento bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_agente_fechamento(p_evento bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_agente_gravar(p_agente text, p_evento bigint, p_sugestoes jsonb, p_saida jsonb, p_modelo text DEFAULT NULL::text, p_tokens_entrada integer DEFAULT NULL::integer, p_tokens_saida integer DEFAULT NULL::integer, p_erro text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_agente_medidas(p_evento bigint, p_item bigint, m jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_agente_mudou(p_atual jsonb, p_antes jsonb)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
BEGIN
  IF NOT p_atual @> coalesce(p_antes, '{}') THEN
    RAISE EXCEPTION 'Alguém mudou isso depois da sugestão. Confira na tela e recuse esta sugestão.' USING ERRCODE = '22023';
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_agente_nome(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT coalesce((jsonb_build_object('vigia', 'Vigia', 'mudanca_data', 'Mudança de data', 'documentacao', 'Documentação',
    'briefing', 'Briefing', 'dimensionamento', 'Dimensionamento', 'cronograma', 'Cronograma reverso', 'rider', 'Rider',
    'check', 'Check', 'fechamento', 'Fechamento'))->>p, initcap(p))
$function$;

CREATE OR REPLACE FUNCTION public.fn_agente_num(p numeric)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT replace(trim_scale(round(p, 2))::TEXT, '.', ',')
$function$;

CREATE OR REPLACE FUNCTION public.fn_agente_registrar(p_agente text, p_evento bigint, p_sugestoes jsonb, p_saida jsonb, p_modelo text, p_tokens_entrada integer DEFAULT NULL::integer, p_tokens_saida integer DEFAULT NULL::integer, p_erro text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_agente_rodar(p_agente text, p_evento bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_agente_sug(p_chave text, p_acao text, p_titulo text, p_motivo text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT jsonb_build_object('chave', p_chave, 'acao', p_acao, 'titulo', p_titulo, 'motivo', p_motivo, 'dados', p_dados)
$function$;

CREATE OR REPLACE FUNCTION public.fn_agente_vencimentos(p_evento bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object('saida', '{}'::JSONB, 'sugestoes', coalesce(jsonb_agg(fn_agente_sug(
           format('vence:%s:%s:%s', d.id, d.validade, f.fim), 'ponto_atencao',
           format('%s vence em %s, antes do fim do evento (%s)', coalesce(t.nome, d.descricao, 'Documento'), to_char(d.validade, 'DD/MM/YYYY'), to_char(f.fim, 'DD/MM/YYYY')),
           'A validade não cobre todos os dias do evento.',
           jsonb_build_object('mensagem', format('%s vence em %s, antes do fim do evento', coalesce(t.nome, d.descricao, 'Documento'), to_char(d.validade, 'DD/MM/YYYY')), 'prioridade', 90)) ORDER BY d.validade, d.id), '[]'))
    FROM documentos d JOIN eventos e ON e.id = d.evento_id LEFT JOIN tipos_documento t ON t.id = d.tipo_id
    CROSS JOIN LATERAL (SELECT e.data_evento + x.ultimo + CASE WHEN x.madrugada THEN 1 ELSE 0 END AS fim FROM fn_agente_dia_final(e.id) x) f
   WHERE d.evento_id = p_evento AND d.validade < f.fim
$function$;

-- Usada por: anexos.trg_anexo_entidade
CREATE OR REPLACE FUNCTION public.fn_anexo_entidade()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ok BOOLEAN;
BEGIN
  ok := CASE NEW.entidade
    WHEN 'planilha_item' THEN EXISTS (SELECT 1 FROM planilha_itens x WHERE x.id = NEW.entidade_id AND x.evento_id = NEW.evento_id)
    WHEN 'documento'     THEN EXISTS (SELECT 1 FROM documentos x     WHERE x.id = NEW.entidade_id AND x.evento_id = NEW.evento_id)
    WHEN 'conferencia'   THEN EXISTS (SELECT 1 FROM conferencias x   WHERE x.id = NEW.entidade_id AND x.evento_id = NEW.evento_id)
    WHEN 'atracao'       THEN EXISTS (SELECT 1 FROM atracoes x       WHERE x.id = NEW.entidade_id AND x.evento_id = NEW.evento_id)
    WHEN 'evento'        THEN NEW.entidade_id = NEW.evento_id
    ELSE false END;
  IF NOT ok THEN RAISE EXCEPTION 'O anexo não pertence a este evento'; END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_arquivo_liberado(p_nome text, p_apagar boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN p_apagar THEN fn_sou_admin() OR NOT EXISTS (SELECT 1 FROM anexos a WHERE a.storage_path = p_nome)
              ELSE NOT EXISTS (SELECT 1 FROM anexos a WHERE a.storage_path = p_nome AND NOT fn_ve_anexo(a.evento_id, a.entidade::TEXT, a.tipo::TEXT)) END $function$;

CREATE OR REPLACE FUNCTION public.fn_artistico_catalogo(p_empresa bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_cat BIGINT;
BEGIN
  SELECT id INTO v_cat FROM categorias WHERE empresa_id = p_empresa AND nome = 'Artístico';
  IF v_cat IS NULL THEN
    INSERT INTO categorias (empresa_id, nome, ordem, entra_no_cronograma)
    SELECT p_empresa, 'Artístico', coalesce(max(ordem), 0) + 1, false FROM categorias WHERE empresa_id = p_empresa
    RETURNING id INTO v_cat;
  END IF;
  INSERT INTO catalogo_itens (empresa_id, categoria_id, nome, unidade, tipo_memoria, ordem, artistico)
  SELECT p_empresa, v_cat, i.nome, i.und, 'nenhuma', i.ordem, i.cod
  FROM (VALUES
    ('hotel', 'Hotel', 'Diária', 10), ('van', 'Van', 'Diária', 20), ('onibus', 'Ônibus', 'Diária', 30),
    ('aerea', 'Aérea', 'Trecho', 40), ('cache', 'Cachê', 'UND', 50), ('alimentacao', 'Diária de alimentação', 'Diária', 60)
  ) AS i(cod, nome, und, ordem)
  WHERE NOT EXISTS (SELECT 1 FROM catalogo_itens c WHERE c.empresa_id = p_empresa AND c.artistico = i.cod)
  ON CONFLICT (categoria_id, nome) DO UPDATE SET artistico = EXCLUDED.artistico;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_atividade_conferir(p_linha bigint, p_responsavel uuid)
 RETURNS cronograma_linhas
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l cronograma_linhas%ROWTYPE;
BEGIN
  SELECT * INTO l FROM cronograma_linhas WHERE id = p_linha;
  IF NOT FOUND OR NOT fn_acesso_evento(l.evento_id) THEN
    RAISE EXCEPTION 'Atividade não encontrada.' USING ERRCODE = '42501';
  END IF;
  IF l.planilha_item_id IS NOT NULL OR l.linha_pai_id IS NOT NULL THEN
    RAISE EXCEPTION 'Só atividade avulsa vira tarefa (estruturas seguem a planilha).' USING ERRCODE = 'P0001';
  END IF;
  IF p_responsavel IS NULL OR NOT EXISTS (SELECT 1 FROM evento_equipe WHERE evento_id = l.evento_id AND usuario_id = p_responsavel) THEN
    RAISE EXCEPTION 'Escolha alguém da equipe do evento.' USING ERRCODE = 'P0001';
  END IF;
  RETURN l;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_atividade_responsavel(p_linha bigint, p_responsavel uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM fn_atividade_conferir(p_linha, p_responsavel);
  PERFORM set_config('backstage.tarefa_sistema', '1', true);
  UPDATE tarefas SET responsavel_id = p_responsavel WHERE cronograma_linha_id = p_linha AND status = 'aberta';
  IF NOT FOUND THEN
    PERFORM set_config('backstage.tarefa_sistema', '', true);
    RAISE EXCEPTION 'Esta atividade não tem tarefa aberta.' USING ERRCODE = 'P0001';
  END IF;
  PERFORM set_config('backstage.tarefa_sistema', '', true);
END $function$;

-- Usada por: cronograma_linhas.trg_atividade_sync
CREATE OR REPLACE FUNCTION public.fn_atividade_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM set_config('backstage.tarefa_sistema', '1', true);
  IF TG_OP = 'DELETE' THEN
    -- evento sendo apagado: as tarefas vão junto, nada a cancelar
    IF EXISTS (SELECT 1 FROM eventos WHERE id = OLD.evento_id) THEN
      PERFORM set_config('backstage.tarefa_motivo', 'A atividade saiu do cronograma.', true);
      UPDATE tarefas SET status = 'cancelada' WHERE cronograma_linha_id = OLD.id AND status = 'aberta';
      PERFORM set_config('backstage.tarefa_motivo', '', true);
    END IF;
  ELSIF NEW.titulo IS DISTINCT FROM OLD.titulo AND nullif(trim(NEW.titulo), '') IS NOT NULL THEN
    UPDATE tarefas SET titulo = trim(NEW.titulo) WHERE cronograma_linha_id = NEW.id AND status = 'aberta';
  END IF;
  PERFORM set_config('backstage.tarefa_sistema', '', true);
  RETURN coalesce(NEW, OLD);
END $function$;

CREATE OR REPLACE FUNCTION public.fn_atividade_tarefa(p_linha bigint, p_responsavel uuid)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l cronograma_linhas%ROWTYPE; v_id BIGINT;
BEGIN
  l := fn_atividade_conferir(p_linha, p_responsavel);
  IF EXISTS (SELECT 1 FROM tarefas WHERE cronograma_linha_id = p_linha AND status = 'aberta') THEN
    RAISE EXCEPTION 'Esta atividade já tem uma tarefa aberta.' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO tarefas (evento_id, tipo, titulo, descricao, responsavel_id, prazo, cronograma_linha_id)
  VALUES (l.evento_id, 'manual', coalesce(nullif(trim(l.titulo), ''), 'Atividade do cronograma'),
          'Atividade avulsa do cronograma · setor ' || coalesce((SELECT nome FROM setores WHERE id = l.setor_id), '—'),
          p_responsavel, fn_hoje() + 2, p_linha)
  RETURNING id INTO v_id;
  RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_atracao_criar_itens(p_atracao bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  a RECORD;
BEGIN
  SELECT at.id, at.nome, at.evento_id, e.empresa_id INTO a
    FROM atracoes at JOIN eventos e ON e.id = at.evento_id WHERE at.id = p_atracao;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM fn_artistico_catalogo(a.empresa_id);
  INSERT INTO planilha_itens (evento_id, catalogo_item_id, descritivo, responsavel_id, atracao_id, quantidade, ordem)
  SELECT a.evento_id, c.id, a.nome, fn_logistica_evento(a.evento_id), a.id, 0, c.ordem
    FROM catalogo_itens c
   WHERE c.empresa_id = a.empresa_id AND c.artistico IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM planilha_itens pi WHERE pi.atracao_id = a.id AND pi.catalogo_item_id = c.id)
   ORDER BY c.ordem;
END $function$;

-- Usada por: atracoes.trg_atracao_itens
CREATE OR REPLACE FUNCTION public.fn_atracao_itens()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM fn_atracao_criar_itens(NEW.id);
  ELSIF NEW.nome IS DISTINCT FROM OLD.nome THEN
    UPDATE planilha_itens SET descritivo = NEW.nome WHERE atracao_id = NEW.id;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_bug_status(p_id bigint, p_status text, p_nota text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT fn_sou_planejamento() THEN RAISE EXCEPTION 'Só o planejamento muda a situação de um bug.'; END IF;
  IF p_status NOT IN ('aberto', 'resolvido', 'ignorado') THEN RAISE EXCEPTION 'Situação inválida: %', p_status; END IF;
  IF p_status <> 'resolvido' AND EXISTS (
    SELECT 1 FROM bugs a JOIN bugs b ON b.assinatura = a.assinatura AND b.id <> a.id AND b.status IN ('aberto', 'ignorado')
    WHERE a.id = p_id) THEN
    RAISE EXCEPTION 'Este erro já tem outra linha aberta. Use aquela.';
  END IF;
  UPDATE bugs SET status = p_status, decidido_por = auth.uid(), decidido_em = now(), nota = coalesce(nullif(trim(p_nota), ''), nota)
  WHERE id = p_id AND empresa_id = fn_minha_empresa();
END $function$;

-- Usada por: estoque_necessidades.trg_criado_por
CREATE OR REPLACE FUNCTION public.fn_criado_por()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.criado_por := coalesce(auth.uid(), NEW.criado_por);
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_criar_evento(p_evento jsonb, p_modulos text[], p_equipe jsonb DEFAULT '[]'::jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_id BIGINT;
BEGIN
  IF NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Só gestor e planejamento podem criar eventos.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO eventos (empresa_id, nome, contratante, local, cidade, data_evento, data_fim, hora_inicio, hora_fim, publico_estimado, exige_contratos, criado_por)
  VALUES (
    fn_minha_empresa(),
    nullif(trim(p_evento->>'nome'), ''),
    nullif(trim(p_evento->>'contratante'), ''),
    nullif(trim(p_evento->>'local'), ''),
    nullif(trim(p_evento->>'cidade'), ''),
    (p_evento->>'data_evento')::DATE,
    nullif(p_evento->>'data_fim', '')::DATE,
    nullif(p_evento->>'hora_inicio', '')::TIME,
    nullif(p_evento->>'hora_fim', '')::TIME,
    nullif(p_evento->>'publico_estimado', '')::INT,
    coalesce((p_evento->>'exige_contratos')::BOOLEAN, false),
    auth.uid()
  )
  RETURNING id INTO v_id;

  INSERT INTO evento_modulos (evento_id, modulo, ativo, alterado_por)
  SELECT v_id, m.codigo, m.codigo = ANY (coalesce(p_modulos, '{}')), auth.uid()
  FROM modulos m
  WHERE NOT m.sempre_ativo AND m.disponivel;

  INSERT INTO evento_equipe (evento_id, usuario_id, papel)
  SELECT v_id, u.id, coalesce((x->>'papel')::papel_usuario, u.papel)
  FROM jsonb_array_elements(coalesce(p_equipe, '[]')) x
  JOIN usuarios u ON u.id = (x->>'usuario_id')::UUID
  WHERE u.empresa_id = fn_minha_empresa() AND u.ativo
  ON CONFLICT DO NOTHING;

  RETURN v_id;
END $function$;

-- Usada por: cronograma_linhas.trg_cronograma_so_estruturas
CREATE OR REPLACE FUNCTION public.fn_cronograma_so_estruturas()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.planilha_item_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM planilha_itens pi
    JOIN catalogo_itens c ON c.id = pi.catalogo_item_id
    JOIN categorias cat   ON cat.id = c.categoria_id
    WHERE pi.id = NEW.planilha_item_id AND NOT cat.entra_no_cronograma
  ) THEN
    RAISE EXCEPTION 'Este item não entra no cronograma (categoria de mão de obra)';
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: evento_modulos.trg_documentacao_ligada
CREATE OR REPLACE FUNCTION public.fn_documentacao_ligada()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO documentos (evento_id, tipo_id)
  SELECT NEW.evento_id, t.id
  FROM eventos e JOIN tipos_documento t ON t.empresa_id = e.empresa_id AND t.padrao
  WHERE e.id = NEW.evento_id
  ON CONFLICT (evento_id, tipo_id) DO NOTHING;
  RETURN NEW;
END $function$;

-- Usada por: evento_equipe.trg_equipe_logistica
CREATE OR REPLACE FUNCTION public.fn_equipe_logistica()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ev   BIGINT := CASE WHEN TG_OP = 'DELETE' THEN OLD.evento_id ELSE NEW.evento_id END;
  v_resp UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM eventos WHERE id = v_ev) THEN RETURN NULL; END IF;   -- evento sendo apagado
  v_resp := fn_logistica_evento(v_ev);
  UPDATE planilha_itens SET responsavel_id = v_resp
   WHERE evento_id = v_ev AND atracao_id IS NOT NULL AND responsavel_id IS DISTINCT FROM v_resp;
  IF TG_OP = 'UPDATE' AND NEW.evento_id IS DISTINCT FROM OLD.evento_id THEN
    v_resp := fn_logistica_evento(OLD.evento_id);
    UPDATE planilha_itens SET responsavel_id = v_resp
     WHERE evento_id = OLD.evento_id AND atracao_id IS NOT NULL AND responsavel_id IS DISTINCT FROM v_resp;
  END IF;
  RETURN NULL;
END $function$;

-- Usada por: estoque_movimentos.trg_estoque_conferir
CREATE OR REPLACE FUNCTION public.fn_estoque_conferir()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP <> 'DELETE' THEN PERFORM fn_estoque_conferir_item(NEW.estoque_item_id); END IF;
  IF TG_OP <> 'INSERT' AND (TG_OP = 'DELETE' OR OLD.estoque_item_id <> NEW.estoque_item_id) THEN
    PERFORM fn_estoque_conferir_item(OLD.estoque_item_id);
  END IF;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_estoque_conferir_item(p_item bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r RECORD;
  v_nome TEXT;
BEGIN
  SELECT * INTO r FROM v_estoque_lugares WHERE item_id = p_item AND qtd < 0 AND lugar <> 'perdido' LIMIT 1;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT nome INTO v_nome FROM estoque_itens WHERE id = p_item;
  IF r.lugar = 'deposito' THEN
    RAISE EXCEPTION '"%": o depósito % ficaria com %. Confira a quantidade (ou registre um ajuste de contagem).',
      v_nome, (SELECT nome FROM estoque_depositos WHERE id = r.deposito_id), trim_scale(r.qtd);
  ELSIF r.lugar = 'evento' THEN
    RAISE EXCEPTION '"%": não tem tudo isso fora %.', v_nome,
      coalesce('no evento ' || (SELECT nome FROM eventos WHERE id = r.evento_id), 'sem evento');
  ELSE
    RAISE EXCEPTION '"%": não tem tudo isso em manutenção.', v_nome;
  END IF;
END $function$;

-- Usada por: estoque_depositos.trg_estoque_deposito_ativo
CREATE OR REPLACE FUNCTION public.fn_estoque_deposito_ativo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT NEW.ativo AND OLD.ativo AND EXISTS (
       SELECT 1 FROM v_estoque_deposito WHERE deposito_id = NEW.id AND (qtd <> 0 OR reservado <> 0)) THEN
    RAISE EXCEPTION 'O depósito % ainda tem material. Transfira o que estiver nele antes de desativar.', OLD.nome;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_estoque_item_da_empresa(p_item bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM estoque_itens WHERE id = p_item AND empresa_id = fn_minha_empresa()) $function$;

-- Usada por: estoque_movimentos.trg_estoque_movimento_antes
CREATE OR REPLACE FUNCTION public.fn_estoque_movimento_antes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_empresa BIGINT;
  v_linha   RECORD;
BEGIN
  PERFORM pg_advisory_xact_lock(7349, NEW.estoque_item_id::INT);
  IF TG_OP = 'UPDATE' AND OLD.estoque_item_id <> NEW.estoque_item_id THEN
    PERFORM pg_advisory_xact_lock(7349, OLD.estoque_item_id::INT);
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.usuario_id := coalesce(auth.uid(), NEW.usuario_id);
    NEW.criado_em := now();
  END IF;

  SELECT empresa_id INTO v_empresa FROM estoque_itens WHERE id = NEW.estoque_item_id;

  -- Linha da lista de frete: o evento e o item vêm dela
  -- (só ao lançar ou trocar a linha: ao excluir o evento a linha some e o banco só limpa as ligações)
  IF NEW.frete_item_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.frete_item_id IS DISTINCT FROM OLD.frete_item_id) THEN
    SELECT * INTO v_linha FROM frete_itens WHERE id = NEW.frete_item_id;
    IF NOT FOUND OR v_linha.estoque_item_id IS DISTINCT FROM NEW.estoque_item_id THEN
      RAISE EXCEPTION 'A linha da lista de frete não é deste item';
    END IF;
    NEW.evento_id := v_linha.evento_id;
  END IF;

  IF NEW.origem IS NULL THEN
    NEW.origem := CASE
      WHEN NEW.tipo IN ('entrada', 'ajuste') THEN 'externo'
      WHEN NEW.tipo IN ('saida', 'transferencia') THEN 'deposito'
      WHEN NEW.tipo = 'retorno' THEN 'evento'
      WHEN NEW.tipo = 'retorno_manutencao' THEN 'manutencao'
      WHEN NEW.de_deposito_id IS NOT NULL THEN 'deposito'
      ELSE 'evento' END;
  END IF;

  IF NEW.evento_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.evento_id IS DISTINCT FROM OLD.evento_id) THEN
    IF NOT EXISTS (SELECT 1 FROM eventos WHERE id = NEW.evento_id AND empresa_id = v_empresa) THEN
      RAISE EXCEPTION 'O evento não é da mesma empresa do item';
    END IF;
    NEW.evento_nome := (SELECT nome FROM eventos WHERE id = NEW.evento_id);
  END IF;

  IF EXISTS (SELECT 1 FROM estoque_depositos d
             WHERE d.id IN (NEW.de_deposito_id, NEW.para_deposito_id) AND d.empresa_id <> v_empresa) THEN
    RAISE EXCEPTION 'O depósito não é da mesma empresa do item';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_estoque_reservas()
 RETURNS TABLE(frete_item_id bigint, evento_id bigint, evento_nome text, data_evento date, estoque_item_id bigint, deposito_id bigint, reservado numeric, criado_em timestamp with time zone, criado_por uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT f.id, f.evento_id, e.nome, e.data_evento, f.estoque_item_id, f.deposito_id, f.reservado, f.criado_em, f.criado_por
  FROM v_frete_itens f JOIN eventos e ON e.id = f.evento_id
  WHERE f.reservado > 0 AND e.empresa_id = fn_minha_empresa()
$function$;

-- Usada por: eventos.trg_evento_criado
CREATE OR REPLACE FUNCTION public.fn_evento_criado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO evento_modulos (evento_id, modulo, ativo)
  SELECT NEW.id, codigo, true FROM modulos WHERE sempre_ativo;

  IF NEW.criado_por IS NOT NULL THEN
    INSERT INTO evento_equipe (evento_id, usuario_id, papel)
    SELECT NEW.id, u.id, u.papel FROM usuarios u WHERE u.id = NEW.criado_por
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: eventos.trg_evento_encerrado
CREATE OR REPLACE FUNCTION public.fn_evento_encerrado_tarefas()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status = 'encerrado' AND OLD.status IS DISTINCT FROM 'encerrado' THEN
    PERFORM set_config('backstage.tarefa_sistema', '1', true);
    PERFORM set_config('backstage.tarefa_motivo', 'O evento foi encerrado.', true);
    UPDATE tarefas SET status = 'concluida' WHERE evento_id = NEW.id AND status = 'aberta';
    PERFORM set_config('backstage.tarefa_sistema', '', true);
    PERFORM set_config('backstage.tarefa_motivo', '', true);
  END IF;
  RETURN NULL;
END $function$;

-- Usada por: eventos.trg_evento_exige_contratos
CREATE OR REPLACE FUNCTION public.fn_evento_exige_contratos()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Só gestão e planejamento mudam o "Exigir contratos?" do evento.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: eventos.trg_evento_mudou_data
CREATE OR REPLACE FUNCTION public.fn_evento_mudou_data()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$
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
END $function$;

-- Usada por: fornecedores.trg_fornecedor_cadastrado
CREATE OR REPLACE FUNCTION public.fn_fornecedor_cadastrado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.ativo THEN
    UPDATE planilha_itens pi SET fornecedor_id = NEW.id
    FROM eventos e
    WHERE e.id = pi.evento_id AND e.empresa_id = NEW.empresa_id
      AND pi.fornecedor_id IS NULL
      AND fn_nome_chave(pi.fornecedor_nome) = fn_nome_chave(NEW.nome);
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_fornecedor_da_empresa(p_fornecedor bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM fornecedores WHERE id = p_fornecedor AND empresa_id = fn_minha_empresa()) $function$;

CREATE OR REPLACE FUNCTION public.fn_frete_contagem(p_evento bigint)
 RETURNS TABLE(itens integer, saidos integer, avulsos integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT count(*) FILTER (WHERE estoque_item_id IS NOT NULL)::INT,
         count(*) FILTER (WHERE estoque_item_id IS NOT NULL AND saiu >= quantidade)::INT,
         count(*) FILTER (WHERE estoque_item_id IS NULL)::INT
    FROM v_frete_itens WHERE evento_id = p_evento
$function$;

-- Usada por: frete_itens.trg_frete_item
CREATE OR REPLACE FUNCTION public.fn_frete_item()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_empresa BIGINT;
BEGIN
  SELECT empresa_id INTO v_empresa FROM eventos WHERE id = NEW.evento_id;
  IF NEW.estoque_item_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM estoque_itens WHERE id = NEW.estoque_item_id AND empresa_id = v_empresa) THEN
    RAISE EXCEPTION 'O item não é do estoque desta empresa';
  END IF;
  IF NEW.deposito_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM estoque_depositos WHERE id = NEW.deposito_id AND empresa_id = v_empresa) THEN
    RAISE EXCEPTION 'O depósito não é desta empresa';
  END IF;
  IF NEW.estoque_item_id IS NOT NULL THEN NEW.nome := NULL; END IF;
  NEW.alterado_em := now();
  NEW.alterado_por := coalesce(auth.uid(), NEW.alterado_por);
  IF TG_OP = 'INSERT' THEN NEW.criado_por := coalesce(auth.uid(), NEW.criado_por); END IF;
  IF NEW.separado AND (TG_OP = 'INSERT' OR NOT OLD.separado) THEN
    NEW.separado_por := auth.uid(); NEW.separado_em := now();
  ELSIF NOT NEW.separado THEN
    NEW.separado_por := NULL; NEW.separado_em := NULL;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_frete_sync(p_evento bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
END $function$;

-- Usada por: estoque_movimentos.trg_frete_tarefa, evento_equipe.trg_frete_tarefa, evento_modulos.trg_frete_tarefa, eventos.trg_frete_tarefa, frete_itens.trg_frete_tarefa
CREATE OR REPLACE FUNCTION public.fn_frete_sync_gatilho()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
END $function$;

-- Usada por: agente_sugestoes.trg_hist_agente_sugestoes, anexos.trg_hist_anexos, atracao_custos.trg_hist_atracao_custos, atracoes.trg_hist_atracoes, catalogo_itens.trg_hist_catalogo_itens, catalogo_precos.trg_hist_catalogo_precos, categorias.trg_hist_categorias, conferencias.trg_hist_conferencias, cronograma_linhas.trg_hist_cronograma_linhas, cronograma_marcacoes.trg_hist_cronograma_marcacoes, documentos.trg_hist_documentos, estoque_depositos.trg_hist_estoque_depositos, estoque_itens.trg_hist_estoque_itens, estoque_movimentos.trg_hist_estoque_movimentos, estoque_necessidades.trg_hist_estoque_necessidades, estoque_posicoes.trg_hist_estoque_posicoes, evento_equipe.trg_hist_evento_equipe, evento_modulos.trg_hist_evento_modulos, eventos.trg_hist_eventos, fornecedores.trg_hist_fornecedores, frases_do_dia.trg_hist_frases_do_dia, frete_grupos.trg_hist_frete_grupos, frete_itens.trg_hist_frete_itens, frete_listas.trg_hist_frete_listas, hospedagens.trg_hist_hospedagens, hoteis.trg_hist_hoteis, mao_obra_dias.trg_hist_mao_obra_dias, mao_obra_responsaveis.trg_hist_mao_obra_responsaveis, mem_banheiro.trg_hist_mem_banheiro, mem_barricada.trg_hist_mem_barricada, mem_cenografia.trg_hist_mem_cenografia, mem_com_visual.trg_hist_mem_com_visual, mem_forracao.trg_hist_mem_forracao, mem_gradil_tenda.trg_hist_mem_gradil_tenda, mem_mesas_cadeiras.trg_hist_mem_mesas_cadeiras, mem_mobilia.trg_hist_mem_mobilia, mem_painel_led.trg_hist_mem_painel_led, mem_piso_fechamento.trg_hist_mem_piso_fechamento, modelo_modulos.trg_hist_modelo_modulos, modelos_evento.trg_hist_modelos_evento, parametros_dimensionamento.trg_hist_parametros_dimensionamento, planilha_itens.trg_hist_planilha_itens, pontos_atencao.trg_hist_pontos_atencao, pontos_atencao_comentarios.trg_hist_pontos_atencao_comentarios, roomlist.trg_hist_roomlist, setores.trg_hist_setores, tarefas.trg_hist_tarefas, tipos_documento.trg_hist_tipos_documento, transportes.trg_hist_transportes, usuarios.trg_hist_usuarios
CREATE OR REPLACE FUNCTION public.fn_historico()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_linha   JSONB := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  v_evento  BIGINT;
  v_empresa BIGINT;
BEGIN
  v_evento := CASE TG_TABLE_NAME
    WHEN 'eventos' THEN (v_linha->>'id')::BIGINT
    WHEN 'cronograma_marcacoes' THEN (SELECT l.evento_id FROM cronograma_linhas l WHERE l.id = (v_linha->>'linha_id')::BIGINT)
    WHEN 'atracao_custos' THEN (SELECT a.evento_id FROM atracoes a WHERE a.id = (v_linha->>'atracao_id')::BIGINT)
    WHEN 'hospedagens'    THEN (SELECT a.evento_id FROM atracoes a WHERE a.id = (v_linha->>'atracao_id')::BIGINT)
    WHEN 'transportes'    THEN (SELECT a.evento_id FROM atracoes a WHERE a.id = (v_linha->>'atracao_id')::BIGINT)
    WHEN 'roomlist' THEN (SELECT a.evento_id FROM hospedagens h JOIN atracoes a ON a.id = h.atracao_id WHERE h.id = (v_linha->>'hospedagem_id')::BIGINT)
    ELSE nullif(v_linha->>'evento_id', '')::BIGINT END;
  v_empresa := coalesce(
    nullif(v_linha->>'empresa_id', '')::BIGINT,
    (SELECT e.empresa_id FROM eventos e WHERE e.id = v_evento),
    (SELECT u.empresa_id FROM usuarios u WHERE u.id = auth.uid()));

  INSERT INTO historico (tabela, registro_id, acao, antes, depois, usuario_id, evento_id, empresa_id)
  VALUES (TG_TABLE_NAME,
          coalesce((to_jsonb(NEW)->>'id'), (to_jsonb(OLD)->>'id'), ''),
          TG_OP,
          CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
          CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END,
          auth.uid(), v_evento, v_empresa);
  RETURN coalesce(NEW, OLD);
END $function$;

CREATE OR REPLACE FUNCTION public.fn_hoje()
 RETURNS date
 LANGUAGE sql
 STABLE
AS $function$ SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::DATE $function$;

CREATE OR REPLACE FUNCTION public.fn_importar_planilha(p_evento jsonb, p_modulos text[], p_equipe jsonb, p_criar_tarefas boolean, p_catalogo jsonb, p_itens jsonb, p_setores jsonb, p_memorias jsonb, p_cronograma jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_empresa BIGINT := fn_minha_empresa();
  v_evento  BIGINT;
  v_cat     JSONB := '{}';
  v_itens   JSONB := '{}';
  x JSONB; c JSONB;
  v_id BIGINT; v_item BIGINT; v_setor BIGINT; v_linha BIGINT; v_cat_id BIGINT;
  i INT := 0;
BEGIN
  IF NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Só gestor e planejamento importam planilhas.' USING ERRCODE = '42501';
  END IF;

  v_evento := fn_criar_evento(p_evento, p_modulos, p_equipe);
  IF NOT coalesce(p_criar_tarefas, false) THEN
    PERFORM set_config('backstage.sem_tarefas', '1', true);
  END IF;

  -- Catálogo
  FOR x IN SELECT * FROM jsonb_array_elements(coalesce(p_catalogo, '[]')) LOOP
    IF NOT EXISTS (SELECT 1 FROM categorias WHERE id = (x->>'categoria_id')::BIGINT AND empresa_id = v_empresa) THEN
      RAISE EXCEPTION 'Categoria % não existe.', x->>'categoria_id';
    END IF;
    SELECT id INTO v_id FROM catalogo_itens
     WHERE empresa_id = v_empresa AND categoria_id = (x->>'categoria_id')::BIGINT AND fn_nome_chave(nome) = fn_nome_chave(x->>'nome')
     LIMIT 1;
    IF v_id IS NULL THEN
      INSERT INTO catalogo_itens (empresa_id, categoria_id, nome, unidade, ordem)
      VALUES (v_empresa, (x->>'categoria_id')::BIGINT, trim(x->>'nome'), coalesce(nullif(trim(x->>'unidade'), ''), 'UND'),
              (SELECT coalesce(max(ordem), 0) + 1 FROM catalogo_itens WHERE categoria_id = (x->>'categoria_id')::BIGINT))
      RETURNING id INTO v_id;
    END IF;
    v_cat := v_cat || jsonb_build_object(x->>'chave', v_id);
    v_id := NULL;
  END LOOP;

  -- Itens da planilha
  FOR x IN SELECT * FROM jsonb_array_elements(coalesce(p_itens, '[]')) LOOP
    i := i + 1;
    v_cat_id := coalesce((x->>'catalogo_item_id')::BIGINT, (v_cat->>(x->>'catalogo_chave'))::BIGINT);
    IF v_cat_id IS NULL OR NOT EXISTS (SELECT 1 FROM catalogo_itens WHERE id = v_cat_id AND empresa_id = v_empresa) THEN
      RAISE EXCEPTION 'Linha % da planilha sem item do catálogo.', x->>'chave';
    END IF;
    INSERT INTO planilha_itens (evento_id, catalogo_item_id, descritivo, observacao, fornecedor_nome, responsavel_id, unidade,
                                quantidade, frequencia, valor_unitario, situacao, status_producao, ordem, criado_por)
    VALUES (v_evento, v_cat_id, nullif(trim(x->>'descritivo'), ''), nullif(trim(x->>'observacao'), ''),
            nullif(trim(x->>'fornecedor_nome'), ''), nullif(x->>'responsavel_id', '')::UUID, nullif(trim(x->>'unidade'), ''),
            coalesce((x->>'quantidade')::NUMERIC, 0), coalesce((x->>'frequencia')::NUMERIC, 1), coalesce((x->>'valor_unitario')::NUMERIC, 0),
            coalesce(nullif(x->>'situacao', ''), 'sem_valor')::situacao_valor,
            coalesce(nullif(x->>'status_producao', ''), 'pendente')::status_etapa, i, auth.uid())
    RETURNING id INTO v_item;
    v_itens := v_itens || jsonb_build_object(x->>'chave', v_item);
  END LOOP;

  -- Setores (como estão na planilha)
  i := 0;
  FOR x IN SELECT * FROM jsonb_array_elements(coalesce(p_setores, '[]')) LOOP
    i := i + 1;
    INSERT INTO setores (evento_id, nome, ordem) VALUES (v_evento, trim(x #>> '{}'), i)
    ON CONFLICT (evento_id, nome) DO NOTHING;
  END LOOP;

  -- Memórias
  i := 0;
  FOR x IN SELECT * FROM jsonb_array_elements(coalesce(p_memorias, '[]')) LOOP
    i := i + 1;
    v_item := (v_itens->>(x->>'item_chave'))::BIGINT;
    IF v_item IS NULL THEN RAISE EXCEPTION 'Memória sem item (%).', x->>'item_chave'; END IF;
    v_setor := (SELECT id FROM setores WHERE evento_id = v_evento AND nome = trim(x->>'setor'));
    c := coalesce(x->'campos', '{}');
    CASE x->>'tipo'
      WHEN 'piso_fechamento' THEN
        INSERT INTO mem_piso_fechamento (evento_id, planilha_item_id, tipo_memoria, setor_id, ordem, item, posicionamento, altura,
                                         quantidade, largura, comprimento, area_m2, metragem_linear, valor_unitario)
        SELECT v_evento, v_item, 'piso_fechamento', v_setor, i, r.item, r.posicionamento, r.altura, r.quantidade, r.largura,
               r.comprimento, r.area_m2, r.metragem_linear, r.valor_unitario
          FROM jsonb_populate_record(NULL::mem_piso_fechamento, c) r;
      WHEN 'gradil_tenda' THEN
        INSERT INTO mem_gradil_tenda (evento_id, planilha_item_id, tipo_memoria, setor_id, ordem, item, posicionamento, estilo,
                                      quantidade, largura, comprimento, altura, valor_unitario)
        SELECT v_evento, v_item, 'gradil_tenda', v_setor, i, r.item, r.posicionamento, r.estilo, r.quantidade, r.largura,
               r.comprimento, r.altura, r.valor_unitario
          FROM jsonb_populate_record(NULL::mem_gradil_tenda, c) r;
      WHEN 'banheiro' THEN
        INSERT INTO mem_banheiro (evento_id, planilha_item_id, tipo_memoria, setor_id, ordem, referencial, local, quantidade, quantidade_pne,
                                  valor_unit_normal, valor_unit_pne)
        SELECT v_evento, v_item, 'banheiro', v_setor, i, r.referencial, r.local, r.quantidade, r.quantidade_pne,
               r.valor_unit_normal, r.valor_unit_pne
          FROM jsonb_populate_record(NULL::mem_banheiro, c) r;
      WHEN 'barricada' THEN
        INSERT INTO mem_barricada (evento_id, planilha_item_id, tipo_memoria, setor_id, ordem, tipo_peca, quantidade)
        SELECT v_evento, v_item, 'barricada', v_setor, i, r.tipo_peca, r.quantidade
          FROM jsonb_populate_record(NULL::mem_barricada, c) r;
      WHEN 'painel_led' THEN
        INSERT INTO mem_painel_led (evento_id, planilha_item_id, tipo_memoria, setor_id, ordem, local, descricao, largura, altura)
        SELECT v_evento, v_item, 'painel_led', v_setor, i, r.local, r.descricao, r.largura, r.altura
          FROM jsonb_populate_record(NULL::mem_painel_led, c) r;
      WHEN 'com_visual' THEN
        INSERT INTO mem_com_visual (evento_id, planilha_item_id, tipo_memoria, setor_id, ordem, item, codigo, largura, altura, valor_total)
        SELECT v_evento, v_item, 'com_visual', v_setor, i, r.item, r.codigo, r.largura, r.altura, r.valor_total
          FROM jsonb_populate_record(NULL::mem_com_visual, c) r;
      WHEN 'forracao' THEN
        INSERT INTO mem_forracao (evento_id, planilha_item_id, tipo_memoria, setor_id, ordem, item, codigo, estilo, largura, altura,
                                  preco_unitario, quantidade, local_aplicacao, cor)
        SELECT v_evento, v_item, 'forracao', v_setor, i, r.item, r.codigo, r.estilo, r.largura, r.altura, r.preco_unitario,
               r.quantidade, r.local_aplicacao, r.cor
          FROM jsonb_populate_record(NULL::mem_forracao, c) r;
      WHEN 'cenografia' THEN
        INSERT INTO mem_cenografia (evento_id, planilha_item_id, tipo_memoria, setor_id, ordem, item, descritivo, preco_unitario,
                                    quantidade, teto_orcamentario, local_aplicacao, cor)
        SELECT v_evento, v_item, 'cenografia', v_setor, i, r.item, r.descritivo, r.preco_unitario, r.quantidade,
               r.teto_orcamentario, r.local_aplicacao, r.cor
          FROM jsonb_populate_record(NULL::mem_cenografia, c) r;
      WHEN 'mesas_cadeiras' THEN
        INSERT INTO mem_mesas_cadeiras (evento_id, planilha_item_id, tipo_memoria, setor_id, ordem, local, descricao, mesas, cadeiras, tipo)
        SELECT v_evento, v_item, 'mesas_cadeiras', v_setor, i, r.local, r.descricao, r.mesas, r.cadeiras, r.tipo
          FROM jsonb_populate_record(NULL::mem_mesas_cadeiras, c) r;
      WHEN 'mobilia' THEN
        INSERT INTO mem_mobilia (evento_id, planilha_item_id, tipo_memoria, setor_id, ordem, local, item, quantidade, fornecedor_id)
        SELECT v_evento, v_item, 'mobilia', v_setor, i, r.local, r.item, r.quantidade,
               (SELECT f.id FROM fornecedores f WHERE f.id = r.fornecedor_id AND f.empresa_id = v_empresa)
          FROM jsonb_populate_record(NULL::mem_mobilia, c) r;
      ELSE
        RAISE EXCEPTION 'Memória desconhecida: %', x->>'tipo';
    END CASE;
  END LOOP;

  -- Cronograma: liga ao item só se a categoria entra no cronograma; cada dia marcado vale manhã, tarde e noite
  i := 0;
  FOR x IN SELECT * FROM jsonb_array_elements(coalesce(p_cronograma, '[]')) LOOP
    i := i + 1;
    v_setor := (SELECT id FROM setores WHERE evento_id = v_evento AND nome = trim(x->>'setor'));
    IF v_setor IS NULL THEN
      INSERT INTO setores (evento_id, nome, ordem)
      VALUES (v_evento, coalesce(nullif(trim(x->>'setor'), ''), 'Geral'), (SELECT coalesce(max(ordem), 0) + 1 FROM setores WHERE evento_id = v_evento))
      ON CONFLICT (evento_id, nome) DO UPDATE SET nome = EXCLUDED.nome
      RETURNING id INTO v_setor;
    END IF;
    v_item := (SELECT p.id FROM planilha_itens p
                 JOIN catalogo_itens ci ON ci.id = p.catalogo_item_id
                 JOIN categorias k ON k.id = ci.categoria_id
                WHERE p.id = (v_itens->>(x->>'item_chave'))::BIGINT AND k.entra_no_cronograma);
    INSERT INTO cronograma_linhas (evento_id, setor_id, planilha_item_id, titulo, ordem)
    VALUES (v_evento, v_setor, v_item, coalesce(nullif(trim(x->>'titulo'), ''), 'Sem título'), i)
    RETURNING id INTO v_linha;
    INSERT INTO cronograma_marcacoes (linha_id, dia_relativo, periodo, fase)
    SELECT v_linha, (d->>'dia')::INT, p, (d->>'fase')::fase_cronograma
      FROM jsonb_array_elements(coalesce(x->'dias', '[]')) d
     CROSS JOIN unnest(enum_range(NULL::periodo_dia)) p
     WHERE (d->>'dia')::INT BETWEEN -120 AND 60
    ON CONFLICT DO NOTHING;
  END LOOP;

  PERFORM set_config('backstage.sem_tarefas', '', true);
  RETURN v_evento;
END $function$;

-- Usada por: auth.sessions.trg_login_registrado
CREATE OR REPLACE FUNCTION public.fn_login_registrado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  begin
    insert into public.login_eventos (usuario_id, sessao_id, em)
    values (new.user_id, new.id, coalesce(new.created_at, now()))
    on conflict (sessao_id) do nothing;
  exception when others then
    -- nunca impedir o login por causa do registro
    null;
  end;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.fn_logistica_evento(p_evento bigint)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT eq.usuario_id FROM evento_equipe eq JOIN usuarios u ON u.id = eq.usuario_id
   WHERE eq.evento_id = p_evento AND eq.papel = 'produtor_logistica' AND u.ativo
   ORDER BY u.nome, u.id LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.fn_mao_obra_catalogo(p_empresa bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_cat BIGINT;
BEGIN
  SELECT id INTO v_cat FROM categorias WHERE empresa_id = p_empresa AND nome = 'Staff';
  IF v_cat IS NULL THEN
    INSERT INTO categorias (empresa_id, nome, ordem, entra_no_cronograma)
    SELECT p_empresa, 'Staff', coalesce(max(ordem), 0) + 1, false FROM categorias WHERE empresa_id = p_empresa
    RETURNING id INTO v_cat;
  END IF;
  INSERT INTO catalogo_itens (empresa_id, categoria_id, nome, unidade, tipo_memoria, mao_obra)
  SELECT p_empresa, v_cat, i.nome, 'Diária', 'nenhuma', i.cod
  FROM (VALUES ('carregador', 'Carregadores'), ('seguranca', 'Seguranças'), ('brigadista', 'Brigadistas'),
               ('limpeza', 'Limpeza'), ('barman', 'Barman')) AS i(cod, nome)
  WHERE NOT EXISTS (SELECT 1 FROM catalogo_itens c WHERE c.empresa_id = p_empresa AND c.mao_obra = i.cod)
  ON CONFLICT (categoria_id, nome) DO UPDATE SET mao_obra = EXCLUDED.mao_obra;
END $function$;

-- Usada por: mao_obra_dias.trg_mao_obra_dia
CREATE OR REPLACE FUNCTION public.fn_mao_obra_dia()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  SELECT pi.evento_id INTO NEW.evento_id
    FROM planilha_itens pi JOIN catalogo_itens c ON c.id = pi.catalogo_item_id
   WHERE pi.id = NEW.planilha_item_id AND c.mao_obra IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Este item da planilha não é de mão de obra.' USING ERRCODE = 'P0001'; END IF;
  RETURN NEW;
END $function$;

-- Usada por: mao_obra_dias.trg_mao_obra_frequencia
CREATE OR REPLACE FUNCTION public.fn_mao_obra_frequencia()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR (fn_acesso_evento(NEW.evento_id) AND fn_ve_valores()) THEN
    UPDATE planilha_itens SET frequencia = 1 WHERE id = NEW.planilha_item_id AND frequencia <> 1;
  END IF;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_mao_obra_tarefas()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_amanha CONSTANT DATE := fn_hoje() + 1;
  n INT;
BEGIN
  -- a de um dia que já passou não serve mais: sai da lista em vez de acumular
  PERFORM set_config('backstage.tarefa_sistema', '1', true);
  PERFORM set_config('backstage.tarefa_motivo', 'O dia passou e a tarefa não foi respondida.', true);
  UPDATE tarefas SET status = 'cancelada' WHERE mao_obra_data < fn_hoje() AND status = 'aberta';
  PERFORM set_config('backstage.tarefa_motivo', '', true);

  INSERT INTO tarefas (empresa_id, evento_id, tipo, titulo, descricao, responsavel_id, prazo, mao_obra_data)
  SELECT e.empresa_id, e.id, 'manual',
         format('Defina %s de amanhã (%s · %s) no evento %s', CASE WHEN g.quantos = 5 THEN 'a mão de obra' ELSE g.nomes END,
                x.dx, to_char(v_amanha, 'DD/MM'), e.nome),
         format('Confira na aba Mão de obra quantas pessoas vão amanhã, por fornecedor: %s. Conclua quando estiver certo.', g.nomes),
         g.usuario_id,
         fn_hoje(), v_amanha
    FROM eventos e
    JOIN evento_modulos m ON m.evento_id = e.id AND m.modulo = 'mao_de_obra' AND m.ativo
    LEFT JOIN LATERAL (SELECT min(dia_relativo) AS de, max(dia_relativo) AS ate FROM mao_obra_dias d WHERE d.evento_id = e.id) d ON true
    CROSS JOIN LATERAL (SELECT v_amanha - e.data_evento AS dia) r
    CROSS JOIN LATERAL (SELECT CASE WHEN r.dia = 0 THEN 'dia do evento' WHEN r.dia < 0 THEN 'D' || r.dia ELSE 'D+' || r.dia END AS dx) x
    -- os 5 quadros agrupados por responsável; sem responsável (ou usuário desativado) = nulo = Planejamento
    CROSS JOIN LATERAL (
      SELECT u.id AS usuario_id, count(*) AS quantos,
             regexp_replace(string_agg(q.nome, ', ' ORDER BY q.ordem), ', ([^,]+)$', ' e \1') AS nomes
        FROM (VALUES (1, 'carregador', 'carregadores'), (2, 'seguranca', 'seguranças'), (3, 'brigadista', 'brigadistas'),
                     (4, 'limpeza', 'limpeza'), (5, 'barman', 'barman')) AS q(ordem, cod, nome)
        LEFT JOIN mao_obra_responsaveis mr ON mr.evento_id = e.id AND mr.quadro = q.cod
        LEFT JOIN usuarios u ON u.id = mr.usuario_id AND u.ativo
       GROUP BY u.id) g
   WHERE e.status NOT IN ('encerrado', 'cancelado')
     AND r.dia BETWEEN least(-7, d.de) AND greatest(coalesce(e.data_fim, e.data_evento) - e.data_evento + 3, d.ate)
     AND NOT EXISTS (SELECT 1 FROM tarefas t WHERE t.evento_id = e.id AND t.mao_obra_data = v_amanha);   -- rodar de novo não repete
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('backstage.tarefa_sistema', '', true);
  RETURN n;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_marcar_alteracao(p_item bigint)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  INSERT INTO planilha_alteracoes (planilha_item_id, evento_id, alterado_em, alterado_por)
  SELECT pi.id, pi.evento_id, now(), (SELECT u.id FROM usuarios u WHERE u.id = auth.uid())
    FROM planilha_itens pi WHERE pi.id = p_item
  ON CONFLICT (planilha_item_id) DO UPDATE
    SET alterado_em = EXCLUDED.alterado_em, alterado_por = EXCLUDED.alterado_por;
$function$;

-- Usada por: mao_obra_dias.trg_alteracao_mao_obra_dias, mem_banheiro.trg_alteracao_mem_banheiro, mem_barricada.trg_alteracao_mem_barricada, mem_cenografia.trg_alteracao_mem_cenografia, mem_com_visual.trg_alteracao_mem_com_visual, mem_forracao.trg_alteracao_mem_forracao, mem_gradil_tenda.trg_alteracao_mem_gradil_tenda, mem_mesas_cadeiras.trg_alteracao_mem_mesas_cadeiras, mem_mobilia.trg_alteracao_mem_mobilia, mem_painel_led.trg_alteracao_mem_painel_led, mem_piso_fechamento.trg_alteracao_mem_piso_fechamento
CREATE OR REPLACE FUNCTION public.fn_memoria_alteracao()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP <> 'DELETE' THEN PERFORM fn_marcar_alteracao(NEW.planilha_item_id); END IF;
  IF TG_OP <> 'INSERT' AND (TG_OP = 'DELETE' OR OLD.planilha_item_id <> NEW.planilha_item_id) THEN
    PERFORM fn_marcar_alteracao(OLD.planilha_item_id);
  END IF;
  RETURN NULL;
END $function$;

-- Usada por: mao_obra_dias.trg_trava_aprovado, mem_banheiro.trg_trava_aprovado, mem_barricada.trg_trava_aprovado, mem_cenografia.trg_trava_aprovado, mem_com_visual.trg_trava_aprovado, mem_forracao.trg_trava_aprovado, mem_gradil_tenda.trg_trava_aprovado, mem_mesas_cadeiras.trg_trava_aprovado, mem_mobilia.trg_trava_aprovado, mem_painel_led.trg_trava_aprovado, mem_piso_fechamento.trg_trava_aprovado
CREATE OR REPLACE FUNCTION public.fn_memoria_trava_aprovado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_item BIGINT := CASE WHEN TG_OP = 'DELETE' THEN OLD.planilha_item_id ELSE NEW.planilha_item_id END;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT fn_sou_admin() AND (
       EXISTS (SELECT 1 FROM planilha_itens WHERE id = v_item AND situacao IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido'))
    OR (TG_OP = 'UPDATE' AND OLD.planilha_item_id <> NEW.planilha_item_id
        AND EXISTS (SELECT 1 FROM planilha_itens WHERE id = OLD.planilha_item_id AND situacao IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido')))) THEN
    RAISE EXCEPTION 'Item aprovado: só gestor e planejamento alteram a memória de cálculo.' USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_minha_empresa()
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT empresa_id FROM usuarios WHERE id = auth.uid() AND ativo
$function$;

CREATE OR REPLACE FUNCTION public.fn_nome_chave(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$ SELECT nullif(lower(regexp_replace(trim(p), '\s+', ' ', 'g')), '') $function$;

CREATE OR REPLACE FUNCTION public.fn_pedir_acesso(p_nome text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_email TEXT;
  v_ativo BOOLEAN;
  v_status TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sem login.'; END IF;
  SELECT lower(email) INTO v_email FROM auth.users WHERE id = auth.uid();
  IF v_email IS NULL OR v_email NOT LIKE '%@exp.rec.br' THEN RETURN 'dominio'; END IF;

  SELECT ativo INTO v_ativo FROM usuarios WHERE id = auth.uid();
  IF FOUND THEN RETURN CASE WHEN v_ativo THEN 'ativo' ELSE 'revogado' END; END IF;

  INSERT INTO acesso_pedidos (id, email, nome)
  VALUES (auth.uid(), v_email, nullif(trim(left(p_nome, 120)), ''))
  ON CONFLICT (id) DO UPDATE
    SET ultimo_login = now(), tentativas = acesso_pedidos.tentativas + 1,
        nome = coalesce(acesso_pedidos.nome, EXCLUDED.nome),
        -- aceito e depois apagado de usuarios: volta a ser pedido
        status = CASE WHEN acesso_pedidos.status = 'aceito' THEN 'pendente' ELSE acesso_pedidos.status END
  RETURNING status INTO v_status;
  RETURN v_status;
END $function$;

-- Usada por: agente_execucoes.trg_permissao_agentes, agente_sugestoes.trg_permissao_agentes
CREATE OR REPLACE FUNCTION public.fn_permissao_agentes()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'O Vigia e as sugestões são do gestor e do planejamento.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: fornecedores.trg_permissao_ativo, hoteis.trg_permissao_ativo
CREATE OR REPLACE FUNCTION public.fn_permissao_ativo()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Só gestor e planejamento desativam ou reativam cadastros.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: planilha_itens.trg_permissao_item
CREATE OR REPLACE FUNCTION public.fn_permissao_item()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_ordem CONSTANT TEXT[] := ARRAY['aprovado', 'contratado', 'pagamento_solicitado', 'concluido'];
BEGIN
  IF auth.uid() IS NULL OR fn_sou_admin() THEN RETURN NEW; END IF;
  IF array_position(v_ordem, NEW.situacao::TEXT) < array_position(v_ordem, OLD.situacao::TEXT) THEN
    RAISE EXCEPTION 'Só gestor e planejamento voltam a situação de um item fechado.' USING ERRCODE = '42501';
  END IF;
  IF NOT fn_ve_valores() AND (
       NEW.quantidade IS DISTINCT FROM OLD.quantidade OR NEW.frequencia IS DISTINCT FROM OLD.frequencia
    OR NEW.valor_unitario IS DISTINCT FROM OLD.valor_unitario OR NEW.unidade IS DISTINCT FROM OLD.unidade
    OR NEW.arquivado IS DISTINCT FROM OLD.arquivado OR NEW.ordem IS DISTINCT FROM OLD.ordem
    OR (NEW.situacao IS DISTINCT FROM OLD.situacao AND OLD.situacao::TEXT = ANY (v_ordem))) THEN
    RAISE EXCEPTION 'Freelancer não altera quantidade, valores nem a ordem dos itens.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: tarefas.trg_permissao_tarefa
CREATE OR REPLACE FUNCTION public.fn_permissao_tarefa()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR fn_tarefa_sistema() OR fn_sou_admin() THEN RETURN NEW; END IF;
  IF NOT fn_ve_valores() AND (to_jsonb(NEW) - ARRAY['status', 'atualizado_em', 'concluida_por', 'concluida_em'])
       IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status', 'atualizado_em', 'concluida_por', 'concluida_em']) THEN
    RAISE EXCEPTION 'Freelancer só conclui a tarefa: para mudar, fale com quem a criou.' USING ERRCODE = '42501';
  END IF;
  IF NEW.tipo <> 'manual' AND NEW.prazo IS DISTINCT FROM OLD.prazo AND auth.uid() IS DISTINCT FROM OLD.responsavel_id THEN
    RAISE EXCEPTION 'Só o responsável (ou gestor/planejamento) muda o prazo desta tarefa.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: planilha_itens.trg_planilha_alteracao
CREATE OR REPLACE FUNCTION public.fn_planilha_alteracao()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' AND (to_jsonb(NEW) - 'ordem' - 'atualizado_em') = (to_jsonb(OLD) - 'ordem' - 'atualizado_em') THEN
    RETURN NULL;
  END IF;
  PERFORM fn_marcar_alteracao(NEW.id);
  RETURN NULL;
END $function$;

-- Usada por: planilha_itens.trg_planilha_criado_por
CREATE OR REPLACE FUNCTION public.fn_planilha_criado_por()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.criado_por := coalesce(auth.uid(), NEW.criado_por);
  ELSE
    NEW.criado_por := OLD.criado_por;
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: planilha_itens.trg_planilha_fornecedor
CREATE OR REPLACE FUNCTION public.fn_planilha_fornecedor()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- veio só o id (ex.: escolhido numa lista): copia o nome do cadastro
  IF NEW.fornecedor_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.fornecedor_id IS DISTINCT FROM OLD.fornecedor_id)
     AND (TG_OP = 'INSERT' OR NEW.fornecedor_nome IS NOT DISTINCT FROM OLD.fornecedor_nome) THEN
    SELECT f.nome INTO NEW.fornecedor_nome FROM fornecedores f WHERE f.id = NEW.fornecedor_id;
    RETURN NEW;
  END IF;

  NEW.fornecedor_nome := nullif(regexp_replace(trim(coalesce(NEW.fornecedor_nome, '')), '\s+', ' ', 'g'), '');
  IF NEW.fornecedor_nome IS NULL THEN
    NEW.fornecedor_id := NULL;
  ELSE
    SELECT f.id INTO NEW.fornecedor_id
    FROM fornecedores f JOIN eventos e ON e.empresa_id = f.empresa_id
    WHERE e.id = NEW.evento_id AND f.ativo AND fn_nome_chave(f.nome) = fn_nome_chave(NEW.fornecedor_nome)
    ORDER BY f.id LIMIT 1;   -- sem cadastro: fica NULL
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: planilha_itens.trg_planilha_situacao
CREATE OR REPLACE FUNCTION public.fn_planilha_situacao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_admin BOOLEAN := auth.uid() IS NULL OR fn_sou_admin();
  v_fechado BOOLEAN;
  v_so_contrato BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido') AND NOT v_admin THEN
      RAISE EXCEPTION 'Item aprovado: só gestor e planejamento podem apagar.' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido') AND NOT v_admin THEN
      RAISE EXCEPTION 'Só gestor e planejamento aprovam itens.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  v_fechado := OLD.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido');
  v_so_contrato := OLD.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido') AND NEW.situacao IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido');

  IF v_fechado AND NOT v_admin AND (
       (NEW.situacao IS DISTINCT FROM OLD.situacao AND NOT v_so_contrato)
    OR NEW.quantidade IS DISTINCT FROM OLD.quantidade
    OR NEW.frequencia IS DISTINCT FROM OLD.frequencia OR NEW.valor_unitario IS DISTINCT FROM OLD.valor_unitario
    OR NEW.arquivado IS DISTINCT FROM OLD.arquivado) THEN
    RAISE EXCEPTION 'Item aprovado: só gestor e planejamento alteram valor ou situação.' USING ERRCODE = '42501';
  END IF;
  IF NEW.situacao = 'aprovado' AND OLD.situacao NOT IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido') AND NOT v_admin THEN
    RAISE EXCEPTION 'Só gestor e planejamento aprovam itens.' USING ERRCODE = '42501';
  END IF;
  IF NEW.situacao = 'contratado' AND OLD.situacao NOT IN ('aprovado', 'contratado', 'pagamento_solicitado', 'concluido') AND NOT v_admin THEN
    RAISE EXCEPTION 'Só item aprovado pode ser contratado.' USING ERRCODE = '42501';
  END IF;
  IF NEW.situacao = 'pagamento_solicitado' AND OLD.situacao NOT IN ('contratado', 'pagamento_solicitado', 'concluido') AND NOT v_admin THEN
    RAISE EXCEPTION 'Só item contratado pode ter o pagamento solicitado.' USING ERRCODE = '42501';
  END IF;
  IF NEW.situacao = 'concluido' AND OLD.situacao NOT IN ('pagamento_solicitado', 'concluido') AND NOT v_admin THEN
    RAISE EXCEPTION 'Só item com pagamento solicitado pode ser concluído.' USING ERRCODE = '42501';
  END IF;

  -- Guarda a estimativa ao sair de "estimado"; ao voltar para "estimado", a estimativa é o valor atual
  IF OLD.situacao = 'estimado' AND NEW.situacao <> 'estimado' THEN
    NEW.valor_estimado := fn_valor_item(OLD.id, OLD.quantidade, OLD.frequencia, OLD.valor_unitario);
  ELSIF NEW.situacao = 'estimado' THEN
    NEW.valor_estimado := NULL;
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: planilha_itens.trg_planilha_tarefas
CREATE OR REPLACE FUNCTION public.fn_planilha_tarefas()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tarefa BIGINT;
  v_mud    TEXT[] := '{}';
BEGIN
  IF current_setting('backstage.sem_tarefas', true) = '1' THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT'
     OR NEW.situacao IS DISTINCT FROM OLD.situacao OR NEW.arquivado IS DISTINCT FROM OLD.arquivado
     OR NEW.responsavel_id IS DISTINCT FROM OLD.responsavel_id THEN
    PERFORM fn_tarefas_sync(NEW.id, current_setting('backstage.tarefa_resposta', true));
  END IF;

  -- Mudou o item: registra na tarefa aberta (título e descrição já se atualizam pela visão)
  IF TG_OP = 'UPDATE' THEN
    IF NEW.descritivo IS DISTINCT FROM OLD.descritivo THEN v_mud := v_mud || 'descritivo'::TEXT; END IF;
    IF NEW.quantidade IS DISTINCT FROM OLD.quantidade THEN
      v_mud := v_mud || format('quantidade %s → %s', OLD.quantidade, NEW.quantidade); END IF;
    IF NEW.frequencia IS DISTINCT FROM OLD.frequencia THEN
      v_mud := v_mud || format('diárias %s → %s', OLD.frequencia, NEW.frequencia); END IF;
    IF NEW.valor_unitario IS DISTINCT FROM OLD.valor_unitario THEN
      v_mud := v_mud || format('valor unitário %s → %s', OLD.valor_unitario, NEW.valor_unitario); END IF;
    IF NEW.fornecedor_nome IS DISTINCT FROM OLD.fornecedor_nome THEN
      v_mud := v_mud || format('fornecedor %s → %s', coalesce(OLD.fornecedor_nome, '—'), coalesce(NEW.fornecedor_nome, '—')); END IF;
    IF cardinality(v_mud) > 0 THEN
      SELECT id INTO v_tarefa FROM tarefas
       WHERE planilha_item_id = NEW.id AND tipo <> 'manual' AND status = 'aberta';
      IF v_tarefa IS NOT NULL THEN
        INSERT INTO tarefas_atividade (tarefa_id, usuario_id, sistema, texto)
        VALUES (v_tarefa, auth.uid(), true, 'Planilha mudou: ' || array_to_string(v_mud, '; ') || '.');
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $function$;

-- Usada por: planilha_itens.trg_planilha_tipo_memoria
CREATE OR REPLACE FUNCTION public.fn_planilha_tipo_memoria()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  SELECT c.tipo_memoria, coalesce(NEW.unidade, c.unidade)
    INTO NEW.tipo_memoria, NEW.unidade
  FROM catalogo_itens c WHERE c.id = NEW.catalogo_item_id;
  RETURN NEW;
END $function$;

-- Usada por: pontos_atencao.trg_ponto_atencao
CREATE OR REPLACE FUNCTION public.fn_ponto_atencao()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_admin BOOLEAN := auth.uid() IS NULL OR fn_sou_admin();
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.planilha_item_id IS NOT NULL THEN
      SELECT evento_id INTO NEW.evento_id FROM planilha_itens WHERE id = NEW.planilha_item_id;
    END IF;
    NEW.criado_por := coalesce(auth.uid(), NEW.criado_por);
    NEW.criado_em := now(); NEW.atualizado_em := now(); NEW.edicoes := '[]';
    IF NEW.status <> 'aberto' AND NOT v_admin THEN
      RAISE EXCEPTION 'Só gestor e planejamento mudam o status do ponto de atenção.' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IN ('resolvido', 'descartado') THEN NEW.resolvido_por := auth.uid(); NEW.resolvido_em := now(); END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: o que não muda
  NEW.evento_id := OLD.evento_id; NEW.planilha_item_id := OLD.planilha_item_id;
  NEW.criado_por := OLD.criado_por; NEW.criado_em := OLD.criado_em;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT v_admin THEN
      RAISE EXCEPTION 'Só gestor e planejamento mudam o status do ponto de atenção.' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IN ('resolvido', 'descartado') THEN NEW.resolvido_por := auth.uid(); NEW.resolvido_em := now();
    ELSE NEW.resolvido_por := NULL; NEW.resolvido_em := NULL; END IF;
  ELSE
    NEW.resolvido_por := OLD.resolvido_por; NEW.resolvido_em := OLD.resolvido_em;
  END IF;

  IF (NEW.mensagem IS DISTINCT FROM OLD.mensagem OR NEW.prioridade IS DISTINCT FROM OLD.prioridade)
     AND NOT v_admin AND OLD.criado_por IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Só quem levantou o ponto (ou gestor/planejamento) edita a mensagem e a prioridade.' USING ERRCODE = '42501';
  END IF;
  IF NEW.mensagem IS DISTINCT FROM OLD.mensagem THEN
    NEW.edicoes := OLD.edicoes || jsonb_build_array(jsonb_build_object('texto', OLD.mensagem, 'em', now(), 'por', auth.uid()));
  ELSE
    NEW.edicoes := OLD.edicoes;
  END IF;
  NEW.atualizado_em := now();
  RETURN NEW;
END $function$;

-- Usada por: pontos_atencao_comentarios.trg_ponto_comentario
CREATE OR REPLACE FUNCTION public.fn_ponto_comentario()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT evento_id INTO NEW.evento_id FROM pontos_atencao WHERE id = NEW.ponto_id;
    NEW.usuario_id := coalesce(auth.uid(), NEW.usuario_id);
    NEW.criado_em := now();
  ELSE
    NEW.ponto_id := OLD.ponto_id; NEW.evento_id := OLD.evento_id; NEW.usuario_id := OLD.usuario_id; NEW.criado_em := OLD.criado_em;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_produtor_geral_evento(p_evento bigint)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT eq.usuario_id FROM evento_equipe eq JOIN usuarios u ON u.id = eq.usuario_id
   WHERE eq.evento_id = p_evento AND eq.papel = 'produtor_geral' AND u.ativo
   ORDER BY u.nome, u.id LIMIT 1
$function$;

-- Usada por: r_fornecedores.trg_r_gravar, r_mem_banheiro.trg_r_gravar, r_mem_cenografia.trg_r_gravar, r_mem_com_visual.trg_r_gravar, r_mem_forracao.trg_r_gravar, r_mem_gradil_tenda.trg_r_gravar, r_mem_piso_fechamento.trg_r_gravar, r_planilha_itens.trg_r_gravar
CREATE OR REPLACE FUNCTION public.fn_r_gravar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tab     TEXT   := TG_ARGV[0];
  v_ocultas TEXT[] := string_to_array(TG_ARGV[1], ',');
  v_novo    JSONB  := to_jsonb(NEW);
  v_velho   JSONB;
  v_reg     JSONB;
  v_cols    TEXT;
  c         TEXT;
BEGIN
  FOREACH c IN ARRAY v_ocultas LOOP
    IF coalesce(v_novo->>c, '') !~ '^(0+(\.0*)?|false)?$' THEN
      RAISE EXCEPTION 'Você não tem permissão para gravar este campo.' USING ERRCODE = '42501';
    END IF;
  END LOOP;
  v_novo := v_novo - v_ocultas;

  IF v_novo ? 'empresa_id' THEN
    IF (v_novo->>'empresa_id')::BIGINT IS DISTINCT FROM fn_minha_empresa() OR NOT fn_ve_valores() THEN
      RAISE EXCEPTION 'Sem permissão para gravar aqui.' USING ERRCODE = '42501';
    END IF;
  ELSIF NOT coalesce(fn_acesso_evento((v_novo->>'evento_id')::BIGINT), false) THEN
    RAISE EXCEPTION 'Você não está na equipe deste evento.' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_novo := jsonb_strip_nulls(v_novo) - 'id';
  ELSE
    v_velho := to_jsonb(OLD);
    SELECT coalesce(jsonb_object_agg(key, value), '{}') INTO v_novo FROM jsonb_each(v_novo) WHERE value IS DISTINCT FROM v_velho->key;
    IF v_novo ?| ARRAY['id', 'evento_id', 'empresa_id', 'planilha_item_id', 'tipo_memoria', 'atracao_id', 'catalogo_item_id', 'criado_por', 'criado_em'] THEN
      RAISE EXCEPTION 'Este campo não se altera.' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- só colunas que existem na tabela e não são calculadas pelo banco
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO v_cols FROM pg_attribute
   WHERE attrelid = format('public.%I', v_tab)::regclass AND attnum > 0 AND NOT attisdropped AND attgenerated = '' AND v_novo ? attname::TEXT;
  IF v_cols IS NULL THEN RETURN NEW; END IF;   -- nada mudou

  IF TG_OP = 'INSERT' THEN
    EXECUTE format('INSERT INTO %1$I (%2$s) SELECT %2$s FROM jsonb_populate_record(NULL::%1$I, $1) RETURNING to_jsonb(%1$I.*)', v_tab, v_cols)
      INTO v_reg USING v_novo;
  ELSE
    EXECUTE format('UPDATE %1$I SET (%2$s) = (SELECT %2$s FROM jsonb_populate_record(NULL::%1$I, $1)) WHERE id = $2 RETURNING to_jsonb(%1$I.*)', v_tab, v_cols)
      INTO v_reg USING v_novo, OLD.id;
  END IF;
  NEW := jsonb_populate_record(NEW, v_reg - v_ocultas);
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_r_v_planilha()
 RETURNS SETOF v_planilha
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT r.* FROM v_planilha v
  CROSS JOIN LATERAL jsonb_populate_record(v, '{"valor_unitario": null, "valor_estimado": null, "valor_total": null, "valor_estimado_ref": null}') r
  WHERE fn_acesso_evento(v.evento_id)
$function$;

CREATE OR REPLACE FUNCTION public.fn_r_v_tarefas()
 RETURNS SETOF v_tarefas
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT r.* FROM v_tarefas v
  CROSS JOIN LATERAL jsonb_populate_record(v, '{"item_valor_unitario": null, "item_valor": null, "item_valor_estimado": null}') r
  WHERE fn_acesso_tarefa(v.evento_id, v.empresa_id, v.criado_por, v.responsavel_id)
$function$;

CREATE OR REPLACE FUNCTION public.fn_recusar_acesso(p_usuario uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT fn_sou_planejamento() THEN RAISE EXCEPTION 'Só o planejamento recusa acesso.'; END IF;
  UPDATE acesso_pedidos SET status = 'recusado', decidido_por = auth.uid(), decidido_em = now()
  WHERE id = p_usuario AND status = 'pendente';
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido pendente não encontrado.'; END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_registrar_acesso()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  INSERT INTO usuario_acessos (usuario_id)
  SELECT id FROM usuarios WHERE id = auth.uid() AND ativo
  ON CONFLICT (usuario_id) DO UPDATE SET ultimo_acesso = now(), acessos = usuario_acessos.acessos + 1;
$function$;

CREATE OR REPLACE FUNCTION public.fn_registrar_bug(p_origem text, p_mensagem text, p_detalhe text DEFAULT NULL::text, p_pagina text DEFAULT NULL::text, p_contexto jsonb DEFAULT '{}'::jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_usuario UUID := auth.uid();
  v_empresa BIGINT;
  v_origem  TEXT := coalesce(nullif(p_origem, ''), 'app');
  v_msg     TEXT := left(coalesce(nullif(trim(p_mensagem), ''), 'Erro sem mensagem'), 500);
  v_pagina  TEXT := nullif(left(p_pagina, 300), '');
  v_norma   TEXT;
  v_assin   TEXT;
  v_id      BIGINT;
BEGIN
  IF v_usuario IS NOT NULL THEN
    SELECT empresa_id INTO v_empresa FROM usuarios WHERE id = v_usuario AND ativo;
    IF v_empresa IS NULL THEN RETURN NULL; END IF;           -- só usuários com acesso
    v_origem := 'app';
    -- trava contra enxurrada: no máximo 30 bugs diferentes por pessoa em 10 minutos
    IF (SELECT count(*) FROM bugs WHERE primeiro_em > now() - interval '10 minutes' AND v_usuario = ANY (pessoas)) >= 30 THEN
      RETURN NULL;
    END IF;
  ELSE
    v_empresa := coalesce((p_contexto ->> 'empresa_id')::bigint, (SELECT min(id) FROM empresas));
  END IF;
  IF v_origem NOT IN ('app', 'banco', 'funcao', 'login') THEN v_origem := 'app'; END IF;

  -- mesma mensagem (sem números e ids) na mesma tela (sem ?parâmetros) = mesmo bug
  v_norma := regexp_replace(lower(v_msg), '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '<id>', 'g');
  v_norma := regexp_replace(v_norma, '[0-9]+', '#', 'g');
  v_assin := md5(v_origem || '|' || v_norma || '|' || coalesce(split_part(v_pagina, '?', 1), ''));

  INSERT INTO bugs (empresa_id, assinatura, origem, mensagem, detalhe, pagina, contexto, pessoas, reapareceu)
  VALUES (v_empresa, v_assin, v_origem, v_msg, left(p_detalhe, 4000), v_pagina, coalesce(p_contexto, '{}'::jsonb) - 'empresa_id',
          CASE WHEN v_usuario IS NULL THEN '{}'::uuid[] ELSE ARRAY[v_usuario] END,
          EXISTS (SELECT 1 FROM bugs WHERE assinatura = v_assin AND status = 'resolvido'))
  ON CONFLICT (assinatura) WHERE status IN ('aberto', 'ignorado') DO UPDATE SET
    ocorrencias = bugs.ocorrencias + 1,
    ultimo_em   = now(),
    detalhe     = coalesce(EXCLUDED.detalhe, bugs.detalhe),
    pagina      = coalesce(EXCLUDED.pagina, bugs.pagina),
    contexto    = bugs.contexto || EXCLUDED.contexto,
    pessoas     = CASE WHEN v_usuario IS NULL OR v_usuario = ANY (bugs.pessoas) THEN bugs.pessoas ELSE bugs.pessoas || v_usuario END
  RETURNING id INTO v_id;
  RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_revogar_acesso(p_usuario uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT fn_sou_planejamento() THEN RAISE EXCEPTION 'Só o planejamento revoga acesso.'; END IF;
  IF p_usuario = auth.uid() THEN RAISE EXCEPTION 'Você não pode revogar o próprio acesso.'; END IF;
  UPDATE usuarios SET ativo = false, atualizado_em = now()
  WHERE id = p_usuario AND empresa_id = fn_minha_empresa() AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuário ativo não encontrado.'; END IF;
END $function$;

-- Usada por: documentos.trg_upd_documentos, eventos.trg_upd_eventos, fornecedores.trg_upd_fornecedores, planilha_itens.trg_upd_planilha_itens, usuarios.trg_upd_usuarios
CREATE OR REPLACE FUNCTION public.fn_set_atualizado_em()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.atualizado_em := now();
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_sou_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid() AND ativo AND papel IN ('gestor', 'planejamento'))
$function$;

CREATE OR REPLACE FUNCTION public.fn_sou_planejamento()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid() AND ativo AND papel = 'planejamento')
$function$;

CREATE OR REPLACE FUNCTION public.fn_sugestao_aplicar(s agente_sugestoes)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'UTC'
AS $function$   -- UTC nas duas pontas: "antes" compara texto de hora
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_sugestao_corrigir(p_id bigint, p_mudancas jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_sugestao_decidir(p_id bigint, p_aprovar boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_sugestoes_decidir(p_ids bigint[], p_aprovar boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
END $function$;

-- Usada por: tarefas.trg_tarefa
CREATE OR REPLACE FUNCTION public.fn_tarefa()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sistema BOOLEAN := fn_tarefa_sistema() OR auth.uid() IS NULL;
  v_admin   BOOLEAN := auth.uid() IS NULL OR fn_sou_admin();
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- automática só some junto com o item ou o evento (apagados em cascata)
    IF OLD.tipo <> 'manual' AND NOT v_sistema
       AND EXISTS (SELECT 1 FROM planilha_itens WHERE id = OLD.planilha_item_id) THEN
      RAISE EXCEPTION 'Tarefa automática não se apaga: ela segue a planilha.' USING ERRCODE = '42501';
    END IF;
    IF OLD.tipo = 'manual' AND NOT v_admin AND OLD.criado_por IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Só quem criou a tarefa (ou gestor/planejamento) pode apagar.' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.tipo <> 'manual' AND NOT v_sistema THEN
      RAISE EXCEPTION 'Tarefas automáticas nascem da planilha.' USING ERRCODE = '42501';
    END IF;
    IF NEW.planilha_item_id IS NOT NULL THEN
      SELECT evento_id INTO NEW.evento_id FROM planilha_itens WHERE id = NEW.planilha_item_id;
    END IF;
    IF NEW.ponto_id IS NOT NULL THEN
      SELECT coalesce(NEW.evento_id, evento_id) INTO NEW.evento_id FROM pontos_atencao WHERE id = NEW.ponto_id;
    END IF;
    IF NEW.evento_id IS NOT NULL THEN
      SELECT empresa_id INTO NEW.empresa_id FROM eventos WHERE id = NEW.evento_id;
    ELSE
      NEW.empresa_id := coalesce(fn_minha_empresa(), NEW.empresa_id);
    END IF;
    NEW.criado_por := coalesce(auth.uid(), NEW.criado_por);
    NEW.criado_em := now(); NEW.atualizado_em := now();
    IF NEW.status <> 'aberta' THEN NEW.concluida_por := auth.uid(); NEW.concluida_em := now(); END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: o que nunca muda
  NEW.empresa_id := OLD.empresa_id; NEW.tipo := OLD.tipo; NEW.criado_por := OLD.criado_por; NEW.criado_em := OLD.criado_em;

  IF OLD.tipo <> 'manual' AND NOT v_sistema THEN
    -- automática: a pessoa só mexe no prazo (e na observação)
    IF NEW.status IS DISTINCT FROM OLD.status OR NEW.responsavel_id IS DISTINCT FROM OLD.responsavel_id
       OR NEW.planilha_item_id IS DISTINCT FROM OLD.planilha_item_id OR NEW.evento_id IS DISTINCT FROM OLD.evento_id
       OR NEW.titulo IS DISTINCT FROM OLD.titulo THEN
      RAISE EXCEPTION 'Tarefa automática: responda pela tarefa ou mude a situação do item na planilha.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF OLD.tipo = 'manual' AND NOT v_admin
     AND auth.uid() IS DISTINCT FROM OLD.criado_por AND auth.uid() IS DISTINCT FROM OLD.responsavel_id THEN
    RAISE EXCEPTION 'Só quem criou, o responsável ou gestor/planejamento alteram a tarefa.' USING ERRCODE = '42501';
  END IF;

  IF NEW.planilha_item_id IS DISTINCT FROM OLD.planilha_item_id AND NEW.planilha_item_id IS NOT NULL THEN
    SELECT evento_id INTO NEW.evento_id FROM planilha_itens WHERE id = NEW.planilha_item_id;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'aberta' THEN NEW.concluida_por := NULL; NEW.concluida_em := NULL;
    ELSE NEW.concluida_por := auth.uid(); NEW.concluida_em := now(); END IF;
  ELSE
    NEW.concluida_por := OLD.concluida_por; NEW.concluida_em := OLD.concluida_em;
  END IF;
  NEW.atualizado_em := now();
  RETURN NEW;
END $function$;

-- Usada por: tarefas_atividade.trg_tarefa_atividade
CREATE OR REPLACE FUNCTION public.fn_tarefa_atividade()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.usuario_id := coalesce(auth.uid(), NEW.usuario_id);
    NEW.criado_em := now();
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM tarefas WHERE id = OLD.tarefa_id) THEN
    RETURN OLD;   -- a tarefa foi apagada (cascata)
  END IF;
  IF OLD.sistema THEN
    RAISE EXCEPTION 'Registro automático não se altera.' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.tarefa_id := OLD.tarefa_id; NEW.usuario_id := OLD.usuario_id; NEW.sistema := false; NEW.criado_em := OLD.criado_em;
    RETURN NEW;
  END IF;
  RETURN OLD;
END $function$;

-- Usada por: tarefas.trg_tarefa_registra
CREATE OR REPLACE FUNCTION public.fn_tarefa_registra()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_txt TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO tarefas_atividade (tarefa_id, usuario_id, sistema, texto)
    VALUES (NEW.id, auth.uid(), true, CASE WHEN NEW.tipo = 'manual' THEN 'Tarefa criada.' ELSE coalesce(nullif(current_setting('backstage.tarefa_motivo', true), ''), 'Tarefa criada.') END);
    RETURN NEW;
  END IF;
  IF NEW.prazo IS DISTINCT FROM OLD.prazo THEN
    v_txt := format('Prazo: %s → %s.', to_char(OLD.prazo, 'DD/MM'), to_char(NEW.prazo, 'DD/MM'));
    INSERT INTO tarefas_atividade (tarefa_id, usuario_id, sistema, texto) VALUES (NEW.id, auth.uid(), true, v_txt);
  END IF;
  IF NEW.responsavel_id IS DISTINCT FROM OLD.responsavel_id THEN
    v_txt := format('Responsável: %s → %s.',
      coalesce((SELECT nome FROM usuarios WHERE id = OLD.responsavel_id), 'ninguém'),
      coalesce((SELECT nome FROM usuarios WHERE id = NEW.responsavel_id), 'ninguém'));
    INSERT INTO tarefas_atividade (tarefa_id, usuario_id, sistema, texto) VALUES (NEW.id, auth.uid(), true, v_txt);
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_txt := CASE NEW.status WHEN 'concluida' THEN 'Tarefa concluída.' WHEN 'cancelada' THEN 'Tarefa cancelada.' ELSE 'Tarefa reaberta.' END;
    v_txt := v_txt || coalesce(' ' || nullif(current_setting('backstage.tarefa_motivo', true), ''), '');
    INSERT INTO tarefas_atividade (tarefa_id, usuario_id, sistema, texto) VALUES (NEW.id, auth.uid(), true, v_txt);
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_tarefa_responder(p_tarefa bigint, p_acao text, p_motivo text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
  IF t.tipo IN ('negociar', 'contratar', 'pagamento') AND NOT fn_ve_valores() THEN   -- migration 42
    RAISE EXCEPTION 'Esta tarefa mexe com valores: peça a um produtor ou à gestão.' USING ERRCODE = '42501';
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_tarefa_sistema()
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$ SELECT coalesce(current_setting('backstage.tarefa_sistema', true), '') = '1' $function$;

CREATE OR REPLACE FUNCTION public.fn_tarefas_sync(p_item bigint, p_motivo text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  i        planilha_itens%ROWTYPE;
  v_aberta tarefas%ROWTYPE;
  v_tipo   tipo_tarefa;
  v_resp   UUID;
  v_ordem  CONSTANT tipo_tarefa[] := ARRAY['negociar', 'aprovar', 'contratar', 'pagamento']::tipo_tarefa[];
BEGIN
  SELECT * INTO i FROM planilha_itens WHERE id = p_item;
  IF NOT FOUND THEN RETURN; END IF;

  v_tipo := CASE
    WHEN i.arquivado OR i.situacao = 'cancelado' THEN NULL
    WHEN i.situacao IN ('sem_valor', 'estimado') THEN 'negociar'
    WHEN i.situacao = 'orcado'     THEN 'aprovar'
    WHEN i.situacao = 'aprovado'   THEN 'contratar'
    WHEN i.situacao = 'contratado' THEN 'pagamento'
    ELSE NULL END;
  IF v_tipo = 'pagamento' AND EXISTS (SELECT 1 FROM tarefas
       WHERE planilha_item_id = i.id AND tipo = 'pagamento' AND status = 'concluida') THEN
    v_tipo := NULL;
  END IF;
  v_resp := CASE WHEN v_tipo = 'aprovar' THEN NULL
                 WHEN i.atracao_id IS NOT NULL THEN i.responsavel_id     -- vazio = Planejamento
                 ELSE coalesce(i.responsavel_id, i.criado_por) END;

  PERFORM set_config('backstage.tarefa_sistema', '1', true);
  PERFORM set_config('backstage.tarefa_motivo', coalesce(p_motivo, ''), true);

  SELECT * INTO v_aberta FROM tarefas
   WHERE planilha_item_id = i.id AND tipo <> 'manual' AND status = 'aberta';

  IF FOUND AND v_aberta.tipo = v_tipo THEN
    IF v_aberta.responsavel_id IS DISTINCT FROM v_resp THEN
      UPDATE tarefas SET responsavel_id = v_resp WHERE id = v_aberta.id;
    END IF;
  ELSE
    IF FOUND THEN
      UPDATE tarefas SET status = CASE
          WHEN v_tipo IS NOT NULL AND array_position(v_ordem, v_tipo) > array_position(v_ordem, v_aberta.tipo)
          THEN 'concluida'::status_tarefa
          WHEN v_tipo IS NULL AND i.situacao IN ('pagamento_solicitado', 'concluido') AND NOT i.arquivado
          THEN 'concluida'::status_tarefa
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_tipo_usuario()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE papel WHEN 'gestor' THEN 'gestor' WHEN 'planejamento' THEN 'planejamento' WHEN 'freelance' THEN 'freelancer' ELSE 'produtor' END
  FROM usuarios WHERE id = auth.uid() AND ativo
$function$;

CREATE OR REPLACE FUNCTION public.fn_ultimo_valor_orcado()
 RETURNS TABLE(catalogo_item_id bigint, valor_total numeric, valor_unitario numeric, quantidade numeric, frequencia numeric, quantidade_final numeric, situacao situacao_valor, fornecedor_nome text, evento_nome text, data_evento date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    AND pi.situacao IN ('orcado', 'aprovado', 'contratado', 'pagamento_solicitado', 'concluido')
    AND NOT pi.arquivado
    AND fn_ve_valores()   -- migration 42
    AND fn_valor_item(pi.id, pi.quantidade, pi.frequencia, pi.valor_unitario) > 0
  ORDER BY pi.catalogo_item_id, e.data_evento DESC, pi.atualizado_em DESC
$function$;

CREATE OR REPLACE FUNCTION public.fn_valor_item(p_id bigint, p_qtd numeric, p_freq numeric, p_unit numeric)
 RETURNS numeric
 LANGUAGE sql
 STABLE
AS $function$
  SELECT coalesce(mr.valor, coalesce(mr.quantidade, p_qtd) * p_freq * p_unit)::NUMERIC(14,2)
  FROM (SELECT 1) x LEFT JOIN v_memoria_resultado mr ON mr.planilha_item_id = p_id
$function$;

CREATE OR REPLACE FUNCTION public.fn_ve_anexo(p_evento bigint, p_entidade text, p_tipo text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT fn_acesso_evento(p_evento) AND (p_entidade <> 'planilha_item' OR p_tipo = 'foto' OR fn_ve_valores()) $function$;

CREATE OR REPLACE FUNCTION public.fn_ve_valores()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT coalesce(fn_tipo_usuario() <> 'freelancer', false) $function$;

CREATE OR REPLACE FUNCTION public.fn_vigia_fato(p_chave text, p_tipo text, p_gravidade text, p_texto text, p_sugerir boolean DEFAULT false, p_prioridade integer DEFAULT NULL::integer, p_item bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT jsonb_strip_nulls(jsonb_build_object(
    'chave', p_chave, 'tipo', p_tipo, 'gravidade', p_gravidade, 'texto', p_texto,
    'sugerir', p_sugerir, 'prioridade', p_prioridade, 'planilha_item_id', p_item))
$function$;

CREATE OR REPLACE FUNCTION public.fn_vigia_fatos(p_dias integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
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
END $function$;

CREATE OR REPLACE FUNCTION public.fn_vigia_lista(p_nomes text[], p_max integer DEFAULT 4)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT array_to_string(p_nomes[1:p_max], ', ')
         || CASE WHEN cardinality(p_nomes) > p_max THEN format(' +%s', cardinality(p_nomes) - p_max) ELSE '' END
$function$;

CREATE OR REPLACE FUNCTION public.fn_vigia_registrar(p_saida jsonb, p_modelo text DEFAULT NULL::text, p_tokens_entrada integer DEFAULT NULL::integer, p_tokens_saida integer DEFAULT NULL::integer, p_erro text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
END $function$;
