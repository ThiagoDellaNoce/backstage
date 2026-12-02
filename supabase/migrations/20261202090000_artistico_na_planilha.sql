-- =====================================================================
-- Backstage · migration 23 (02/12/2026)
-- Custos do artista viram itens da Planilha de trabalho (categoria
-- "Artístico"). A aba Artístico é a memória deles: lá se edita; na
-- planilha só se vê. Cada atração nasce com 6 itens: Hotel, Van, Ônibus,
-- Aérea, Cachê e Diária de alimentação, com o ciclo normal de tarefas
-- (Negociar → Aprovar → Contratar → Pagamento).
-- As tarefas vão para o produtor de logística da equipe do evento; sem
-- ele, ficam com o Planejamento (responsável vazio, todos do papel veem).
-- "Não necessário" na aba Artístico = situação Cancelado.
-- Rode depois da 22.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Catálogo: categoria Artístico e os 6 itens (marcados por código)
-- ---------------------------------------------------------------------
ALTER TABLE catalogo_itens ADD COLUMN IF NOT EXISTS artistico TEXT
  CHECK (artistico IN ('hotel', 'van', 'onibus', 'aerea', 'cache', 'alimentacao'));
CREATE UNIQUE INDEX IF NOT EXISTS catalogo_itens_artistico_un ON catalogo_itens (empresa_id, artistico) WHERE artistico IS NOT NULL;

