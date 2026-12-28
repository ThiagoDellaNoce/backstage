-- Mão de obra: a grade e a tarefa diária vão até D+3 (3 dias depois do fim do evento). Pedido do Della, 28/12/2026.
-- Igual à função da migration 43; só muda o último dia (+ 2 → + 3).
CREATE OR REPLACE FUNCTION fn_mao_obra_tarefas() RETURNS INT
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
     AND r.dia BETWEEN least(-7, d.de) AND greatest(coalesce(e.data_fim, e.data_evento) - e.data_evento + 3, d.ate)
  ON CONFLICT (evento_id, mao_obra_data) WHERE mao_obra_data IS NOT NULL DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('backstage.tarefa_sistema', '', true);
  RETURN n;
END $$;
