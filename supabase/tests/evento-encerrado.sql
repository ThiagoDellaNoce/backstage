-- Encerrar o evento conclui todas as tarefas abertas (migration 40). Rodar depois de stub + migrations + seed.
-- Della (planejamento) · Paulo (produtor_geral, membro comum)
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;
INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-000000000001','della@exp'),('00000000-0000-0000-0000-000000000002','paulo@exp');
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','della@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Paulo','paulo@exp','produtor_geral');
CREATE FUNCTION t_ok(p BOOLEAN) RETURNS TEXT LANGUAGE sql AS $$ SELECT CASE WHEN p THEN 'ok' ELSE 'FALHOU' END $$;
CREATE FUNCTION t_ev(p_nome TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT id FROM eventos WHERE nome = p_nome $$;
GRANT EXECUTE ON FUNCTION t_ok(BOOLEAN), t_ev(TEXT) TO authenticated;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES
  (1, 'Show A', fn_hoje() + 30, '00000000-0000-0000-0000-000000000001'),
  (1, 'Show B', fn_hoje() + 30, '00000000-0000-0000-0000-000000000001');
INSERT INTO evento_equipe SELECT id, '00000000-0000-0000-0000-000000000002', 'produtor_geral' FROM eventos;
INSERT INTO evento_modulos (evento_id, modulo, ativo) SELECT id, 'frete', true FROM eventos;
-- automáticas (Negociar) pela planilha, uma manual aberta e uma manual já cancelada, nos dois eventos
INSERT INTO planilha_itens (evento_id, catalogo_item_id, responsavel_id, quantidade, valor_unitario)
  SELECT e.id, c.id, '00000000-0000-0000-0000-000000000002', 1, 1500 FROM eventos e, catalogo_itens c WHERE c.nome IN ('Gerador', 'Seguranças');
INSERT INTO tarefas (evento_id, tipo, titulo, responsavel_id, prazo)
  SELECT id, 'manual', 'Ligar para o som', '00000000-0000-0000-0000-000000000002', fn_hoje() + 2 FROM eventos;
INSERT INTO tarefas (evento_id, tipo, titulo, responsavel_id, prazo, status)
  SELECT id, 'manual', 'Desistida', '00000000-0000-0000-0000-000000000002', fn_hoje() + 2, 'cancelada' FROM eventos;

SELECT 'E1 antes: 4 abertas em cada evento (2 negociar, frete, manual)' AS teste,
  t_ok(count(*) FILTER (WHERE evento_id = t_ev('Show A')) = 4 AND count(*) FILTER (WHERE evento_id = t_ev('Show B')) = 4) AS r
  FROM tarefas WHERE status = 'aberta';

UPDATE eventos SET status = 'encerrado' WHERE id = t_ev('Show A');
SELECT 'E2 encerrado: nenhuma aberta no Show A' AS teste, t_ok(count(*) = 0) AS r
  FROM tarefas WHERE evento_id = t_ev('Show A') AND status = 'aberta';
SELECT 'E3 todas concluídas (inclusive frete e automáticas), quem encerrou e quando' AS teste,
  t_ok(count(*) = 4 AND bool_and(concluida_por = '00000000-0000-0000-0000-000000000001' AND concluida_em IS NOT NULL)
       AND count(*) FILTER (WHERE tipo = 'frete') = 1 AND count(*) FILTER (WHERE tipo = 'negociar') = 2) AS r
  FROM tarefas WHERE evento_id = t_ev('Show A') AND status = 'concluida';
SELECT 'E4 cancelada continua cancelada' AS teste, t_ok(status = 'cancelada') AS r
  FROM tarefas WHERE evento_id = t_ev('Show A') AND titulo = 'Desistida';
SELECT 'E5 motivo na atividade' AS teste, t_ok(count(*) = 4) AS r
  FROM tarefas_atividade a JOIN tarefas t ON t.id = a.tarefa_id
 WHERE t.evento_id = t_ev('Show A') AND a.texto = 'Tarefa concluída. O evento foi encerrado.';
SELECT 'E6 o outro evento não muda' AS teste, t_ok(count(*) = 4) AS r
  FROM tarefas WHERE evento_id = t_ev('Show B') AND status = 'aberta';

-- reabrir o evento não reabre as tarefas concluídas
UPDATE eventos SET status = 'operacao' WHERE id = t_ev('Show A');
-- (a do frete é a exceção que já existia: ela segue a lista e volta a abrir se ainda houver o que fazer)
SELECT 'E7 voltou de encerrado: as concluídas continuam concluídas' AS teste, t_ok(count(*) = 3) AS r
  FROM tarefas WHERE evento_id = t_ev('Show A') AND status = 'concluida' AND tipo <> 'frete';

-- membro comum da equipe encerrando (se o RLS deixar mudar o status, as tarefas fecham do mesmo jeito)
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
UPDATE eventos SET status = 'encerrado' WHERE id = t_ev('Show B');
SELECT 'E8 encerrado por membro: nenhuma aberta onde o status mudou' AS teste,
  t_ok(NOT EXISTS (SELECT 1 FROM eventos e JOIN tarefas t ON t.evento_id = e.id WHERE e.status = 'encerrado' AND t.status = 'aberta')) AS r;
RESET ROLE;
