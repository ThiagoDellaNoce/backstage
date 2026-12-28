-- Mão de obra: a tarefa do dia seguinte nasce às 16h de Brasília (19h UTC), não às 6h. Pedido do Della, 28/12/2026.
-- Mesmo nome de agendamento: o pg_cron troca o horário do que já existe. Num Postgres local sem pg_cron, não faz nada.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    EXECUTE $c$SELECT cron.schedule('mao-de-obra-diaria', '0 19 * * *', 'SELECT public.fn_mao_obra_tarefas()')$c$;
  END IF;
END $$;
