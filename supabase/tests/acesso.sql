-- Teste dos pedidos de acesso (migration 24). Rodar depois de stub + migrations + seed.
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

INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000005','novo@exp.rec.br'),('00000000-0000-0000-0000-000000000006','alguem@gmail.com');

SET ROLE authenticated;
-- novo usuário entra pela primeira vez
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
SELECT 'P1 pedido criado' AS teste, fn_pedir_acesso('Novo da Silva') AS r;
SELECT 'P2 segundo login' AS teste, fn_pedir_acesso('Outro nome') AS r;
SELECT 'P3 novo não lê pedidos' AS teste, count(*)::text AS r FROM acesso_pedidos;
SELECT 'P4 novo não se aceita' AS teste, t_bloqueia($$SELECT fn_aceitar_acesso('00000000-0000-0000-0000-000000000005','gestor')$$) AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
SELECT 'P5 fora do domínio' AS teste, fn_pedir_acesso('X') AS r;
-- gestor não vê nem aceita
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT 'P6 gestor não lê pedidos' AS teste, count(*)::text AS r FROM acesso_pedidos;
SELECT 'P7 gestor não aceita' AS teste, t_bloqueia($$SELECT fn_aceitar_acesso('00000000-0000-0000-0000-000000000005','gestor')$$) AS r;
-- planejamento
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT 'P8 planejamento vê' AS teste, (SELECT nome || ' · ' || status || ' · ' || tentativas FROM acesso_pedidos) AS r;
SELECT fn_recusar_acesso('00000000-0000-0000-0000-000000000005');
SELECT 'P9 recusa' AS teste, status AS r FROM acesso_pedidos;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
SELECT 'P10 recusado tenta de novo' AS teste, fn_pedir_acesso() AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT fn_aceitar_acesso('00000000-0000-0000-0000-000000000005','produtor_logistica','Novo S.');
SELECT 'P11 aceita como logística' AS teste, nome || ' ' || papel || ' ' || empresa_id || ' · pedido ' || (SELECT status FROM acesso_pedidos) AS r FROM usuarios WHERE email='novo@exp.rec.br';
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
SELECT 'P12 aceito entra' AS teste, fn_pedir_acesso() || ' · empresa ' || fn_minha_empresa() AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT 'P13 não revoga a si' AS teste, t_bloqueia($$SELECT fn_revogar_acesso('00000000-0000-0000-0000-000000000001')$$) AS r;
SELECT fn_revogar_acesso('00000000-0000-0000-0000-000000000005');
SELECT 'P14 revoga' AS teste, ativo::text AS r FROM usuarios WHERE email='novo@exp.rec.br';
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
SELECT 'P15 revogado' AS teste, fn_pedir_acesso() || ' · empresa ' || coalesce(fn_minha_empresa()::text, 'nenhuma') AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT fn_aceitar_acesso('00000000-0000-0000-0000-000000000005','produtor_geral');
SELECT 'P16 reativa como produtor geral' AS teste, papel || ' ' || ativo AS r FROM usuarios WHERE email='novo@exp.rec.br';
SELECT 'P17 histórico registrou' AS teste, count(*)::text AS r FROM historico WHERE tabela = 'usuarios';
-- Último acesso (migration 25)
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT fn_registrar_acesso();
SELECT fn_registrar_acesso();
SELECT 'U1 Diego não lê acessos' AS teste, count(*)::text AS r FROM usuario_acessos;
SELECT 'U2 Diego não grava direto' AS teste, t_bloqueia($$INSERT INTO usuario_acessos (usuario_id) VALUES ('00000000-0000-0000-0000-000000000003')$$) AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
SELECT fn_registrar_acesso();
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT 'U3 planejamento vê (sem cadastro não conta)' AS teste, string_agg(u.nome || ':' || a.acessos, ', ') AS r FROM usuario_acessos a JOIN usuarios u ON u.id = a.usuario_id;
SELECT 'U4 histórico sem linhas de acesso' AS teste, count(*)::text AS r FROM historico WHERE tabela = 'usuario_acessos';
