-- Mão de obra (migrations 43 a 46). Rodar depois de stub + migrations + seed.
-- 1 Della (planejamento) · 2 Diego (produtor de mão de obra) · 3 Paulo (produtor geral) · 4 Fora (produtor fora da equipe) · 5 Fred (freelancer)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
INSERT INTO auth.users SELECT ('00000000-0000-0000-0000-00000000000' || n)::uuid, n || '@exp' FROM generate_series(1, 5) n;
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','1@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Diego','2@exp','produtor_mao_obra'),
  ('00000000-0000-0000-0000-000000000003',1,'Paulo','3@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000004',1,'Fora','4@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000005',1,'Fred','5@exp','freelance');
CREATE FUNCTION ok(n TEXT, p BOOLEAN) RETURNS TEXT LANGUAGE sql AS $$ SELECT CASE WHEN p THEN 'ok' ELSE 'FALHOU' END || ' · ' || n $$;
CREATE FUNCTION barra(n TEXT, p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE k INT; BEGIN EXECUTE p_sql; GET DIAGNOSTICS k = ROW_COUNT; RETURN ok(n, k = 0);
EXCEPTION WHEN OTHERS THEN RETURN 'ok · ' || n || ' (' || SQLERRM || ')'; END $$;
CREATE FUNCTION cat(p TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT id FROM catalogo_itens WHERE mao_obra = p $$;
GRANT EXECUTE ON FUNCTION ok(TEXT, BOOLEAN), barra(TEXT, TEXT), cat(TEXT) TO authenticated;

-- O seed roda depois das migrations: o catálogo é marcado aqui (no Supabase a própria migration marcou)
SELECT fn_mao_obra_catalogo(1);
SELECT ok('catálogo: 5 quadros, sem duplicar os itens que já existiam', count(*) FILTER (WHERE mao_obra IS NOT NULL) = 5
  AND count(*) FILTER (WHERE nome = 'Carregadores') = 1) FROM catalogo_itens;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO eventos (id, empresa_id, nome, data_evento, criado_por) OVERRIDING SYSTEM VALUE VALUES
  (900, 1, 'Festa', fn_hoje() + 4, '00000000-0000-0000-0000-000000000001'),
  (901, 1, 'Longe', fn_hoje() + 60, '00000000-0000-0000-0000-000000000001'),
  (902, 1, 'Sem a tela', fn_hoje() + 4, '00000000-0000-0000-0000-000000000001'),
  (903, 1, 'Só geral', fn_hoje() - 2, '00000000-0000-0000-0000-000000000001'),
  (904, 1, 'Sem produtor', fn_hoje() + 1, '00000000-0000-0000-0000-000000000001'),
  (905, 1, 'Cancelado', fn_hoje() + 4, '00000000-0000-0000-0000-000000000001');
UPDATE eventos SET status = 'cancelado' WHERE id = 905;
INSERT INTO evento_modulos (evento_id, modulo, ativo) SELECT id, 'mao_de_obra', id <> 902 FROM eventos;
INSERT INTO evento_equipe VALUES (900, '00000000-0000-0000-0000-000000000002', 'produtor_mao_obra'), (900, '00000000-0000-0000-0000-000000000003', 'produtor_geral'),
  (900, '00000000-0000-0000-0000-000000000005', 'freelance'), (903, '00000000-0000-0000-0000-000000000003', 'produtor_geral');

-- Produtor cria a linha e marca os dias
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
INSERT INTO planilha_itens (id, evento_id, catalogo_item_id, fornecedor_nome, quantidade, valor_unitario, frequencia, unidade) OVERRIDING SYSTEM VALUE
  VALUES (900, 900, cat('carregador'), 'Fornecedor X', 10, 180, 3, 'Diária'), (901, 900, cat('seguranca'), 'Fornecedor Y', 4, 200, 2, 'Diária');
INSERT INTO mao_obra_dias (evento_id, planilha_item_id, dia_relativo, quantidade) VALUES (900, 900, -3, 7), (900, 900, -2, 5);
SELECT ok('planilha: 12 diárias × R$ 180 = 2.160 (a frequência antiga não multiplica de novo)', quantidade_final = 12 AND valor_total = 2160 AND frequencia = 1) FROM v_planilha WHERE id = 900;
SELECT ok('sem dia marcado, continua o digitado (4 × 2 × 200)', quantidade_final = 4 AND valor_total = 1600) FROM v_planilha WHERE id = 901;
INSERT INTO mao_obra_dias (evento_id, planilha_item_id, dia_relativo, quantidade) VALUES (900, 900, -3, 9)
  ON CONFLICT (planilha_item_id, dia_relativo) DO UPDATE SET quantidade = EXCLUDED.quantidade;
SELECT ok('mudar o dia muda o valor', valor_total = 14 * 180) FROM v_planilha WHERE id = 900;
SELECT ok('tarefa Negociar nasceu com o item', count(*) = 1) FROM tarefas WHERE planilha_item_id = 900 AND tipo = 'negociar';
SELECT barra('quantidade zero', $$INSERT INTO mao_obra_dias (evento_id, planilha_item_id, dia_relativo, quantidade) VALUES (900, 900, 0, 0)$$);
RESET ROLE;
INSERT INTO planilha_itens (id, evento_id, catalogo_item_id) OVERRIDING SYSTEM VALUE SELECT 902, 900, min(id) FROM catalogo_itens WHERE mao_obra IS NULL;
SET ROLE authenticated;
SELECT barra('item que não é de mão de obra', $$INSERT INTO mao_obra_dias (evento_id, planilha_item_id, dia_relativo, quantidade) VALUES (900, 902, 0, 1)$$);

-- Freelancer: marca os dias e não vê valor
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
INSERT INTO mao_obra_dias (evento_id, planilha_item_id, dia_relativo, quantidade) VALUES (900, 900, -1, 2);
INSERT INTO mao_obra_dias (evento_id, planilha_item_id, dia_relativo, quantidade) VALUES (900, 901, -1, 3);   -- item com frequência 2
SELECT ok('freelancer vê a quantidade e não vê o valor', quantidade_final = 16 AND valor_total IS NULL AND valor_unitario IS NULL) FROM r_v_planilha WHERE id = 900;
SELECT ok('freelancer não alcança valor pela visão das memórias', count(*) = 0) FROM v_memoria_resultado WHERE valor IS NOT NULL;

-- Fora da equipe: nada
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
SELECT ok('fora da equipe não lê', count(*) = 0) FROM mao_obra_dias;
SELECT barra('fora da equipe não grava, nem dizendo outro evento', $$INSERT INTO mao_obra_dias (evento_id, planilha_item_id, dia_relativo, quantidade) VALUES (901, 900, 1, 1)$$);
SELECT barra('fora da equipe não apaga', $$DELETE FROM mao_obra_dias$$);

SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT ok('com frequência antiga 2, o valor é só a soma dos dias (3 × 200)', valor_total = 600) FROM v_planilha WHERE id = 901;
-- Aprovado: só a gestão
UPDATE planilha_itens SET situacao = 'aprovado' WHERE id = 900;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT barra('item aprovado: produtor não muda os dias', $$UPDATE mao_obra_dias SET quantidade = 1 WHERE planilha_item_id = 900$$);
SELECT barra('item aprovado: produtor não apaga os dias', $$DELETE FROM mao_obra_dias WHERE planilha_item_id = 900$$);
SELECT barra('ninguém chama a função das tarefas pela API', $$SELECT fn_mao_obra_tarefas()$$);
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
UPDATE mao_obra_dias SET quantidade = 8 WHERE planilha_item_id = 900 AND dia_relativo = -3;
SELECT ok('item aprovado: gestão muda', quantidade = 8) FROM mao_obra_dias WHERE planilha_item_id = 900 AND dia_relativo = -3;

-- Tarefa do dia seguinte (roda sem usuário, como no agendamento)
RESET ROLE; RESET request.jwt.claim.sub;
SELECT ok('nascem 3: Festa, Só geral (D+3) e Sem produtor', fn_mao_obra_tarefas() = 3);
SELECT ok('rodar de novo não repete', fn_mao_obra_tarefas() = 0);
SELECT ok('Festa: fica com o Planejamento (sem responsável), prazo hoje, título com D-3', responsavel_id IS NULL AND prazo = fn_hoje() AND titulo LIKE 'Defina a mão de obra de amanhã (D-3 · %) no evento Festa')
  FROM tarefas WHERE evento_id = 900 AND mao_obra_data IS NOT NULL;
SELECT ok('depois do evento: D+3', titulo LIKE '%(D+3 ·%') FROM tarefas WHERE evento_id = 903 AND mao_obra_data IS NOT NULL;
SELECT ok('véspera: dia do evento', titulo LIKE '%(dia do evento ·%') FROM tarefas WHERE evento_id = 904 AND mao_obra_data IS NOT NULL;
SET ROLE authenticated; SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
SELECT ok('freelancer enxerga a tarefa na aba do evento', count(*) = 1) FROM r_v_tarefas WHERE mao_obra_data IS NOT NULL;
SELECT barra('quem não é da gestão não conclui', $$SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE evento_id = 900 AND mao_obra_data IS NOT NULL), 'concluir')$$);
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE evento_id = 900 AND mao_obra_data IS NOT NULL), 'concluir');
SELECT ok('planejamento conclui', status = 'concluida') FROM tarefas WHERE evento_id = 900 AND mao_obra_data IS NOT NULL;
RESET ROLE; RESET request.jwt.claim.sub;
UPDATE tarefas SET mao_obra_data = fn_hoje() - 1 WHERE mao_obra_data IS NOT NULL;
SELECT ok('dia seguinte: nasce outra', fn_mao_obra_tarefas() = 3);
SELECT ok('as que ficaram sem resposta saem da lista; a concluída fica', count(*) FILTER (WHERE status = 'cancelada') = 2 AND count(*) FILTER (WHERE status = 'concluida') = 1)
  FROM tarefas WHERE mao_obra_data < fn_hoje();