CREATE OR REPLACE FUNCTION fn_artistico_catalogo(p_empresa BIGINT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
END $$;
REVOKE ALL ON FUNCTION fn_artistico_catalogo(BIGINT) FROM PUBLIC, anon, authenticated;

SELECT fn_artistico_catalogo(id) FROM empresas;

-- ---------------------------------------------------------------------
-- 2. Item da planilha ligado à atração
-- ---------------------------------------------------------------------
ALTER TABLE planilha_itens ADD COLUMN IF NOT EXISTS atracao_id BIGINT REFERENCES atracoes(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS planilha_itens_atracao_idx ON planilha_itens (atracao_id) WHERE atracao_id IS NOT NULL;

-- Produtor de logística do evento (o primeiro em ordem alfabética, se houver mais de um)
CREATE OR REPLACE FUNCTION fn_logistica_evento(p_evento BIGINT) RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT eq.usuario_id FROM evento_equipe eq JOIN usuarios u ON u.id = eq.usuario_id
   WHERE eq.evento_id = p_evento AND eq.papel = 'produtor_logistica' AND u.ativo
   ORDER BY u.nome, u.id LIMIT 1
$$;

-- Cria os itens que faltam de uma atração
CREATE OR REPLACE FUNCTION fn_atracao_criar_itens(p_atracao BIGINT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
END $$;
REVOKE ALL ON FUNCTION fn_atracao_criar_itens(BIGINT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION fn_atracao_itens() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM fn_atracao_criar_itens(NEW.id);
  ELSIF NEW.nome IS DISTINCT FROM OLD.nome THEN
    UPDATE planilha_itens SET descritivo = NEW.nome WHERE atracao_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_atracao_itens ON atracoes;
CREATE TRIGGER trg_atracao_itens AFTER INSERT OR UPDATE OF nome ON atracoes
  FOR EACH ROW EXECUTE FUNCTION fn_atracao_itens();

-- Mudou a equipe: os itens artísticos (e as tarefas abertas) passam para o produtor de logística
CREATE OR REPLACE FUNCTION fn_equipe_logistica() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
END $$;
DROP TRIGGER IF EXISTS trg_equipe_logistica ON evento_equipe;
CREATE TRIGGER trg_equipe_logistica AFTER INSERT OR UPDATE OR DELETE ON evento_equipe
  FOR EACH ROW EXECUTE FUNCTION fn_equipe_logistica();

-- ---------------------------------------------------------------------
-- 3. Tarefas: item artístico sem produtor de logística → Planejamento
--    (responsável vazio; não cai para quem criou o item)
-- ---------------------------------------------------------------------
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
END $$;

-- Título com o nome do artista: "Negocie o item Hotel · Banda X no evento Y"
CREATE OR REPLACE VIEW v_tarefas WITH (security_invoker = true) AS
SELECT
  t.*,
  CASE t.tipo
    WHEN 'manual'    THEN t.titulo
    WHEN 'negociar'  THEN format('Negocie o item %s no evento %s', c.nome || coalesce(' · ' || at.nome, ''), e.nome)
    WHEN 'aprovar'   THEN format('Aprove o item %s no evento %s', c.nome || coalesce(' · ' || at.nome, ''), e.nome)
    WHEN 'contratar' THEN format('Contrate o item %s no evento %s', c.nome || coalesce(' · ' || at.nome, ''), e.nome)
    WHEN 'pagamento' THEN format('Gere a solicitação de pagamento do item %s no evento %s', c.nome || coalesce(' · ' || at.nome, ''), e.nome)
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
  at.nome           AS atracao_nome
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
LEFT JOIN atracoes at       ON at.id = pi.atracao_id;

-- v_planilha ganha atracao_id (e criado_por) — recriada com pi.*
DROP VIEW v_planilha;
CREATE VIEW v_planilha WITH (security_invoker = true) AS
SELECT
  pi.*,
  c.nome  AS item_nome,
  cat.id  AS categoria_id,
  cat.nome AS categoria_nome,
  cat.ordem AS categoria_ordem,
  coalesce(mr.quantidade, pi.quantidade) AS quantidade_final,
  t.valor_total,
  (pi.fornecedor_nome IS NOT NULL AND pi.fornecedor_id IS NULL) AS fornecedor_sem_cadastro,
  CASE WHEN pi.situacao = 'estimado' THEN t.valor_total ELSE pi.valor_estimado END AS valor_estimado_ref,
  c.artistico
FROM planilha_itens pi
JOIN catalogo_itens c ON c.id = pi.catalogo_item_id
JOIN categorias cat   ON cat.id = c.categoria_id
LEFT JOIN v_memoria_resultado mr ON mr.planilha_item_id = pi.id
CROSS JOIN LATERAL (
  SELECT coalesce(mr.valor, coalesce(mr.quantidade, pi.quantidade) * pi.frequencia * pi.valor_unitario)::NUMERIC(14,2) AS valor_total
) t
WHERE NOT pi.arquivado;
GRANT SELECT ON v_planilha TO authenticated;

-- ---------------------------------------------------------------------
-- 4. Atrações que já existem: ganham os itens; custos lançados em
--    "Cachê e alimentação" (atracao_custos) passam para Cachê e Diária
--    de alimentação. A tabela atracao_custos deixa de ser usada.
-- ---------------------------------------------------------------------
SELECT fn_atracao_criar_itens(id) FROM atracoes;

UPDATE planilha_itens pi
   SET quantidade = x.qtd, valor_unitario = x.unit, situacao = 'estimado'
  FROM (
    SELECT ac.atracao_id, CASE ac.tipo WHEN 'cache' THEN 'cache' ELSE 'alimentacao' END AS cod,
           CASE WHEN count(*) = 1 THEN max(ac.quantidade) ELSE 1 END AS qtd,
           CASE WHEN count(*) = 1 THEN max(ac.valor_unit) ELSE sum(ac.valor_total) END AS unit
      FROM atracao_custos ac WHERE ac.tipo IN ('cache', 'alimentacao')
     GROUP BY ac.atracao_id, CASE ac.tipo WHEN 'cache' THEN 'cache' ELSE 'alimentacao' END
  ) x, catalogo_itens c
 WHERE pi.atracao_id = x.atracao_id AND c.id = pi.catalogo_item_id AND c.artistico = x.cod
   AND pi.situacao = 'sem_valor' AND x.unit > 0;

COMMENT ON TABLE atracao_custos IS 'Sem uso desde a migration 23: os custos do artista são itens da planilha (planilha_itens.atracao_id).';
