-- =====================================================================
-- Backstage · migration 15 (02/12/2026) · módulo de Tarefas, parte 2
-- Substitui o Asana. Especificação: docs/tarefas.md.
--
-- Tarefas manuais: qualquer pessoa da equipe cria (título, responsável, prazo,
-- evento e item opcionais). Sem efeito na planilha.
--
-- Tarefas automáticas: seguem a situação do item da planilha.
--   Sem valor / Estimado → NEGOCIAR   (Resp. do item; sem Resp. → quem criou o item)
--   Orçado               → APROVAR    (sem responsável: todos os gestores e planejamento)
--   Aprovado             → CONTRATAR  (Resp. do item)
--   Contratado           → PAGAMENTO  (Resp. do item); concluída = fim do ciclo
--   Cancelado / arquivado → tarefas abertas do item são canceladas
-- Mudou a situação na planilha: a tarefa aberta fecha (concluída se avançou,
-- cancelada se voltou) e abre a da etapa certa. Nunca há duas abertas por item.
-- Título e descrição das automáticas não são guardados: a visão v_tarefas monta
-- tudo com os dados atuais do item, então a tarefa acompanha a planilha sozinha.
-- Prazo padrão: 3 dias depois de criada (editável).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Planilha: quem criou o item (para a tarefa de item sem Resp.)
-- ---------------------------------------------------------------------
ALTER TABLE planilha_itens ADD COLUMN criado_por UUID REFERENCES usuarios(id);

-- Itens que já existem: o histórico sabe quem incluiu; senão, quem criou o evento
UPDATE planilha_itens pi SET criado_por = coalesce(
  (SELECT h.usuario_id FROM historico h
    WHERE h.tabela = 'planilha_itens' AND h.acao = 'INSERT' AND h.registro_id = pi.id::TEXT
    ORDER BY h.id LIMIT 1),
  (SELECT e.criado_por FROM eventos e WHERE e.id = pi.evento_id));

CREATE OR REPLACE FUNCTION fn_planilha_criado_por() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.criado_por := coalesce(auth.uid(), NEW.criado_por);
  ELSE
    NEW.criado_por := OLD.criado_por;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_planilha_criado_por BEFORE INSERT OR UPDATE ON planilha_itens
  FOR EACH ROW EXECUTE FUNCTION fn_planilha_criado_por();

-- ---------------------------------------------------------------------
-- 2. Situação "contratado": mesma trava do aprovado
--    • item aprovado/contratado: só gestor/planejamento mudam valor, situação, arquivam ou apagam;
--    • exceção: o produtor passa Aprovado ↔ Contratado (concluir a tarefa Contratar);
--    • só se chega a Contratado a partir de Aprovado (gestor/planejamento podem tudo).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_planilha_situacao() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_admin BOOLEAN := auth.uid() IS NULL OR fn_sou_admin();
  v_fechado BOOLEAN;
  v_so_contrato BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.situacao IN ('aprovado', 'contratado') AND NOT v_admin THEN
      RAISE EXCEPTION 'Item aprovado: só gestor e planejamento podem apagar.' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.situacao IN ('aprovado', 'contratado') AND NOT v_admin THEN
      RAISE EXCEPTION 'Só gestor e planejamento aprovam itens.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  v_fechado := OLD.situacao IN ('aprovado', 'contratado');
  v_so_contrato := OLD.situacao IN ('aprovado', 'contratado') AND NEW.situacao IN ('aprovado', 'contratado');

  IF v_fechado AND NOT v_admin AND (
       (NEW.situacao IS DISTINCT FROM OLD.situacao AND NOT v_so_contrato)
    OR NEW.quantidade IS DISTINCT FROM OLD.quantidade
    OR NEW.frequencia IS DISTINCT FROM OLD.frequencia OR NEW.valor_unitario IS DISTINCT FROM OLD.valor_unitario
    OR NEW.arquivado IS DISTINCT FROM OLD.arquivado) THEN
    RAISE EXCEPTION 'Item aprovado: só gestor e planejamento alteram valor ou situação.' USING ERRCODE = '42501';
  END IF;
  IF NEW.situacao = 'aprovado' AND OLD.situacao NOT IN ('aprovado', 'contratado') AND NOT v_admin THEN
    RAISE EXCEPTION 'Só gestor e planejamento aprovam itens.' USING ERRCODE = '42501';
  END IF;
  IF NEW.situacao = 'contratado' AND OLD.situacao NOT IN ('aprovado', 'contratado') AND NOT v_admin THEN
    RAISE EXCEPTION 'Só item aprovado pode ser contratado.' USING ERRCODE = '42501';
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
       EXISTS (SELECT 1 FROM planilha_itens WHERE id = v_item AND situacao IN ('aprovado', 'contratado'))
    OR (TG_OP = 'UPDATE' AND OLD.planilha_item_id <> NEW.planilha_item_id
        AND EXISTS (SELECT 1 FROM planilha_itens WHERE id = OLD.planilha_item_id AND situacao IN ('aprovado', 'contratado')))) THEN
    RAISE EXCEPTION 'Item aprovado: só gestor e planejamento alteram a memória de cálculo.' USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

