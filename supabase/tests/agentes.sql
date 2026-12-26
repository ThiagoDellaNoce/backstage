-- Teste dos agentes, parte 1: base + Vigia (migration 28). Rodar depois de stub + migrations + seed.
-- Usuários: 1 Della (planejamento) · 2 Diego (produtor_geral, na equipe do Festival) · 3 Bruno (gestor) · 4 Fora (fora da equipe)
-- Datas relativas a hoje, para o teste valer em qualquer dia.
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;
INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-000000000001','della@exp'),('00000000-0000-0000-0000-000000000002','diego@exp'),
  ('00000000-0000-0000-0000-000000000003','bruno@exp'),('00000000-0000-0000-0000-000000000004','fora@exp');
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','della@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Diego Souza','diego@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000003',1,'Bruno','bruno@exp','gestor'),
  ('00000000-0000-0000-0000-000000000004',1,'Fora','fora@exp','produtor_geral');

CREATE FUNCTION t_bloqueia(p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'FALHOU: passou sem erro';
EXCEPTION WHEN OTHERS THEN
  RETURN 'ok (bloqueado: ' || SQLERRM || ')';
END $$;
GRANT EXECUTE ON FUNCTION t_bloqueia(TEXT) TO authenticated;

-- Resumo dos fatos: "evento=tipo/gravidade(+ se sugere)" por evento
CREATE FUNCTION t_fatos(p JSONB) RETURNS TEXT LANGUAGE sql AS $$
  SELECT coalesce(string_agg(ev->>'nome' || ': ' || coalesce((
           SELECT string_agg(fa->>'tipo' || '/' || (fa->>'gravidade') || CASE WHEN (fa->>'sugerir')::BOOLEAN THEN '+' ELSE '' END, ', ' ORDER BY fa->>'tipo', fa->>'chave')
             FROM jsonb_array_elements(ev->'fatos') fa), '-'), ' | ' ORDER BY ev->>'nome'), '(nenhum evento)')
    FROM jsonb_array_elements(p->'eventos') ev
$$;
GRANT EXECUTE ON FUNCTION t_fatos(JSONB) TO authenticated;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

-- Festival daqui a 5 dias (Diego na equipe) · Outro daqui a 3 dias (sem Diego) · Longe daqui a 60 dias (fora da janela)
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES
  (1,'Festival', fn_hoje() + 5, '00000000-0000-0000-0000-000000000001'),
  (1,'Outro',    fn_hoje() + 3, '00000000-0000-0000-0000-000000000001'),
  (1,'Longe',    fn_hoje() + 60,'00000000-0000-0000-0000-000000000001');
INSERT INTO evento_equipe VALUES (1,'00000000-0000-0000-0000-000000000002','produtor_geral');

-- Documentação ligada: um documento atrasado, um indeferido, o resto aprovado
INSERT INTO evento_modulos (evento_id, modulo) VALUES (1,'documentacao') ON CONFLICT (evento_id, modulo) DO UPDATE SET ativo = true;
UPDATE documentos SET status = 'aprovado' WHERE evento_id = 1;
UPDATE documentos SET status = 'pendente', prazo_dia_relativo = -10 WHERE id = (SELECT min(id) FROM documentos WHERE evento_id = 1);
UPDATE documentos SET status = 'indeferido' WHERE id = (SELECT max(id) FROM documentos WHERE evento_id = 1);

-- Planilha: Gerador sem fornecedor e sem valor · Seguranças aprovado acima de R$ 2.000 sem contrato
INSERT INTO planilha_itens (evento_id, catalogo_item_id) SELECT 1, id FROM catalogo_itens WHERE nome = 'Gerador';
INSERT INTO planilha_itens (evento_id, catalogo_item_id, fornecedor_nome, quantidade, valor_unitario, situacao)
  SELECT 1, id, 'Seg Ltda', 10, 300, 'aprovado' FROM catalogo_itens WHERE nome = 'Seguranças';
-- Conferência divergente no Seguranças
INSERT INTO conferencias (evento_id, planilha_item_id, fase, status) VALUES (1, 2, 'montagem', 'divergente');
-- Tarefa manual atrasada há 4 dias
INSERT INTO tarefas (empresa_id, evento_id, tipo, titulo, responsavel_id, prazo)
  VALUES (1, 1, 'manual', 'Confirmar gerador', '00000000-0000-0000-0000-000000000002', fn_hoje() - 4);

-- Diego mexe no Gerador (vira "alteração de outra pessoa" para a Della)
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
UPDATE planilha_itens SET descritivo = '150 kVA' WHERE id = 1;

-- ---------------------------------------------------------------------
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT 'A1 Della vê Festival e Outro (Longe fica fora da janela)' AS teste, t_fatos(fn_vigia_fatos()) AS r;
SELECT 'A1b texto da tarefa atrasada' AS teste, fa->>'texto' AS r
  FROM jsonb_array_elements(fn_vigia_fatos()->'eventos') ev, jsonb_array_elements(ev->'fatos') fa WHERE fa->>'tipo' = 'tarefa_atrasada';
SELECT 'A1c alteração do Diego' AS teste, fa->>'texto' AS r
  FROM jsonb_array_elements(fn_vigia_fatos()->'eventos') ev, jsonb_array_elements(ev->'fatos') fa WHERE fa->>'tipo' = 'alteracoes';
SELECT 'A1d todos os textos do Festival' AS teste, string_agg(fa->>'texto', ' || ') AS r
  FROM jsonb_array_elements(fn_vigia_fatos()->'eventos') ev, jsonb_array_elements(ev->'fatos') fa WHERE ev->>'nome' = 'Festival';

SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT 'A2 Diego só vê o Festival' AS teste, t_fatos(fn_vigia_fatos()) AS r;
SELECT 'A2b para o Diego, só a alteração da Della conta' AS teste, fa->>'texto' AS r
  FROM jsonb_array_elements(fn_vigia_fatos()->'eventos') ev, jsonb_array_elements(ev->'fatos') fa WHERE fa->>'tipo' = 'alteracoes';
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
SELECT 'A3 Fora não vê nenhum evento' AS teste, t_fatos(fn_vigia_fatos()) AS r;
RESET request.jwt.claim.sub;
SELECT 'A4 sem login' AS teste, t_bloqueia($$SELECT fn_vigia_fatos()$$) AS r;

-- Registrar: sugestões nascem dos fatos "alta"; repetir não duplica
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT 'A5 Della registra (sugestões novas)' AS teste, fn_vigia_registrar('{"resumo":"teste"}', 'claude-haiku-5-5', 1000, 200)->>'sugestoes_novas' AS r;
SELECT 'A5b de novo: nada novo' AS teste, fn_vigia_registrar('{"resumo":"teste"}')->>'sugestoes_novas' AS r;
SELECT 'A5c resposta inválida' AS teste, t_bloqueia($$SELECT fn_vigia_registrar('[1,2]')$$) AS r;
-- Desde a migration 42 o Vigia e as sugestões são só de gestor e planejamento
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT 'A6 Diego (produtor) não registra' AS teste, t_bloqueia($$SELECT fn_vigia_registrar('{"resumo":"d"}')$$) AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT 'A6b Bruno (gestor) registra: nada novo' AS teste, fn_vigia_registrar('{"resumo":"d"}', NULL, NULL, NULL, 'sem chave')->>'sugestoes_novas' AS r;

-- Quem vê o quê
SELECT 'A7b Bruno vê só as próprias execuções' AS teste, count(*) || ' · erro=' || max(coalesce(erro, '-')) AS r FROM agente_execucoes;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT 'A7 Diego não vê sugestões' AS teste, count(*) AS r FROM agente_sugestoes;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT 'A7d Della (planejamento) vê todas' AS teste, count(*) AS r FROM agente_execucoes;

-- Ninguém grava direto
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT 'A8 inserir sugestão direto' AS teste,
       t_bloqueia($$INSERT INTO agente_sugestoes (empresa_id, evento_id, agente, chave, acao, titulo) VALUES (1,1,'vigia','x','ponto_atencao','x')$$) AS r;
UPDATE agente_sugestoes SET status = 'aprovada';
SELECT 'A8b mudar status direto não pega' AS teste, count(*) FILTER (WHERE status <> 'pendente') || ' decididas' AS r FROM agente_sugestoes;
SELECT 'A8c inserir execução direto' AS teste,
       t_bloqueia($$INSERT INTO agente_execucoes (empresa_id, usuario_id, agente) VALUES (1,'00000000-0000-0000-0000-000000000002','vigia')$$) AS r;

-- Decidir
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
SELECT 'A9 Fora não decide' AS teste,
       t_bloqueia($$SELECT fn_sugestao_decidir((SELECT min(id) FROM agente_sugestoes WHERE evento_id = 1), true)$$) AS r;
SELECT 'A9b Diego (produtor) não decide' AS teste, t_bloqueia($$SELECT fn_sugestao_decidir((SELECT min(id) FROM agente_sugestoes), true)$$) AS r;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT 'A10 Bruno aprova o documento atrasado' AS teste,
       fn_sugestao_decidir((SELECT id FROM agente_sugestoes WHERE chave LIKE 'documento_atrasado:%'), true)->>'status' AS r;
SELECT 'A10b virou ponto de atenção do Bruno, com comentário' AS teste,
       p.prioridade || ' · ' || (p.criado_por = '00000000-0000-0000-0000-000000000003') || ' · ' || c.texto AS r
  FROM pontos_atencao p JOIN pontos_atencao_comentarios c ON c.ponto_id = p.id
 WHERE p.id = (SELECT resultado_id FROM agente_sugestoes WHERE chave LIKE 'documento_atrasado:%');
SELECT 'A11 aprovar de novo' AS teste,
       t_bloqueia($$SELECT fn_sugestao_decidir((SELECT id FROM agente_sugestoes WHERE chave LIKE 'documento_atrasado:%'), true)$$) AS r;
SELECT 'A12 Bruno recusa a do contrato' AS teste,
       fn_sugestao_decidir((SELECT id FROM agente_sugestoes WHERE chave LIKE 'sem_contrato:%'), false)->>'status' || ' · pontos: ' ||
       (SELECT count(*) FROM pontos_atencao) AS r;

SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT 'A13 recusada não volta' AS teste, fn_vigia_registrar('{"resumo":"teste"}')->>'sugestoes_novas' AS r;
SELECT 'A14 histórico das decisões' AS teste, count(*) AS r FROM historico WHERE tabela = 'agente_sugestoes';
SELECT 'A15 situação final' AS teste, string_agg(split_part(chave, ':', 1) || '=' || status, ', ' ORDER BY chave) AS r FROM agente_sugestoes;
RESET ROLE;
