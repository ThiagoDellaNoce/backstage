-- Migration 37 · Importar planilha: banheiros com preço (19/12/2026)
-- A aba BANHEIROS da planilha não tem preço; sem preço a memória somava R$ 0 e o item perdia o valor.
-- Agora a importação manda o valor unitário da linha da planilha para valor_unit_normal e valor_unit_pne.
-- Só muda o INSERT de mem_banheiro dentro de fn_importar_planilha (migration 36).

CREATE OR REPLACE FUNCTION public.fn_importar_planilha(
  p_evento JSONB, p_modulos TEXT[], p_equipe JSONB, p_criar_tarefas BOOLEAN,
  p_catalogo JSONB, p_itens JSONB, p_setores JSONB, p_memorias JSONB, p_cronograma JSONB)
 RETURNS BIGINT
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
