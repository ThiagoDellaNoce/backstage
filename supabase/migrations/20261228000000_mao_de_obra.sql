-- =====================================================================
-- Backstage · migration 43 (28/12/2026)
-- Mão de obra: quantas pessoas de cada fornecedor em cada dia (D-x), em 5 quadros:
-- carregador, segurança, brigadista, limpeza e barman.
--
-- Cada linha do quadro É um item da Planilha de trabalho (categoria Staff). Por isso fornecedor, valor unitário,
-- situação, tarefas (Negociar → Aprovar → Contratar → Pagamento), travas e permissões são os de sempre, e o
-- valor final aparece na planilha sozinho:
--   quantidade do item = soma das pessoas de todos os dias (diárias)   ·   valor = quantidade × valor unitário
-- Item de Staff sem nenhum dia marcado continua como era: quantidade e valor digitados.
--
-- Todo dia, às 6h, nasce a tarefa "Defina a mão de obra de amanhã" dos eventos com a tela ligada (pg_cron).
-- Só acrescenta: nenhuma coluna muda nas tabelas que já existem (tarefas e catalogo_itens ganham uma cada).
-- =====================================================================

-- ---------- 1. Os 5 itens do catálogo ----------
ALTER TABLE catalogo_itens ADD COLUMN mao_obra TEXT
  CHECK (mao_obra IN ('carregador', 'seguranca', 'brigadista', 'limpeza', 'barman'));
CREATE UNIQUE INDEX catalogo_itens_mao_obra_un ON catalogo_itens (empresa_id, mao_obra) WHERE mao_obra IS NOT NULL;
COMMENT ON COLUMN catalogo_itens.mao_obra IS 'Quadro da aba Mão de obra que este item alimenta (um item por quadro)';