-- Último valor orçado também olha itens contratados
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
    AND pi.situacao IN ('orcado', 'aprovado', 'contratado')
    AND NOT pi.arquivado
    AND fn_valor_item(pi.id, pi.quantidade, pi.frequencia, pi.valor_unitario) > 0
  ORDER BY pi.catalogo_item_id, e.data_evento DESC, pi.atualizado_em DESC
$$;

-- ---------------------------------------------------------------------
-- 3. Tabelas
-- ---------------------------------------------------------------------
CREATE TYPE tipo_tarefa   AS ENUM ('manual', 'negociar', 'aprovar', 'contratar', 'pagamento');
CREATE TYPE status_tarefa AS ENUM ('aberta', 'concluida', 'cancelada');

-- Data de hoje no horário de Brasília (prazos são datas)
CREATE OR REPLACE FUNCTION fn_hoje() RETURNS DATE
LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::DATE $$;

CREATE TABLE tarefas (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id        BIGINT NOT NULL REFERENCES empresas(id),
  evento_id         BIGINT REFERENCES eventos(id) ON DELETE CASCADE,          -- vazio = tarefa geral (só manual)
  planilha_item_id  BIGINT REFERENCES planilha_itens(id) ON DELETE CASCADE,   -- obrigatório nas automáticas
  ponto_id          BIGINT REFERENCES pontos_atencao(id) ON DELETE SET NULL,  -- tarefa ligada a um ponto de atenção
  tipo              tipo_tarefa NOT NULL DEFAULT 'manual',
  titulo            TEXT,            -- só manual (as automáticas têm o título montado na v_tarefas)
  descricao         TEXT,            -- manual: texto livre; automática: observação (ex.: motivo da devolução)
  responsavel_id    UUID REFERENCES usuarios(id),   -- vazio na Aprovar = gestores e planejamento
  prazo             DATE NOT NULL DEFAULT (fn_hoje() + 3),
  status            status_tarefa NOT NULL DEFAULT 'aberta',
  criado_por        UUID REFERENCES usuarios(id),
  criado_em         TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  concluida_por     UUID REFERENCES usuarios(id),
  concluida_em      TIMESTAMPTZ,
  CHECK (tipo <> 'manual' OR length(btrim(coalesce(titulo, ''))) > 0),
  CHECK (tipo = 'manual' OR (planilha_item_id IS NOT NULL AND evento_id IS NOT NULL))
);
CREATE INDEX tarefas_responsavel ON tarefas (responsavel_id, status, prazo);
CREATE INDEX tarefas_evento ON tarefas (evento_id, status);
CREATE INDEX tarefas_item ON tarefas (planilha_item_id);
CREATE UNIQUE INDEX tarefas_uma_automatica_aberta ON tarefas (planilha_item_id)
  WHERE tipo <> 'manual' AND status = 'aberta';

