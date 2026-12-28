-- Mão de obra: cada quadro (carregador, segurança, brigadista, limpeza, barman) pode ter um responsável, alguém da equipe do evento.
-- A tarefa das 16h vai para ele; os quadros sem responsável seguem com o Planejamento. Pedido do Della, 28/12/2026.
-- Uma tarefa por pessoa, com os quadros dela no título.

CREATE TABLE mao_obra_responsaveis (
  evento_id   BIGINT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  quadro      TEXT   NOT NULL CHECK (quadro IN ('carregador', 'seguranca', 'brigadista', 'limpeza', 'barman')),
  usuario_id  UUID   NOT NULL,
  PRIMARY KEY (evento_id, quadro),
  FOREIGN KEY (evento_id, usuario_id) REFERENCES evento_equipe (evento_id, usuario_id) ON DELETE CASCADE   -- saiu da equipe, volta para o Planejamento
);
CREATE INDEX mao_obra_responsaveis_equipe ON mao_obra_responsaveis (evento_id, usuario_id);
COMMENT ON TABLE mao_obra_responsaveis IS 'Mão de obra: quem define as pessoas de cada quadro no evento (sem linha = Planejamento)';
CREATE TRIGGER trg_hist_mao_obra_responsaveis AFTER INSERT OR UPDATE OR DELETE ON mao_obra_responsaveis FOR EACH ROW EXECUTE FUNCTION fn_historico();

-- A equipe lê; escolhe quem pode criar tarefa (todos menos o freelancer)
ALTER TABLE mao_obra_responsaveis ENABLE ROW LEVEL SECURITY;
CREATE POLICY ver ON mao_obra_responsaveis FOR SELECT USING (fn_acesso_evento(evento_id));
CREATE POLICY criar ON mao_obra_responsaveis FOR INSERT WITH CHECK (fn_acesso_evento(evento_id) AND fn_tipo_usuario() <> 'freelancer');
CREATE POLICY mudar ON mao_obra_responsaveis FOR UPDATE USING (fn_acesso_evento(evento_id) AND fn_tipo_usuario() <> 'freelancer')
  WITH CHECK (fn_acesso_evento(evento_id) AND fn_tipo_usuario() <> 'freelancer');
CREATE POLICY tirar ON mao_obra_responsaveis FOR DELETE USING (fn_acesso_evento(evento_id) AND fn_tipo_usuario() <> 'freelancer');
REVOKE ALL ON mao_obra_responsaveis FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON mao_obra_responsaveis TO authenticated;

-- Agora pode haver mais de uma tarefa por evento e dia (uma por pessoa)
DROP INDEX tarefas_mao_obra_un;
CREATE INDEX tarefas_mao_obra ON tarefas (evento_id, mao_obra_data) WHERE mao_obra_data IS NOT NULL;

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
END $$;
