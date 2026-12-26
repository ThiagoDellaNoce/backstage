-- Teste dos anexos no Storage (migration 27). Rodar depois de stub + migrations + seed.
-- Usuários: 1 Della (planejamento) · 2 Diego (produtor_geral, na equipe do evento 1) · 4 Fora (fora da equipe)
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;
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

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES (1,'Festival','2026-12-20','00000000-0000-0000-0000-000000000001');
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES (1,'Outro','2026-12-27','00000000-0000-0000-0000-000000000001');
INSERT INTO evento_equipe VALUES (1,'00000000-0000-0000-0000-000000000002','produtor_geral');
INSERT INTO planilha_itens (evento_id, catalogo_item_id, quantidade, valor_unitario) SELECT 1, id, 1, 3000 FROM catalogo_itens WHERE nome='Gerador';
INSERT INTO planilha_itens (evento_id, catalogo_item_id, quantidade, valor_unitario) SELECT 2, id, 1, 3000 FROM catalogo_itens WHERE nome='Gerador';
SELECT 'X10 bucket privado de 25 MB' AS teste, coalesce((SELECT public::text || ' ' || file_size_limit FROM storage.buckets WHERE id = 'anexos'), 'sem bucket') AS r;

SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
INSERT INTO storage.objects (bucket_id, name) VALUES ('anexos', '1/planilha_item/1/ab12-contrato.pdf');
SELECT 'X1 equipe envia (espera 1)' AS teste, count(*)::text AS r FROM storage.objects;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
SELECT 'X2 fora não vê (espera 0)' AS teste, count(*)::text AS r FROM storage.objects;
SELECT 'X3 fora não envia' AS teste, t_bloqueia($$INSERT INTO storage.objects (bucket_id, name) VALUES ('anexos', '1/planilha_item/1/x.pdf')$$) AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT 'X4 pasta não numérica' AS teste, t_bloqueia($$INSERT INTO storage.objects (bucket_id, name) VALUES ('anexos', 'abc/x.pdf')$$) AS r;
SELECT 'X5 caminho de outro evento' AS teste, t_bloqueia($$INSERT INTO anexos (evento_id, entidade, entidade_id, storage_path, nome_arquivo) VALUES (1, 'planilha_item', 1, '2/planilha_item/1/x.pdf', 'x.pdf')$$) AS r;
SELECT 'X6 item de outro evento' AS teste, t_bloqueia($$INSERT INTO anexos (evento_id, entidade, entidade_id, storage_path, nome_arquivo) VALUES (1, 'planilha_item', 2, '1/planilha_item/2/x.pdf', 'x.pdf')$$) AS r;
SELECT 'X7 tipo inválido' AS teste, t_bloqueia($$INSERT INTO anexos (evento_id, entidade, entidade_id, storage_path, nome_arquivo, tipo) VALUES (1, 'planilha_item', 1, '1/planilha_item/1/x.pdf', 'x.pdf', 'boleto')$$) AS r;

SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
INSERT INTO anexos (evento_id, entidade, entidade_id, storage_path, nome_arquivo, tipo, tamanho_bytes) VALUES (1, 'planilha_item', 1, '1/planilha_item/1/ab12-contrato.pdf', 'Contrato.pdf', 'contrato', 1234);
SELECT 'X8 anexo válido (espera Diego contrato 1234)' AS teste, (SELECT u.nome FROM usuarios u WHERE u.id = a.enviado_por) || ' ' || a.tipo || ' ' || a.tamanho_bytes AS r FROM anexos a;
DELETE FROM anexos WHERE evento_id = 1;
SELECT 'X8b produtor não apaga contrato (espera 1)' AS teste, count(*) AS r FROM anexos;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
DELETE FROM anexos WHERE evento_id = 1;
DELETE FROM storage.objects WHERE name = '1/planilha_item/1/ab12-contrato.pdf';
SELECT 'X9 planejamento apaga (espera 0 0)' AS teste, (SELECT count(*) FROM anexos) || ' ' || (SELECT count(*) FROM storage.objects) AS r;