-- Atividade da tarefa: comentários das pessoas e registros do sistema
CREATE TABLE tarefas_atividade (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tarefa_id   BIGINT NOT NULL REFERENCES tarefas(id) ON DELETE CASCADE,
  usuario_id  UUID REFERENCES usuarios(id),
  sistema     BOOLEAN NOT NULL DEFAULT false,   -- true = registro automático (criada, planilha mudou…)
  texto       TEXT NOT NULL CHECK (length(btrim(texto)) > 0),
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tarefas_atividade_tarefa ON tarefas_atividade (tarefa_id, criado_em);

-- ---------------------------------------------------------------------
-- 4. Regras da tarefa (o que as pessoas podem mudar)
--    As automáticas só são criadas, concluídas e canceladas pelo sistema
--    (sincronização com a planilha); a pessoa muda o prazo e comenta.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_tarefa_sistema() RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$ SELECT coalesce(current_setting('backstage.tarefa_sistema', true), '') = '1' $$;

CREATE OR REPLACE FUNCTION fn_tarefa() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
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
END $$;
CREATE TRIGGER trg_tarefa BEFORE INSERT OR UPDATE OR DELETE ON tarefas
  FOR EACH ROW EXECUTE FUNCTION fn_tarefa();

-- Registra na atividade o que mudou nas tarefas (prazo, responsável, situação)
CREATE OR REPLACE FUNCTION fn_tarefa_registra() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
END $$;
CREATE TRIGGER trg_tarefa_registra AFTER INSERT OR UPDATE ON tarefas
  FOR EACH ROW EXECUTE FUNCTION fn_tarefa_registra();

-- Comentário: autor vem do login; registro do sistema não se altera (o RLS impede criar um falso)
CREATE OR REPLACE FUNCTION fn_tarefa_atividade() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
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
END $$;
CREATE TRIGGER trg_tarefa_atividade BEFORE INSERT OR UPDATE OR DELETE ON tarefas_atividade
  FOR EACH ROW EXECUTE FUNCTION fn_tarefa_atividade();

-- ---------------------------------------------------------------------
-- 5. Sincronização planilha → tarefas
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

  -- Etapa que o item pede agora
  v_tipo := CASE
    WHEN i.arquivado OR i.situacao = 'cancelado' THEN NULL
    WHEN i.situacao IN ('sem_valor', 'estimado') THEN 'negociar'
    WHEN i.situacao = 'orcado'     THEN 'aprovar'
    WHEN i.situacao = 'aprovado'   THEN 'contratar'
    WHEN i.situacao = 'contratado' THEN 'pagamento' END;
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
          THEN 'concluida'::status_tarefa ELSE 'cancelada'::status_tarefa END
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
REVOKE ALL ON FUNCTION fn_tarefas_sync(BIGINT, TEXT) FROM PUBLIC;

CREATE OR REPLACE FUNCTION fn_planilha_tarefas() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tarefa BIGINT;
  v_mud    TEXT[] := '{}';
BEGIN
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
END $$;
CREATE TRIGGER trg_planilha_tarefas AFTER INSERT OR UPDATE ON planilha_itens
  FOR EACH ROW EXECUTE FUNCTION fn_planilha_tarefas();

-- ---------------------------------------------------------------------
-- 6. Responder a tarefa (muda a planilha; a planilha muda a tarefa)
--    concluir: negociar → Orçado · aprovar → Aprovado · contratar → Contratado ·
--              pagamento e manual → só conclui
--    devolver: aprovar → item volta a Estimado e reabre Negociar com o motivo
--    cancelar_item: aprovar → item Cancelado
--    Roda com as permissões de quem chama: as travas da planilha continuam valendo
--    (ex.: só gestor/planejamento aprovam).
-- ---------------------------------------------------------------------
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
    v_sit := CASE t.tipo WHEN 'negociar' THEN 'orcado' WHEN 'aprovar' THEN 'aprovado' WHEN 'contratar' THEN 'contratado' END;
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
    -- pagamento ou manual: só conclui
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
REVOKE ALL ON FUNCTION fn_tarefa_responder(BIGINT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_tarefa_responder(BIGINT, TEXT, TEXT) TO authenticated;

-- ---------------------------------------------------------------------
-- 7. Visão: título e descrição montados com os dados atuais do item
-- ---------------------------------------------------------------------
CREATE VIEW v_tarefas WITH (security_invoker = true) AS
SELECT
  t.*,
  CASE t.tipo
    WHEN 'manual'    THEN t.titulo
    WHEN 'negociar'  THEN format('Negocie o item %s no evento %s', c.nome, e.nome)
    WHEN 'aprovar'   THEN format('Aprove o item %s no evento %s', c.nome, e.nome)
    WHEN 'contratar' THEN format('Contrate o item %s no evento %s', c.nome, e.nome)
    WHEN 'pagamento' THEN format('Gere a solicitação de pagamento do item %s no evento %s', c.nome, e.nome)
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
  (SELECT count(*) FROM tarefas_atividade a WHERE a.tarefa_id = t.id AND NOT a.sistema) AS comentarios
FROM tarefas t
LEFT JOIN eventos e         ON e.id = t.evento_id
LEFT JOIN usuarios u        ON u.id = t.responsavel_id
LEFT JOIN usuarios cr       ON cr.id = t.criado_por
LEFT JOIN planilha_itens pi ON pi.id = t.planilha_item_id
LEFT JOIN usuarios ir       ON ir.id = pi.responsavel_id
LEFT JOIN catalogo_itens c  ON c.id = pi.catalogo_item_id
LEFT JOIN categorias cat    ON cat.id = c.categoria_id
LEFT JOIN fornecedores f    ON f.id = pi.fornecedor_id
LEFT JOIN v_memoria_resultado mr ON mr.planilha_item_id = pi.id;

GRANT SELECT ON v_tarefas TO authenticated;

-- ---------------------------------------------------------------------
-- 8. Permissões
--   Ver: tarefas dos eventos em que a pessoa está (admin vê todos);
--        tarefa geral (sem evento): quem criou, o responsável e gestor/planejamento.
--   Criar: manual, em evento que a pessoa acessa (ou geral).
--   Alterar: mesmas linhas que vê (o gatilho fn_tarefa diz o quê).
--   Apagar: só manual, por quem criou ou gestor/planejamento.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_acesso_tarefa(p_evento BIGINT, p_empresa BIGINT, p_criado UUID, p_resp UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN p_evento IS NOT NULL THEN fn_acesso_evento(p_evento)
              ELSE p_empresa = fn_minha_empresa() AND (fn_sou_admin() OR auth.uid() IN (p_criado, p_resp)) END
$$;

ALTER TABLE tarefas ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler    ON tarefas FOR SELECT USING (fn_acesso_tarefa(evento_id, empresa_id, criado_por, responsavel_id));
CREATE POLICY criar  ON tarefas FOR INSERT WITH CHECK (tipo = 'manual' AND fn_acesso_tarefa(evento_id, empresa_id, auth.uid(), responsavel_id));
CREATE POLICY editar ON tarefas FOR UPDATE
  USING (fn_acesso_tarefa(evento_id, empresa_id, criado_por, responsavel_id))
  WITH CHECK (fn_acesso_tarefa(evento_id, empresa_id, criado_por, responsavel_id));
CREATE POLICY apagar ON tarefas FOR DELETE
  USING (tipo = 'manual' AND fn_acesso_tarefa(evento_id, empresa_id, criado_por, responsavel_id)
         AND (criado_por = auth.uid() OR fn_sou_admin()));

ALTER TABLE tarefas_atividade ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON tarefas_atividade FOR SELECT
  USING (EXISTS (SELECT 1 FROM tarefas t WHERE t.id = tarefa_id));            -- vale o RLS da tarefa
CREATE POLICY criar ON tarefas_atividade FOR INSERT
  WITH CHECK (NOT sistema AND EXISTS (SELECT 1 FROM tarefas t WHERE t.id = tarefa_id));
CREATE POLICY editar ON tarefas_atividade FOR UPDATE
  USING (usuario_id = auth.uid() AND NOT sistema) WITH CHECK (usuario_id = auth.uid());
CREATE POLICY apagar ON tarefas_atividade FOR DELETE
  USING (NOT sistema AND (usuario_id = auth.uid() OR fn_sou_admin()));

GRANT SELECT, INSERT, UPDATE, DELETE ON tarefas, tarefas_atividade TO authenticated;

-- Histórico (migration 7)
CREATE TRIGGER trg_hist_tarefas AFTER INSERT OR UPDATE OR DELETE ON tarefas
  FOR EACH ROW EXECUTE FUNCTION fn_historico();

-- ---------------------------------------------------------------------
-- 9. Itens que já existem: abre as tarefas dos eventos em andamento
-- ---------------------------------------------------------------------
SELECT fn_tarefas_sync(pi.id)
  FROM planilha_itens pi JOIN eventos e ON e.id = pi.evento_id
 WHERE e.status NOT IN ('encerrado', 'cancelado') AND NOT pi.arquivado;