-- Responsável por quadro: a tarefa vai para ele; os quadros sem ninguém ficam com o Planejamento
SET ROLE authenticated; SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
SELECT barra('freelancer não escolhe responsável', $$INSERT INTO mao_obra_responsaveis VALUES (900, 'limpeza', '00000000-0000-0000-0000-000000000002')$$);
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
SELECT barra('fora da equipe não escolhe responsável', $$INSERT INTO mao_obra_responsaveis VALUES (900, 'limpeza', '00000000-0000-0000-0000-000000000002')$$);
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT barra('só gente da equipe do evento', $$INSERT INTO mao_obra_responsaveis VALUES (900, 'limpeza', '00000000-0000-0000-0000-000000000004')$$);
INSERT INTO mao_obra_responsaveis VALUES (900, 'carregador', '00000000-0000-0000-0000-000000000002'), (900, 'seguranca', '00000000-0000-0000-0000-000000000003'),
  (900, 'limpeza', '00000000-0000-0000-0000-000000000002');
RESET ROLE; RESET request.jwt.claim.sub;
DELETE FROM tarefas WHERE mao_obra_data = fn_hoje() + 1;
SELECT ok('Festa: 3 tarefas (Diego, Paulo e Planejamento); os outros eventos, 1 cada', fn_mao_obra_tarefas() = 5);
SELECT ok('com responsáveis, rodar de novo não repete', fn_mao_obra_tarefas() = 0);
SELECT ok('Diego: carregadores e limpeza', titulo LIKE 'Defina carregadores e limpeza de amanhã (D-3 ·%') FROM tarefas
 WHERE evento_id = 900 AND mao_obra_data > fn_hoje() AND responsavel_id = '00000000-0000-0000-0000-000000000002';
