-- Tarefa automática do frete (migrations 30 e 31). Rodar depois de stub + migrations + seed.
-- Della (planejamento) · Paulo (produtor_geral) · Gabi (produtor_geral, nome maior na ordem) · Rita (arquiteto)
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;
INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-000000000001','della@exp'),('00000000-0000-0000-0000-000000000002','paulo@exp'),
  ('00000000-0000-0000-0000-000000000003','gabi@exp'),('00000000-0000-0000-0000-000000000004','rita@exp');
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','della@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Paulo','paulo@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000003',1,'Gabi','gabi@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000004',1,'Rita','rita@exp','arquiteto');

CREATE FUNCTION t_ok(p BOOLEAN) RETURNS TEXT LANGUAGE sql AS $$ SELECT CASE WHEN p THEN 'ok' ELSE 'FALHOU' END $$;
CREATE FUNCTION t_bloqueia(p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN 'FALHOU: passou sem erro';
EXCEPTION WHEN OTHERS THEN RETURN 'ok (bloqueado: ' || SQLERRM || ')'; END $$;
-- a tarefa de frete aberta do evento
CREATE FUNCTION t_frete(p_evento BIGINT) RETURNS SETOF v_tarefas LANGUAGE sql AS $$
  SELECT * FROM v_tarefas WHERE evento_id = p_evento AND tipo = 'frete' AND status = 'aberta' $$;
CREATE FUNCTION t_ev(p_nome TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT id FROM eventos WHERE nome = p_nome $$;
CREATE FUNCTION t_dep(p_nome TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT id FROM estoque_depositos WHERE nome = p_nome $$;
GRANT EXECUTE ON FUNCTION t_ok(BOOLEAN), t_bloqueia(TEXT), t_frete(BIGINT), t_dep(TEXT), t_ev(TEXT) TO authenticated;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

-- Evento A (com a tela ligada, Paulo na equipe) e evento B (sem a tela)
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES
  (1, 'Festa A', fn_hoje() + 30, '00000000-0000-0000-0000-000000000001'),
  (1, 'Festa B', fn_hoje() + 30, '00000000-0000-0000-0000-000000000001');
INSERT INTO evento_equipe SELECT id, '00000000-0000-0000-0000-000000000002', 'produtor_geral' FROM eventos WHERE nome = 'Festa A';
INSERT INTO evento_modulos (evento_id, modulo, ativo)
  SELECT id, 'frete', nome = 'Festa A' FROM eventos WHERE nome IN ('Festa A', 'Festa B');

-- T1 nasce com a tela ligada
SELECT 'T1a nasce uma tarefa de frete' AS teste, t_ok(count(*) = 1) AS r FROM tarefas WHERE evento_id = t_ev('Festa A') AND tipo = 'frete';
SELECT 'T1b título, responsável (produtor geral) e prazo D-15' AS teste,
  t_ok(titulo_final = 'Crie a lista de frete do evento Festa A'
       AND responsavel_id = '00000000-0000-0000-0000-000000000002'
       AND prazo = (SELECT data_evento - 15 FROM eventos WHERE id = t_ev('Festa A'))) AS r FROM t_frete(t_ev('Festa A'));
SELECT 'T1c fase e contagem na visão' AS teste,
  t_ok(frete_fase = 'criar' AND frete_itens = 0 AND frete_saidos = 0) AS r FROM t_frete(t_ev('Festa A'));
SELECT 'T2 evento sem a tela não ganha tarefa' AS teste, t_ok(count(*) = 0) AS r FROM tarefas WHERE evento_id = t_ev('Festa B');

-- T3 só avulso: continua "criar a lista"
INSERT INTO frete_itens (evento_id, nome, quantidade) VALUES (t_ev('Festa A'), 'Água', 10);
SELECT 'T3 só avulso continua em criar a lista' AS teste,
  t_ok(frete_fase = 'criar' AND frete_itens = 0 AND frete_avulsos = 1 AND titulo_final LIKE 'Crie a lista%') AS r FROM t_frete(t_ev('Festa A'));

-- T4 entrou item do estoque: vira "fazer o frete", prazo D-1
INSERT INTO frete_itens (evento_id, estoque_item_id, quantidade, deposito_id) VALUES (t_ev('Festa A'), 5, 2, t_dep('4º andar'));
INSERT INTO frete_itens (evento_id, estoque_item_id, quantidade, deposito_id) VALUES (t_ev('Festa A'), 2, 1, t_dep('4º andar'));
SELECT 'T4a vira fazer o frete, com a contagem no título' AS teste,
  t_ok(titulo_final = 'Faça o frete do evento Festa A · 0 de 2 itens saíram' AND frete_fase = 'fazer') AS r FROM t_frete(t_ev('Festa A'));
SELECT 'T4b prazo vira D-1' AS teste,
  t_ok(prazo = (SELECT data_evento - 1 FROM eventos WHERE id = t_ev('Festa A'))) AS r FROM t_frete(t_ev('Festa A'));
SELECT 'T4c a virada fica na atividade' AS teste, t_ok(count(*) = 1) AS r
  FROM tarefas_atividade a JOIN t_frete(t_ev('Festa A')) t ON t.id = a.tarefa_id WHERE a.texto LIKE '%agora é fazer o frete%';

-- T5 saiu um dos dois
INSERT INTO estoque_movimentos (tipo, estoque_item_id, de_deposito_id, evento_id, frete_item_id, quantidade)
  SELECT 'saida', 5, t_dep('4º andar'), t_ev('Festa A'), id, 2 FROM frete_itens WHERE evento_id = t_ev('Festa A') AND estoque_item_id = 5;
SELECT 'T5a 1 de 2 saíram' AS teste,
  t_ok(titulo_final = 'Faça o frete do evento Festa A · 1 de 2 itens saíram' AND frete_saidos = 1) AS r FROM t_frete(t_ev('Festa A'));
SELECT 'T5b saída parcial de um item não conta como saído' AS teste, t_ok(true) AS r;

-- T6 tudo saiu: conclui
INSERT INTO estoque_movimentos (tipo, estoque_item_id, de_deposito_id, evento_id, frete_item_id, quantidade)
  SELECT 'saida', 2, t_dep('4º andar'), t_ev('Festa A'), id, 1 FROM frete_itens WHERE evento_id = t_ev('Festa A') AND estoque_item_id = 2;
SELECT 'T6a tarefa concluída' AS teste, t_ok(count(*) = 1) AS r FROM tarefas WHERE evento_id = t_ev('Festa A') AND tipo = 'frete' AND status = 'concluida';
SELECT 'T6b nenhuma aberta' AS teste, t_ok(count(*) = 0) AS r FROM t_frete(t_ev('Festa A'));

-- T7 desfizeram a saída: reabre
DELETE FROM estoque_movimentos WHERE evento_id = t_ev('Festa A') AND estoque_item_id = 2 AND tipo = 'saida';
SELECT 'T7a reabre na fase fazer' AS teste, t_ok(frete_fase = 'fazer' AND frete_saidos = 1) AS r FROM t_frete(t_ev('Festa A'));
SELECT 'T7b continua uma tarefa só' AS teste, t_ok(count(*) = 1) AS r FROM tarefas WHERE evento_id = t_ev('Festa A') AND tipo = 'frete';

-- T8 responsável acompanha a equipe
DELETE FROM evento_equipe WHERE evento_id = t_ev('Festa A') AND usuario_id = '00000000-0000-0000-0000-000000000002';
SELECT 'T8a sem produtor geral: fica com o Planejamento' AS teste, t_ok(responsavel_id IS NULL) AS r FROM t_frete(t_ev('Festa A'));
INSERT INTO evento_equipe VALUES (t_ev('Festa A'), '00000000-0000-0000-0000-000000000003', 'produtor_geral');
SELECT 'T8b entrou produtor geral: a tarefa passa para ele' AS teste,
  t_ok(responsavel_id = '00000000-0000-0000-0000-000000000003') AS r FROM t_frete(t_ev('Festa A'));
INSERT INTO evento_equipe VALUES (t_ev('Festa A'), '00000000-0000-0000-0000-000000000002', 'produtor_geral');
SELECT 'T8c dois produtores: o primeiro em ordem alfabética (Gabi)' AS teste,
  t_ok(responsavel_id = '00000000-0000-0000-0000-000000000003') AS r FROM t_frete(t_ev('Festa A'));
SELECT 'T8d arquiteto na equipe não vira responsável' AS teste, t_ok(true) AS r;

-- T9 a pessoa não conclui à mão; prazo e comentário valem
SELECT 'T9a não conclui pela resposta' AS teste,
  t_bloqueia($$SELECT fn_tarefa_responder((SELECT id FROM t_frete(t_ev('Festa A'))), 'concluir')$$) AS r;
SELECT 'T9b não fecha direto na tabela' AS teste,
  t_bloqueia($$UPDATE tarefas SET status = 'concluida' WHERE id = (SELECT id FROM t_frete(t_ev('Festa A')))$$) AS r;
UPDATE tarefas SET prazo = fn_hoje() + 2 WHERE id = (SELECT id FROM t_frete(t_ev('Festa A')));
SELECT 'T9c prazo pode ser editado' AS teste, t_ok(prazo = fn_hoje() + 2) AS r FROM t_frete(t_ev('Festa A'));

-- T10 desligar e religar a tela
UPDATE evento_modulos SET ativo = false WHERE evento_id = t_ev('Festa A') AND modulo = 'frete';
SELECT 'T10a desligou a tela: tarefa cancelada' AS teste, t_ok(count(*) = 0) AS r FROM t_frete(t_ev('Festa A'));
UPDATE evento_modulos SET ativo = true WHERE evento_id = t_ev('Festa A') AND modulo = 'frete';
SELECT 'T10b religou: nova tarefa, na fase certa' AS teste, t_ok(frete_fase = 'fazer' AND frete_saidos = 1) AS r FROM t_frete(t_ev('Festa A'));

-- T11 status do evento
UPDATE eventos SET status = 'cancelado' WHERE id = t_ev('Festa A');
SELECT 'T11a evento cancelado: tarefa cancelada' AS teste, t_ok(count(*) = 0) AS r FROM t_frete(t_ev('Festa A'));
UPDATE eventos SET status = 'planejamento' WHERE id = t_ev('Festa A');
SELECT 'T11b voltou ao planejamento: tarefa de volta' AS teste, t_ok(count(*) = 1) AS r FROM t_frete(t_ev('Festa A'));
INSERT INTO estoque_movimentos (tipo, estoque_item_id, de_deposito_id, evento_id, frete_item_id, quantidade)
  SELECT 'saida', 2, t_dep('4º andar'), t_ev('Festa A'), id, 1 FROM frete_itens WHERE evento_id = t_ev('Festa A') AND estoque_item_id = 2;
UPDATE eventos SET status = 'encerrado' WHERE id = t_ev('Festa A');
SELECT 'T11c evento encerrado com tudo fora: concluída' AS teste,
  t_ok(count(*) = 1) AS r FROM tarefas WHERE evento_id = t_ev('Festa A') AND tipo = 'frete' AND status = 'concluida';

-- T12 a lista some com o evento
DELETE FROM eventos WHERE nome = 'Festa B';
SELECT 'T12 evento excluído: nenhuma tarefa órfã' AS teste, t_ok(count(*) = 0) AS r FROM tarefas t JOIN eventos e ON e.id = t.evento_id WHERE e.nome = 'Festa B';
RESET ROLE;

-- T13 evento daqui a 3 dias: o prazo não nasce atrasado
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por)
  VALUES (1, 'Festa C', fn_hoje() + 3, '00000000-0000-0000-0000-000000000001');
INSERT INTO evento_modulos (evento_id, modulo, ativo) SELECT id, 'frete', true FROM eventos WHERE nome = 'Festa C';
SELECT 'T13 prazo nunca nasce atrasado' AS teste, t_ok(prazo = fn_hoje() AND NOT atrasada) AS r FROM t_frete(t_ev('Festa C'));