CREATE FUNCTION fn_mao_obra_catalogo(p_empresa BIGINT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
END $$;
REVOKE ALL ON FUNCTION fn_mao_obra_catalogo(BIGINT) FROM PUBLIC, anon, authenticated;
SELECT fn_mao_obra_catalogo(id) FROM empresas;

-- ---------- 2. Pessoas por dia ----------
CREATE TABLE mao_obra_dias (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  evento_id         BIGINT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  planilha_item_id  BIGINT NOT NULL REFERENCES planilha_itens(id) ON DELETE CASCADE,
  dia_relativo      INT NOT NULL,                              -- D-3 = -3 · dia do evento = 0
  quantidade        INT NOT NULL CHECK (quantidade > 0),       -- célula vazia = sem linha
  UNIQUE (planilha_item_id, dia_relativo)
);
CREATE INDEX mao_obra_dias_evento ON mao_obra_dias (evento_id, dia_relativo);
COMMENT ON TABLE mao_obra_dias IS 'Mão de obra: pessoas de um fornecedor (item da planilha) em cada dia do evento';

-- O evento vem do item, e só item de mão de obra entra. No 1º dia marcado a frequência volta a 1:
-- os dias já estão na soma (item antigo digitado como "10 pessoas × 3 diárias").
CREATE FUNCTION fn_mao_obra_dia() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT pi.evento_id INTO NEW.evento_id
    FROM planilha_itens pi JOIN catalogo_itens c ON c.id = pi.catalogo_item_id
   WHERE pi.id = NEW.planilha_item_id AND c.mao_obra IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Este item da planilha não é de mão de obra.' USING ERRCODE = 'P0001'; END IF;
  RETURN NEW;
END $$;
CREATE FUNCTION fn_mao_obra_frequencia() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR (fn_acesso_evento(NEW.evento_id) AND fn_ve_valores()) THEN
    UPDATE planilha_itens SET frequencia = 1 WHERE id = NEW.planilha_item_id AND frequencia <> 1;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION fn_mao_obra_dia(), fn_mao_obra_frequencia() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_mao_obra_dia BEFORE INSERT OR UPDATE ON mao_obra_dias FOR EACH ROW EXECUTE FUNCTION fn_mao_obra_dia();
CREATE TRIGGER trg_mao_obra_frequencia AFTER INSERT ON mao_obra_dias FOR EACH ROW EXECUTE FUNCTION fn_mao_obra_frequencia();
-- mesmas regras das memórias: item aprovado só a gestão mexe; conta como alteração do item; vai para o Histórico
CREATE TRIGGER trg_trava_aprovado BEFORE INSERT OR UPDATE OR DELETE ON mao_obra_dias FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado();
CREATE TRIGGER trg_alteracao_mao_obra_dias AFTER INSERT OR UPDATE OR DELETE ON mao_obra_dias FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao();
CREATE TRIGGER trg_hist_mao_obra_dias AFTER INSERT OR UPDATE OR DELETE ON mao_obra_dias FOR EACH ROW EXECUTE FUNCTION fn_historico();

-- Sem valor em R$ aqui: toda a equipe marca (como as medidas das memórias e o cronograma)
ALTER TABLE mao_obra_dias ENABLE ROW LEVEL SECURITY;
CREATE POLICY acesso_evento ON mao_obra_dias FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
REVOKE ALL ON mao_obra_dias FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON mao_obra_dias TO authenticated;

-- ---------- 3. A soma sobe para a planilha ----------
CREATE OR REPLACE VIEW v_memoria_resultado WITH (security_invoker = true) AS
SELECT planilha_item_id, sum(m2) AS quantidade, sum(valor_total) AS valor FROM mem_com_visual GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(m2), sum(total) FROM mem_forracao GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(quantidade), sum(total) FROM mem_cenografia GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(area_m2), sum(valor) FROM mem_piso_fechamento GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(tendas_m2), sum(valor_final) FROM mem_gradil_tenda GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(total), sum(valor_total) FROM mem_banheiro GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(quantidade), NULL FROM mem_barricada GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(metros_totais), NULL FROM mem_painel_led GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(mesas + cadeiras), NULL FROM mem_mesas_cadeiras GROUP BY 1
UNION ALL SELECT planilha_item_id, sum(quantidade), NULL FROM mem_mobilia GROUP BY 1
UNION ALL SELECT d.planilha_item_id, sum(d.quantidade)::NUMERIC, sum(d.quantidade * pi.valor_unitario)
  FROM mao_obra_dias d JOIN planilha_itens pi ON pi.id = d.planilha_item_id GROUP BY 1;

-- ---------- 4. Tarefa do dia ----------
ALTER TABLE tarefas ADD COLUMN mao_obra_data DATE;
COMMENT ON COLUMN tarefas.mao_obra_data IS 'Só na tarefa diária da Mão de obra: o dia cuja quantidade precisa ser definida';
CREATE UNIQUE INDEX tarefas_mao_obra_un ON tarefas (evento_id, mao_obra_data) WHERE mao_obra_data IS NOT NULL;

-- A visão das tarefas (e a do freelancer) ganha a coluna no fim; o resto é igual à migration 31
CREATE OR REPLACE VIEW v_tarefas WITH (security_invoker = true) AS
SELECT
  t.id, t.empresa_id, t.evento_id, t.planilha_item_id, t.ponto_id, t.tipo, t.titulo, t.descricao, t.responsavel_id, t.prazo, t.status,
  t.criado_por, t.criado_em, t.atualizado_em, t.concluida_por, t.concluida_em, t.frete_fase,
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
  fr.avulsos        AS frete_avulsos,
  t.mao_obra_data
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
CREATE OR REPLACE VIEW r_v_tarefas WITH (security_invoker = true) AS SELECT * FROM fn_r_v_tarefas();

-- Uma tarefa por evento, para o dia seguinte. Período: de D-7 até 2 dias depois do evento (o da tela), esticado pelos dias marcados.
-- Fica com o Planejamento (responsável vazio: todos do papel veem e qualquer um conclui). Decisão do Della, 28/12/2026.
CREATE FUNCTION fn_mao_obra_tarefas() RETURNS INT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
         format('Defina a mão de obra de amanhã (%s · %s) no evento %s', x.dx, to_char(v_amanha, 'DD/MM'), e.nome),
         'Confira na aba Mão de obra quantas pessoas vão amanhã, por fornecedor: carregador, segurança, brigadista, limpeza e barman. Conclua quando estiver certo.',
         NULL,
         fn_hoje(), v_amanha
    FROM eventos e
    JOIN evento_modulos m ON m.evento_id = e.id AND m.modulo = 'mao_de_obra' AND m.ativo
    LEFT JOIN LATERAL (SELECT min(dia_relativo) AS de, max(dia_relativo) AS ate FROM mao_obra_dias d WHERE d.evento_id = e.id) d ON true
    CROSS JOIN LATERAL (SELECT v_amanha - e.data_evento AS dia) r
    CROSS JOIN LATERAL (SELECT CASE WHEN r.dia = 0 THEN 'dia do evento' WHEN r.dia < 0 THEN 'D' || r.dia ELSE 'D+' || r.dia END AS dx) x
   WHERE e.status NOT IN ('encerrado', 'cancelado')
     AND r.dia BETWEEN least(-7, d.de) AND greatest(coalesce(e.data_fim, e.data_evento) - e.data_evento + 2, d.ate)
  ON CONFLICT (evento_id, mao_obra_data) WHERE mao_obra_data IS NOT NULL DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('backstage.tarefa_sistema', '', true);
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION fn_mao_obra_tarefas() FROM PUBLIC, anon, authenticated;

-- Todo dia às 6h de Brasília (9h UTC). Num Postgres local sem pg_cron, só não agenda.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    EXECUTE $c$SELECT cron.schedule('mao-de-obra-diaria', '0 9 * * *', 'SELECT public.fn_mao_obra_tarefas()')$c$;
  END IF;
END $$;

-- ---------- 5. A tela no checklist (ligada nos eventos que já existem, como a Lista de frete) ----------
UPDATE modulos SET disponivel = true WHERE codigo = 'mao_de_obra';
INSERT INTO evento_modulos (evento_id, modulo, ativo) SELECT id, 'mao_de_obra', true FROM eventos
ON CONFLICT (evento_id, modulo) DO NOTHING;