SELECT ok('Paulo: seguranças', titulo LIKE 'Defina seguranças de amanhã (%') FROM tarefas
 WHERE evento_id = 900 AND mao_obra_data > fn_hoje() AND responsavel_id = '00000000-0000-0000-0000-000000000003';
SELECT ok('Planejamento: o que sobrou', titulo LIKE 'Defina brigadistas e barman de amanhã (%') FROM tarefas
 WHERE evento_id = 900 AND mao_obra_data > fn_hoje() AND responsavel_id IS NULL;
SELECT ok('evento sem responsável: uma só, a mão de obra inteira', titulo LIKE 'Defina a mão de obra de amanhã (%') FROM tarefas
 WHERE evento_id = 904 AND mao_obra_data > fn_hoje();
SET ROLE authenticated; SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE evento_id = 900 AND mao_obra_data > fn_hoje() AND responsavel_id = auth.uid()), 'concluir');
SELECT ok('o responsável conclui a dele', status = 'concluida') FROM tarefas WHERE evento_id = 900 AND mao_obra_data > fn_hoje() AND responsavel_id = auth.uid();
SELECT barra('e não conclui a de outro', $$SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE evento_id = 900 AND mao_obra_data > fn_hoje() AND responsavel_id IS NULL), 'concluir')$$);
RESET ROLE; RESET request.jwt.claim.sub;
DELETE FROM evento_equipe WHERE evento_id = 900 AND usuario_id = '00000000-0000-0000-0000-000000000003';
SELECT ok('saiu da equipe: o quadro volta para o Planejamento', count(*) = 0) FROM mao_obra_responsaveis WHERE evento_id = 900 AND quadro = 'seguranca';
UPDATE usuarios SET ativo = false WHERE id = '00000000-0000-0000-0000-000000000002';
DELETE FROM tarefas WHERE mao_obra_data = fn_hoje() + 1;
SELECT fn_mao_obra_tarefas();
SELECT ok('responsável desativado: vai tudo para o Planejamento', count(*) = 1 AND bool_and(responsavel_id IS NULL)) FROM tarefas WHERE evento_id = 900 AND mao_obra_data > fn_hoje();
DELETE FROM eventos WHERE id = 900;
SELECT ok('excluir o evento leva os dias', count(*) = 0) FROM mao_obra_dias;
