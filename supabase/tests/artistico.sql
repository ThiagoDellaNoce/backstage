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

INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000005','lia@exp');
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES ('00000000-0000-0000-0000-000000000005',1,'Lia','lia@exp','produtor_logistica');
SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES (1,'Festival','2026-12-20','00000000-0000-0000-0000-000000000001');
INSERT INTO evento_equipe VALUES (1,'00000000-0000-0000-0000-000000000002','produtor_geral');

-- Diego (equipe, não admin) cria a atração
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
INSERT INTO atracoes (evento_id, nome) VALUES (1, 'Banda X');
SELECT 'A1 nascem 6 itens na categoria Artístico' AS teste,
       string_agg(item_nome || '/' || categoria_nome || '/' || descritivo || '/' || coalesce(artistico,'-'), ', ' ORDER BY ordem) AS r
  FROM v_planilha WHERE atracao_id IS NOT NULL;
SELECT 'A2 6 tarefas Negociar sem responsável (Planejamento)' AS teste,
       count(*) FILTER (WHERE tipo='negociar' AND responsavel_id IS NULL)::TEXT || '/' || count(*) AS r
  FROM tarefas WHERE planilha_item_id IN (SELECT id FROM planilha_itens WHERE atracao_id IS NOT NULL);
SELECT 'A3 título com o artista' AS teste, min(titulo_final) AS r FROM v_tarefas WHERE item_nome='Cachê';

-- Della põe a Lia (logística) na equipe → itens e tarefas passam para ela
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO evento_equipe VALUES (1,'00000000-0000-0000-0000-000000000005','produtor_logistica');
SELECT 'A4 logística entrou: tarefas para Lia' AS teste,
       string_agg(DISTINCT coalesce(responsavel_nome,'Planejamento'), ',') || ' · itens: ' ||
       (SELECT string_agg(DISTINCT u.nome, ',') FROM planilha_itens pi JOIN usuarios u ON u.id=pi.responsavel_id WHERE atracao_id IS NOT NULL) AS r
  FROM v_tarefas WHERE atracao_id IS NOT NULL AND status='aberta';

-- Lia responde a Negociar do Cachê (valor) → Orçado → Aprovar (gestão)
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
UPDATE planilha_itens SET quantidade=1, valor_unitario=30000, situacao='orcado'
 WHERE id = (SELECT pi.id FROM planilha_itens pi JOIN catalogo_itens c ON c.id=pi.catalogo_item_id WHERE c.artistico='cache');
SELECT 'A5 Cachê orçado: Negociar concluída, Aprovar aberta' AS teste,
       string_agg(tipo || ':' || status, ', ' ORDER BY id) AS r
  FROM tarefas WHERE planilha_item_id = (SELECT pi.id FROM planilha_itens pi JOIN catalogo_itens c ON c.id=pi.catalogo_item_id WHERE c.artistico='cache');

-- Não necessário (Ônibus) = cancelado → tarefa cancelada; Necessário de novo → reabre Negociar
UPDATE planilha_itens SET situacao='cancelado'
 WHERE id = (SELECT pi.id FROM planilha_itens pi JOIN catalogo_itens c ON c.id=pi.catalogo_item_id WHERE c.artistico='onibus');
UPDATE planilha_itens SET situacao='sem_valor'
 WHERE id = (SELECT pi.id FROM planilha_itens pi JOIN catalogo_itens c ON c.id=pi.catalogo_item_id WHERE c.artistico='onibus');
SELECT 'A6 Ônibus: cancelada e reaberta' AS teste, string_agg(tipo || ':' || status || ':' || coalesce(responsavel_nome,'-'), ', ' ORDER BY id) AS r
  FROM v_tarefas WHERE planilha_item_id = (SELECT pi.id FROM planilha_itens pi JOIN catalogo_itens c ON c.id=pi.catalogo_item_id WHERE c.artistico='onibus');

-- Renomear a atração muda o descritivo
UPDATE atracoes SET nome='Banda Y' WHERE nome='Banda X';
SELECT 'A7 renomear' AS teste, string_agg(DISTINCT descritivo, ',') AS r FROM planilha_itens WHERE atracao_id IS NOT NULL;

-- Lia sai da equipe → volta para Planejamento (Aprovar continua da gestão)
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
DELETE FROM evento_equipe WHERE usuario_id='00000000-0000-0000-0000-000000000005';
SELECT 'A8 logística saiu' AS teste, string_agg(tipo || ':' || coalesce(responsavel_nome,'-'), ', ' ORDER BY id) AS r
  FROM v_tarefas WHERE atracao_id IS NOT NULL AND status='aberta';

-- Segunda atração: itens próprios
INSERT INTO atracoes (evento_id, nome) VALUES (1, 'DJ Z');
SELECT 'A9 duas atrações = 12 itens' AS teste, count(*)::TEXT AS r FROM planilha_itens WHERE atracao_id IS NOT NULL;

-- Apagar atração leva itens e tarefas
DELETE FROM atracoes WHERE nome='DJ Z';
SELECT 'A10 apagou DJ Z' AS teste, count(*)::TEXT || ' itens, ' || (SELECT count(*) FROM tarefas WHERE planilha_item_id IS NOT NULL) || ' tarefas' AS r
  FROM planilha_itens WHERE atracao_id IS NOT NULL;

-- Apagar o evento
DELETE FROM eventos WHERE id = 1;
RESET ROLE;
SELECT 'A11 evento apagado' AS teste, (SELECT count(*) FROM planilha_itens)::TEXT || ' itens, ' || (SELECT count(*) FROM atracoes) || ' atrações' AS r;
