-- =====================================================================
-- Backstage · migration 40 (20/12/2026)
-- Encerrar o evento conclui TODAS as tarefas em aberto dele, sem exceção
-- (manuais, automáticas da planilha, do artístico e do frete). Pedido do Della.
--
-- O gatilho roda antes do trg_frete_tarefa (ordem alfabética), então a tarefa do frete
-- também fica "concluída" em vez de "cancelada". Voltar o evento para outro status
-- não reabre nada. Só acrescenta: nenhuma função existente muda.
-- =====================================================================

CREATE OR REPLACE FUNCTION fn_evento_encerrado_tarefas() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'encerrado' AND OLD.status IS DISTINCT FROM 'encerrado' THEN
    PERFORM set_config('backstage.tarefa_sistema', '1', true);
    PERFORM set_config('backstage.tarefa_motivo', 'O evento foi encerrado.', true);
    UPDATE tarefas SET status = 'concluida' WHERE evento_id = NEW.id AND status = 'aberta';
    PERFORM set_config('backstage.tarefa_sistema', '', true);
    PERFORM set_config('backstage.tarefa_motivo', '', true);
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION fn_evento_encerrado_tarefas() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_evento_encerrado AFTER UPDATE OF status ON eventos
  FOR EACH ROW EXECUTE FUNCTION fn_evento_encerrado_tarefas();

-- Eventos que já estão encerrados: conclui o que ficou aberto
DO $$
BEGIN
  PERFORM set_config('backstage.tarefa_sistema', '1', true);
  PERFORM set_config('backstage.tarefa_motivo', 'O evento foi encerrado.', true);
  UPDATE tarefas t SET status = 'concluida'
    FROM eventos e
   WHERE e.id = t.evento_id AND e.status = 'encerrado' AND t.status = 'aberta';
  PERFORM set_config('backstage.tarefa_sistema', '', true);
  PERFORM set_config('backstage.tarefa_motivo', '', true);
END $$;
