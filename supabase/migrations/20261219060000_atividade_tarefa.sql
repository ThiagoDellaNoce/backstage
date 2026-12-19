-- Migration 38 · Atividade avulsa do cronograma vira tarefa (item 7 da lista do Della, 19/12/2026)
-- Ex.: "Limpeza pré do espaço", "Criação de material gráfico". Ao criar a atividade escolhe-se o responsável (só gente da equipe)
-- e nasce uma tarefa manual com prazo de 2 dias. Atividades que já existem ganham um botão "Criar tarefa".
-- Ligação: concluir a tarefa marca a atividade (✓ no cronograma); apagar a atividade cancela a tarefa aberta;
-- renomear a atividade muda o título da tarefa; o responsável pode ser trocado pelo cronograma.
-- Só acrescenta: coluna nova em tarefas, duas funções e um gatilho em cronograma_linhas.

ALTER TABLE tarefas ADD COLUMN cronograma_linha_id BIGINT REFERENCES cronograma_linhas(id) ON DELETE SET NULL;
CREATE INDEX tarefas_cronograma_linha_idx ON tarefas (cronograma_linha_id) WHERE cronograma_linha_id IS NOT NULL;
-- nunca duas tarefas abertas para a mesma atividade
CREATE UNIQUE INDEX tarefas_atividade_aberta_un ON tarefas (cronograma_linha_id) WHERE status = 'aberta' AND cronograma_linha_id IS NOT NULL;

-- Confere a atividade e o responsável. Devolve a linha.
CREATE OR REPLACE FUNCTION fn_atividade_conferir(p_linha BIGINT, p_responsavel UUID) RETURNS cronograma_linhas
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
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
END $$;

-- Cria a tarefa da atividade: manual, prazo hoje + 2, título = nome da atividade.
CREATE OR REPLACE FUNCTION fn_atividade_tarefa(p_linha BIGINT, p_responsavel UUID) RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
END $$;

-- Troca o responsável da tarefa aberta pelo cronograma (quem edita o cronograma pode).
CREATE OR REPLACE FUNCTION fn_atividade_responsavel(p_linha BIGINT, p_responsavel UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM fn_atividade_conferir(p_linha, p_responsavel);
  PERFORM set_config('backstage.tarefa_sistema', '1', true);
  UPDATE tarefas SET responsavel_id = p_responsavel WHERE cronograma_linha_id = p_linha AND status = 'aberta';
  IF NOT FOUND THEN
    PERFORM set_config('backstage.tarefa_sistema', '', true);
    RAISE EXCEPTION 'Esta atividade não tem tarefa aberta.' USING ERRCODE = 'P0001';
  END IF;
  PERFORM set_config('backstage.tarefa_sistema', '', true);
END $$;

-- Renomear a atividade muda o título da tarefa aberta; apagar a atividade cancela a tarefa aberta.
CREATE OR REPLACE FUNCTION fn_atividade_sync() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
END $$;

CREATE TRIGGER trg_atividade_sync
  BEFORE DELETE OR UPDATE OF titulo ON cronograma_linhas
  FOR EACH ROW EXECUTE FUNCTION fn_atividade_sync();

REVOKE ALL ON FUNCTION fn_atividade_conferir(BIGINT, UUID), fn_atividade_tarefa(BIGINT, UUID), fn_atividade_responsavel(BIGINT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_atividade_tarefa(BIGINT, UUID), fn_atividade_responsavel(BIGINT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION fn_atividade_conferir(BIGINT, UUID) TO authenticated;
