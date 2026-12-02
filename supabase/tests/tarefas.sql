-- Teste do módulo de Tarefas (migrations 14 e 15). Rodar depois de stub + migrations + seed.
-- Usuários: 1 Della (planejamento) · 2 Diego (produtor_geral, na equipe) · 3 Bruno (gestor) · 4 Fora (produtor, fora da equipe)
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;
INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-000000000001','della@exp'),('00000000-0000-0000-0000-000000000002','diego@exp'),
  ('00000000-0000-0000-0000-000000000003','bruno@exp'),('00000000-0000-0000-0000-000000000004','fora@exp');
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','della@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Diego','diego@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000003',1,'Bruno','bruno@exp','gestor'),
  ('00000000-0000-0000-0000-000000000004',1,'Fora','fora@exp','produtor_geral');

-- Espera erro: devolve 'ok (bloqueado: …)' ou 'FALHOU: passou sem erro'
CREATE FUNCTION t_bloqueia(p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'FALHOU: passou sem erro';
EXCEPTION WHEN OTHERS THEN
  RETURN 'ok (bloqueado: ' || SQLERRM || ')';
END $$;
GRANT EXECUTE ON FUNCTION t_bloqueia(TEXT) TO authenticated;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES (1,'Festival','2026-12-20','00000000-0000-0000-0000-000000000001');
INSERT INTO evento_equipe VALUES (1,'00000000-0000-0000-0000-000000000002','produtor_geral');

-- Della cria 2 itens: Gerador com Resp. Diego; Seguranças sem Resp.
INSERT INTO planilha_itens (evento_id, catalogo_item_id, responsavel_id, quantidade, valor_unitario)
  SELECT 1, id, '00000000-0000-0000-0000-000000000002', 1, 1500 FROM catalogo_itens WHERE nome='Gerador';
INSERT INTO planilha_itens (evento_id, catalogo_item_id) SELECT 1, id FROM catalogo_itens WHERE nome='Seguranças';
SELECT 'T1 nascem 2 Negociar (Gerador→Diego, Seguranças→Della que criou)' AS teste,
       string_agg(item_nome || '=' || tipo || '/' || responsavel_nome || '/prazo+' || (prazo - fn_hoje()), ', ' ORDER BY id) AS r
  FROM v_tarefas;
SELECT 'T1b título' AS teste, titulo_final AS r FROM v_tarefas WHERE id = 1;

-- Muda quantidade: registra na atividade; trocar Resp. passa a tarefa
UPDATE planilha_itens SET quantidade = 2 WHERE id = 1;
UPDATE planilha_itens SET responsavel_id = '00000000-0000-0000-0000-000000000002' WHERE id = 2;
SELECT 'T2 atividade e troca de Resp.' AS teste,
       (SELECT string_agg(texto, ' | ' ORDER BY id) FROM tarefas_atividade WHERE tarefa_id = 1) || ' || T2: ' ||
       (SELECT responsavel_nome FROM v_tarefas WHERE id = 2) AS r;

-- Diego (equipe) responde Negociar do Gerador → item Orçado → nasce Aprovar sem responsável
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT 'T3 Diego não muda status da automática direto' AS teste, t_bloqueia($$UPDATE tarefas SET status='concluida' WHERE id=1$$) AS r;
SELECT 'T3b Diego não cria automática' AS teste,
       t_bloqueia($$INSERT INTO tarefas (evento_id, planilha_item_id, tipo) VALUES (1,1,'negociar')$$) AS r;
UPDATE tarefas SET prazo = prazo + 2 WHERE id = 1;
SELECT fn_tarefa_responder(1, 'concluir');
SELECT 'T4 Gerador: Negociar concluída, Aprovar aberta p/ gestão' AS teste,
       (SELECT situacao::TEXT FROM planilha_itens WHERE id=1) || ' · ' ||
       string_agg(tipo || ':' || status || ':' || coalesce(responsavel_nome,'gestão'), ', ' ORDER BY id) AS r
  FROM v_tarefas WHERE planilha_item_id = 1;
SELECT 'T5 Diego não aprova' AS teste, t_bloqueia($$SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE planilha_item_id=1 AND tipo='aprovar' AND status='aberta'), 'concluir')$$) AS r;

