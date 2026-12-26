-- Teste da última alteração dos itens da planilha (migration 26). Rodar depois de stub + migrations + seed.
-- Usuários: 1 Della (planejamento) · 2 Diego (produtor_geral, na equipe) · 4 Fora (fora da equipe)
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;
REVOKE ALL ON FUNCTION fn_marcar_alteracao(BIGINT) FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON planilha_alteracoes FROM authenticated;
INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-000000000001','della@exp'),('00000000-0000-0000-0000-000000000002','diego@exp'),
  ('00000000-0000-0000-0000-000000000004','fora@exp');
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','della@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Diego','diego@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000004',1,'Fora','fora@exp','produtor_geral');
CREATE FUNCTION t_bloqueia(p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'FALHOU: passou sem erro';
EXCEPTION WHEN OTHERS THEN
  RETURN 'ok (bloqueado: ' || SQLERRM || ')';
END $$;
GRANT EXECUTE ON FUNCTION t_bloqueia(TEXT) TO authenticated;
CREATE FUNCTION t_quem(p BIGINT) RETURNS TEXT LANGUAGE sql SECURITY DEFINER AS $$
  SELECT coalesce((SELECT u.nome FROM planilha_alteracoes a LEFT JOIN usuarios u ON u.id = a.alterado_por WHERE a.planilha_item_id = p), 'sem registro') $$;
GRANT EXECUTE ON FUNCTION t_quem(BIGINT) TO authenticated;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES (1,'Festival','2026-12-20','00000000-0000-0000-0000-000000000001');
INSERT INTO evento_equipe VALUES (1,'00000000-0000-0000-0000-000000000002','produtor_geral');
INSERT INTO planilha_itens (evento_id, catalogo_item_id, quantidade, valor_unitario) SELECT 1, id, 1, 1500 FROM catalogo_itens WHERE nome='Gerador';
INSERT INTO planilha_itens (evento_id, catalogo_item_id) SELECT 1, id FROM catalogo_itens WHERE tipo_memoria='piso_fechamento' LIMIT 1;
SELECT 'A1 criação registra quem criou' AS teste, t_quem(1) || ' / ' || t_quem(2) AS r;

SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
UPDATE planilha_itens SET ordem = 9 WHERE id = 1;
SELECT 'A2 só ordem não conta' AS teste, t_quem(1) AS r;
UPDATE planilha_itens SET quantidade = 3 WHERE id = 1;
SELECT 'A3 edição do item' AS teste, t_quem(1) AS r;
INSERT INTO mem_piso_fechamento (evento_id, planilha_item_id, item, area_m2, valor_unitario) VALUES (1,2,'piso',10,5);
SELECT 'A4 linha da memória conta para o item' AS teste, t_quem(2) AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
DELETE FROM mem_piso_fechamento WHERE planilha_item_id = 2;
SELECT 'A5 apagar linha da memória' AS teste, t_quem(2) AS r;
SELECT 'A6 planejamento lê' AS teste, count(*)::text AS r FROM planilha_alteracoes;
SELECT 'A7 não grava direto' AS teste, t_bloqueia($$UPDATE planilha_alteracoes SET alterado_por = NULL$$) AS r;
SELECT 'A8 não chama a função' AS teste, t_bloqueia($$SELECT fn_marcar_alteracao(1)$$) AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT 'A8b produtor não lê (migration 42)' AS teste, count(*)::text AS r FROM planilha_alteracoes;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
SELECT 'A9 fora da equipe não lê' AS teste, count(*)::text AS r FROM planilha_alteracoes;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
DELETE FROM eventos WHERE id = 1;
RESET ROLE;
SELECT 'A10 excluir evento limpa' AS teste, count(*)::text AS r FROM planilha_alteracoes;
