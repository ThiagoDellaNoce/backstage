-- Permissões por tipo de usuário (migrations 41 e 42). Rodar depois de stub + migrations + seed.
-- 1 Della (planejamento) · 2 Diego (produtor de mão de obra, na equipe) · 3 Bruno (gestor) · 4 Fora (produtor, fora da equipe) · 5 Fred (freelancer, na equipe)
GRANT USAGE ON SCHEMA public, auth, storage TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
-- as visões r_* continuam com o que a migration deu (no Supabase o GRANT geral vem antes das migrations)
DO $$ DECLARE v TEXT; BEGIN
  FOR v IN SELECT table_name FROM information_schema.views WHERE table_schema = 'public' AND table_name LIKE 'r\_%' LOOP
    EXECUTE format('REVOKE ALL ON %I FROM authenticated', v);
    EXECUTE format('GRANT SELECT ON %I TO authenticated', v);
    IF v LIKE 'r\_mem%' OR v = 'r_fornecedores' THEN EXECUTE format('GRANT INSERT, UPDATE ON %I TO authenticated', v); END IF;
    IF v = 'r_planilha_itens' THEN EXECUTE format('GRANT UPDATE ON %I TO authenticated', v); END IF;
  END LOOP; END $$;
INSERT INTO auth.users SELECT ('00000000-0000-0000-0000-00000000000' || n)::uuid, n || '@exp' FROM generate_series(1, 5) n;
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','1@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Diego','2@exp','produtor_mao_obra'),
  ('00000000-0000-0000-0000-000000000003',1,'Bruno','3@exp','gestor'),
  ('00000000-0000-0000-0000-000000000004',1,'Fora','4@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000005',1,'Fred','5@exp','freelance');