-- Bruno (gestor, fora da equipe mas admin) devolve com motivo
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT 'T6 devolver sem motivo' AS teste, t_bloqueia($$SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE planilha_item_id=1 AND tipo='aprovar' AND status='aberta'), 'devolver')$$) AS r;
SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE planilha_item_id=1 AND tipo='aprovar' AND status='aberta'), 'devolver', 'Tenta baixar 10%');
SELECT 'T7 devolvido: Estimado, Aprovar cancelada, Negociar nova com motivo' AS teste,
       (SELECT situacao::TEXT FROM planilha_itens WHERE id=1) || ' · ' ||
       string_agg(tipo || ':' || status || coalesce(':' || descricao, ''), ', ' ORDER BY id) AS r
  FROM tarefas WHERE planilha_item_id = 1;

-- Diego negocia de novo; Bruno aprova pela planilha (direto) → Contratar
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE planilha_item_id=1 AND status='aberta'), 'concluir');
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
UPDATE planilha_itens SET situacao = 'aprovado' WHERE id = 1;
SELECT 'T8 aprovado na planilha → Contratar p/ Diego' AS teste,
       string_agg(tipo || ':' || status || ':' || coalesce(responsavel_nome,'gestão'), ', ' ORDER BY id) AS r
  FROM v_tarefas WHERE planilha_item_id = 1 AND id > 4;

-- Diego contrata → Contratado → Pagamento; conclui pagamento → fim
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT 'T9 Diego não mexe em valor de item aprovado' AS teste, t_bloqueia($$UPDATE planilha_itens SET valor_unitario=1 WHERE id=1$$) AS r;
SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE planilha_item_id=1 AND status='aberta'), 'concluir');
SELECT 'T10 contratado → Pagamento' AS teste,
       (SELECT situacao::TEXT FROM planilha_itens WHERE id=1) || ' · ' || (SELECT titulo_final FROM v_tarefas WHERE planilha_item_id=1 AND status='aberta') AS r;
SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE planilha_item_id=1 AND status='aberta'), 'concluir');
SELECT 'T11 fim do ciclo: nenhuma aberta, item vira Pagamento solicitado' AS teste,
       (SELECT situacao::TEXT FROM planilha_itens WHERE id=1) || ' · abertas=' ||
       (SELECT count(*) FROM tarefas WHERE planilha_item_id=1 AND status='aberta') || ' · total=' ||
       (SELECT count(*) FROM tarefas WHERE planilha_item_id=1) AS r;
SELECT 'T12 Diego não volta o item para Estimado' AS teste,
       t_bloqueia($$UPDATE planilha_itens SET situacao='estimado' WHERE id=1$$) AS r;

-- Cancelar item Seguranças: tarefa cancelada
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
UPDATE planilha_itens SET situacao = 'cancelado' WHERE id = 2;
SELECT 'T13 cancelado → tarefa cancelada' AS teste, string_agg(tipo || ':' || status, ', ') AS r FROM tarefas WHERE planilha_item_id = 2;

-- Tarefas manuais e permissões
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
INSERT INTO tarefas (evento_id, titulo, responsavel_id) VALUES (1, 'Confirmar portão 2', '00000000-0000-0000-0000-000000000002');
INSERT INTO tarefas (titulo) VALUES ('Tarefa geral do Diego');
INSERT INTO tarefas_atividade (tarefa_id, texto) SELECT id, 'Já liguei' FROM tarefas WHERE titulo = 'Confirmar portão 2';
SELECT 'T14 Diego não forja registro do sistema' AS teste,
       t_bloqueia($$INSERT INTO tarefas_atividade (tarefa_id, texto, sistema) SELECT id, 'x', true FROM tarefas WHERE titulo='Confirmar portão 2'$$) AS r;
CREATE TEMP TABLE antes AS SELECT count(*) AS n FROM tarefas_atividade WHERE sistema;
DELETE FROM tarefas_atividade WHERE sistema;
SELECT 'T15 Diego não apaga registro do sistema' AS teste,
       CASE WHEN (SELECT count(*) FROM tarefas_atividade WHERE sistema) = (SELECT n FROM antes) THEN 'ok' ELSE 'FALHOU' END AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
