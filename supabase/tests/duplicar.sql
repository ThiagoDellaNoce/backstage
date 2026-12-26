-- Mesmo item do catálogo em duas linhas (ex.: Seguranças 1ª e 2ª parcela).
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000002','diego@exp');
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES ('00000000-0000-0000-0000-000000000002',1,'Diego','diego@exp','produtor_geral');
INSERT INTO eventos (empresa_id, nome, data_evento) VALUES (1,'Festival','2026-12-20');
INSERT INTO evento_equipe VALUES (1,'00000000-0000-0000-0000-000000000002','produtor_geral');
SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
INSERT INTO planilha_itens (evento_id, catalogo_item_id, descritivo, quantidade, valor_unitario) SELECT 1, id, '1ª parcela', 10, 300 FROM catalogo_itens WHERE nome='Seguranças';
INSERT INTO planilha_itens (evento_id, catalogo_item_id, descritivo, quantidade, valor_unitario) SELECT 1, id, '2ª parcela', 12, 300 FROM catalogo_itens WHERE nome='Seguranças';
UPDATE planilha_itens SET situacao = 'estimado';
SELECT 'D1 duas linhas' AS teste, string_agg(item_nome || ' ' || descritivo || ' ' || valor_total, ' | ' ORDER BY id) AS r FROM v_planilha;
SELECT 'D2 tarefas por linha' AS teste, string_agg(planilha_item_id || ':' || tipo, ', ' ORDER BY id) AS r FROM v_tarefas;
RESET ROLE;   -- só gestor e planejamento leem planilha_alteracoes (migration 42)
SELECT 'D3 alteração por linha' AS teste, count(*)::text AS r FROM planilha_alteracoes;