-- Roda e desfaz: 'passou N' (linhas afetadas) ou 'barrado'
CREATE FUNCTION t(p_nome TEXT, p_espera TEXT, p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE n INT; r TEXT;
BEGIN
  BEGIN
    EXECUTE p_sql; GET DIAGNOSTICS n = ROW_COUNT;
    r := CASE WHEN n = 0 THEN 'barrado' ELSE 'passou' END;
    RAISE EXCEPTION 'desfaz' USING ERRCODE = 'ZZ999';
  EXCEPTION WHEN SQLSTATE 'ZZ999' THEN NULL;
    WHEN insufficient_privilege THEN r := 'barrado';
    WHEN OTHERS THEN r := 'erro: ' || SQLERRM;
  END;
  RETURN CASE WHEN r = p_espera THEN 'ok' ELSE 'FALHOU' END || ' · ' || coalesce(fn_tipo_usuario(), '?') || ' · ' || p_nome || ' → ' || r;
END $$;
CREATE FUNCTION v(p_nome TEXT, p_ok BOOLEAN) RETURNS TEXT LANGUAGE sql AS $$
  SELECT CASE WHEN p_ok THEN 'ok' ELSE 'FALHOU' END || ' · ' || coalesce(fn_tipo_usuario(), '?') || ' · ' || p_nome $$;
GRANT EXECUTE ON FUNCTION t(TEXT, TEXT, TEXT), v(TEXT, BOOLEAN) TO authenticated;

-- ---------- Dados ----------
SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO eventos (id, empresa_id, nome, data_evento) OVERRIDING SYSTEM VALUE VALUES (900, 1, 'Festa', current_date + 30);
INSERT INTO evento_modulos (evento_id, modulo, ativo) VALUES (900, 'artistico', true), (900, 'frete', true), (900, 'cronograma', true) ON CONFLICT DO NOTHING;
INSERT INTO evento_equipe VALUES (900, '00000000-0000-0000-0000-000000000002', 'produtor_mao_obra'), (900, '00000000-0000-0000-0000-000000000005', 'freelance');
INSERT INTO fornecedores (id, empresa_id, nome, pix, cnpj) OVERRIDING SYSTEM VALUE VALUES (900, 1, 'Tendas Z', 'chave-pix', '123');
INSERT INTO hoteis (id, empresa_id, nome) OVERRIDING SYSTEM VALUE VALUES (900, 1, 'Hotel Z');
INSERT INTO planilha_itens (id, evento_id, catalogo_item_id, quantidade, valor_unitario, situacao, responsavel_id, fornecedor_nome) OVERRIDING SYSTEM VALUE
  SELECT 900, 900, min(id), 2, 100, 'estimado'::situacao_valor, '00000000-0000-0000-0000-000000000002'::uuid, 'Tendas Z' FROM catalogo_itens WHERE tipo_memoria = 'nenhuma' AND artistico IS NULL;
INSERT INTO planilha_itens (id, evento_id, catalogo_item_id, quantidade, valor_unitario, situacao) OVERRIDING SYSTEM VALUE
  SELECT 901, 900, min(id), 1, 50, 'contratado'::situacao_valor FROM catalogo_itens WHERE tipo_memoria = 'nenhuma' AND artistico IS NULL;
INSERT INTO planilha_itens (id, evento_id, catalogo_item_id) OVERRIDING SYSTEM VALUE SELECT 902, 900, min(id) FROM catalogo_itens WHERE tipo_memoria = 'cenografia';
INSERT INTO planilha_itens (id, evento_id, catalogo_item_id) OVERRIDING SYSTEM VALUE SELECT 903, 900, min(id) FROM catalogo_itens WHERE tipo_memoria = 'mobilia';
INSERT INTO mem_cenografia (id, evento_id, planilha_item_id, item, preco_unitario, quantidade) OVERRIDING SYSTEM VALUE VALUES (900, 900, 902, 'Painel', 30, 4);
INSERT INTO mem_mobilia (id, evento_id, planilha_item_id, item, quantidade) OVERRIDING SYSTEM VALUE VALUES (900, 900, 903, 'Sofá', 4);
INSERT INTO setores (id, evento_id, nome) OVERRIDING SYSTEM VALUE VALUES (900, 900, 'Palco Z');
INSERT INTO cronograma_linhas (id, evento_id, setor_id, planilha_item_id) OVERRIDING SYSTEM VALUE VALUES (900, 900, 900, 900);
INSERT INTO atracoes (id, evento_id, nome, tipo) OVERRIDING SYSTEM VALUE SELECT 900, 900, 'Banda', (enum_range(NULL::tipo_atracao))[1];
INSERT INTO hospedagens (id, atracao_id, hotel_id) OVERRIDING SYSTEM VALUE VALUES (900, 900, 900);
INSERT INTO estoque_itens (id, empresa_id, nome, valor, custo_unitario) OVERRIDING SYSTEM VALUE VALUES (9000, 1, 'Caixa Z', 77, 88);
INSERT INTO estoque_necessidades (id, empresa_id, nome) OVERRIDING SYSTEM VALUE VALUES (900, 1, 'Fita');
INSERT INTO frete_itens (id, evento_id, estoque_item_id, deposito_id, quantidade) OVERRIDING SYSTEM VALUE SELECT 900, 900, 9000, min(id), 1 FROM estoque_depositos;
INSERT INTO documentos (id, evento_id, tipo_id) OVERRIDING SYSTEM VALUE SELECT 900, 900, min(id) FROM tipos_documento;
INSERT INTO tarefas (id, tipo, titulo, evento_id, responsavel_id, prazo) OVERRIDING SYSTEM VALUE
  VALUES (900, 'manual', 'Ligar', 900, '00000000-0000-0000-0000-000000000005', current_date + 3), (901, 'manual', 'Comprar', 900, '00000000-0000-0000-0000-000000000002', current_date + 3);
INSERT INTO anexos (id, evento_id, entidade, entidade_id, storage_path, nome_arquivo, tipo) OVERRIDING SYSTEM VALUE VALUES
  (900, 900, 'planilha_item', 900, '900/planilha_item/900/a-contrato.pdf', 'contrato.pdf', 'contrato'), (901, 900, 'planilha_item', 900, '900/planilha_item/900/b-foto.jpg', 'foto.jpg', 'foto');
INSERT INTO storage.objects (bucket_id, name) VALUES ('anexos', '900/planilha_item/900/a-contrato.pdf'), ('anexos', '900/planilha_item/900/b-foto.jpg');
INSERT INTO conferencias (id, evento_id, planilha_item_id, fase) OVERRIDING SYSTEM VALUE VALUES (900, 900, 901, 'montagem');
INSERT INTO anexos (id, evento_id, entidade, entidade_id, storage_path, nome_arquivo, tipo) OVERRIDING SYSTEM VALUE VALUES (902, 900, 'conferencia', 900, '900/conferencia/900/b.jpg', 'b.jpg', 'foto');
UPDATE planilha_itens SET valor_unitario = 110 WHERE id = 900;   -- registra "valor unitário 100 → 110" na tarefa

-- ---------- Regras comuns a produtor e freelancer ----------
CREATE TEMP TABLE quem (n INT, id UUID);
INSERT INTO quem VALUES (1, '00000000-0000-0000-0000-000000000002'), (2, '00000000-0000-0000-0000-000000000005');
SELECT set_config('request.jwt.claim.sub', q.id::text, false) IS NULL AS troca, t(c.nome, c.espera, c.sql) FROM quem q CROSS JOIN (VALUES
  ('edita o evento',            'barrado', $$UPDATE eventos SET nome = 'X' WHERE id = 900$$),
  ('muda o status do evento',   'barrado', $$UPDATE eventos SET status = 'cancelado' WHERE id = 900$$),
  ('mexe na equipe',            'barrado', $$DELETE FROM evento_equipe WHERE evento_id = 900$$),
  ('põe gente na equipe',       'barrado', $$INSERT INTO evento_equipe VALUES (900, '00000000-0000-0000-0000-000000000004', 'gestor')$$),
  ('muda o próprio papel',      'barrado', $$UPDATE usuarios SET papel = 'gestor'$$),
  ('apaga item',                'barrado', $$DELETE FROM planilha_itens WHERE id = 900$$),
  ('apaga linha de memória',    'barrado', $$DELETE FROM mem_cenografia WHERE id = 900$$),
  ('apaga linha de memória sem R$', 'barrado', $$DELETE FROM mem_mobilia WHERE id = 900$$),
  ('edita memória sem R$',      'passou',  $$UPDATE mem_mobilia SET quantidade = 5 WHERE id = 900$$),
  ('apaga pela visão da planilha', 'barrado', $$DELETE FROM r_planilha_itens WHERE id = 900$$),
  ('apaga pela visão da memória',  'barrado', $$DELETE FROM r_mem_cenografia WHERE id = 900$$),
  ('apaga pela visão de fornecedores', 'barrado', $$DELETE FROM r_fornecedores WHERE id = 900$$),
  ('edita pela visão do estoque',  'barrado', $$UPDATE r_estoque_itens SET nome = 'X' WHERE id = 9000$$),
  ('apaga setor',               'barrado', $$DELETE FROM setores WHERE id = 900$$),
  ('cria setor',                'passou',  $$INSERT INTO setores (evento_id, nome) VALUES (900, 'Bar Z')$$),
  ('apaga linha do cronograma', 'barrado', $$DELETE FROM cronograma_linhas WHERE id = 900$$),
  ('põe estrutura no cronograma', 'passou', $$INSERT INTO cronograma_linhas (evento_id, setor_id, planilha_item_id) VALUES (900, 900, 903)$$),
  ('marca e limpa fase',        'passou',  $$WITH a AS (INSERT INTO cronograma_marcacoes (linha_id, dia_relativo, periodo, fase) VALUES (900, 0, 'manha', 'montagem') RETURNING 1) SELECT * FROM a$$),
  ('apaga atração',             'barrado', $$DELETE FROM atracoes WHERE id = 900$$),
  ('cria atração',              'passou',  $$INSERT INTO atracoes (evento_id, nome, tipo) SELECT 900, 'Outra', tipo FROM atracoes WHERE id = 900$$),
  ('apaga hospedagem',          'barrado', $$DELETE FROM hospedagens WHERE id = 900$$),
  ('apaga documento',           'barrado', $$DELETE FROM documentos WHERE id = 900$$),
  ('edita documento',           'passou',  $$UPDATE documentos SET protocolo = '1' WHERE id = 900$$),
  ('tira item do frete',        'barrado', $$DELETE FROM frete_itens WHERE id = 900$$),
  ('separa item do frete',      'passou',  $$UPDATE frete_itens SET separado = true WHERE id = 900$$),
  ('apaga necessidade',         'barrado', $$DELETE FROM estoque_necessidades WHERE id = 900$$),
  ('pede no estoque',           'passou',  $$INSERT INTO estoque_necessidades (empresa_id, nome) VALUES (1, 'Pilha')$$),
  ('edita ficha do estoque',    'barrado', $$UPDATE estoque_itens SET nome = 'X' WHERE id = 9000$$),
  ('cadastra no catálogo',      'barrado', $$INSERT INTO catalogo_itens (empresa_id, categoria_id, nome) SELECT 1, min(id), 'Novo Z' FROM categorias$$),
  ('desativa hotel',            'barrado', $$UPDATE hoteis SET ativo = false WHERE id = 900$$),
  ('desativa fornecedor',       'barrado', $$UPDATE r_fornecedores SET ativo = false WHERE id = 900$$),
  ('apaga contrato',            'barrado', $$DELETE FROM anexos WHERE id = 900$$),
  ('apaga foto do item',        'passou',  $$DELETE FROM anexos WHERE id = 901$$),
  ('apaga arquivo do contrato', 'barrado', $$DELETE FROM storage.objects WHERE name LIKE '%contrato.pdf'$$),
  ('apaga tarefa',              'barrado', $$DELETE FROM tarefas WHERE id = 901$$),
  ('confere item em campo',     'passou',  $$INSERT INTO conferencias (evento_id, planilha_item_id, fase, qtd_contratada, qtd_recebida, status, conferido_por, conferido_em)
     VALUES (900, 901, 'operacao', 1, 1, 'conforme', auth.uid(), now()) ON CONFLICT (planilha_item_id, fase) DO UPDATE SET status = EXCLUDED.status$$),
  ('muda o que já foi conferido', 'passou', $$INSERT INTO conferencias (evento_id, planilha_item_id, fase, status) VALUES (900, 901, 'montagem', 'divergente')
     ON CONFLICT (planilha_item_id, fase) DO UPDATE SET status = EXCLUDED.status$$),
  ('manda foto da conferência', 'passou',  $$INSERT INTO anexos (evento_id, entidade, entidade_id, storage_path, nome_arquivo, tipo) VALUES (900, 'conferencia', 900, '900/conferencia/900/a.jpg', 'a.jpg', 'foto')$$),
  ('apaga foto da conferência', 'barrado', $$DELETE FROM anexos WHERE id = 902$$),
  ('levanta ponto',             'passou',  $$INSERT INTO pontos_atencao (evento_id, planilha_item_id, mensagem) VALUES (900, 900, 'Atenção')$$),
  ('lê o histórico',            'barrado', $$SELECT 1 FROM historico$$),
  ('lê quem alterou',           'barrado', $$SELECT 1 FROM planilha_alteracoes$$),
  ('lê PIX',                    'barrado', $$SELECT 1 FROM fornecedores$$),
  ('PIX pela visão',            'barrado', $$SELECT 1 FROM r_fornecedores WHERE pix IS NOT NULL OR cnpj IS NOT NULL$$),
  ('vê o nome do fornecedor',   'passou',  $$SELECT 1 FROM r_fornecedores WHERE nome = 'Tendas Z'$$),
  ('vê o frete e o saldo',      'passou',  $$SELECT 1 FROM v_frete_itens f JOIN v_estoque_saldo s ON s.id = f.estoque_item_id WHERE f.item_nome = 'Caixa Z'$$),
  ('vê o item no cronograma',   'passou',  $$SELECT 1 FROM v_cronograma WHERE linha_id = 900 AND titulo IS NOT NULL$$)
) c(nome, espera, sql) ORDER BY q.n;

-- ---------- Produtor ----------
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT v('vê valor', (SELECT valor_total = 220 FROM v_planilha WHERE id = 900));
SELECT t('altera valor', 'passou', $$UPDATE planilha_itens SET valor_unitario = 5 WHERE id = 900$$);
SELECT t('adiciona item', 'passou', $$INSERT INTO planilha_itens (evento_id, catalogo_item_id) SELECT 900, catalogo_item_id FROM planilha_itens WHERE id = 900$$);
SELECT t('arquiva item', 'passou', $$UPDATE planilha_itens SET arquivado = true WHERE id = 900$$);
SELECT t('aprova item', 'barrado', $$UPDATE planilha_itens SET situacao = 'aprovado' WHERE id = 900$$);
SELECT t('avança item fechado', 'passou', $$UPDATE planilha_itens SET situacao = 'pagamento_solicitado' WHERE id = 901$$);
SELECT t('volta item fechado', 'barrado', $$UPDATE planilha_itens SET situacao = 'aprovado' WHERE id = 901$$);
SELECT t('cadastra fornecedor', 'passou', $$INSERT INTO r_fornecedores (empresa_id, nome) VALUES (1, 'Novo Z')$$);
SELECT t('cadastra fornecedor com PIX', 'barrado', $$INSERT INTO r_fornecedores (empresa_id, nome, pix) VALUES (1, 'Novo Z', 'x')$$);
SELECT t('cadastra em outra empresa', 'barrado', $$INSERT INTO r_fornecedores (empresa_id, nome) VALUES (2, 'Novo Z')$$);
SELECT t('categoria do fornecedor', 'passou', $$INSERT INTO fornecedor_categorias SELECT 900, min(id) FROM categorias$$);
SELECT t('cadastra hotel', 'passou', $$INSERT INTO hoteis (empresa_id, nome) VALUES (1, 'Outro Z')$$);
SELECT t('abre contrato', 'passou', $$SELECT 1 FROM anexos a JOIN storage.objects o ON o.name = a.storage_path WHERE a.tipo = 'contrato'$$);
SELECT t('envia contrato', 'passou', $$INSERT INTO anexos (evento_id, entidade, entidade_id, storage_path, nome_arquivo, tipo) VALUES (900, 'planilha_item', 900, '900/planilha_item/900/c.pdf', 'c.pdf', 'contrato')$$);
SELECT t('cria tarefa', 'passou', $$INSERT INTO tarefas (tipo, titulo, evento_id, prazo) VALUES ('manual', 'Nova', 900, current_date)$$);
SELECT t('muda o prazo da própria automática', 'passou', $$UPDATE tarefas SET prazo = prazo + 1 WHERE planilha_item_id = 900 AND status = 'aberta'$$);
SELECT t('muda o prazo de automática alheia', 'barrado', $$UPDATE tarefas SET prazo = prazo + 1 WHERE planilha_item_id = 902 AND status = 'aberta'$$);
SELECT t('responde Negociar', 'passou', $$SELECT fn_tarefa_responder((SELECT id FROM tarefas WHERE planilha_item_id = 900 AND status = 'aberta'), 'concluir', NULL)$$);
SELECT t('último valor orçado', 'passou', $$SELECT 1 FROM fn_ultimo_valor_orcado()$$);
-- grava de verdade: editar fornecedor não pode apagar o PIX guardado
UPDATE r_fornecedores SET cidade = 'Uberaba' WHERE id = 900;
INSERT INTO r_fornecedores (empresa_id, nome, contato) VALUES (1, 'Som Z', 'Ana') RETURNING v('volta com id e ativo', id IS NOT NULL AND ativo);

-- ---------- Freelancer ----------
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
SELECT t('lê a planilha com valores', 'barrado', $$SELECT 1 FROM planilha_itens$$);
SELECT t('lê a v_planilha', 'barrado', $$SELECT 1 FROM v_planilha$$);
SELECT t('lê memória com valores', 'barrado', $$SELECT 1 FROM mem_cenografia$$);
SELECT t('lê estoque com valores', 'barrado', $$SELECT 1 FROM estoque_itens$$);
SELECT v('vê os itens sem valor', (SELECT count(*) = 4 AND bool_and(valor_total IS NULL AND valor_unitario IS NULL AND valor_estimado IS NULL AND valor_estimado_ref IS NULL) FROM r_v_planilha WHERE atracao_id IS NULL));
SELECT v('vê a quantidade da memória', (SELECT quantidade_final = 4 FROM r_v_planilha WHERE id = 902));
SELECT v('memória sem valor', (SELECT quantidade = 4 AND preco_unitario IS NULL AND total IS NULL FROM r_mem_cenografia WHERE id = 900));
SELECT v('estoque sem valor', (SELECT valor IS NULL AND custo_unitario IS NULL FROM r_estoque_itens WHERE id = 9000));
SELECT v('tarefas sem valor', (SELECT count(*) > 0 AND bool_and(item_valor IS NULL AND item_valor_unitario IS NULL AND item_valor_estimado IS NULL) AND bool_or(item_nome IS NOT NULL) FROM r_v_tarefas));
SELECT v('o registro da tarefa não conta o valor', (SELECT count(*) = 0 FROM tarefas_atividade WHERE texto LIKE '%valor%'));
SELECT t('último valor orçado', 'barrado', $$SELECT 1 FROM fn_ultimo_valor_orcado()$$);
SELECT t('descritivo e situação', 'passou', $$UPDATE r_planilha_itens SET descritivo = 'X', situacao = 'orcado' WHERE id = 900$$);
SELECT t('quantidade', 'barrado', $$UPDATE r_planilha_itens SET quantidade = 9 WHERE id = 900$$);
SELECT t('valor', 'barrado', $$UPDATE r_planilha_itens SET valor_unitario = 9 WHERE id = 900$$);
SELECT t('arquiva', 'barrado', $$UPDATE r_planilha_itens SET arquivado = true WHERE id = 900$$);
SELECT t('avança item fechado', 'barrado', $$UPDATE r_planilha_itens SET situacao = 'pagamento_solicitado' WHERE id = 901$$);
SELECT t('aprova', 'barrado', $$UPDATE r_planilha_itens SET situacao = 'aprovado' WHERE id = 900$$);
SELECT t('adiciona item', 'barrado', $$INSERT INTO planilha_itens (evento_id, catalogo_item_id) SELECT 900, min(id) FROM catalogo_itens$$);
SELECT t('adiciona item pela visão', 'barrado', $$INSERT INTO r_planilha_itens (evento_id, catalogo_item_id) SELECT 900, min(id) FROM catalogo_itens$$);
SELECT t('medida na memória', 'passou', $$UPDATE r_mem_cenografia SET quantidade = 6 WHERE id = 900$$);
SELECT t('preço na memória', 'barrado', $$UPDATE r_mem_cenografia SET preco_unitario = 6 WHERE id = 900$$);
SELECT t('linha nova com preço', 'barrado', $$INSERT INTO r_mem_cenografia (evento_id, planilha_item_id, item, quantidade, preco_unitario) VALUES (900, 902, 'Y', 1, 10)$$);
SELECT t('fornecedor', 'barrado', $$INSERT INTO r_fornecedores (empresa_id, nome) VALUES (1, 'Novo Z')$$);
SELECT t('hotel', 'barrado', $$INSERT INTO hoteis (empresa_id, nome) VALUES (1, 'Outro Z')$$);
SELECT t('vê contrato', 'barrado', $$SELECT 1 FROM anexos WHERE tipo = 'contrato'$$);
SELECT t('abre arquivo do contrato', 'barrado', $$SELECT 1 FROM storage.objects WHERE name LIKE '%contrato.pdf'$$);
SELECT t('abre a foto', 'passou', $$SELECT 1 FROM anexos a JOIN storage.objects o ON o.name = a.storage_path WHERE a.tipo = 'foto'$$);
SELECT t('envia contrato', 'barrado', $$INSERT INTO anexos (evento_id, entidade, entidade_id, storage_path, nome_arquivo, tipo) VALUES (900, 'planilha_item', 900, '900/planilha_item/900/c.pdf', 'c.pdf', 'contrato')$$);
SELECT t('envia foto', 'passou', $$INSERT INTO anexos (evento_id, entidade, entidade_id, storage_path, nome_arquivo, tipo) VALUES (900, 'planilha_item', 900, '900/planilha_item/900/d.jpg', 'd.jpg', 'foto')$$);
SELECT t('cria tarefa', 'barrado', $$INSERT INTO tarefas (tipo, titulo, evento_id, prazo) VALUES ('manual', 'Nova', 900, current_date)$$);
SELECT t('muda o prazo da própria tarefa', 'barrado', $$UPDATE tarefas SET prazo = prazo + 1 WHERE id = 900$$);
SELECT t('conclui a própria tarefa', 'passou', $$SELECT fn_tarefa_responder(900, 'concluir', NULL)$$);
SELECT t('atividade avulsa vira tarefa', 'passou', $$WITH l AS (INSERT INTO cronograma_linhas (evento_id, setor_id, titulo) VALUES (900, 900, 'Varrer') RETURNING id) SELECT * FROM l$$);
SELECT t('registra movimento no estoque', 'passou', $$INSERT INTO estoque_movimentos (estoque_item_id, tipo, quantidade, para_deposito_id) SELECT 9000, 'entrada', 3, min(id) FROM estoque_depositos$$);
-- grava de verdade pela visão: o valor guardado continua lá
UPDATE r_planilha_itens SET descritivo = 'Do Fred' WHERE id = 900;
INSERT INTO r_mem_cenografia (evento_id, planilha_item_id, item, quantidade, ordem) VALUES (900, 902, 'Vaso', 2, 2) RETURNING v('linha nova volta com id', id IS NOT NULL AND quantidade = 2);

-- ---------- Fora da equipe ----------
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
SELECT v('fora da equipe não vê nada do evento', (SELECT count(*) = 0 FROM r_v_planilha) AND (SELECT count(*) = 0 FROM r_planilha_itens) AND (SELECT count(*) = 0 FROM r_mem_cenografia) AND (SELECT count(*) = 0 FROM r_v_tarefas) AND (SELECT count(*) = 0 FROM v_planilha));
SELECT t('grava memória de evento alheio', 'barrado', $$INSERT INTO r_mem_cenografia (evento_id, planilha_item_id, item, quantidade) VALUES (900, 902, 'Y', 1)$$);

-- ---------- Gestor ----------
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT t('lê o histórico', 'passou', $$SELECT 1 FROM historico$$);
SELECT t('muda papel de alguém', 'barrado', $$UPDATE usuarios SET papel = 'planejamento'$$);
SELECT t('edita o evento', 'passou', $$UPDATE eventos SET nome = 'X' WHERE id = 900$$);
SELECT t('apaga item', 'passou', $$DELETE FROM planilha_itens WHERE id = 900$$);
SELECT t('volta item fechado', 'passou', $$UPDATE planilha_itens SET situacao = 'aprovado' WHERE id = 901$$);
SELECT v('PIX e valor continuam guardados', (SELECT pix = 'chave-pix' AND cidade = 'Uberaba' FROM fornecedores WHERE id = 900)
  AND (SELECT valor_unitario = 110 AND descritivo = 'Do Fred' FROM planilha_itens WHERE id = 900) AND (SELECT sum(total) = 120 FROM mem_cenografia WHERE planilha_item_id = 902));
-- ---------- Planejamento ----------
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT t('muda papel de alguém', 'passou', $$UPDATE usuarios SET papel = 'produtor_estrutural' WHERE id = '00000000-0000-0000-0000-000000000002'$$);
SELECT t('exclui o evento', 'passou', $$DELETE FROM eventos WHERE id = 900$$);
-- Visitante sem login
RESET ROLE; SET ROLE anon; RESET request.jwt.claim.sub;
SELECT CASE WHEN has_table_privilege('anon', 'r_planilha_itens', 'SELECT') OR has_table_privilege('anon', 'r_fornecedores', 'SELECT') OR has_table_privilege('anon', 'r_v_planilha', 'SELECT') THEN 'FALHOU' ELSE 'ok' END || ' · visitante não lê as visões r_*';