SELECT 'T16 Fora da equipe não vê nada' AS teste,
       (SELECT count(*) FROM v_tarefas)::TEXT || ' tarefas, ' || (SELECT count(*) FROM tarefas_atividade) || ' atividades' AS r;
SELECT 'T17 Fora não cria tarefa no evento' AS teste,
       t_bloqueia($$INSERT INTO tarefas (evento_id, titulo) VALUES (1, 'x')$$) AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT 'T18 Bruno (gestor) vê tudo, inclusive a geral do Diego' AS teste, count(*)::TEXT AS r FROM tarefas;
SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE titulo='Confirmar portão 2'), 'concluir');
SELECT 'T19 manual concluída pelo gestor' AS teste, status::TEXT || ' por ' || (SELECT nome FROM usuarios WHERE id = concluida_por) AS r
  FROM tarefas WHERE titulo='Confirmar portão 2';

-- Pagamento solicitado direto na planilha conclui a tarefa Pagamento
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO planilha_itens (evento_id, catalogo_item_id, responsavel_id, quantidade, valor_unitario)
  SELECT 1, id, '00000000-0000-0000-0000-000000000002', 1, 800 FROM catalogo_itens WHERE nome='Brigadistas';
UPDATE planilha_itens SET situacao='orcado' WHERE id=(SELECT max(id) FROM planilha_itens);
UPDATE planilha_itens SET situacao='aprovado' WHERE id=(SELECT max(id) FROM planilha_itens);
UPDATE planilha_itens SET situacao='contratado' WHERE id=(SELECT max(id) FROM planilha_itens);
UPDATE planilha_itens SET situacao='pagamento_solicitado' WHERE id=(SELECT max(id) FROM planilha_itens);
SELECT 'T21 planilha → Pagamento solicitado conclui a tarefa' AS teste,
       string_agg(tipo || ':' || status, ', ' ORDER BY id) AS r FROM tarefas WHERE planilha_item_id=(SELECT max(id) FROM planilha_itens);

-- Concluído: só depois de Pagamento solicitado (para quem não é gestor/planejamento); não abre tarefa nova
INSERT INTO planilha_itens (evento_id, catalogo_item_id, responsavel_id, quantidade, valor_unitario, situacao)
  SELECT 1, id, '00000000-0000-0000-0000-000000000002', 1, 500, 'sem_valor' FROM catalogo_itens WHERE nome='Brigadistas';
UPDATE planilha_itens SET situacao='orcado' WHERE id=(SELECT max(id) FROM planilha_itens);
UPDATE planilha_itens SET situacao='aprovado' WHERE id=(SELECT max(id) FROM planilha_itens);
UPDATE planilha_itens SET situacao='contratado' WHERE id=(SELECT max(id) FROM planilha_itens);
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT 'T22 Diego não conclui item só contratado' AS teste,
       t_bloqueia($$UPDATE planilha_itens SET situacao='concluido' WHERE id=(SELECT max(id) FROM planilha_itens)$$) AS r;
UPDATE planilha_itens SET situacao='pagamento_solicitado' WHERE id=(SELECT max(id) - 1 FROM planilha_itens);
UPDATE planilha_itens SET situacao='concluido' WHERE id=(SELECT max(id) - 1 FROM planilha_itens);
SELECT 'T23 Diego conclui item com pagamento solicitado; nenhuma tarefa nova' AS teste,
       (SELECT situacao::TEXT FROM planilha_itens WHERE id=(SELECT max(id) - 1 FROM planilha_itens)) || ' · ' ||
       string_agg(tipo || ':' || status, ', ' ORDER BY id) AS r FROM tarefas WHERE planilha_item_id=(SELECT max(id) - 1 FROM planilha_itens);
SELECT 'T24 Diego não muda valor de item concluído' AS teste,
       t_bloqueia($$UPDATE planilha_itens SET valor_unitario=1 WHERE id=(SELECT max(id) - 1 FROM planilha_itens)$$) AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

-- Apagar o evento leva as tarefas junto
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
DELETE FROM eventos WHERE id = 1;
RESET ROLE;
SELECT 'T20 evento apagado → tarefas do evento somem (sobra a geral)' AS teste,
       (SELECT count(*) FROM tarefas)::TEXT || ' tarefa(s), ' || (SELECT count(*) FROM tarefas_atividade) || ' atividade(s)' AS r;
