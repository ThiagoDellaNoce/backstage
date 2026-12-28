-- Agentes, blocos 2 a 4 (migration 47). Rodar depois de stub + migrations + seed. Tudo tem de sair "ok".
-- 1 Della (planejamento) · 2 Diego (produtor, na equipe) · 3 Outra empresa (planejamento da empresa 2)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON agente_execucoes, agente_sugestoes, catalogo_precos FROM authenticated;
INSERT INTO empresas (id, nome) OVERRIDING SYSTEM VALUE VALUES (2, 'Outra');
INSERT INTO auth.users SELECT ('00000000-0000-0000-0000-00000000000' || n)::uuid, n || '@exp' FROM generate_series(1, 3) n;
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','1@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Diego','2@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000003',2,'Outra','3@exp','planejamento');
INSERT INTO categorias (id, empresa_id, nome) OVERRIDING SYSTEM VALUE VALUES (900, 2, 'X');
INSERT INTO catalogo_itens (id, empresa_id, categoria_id, nome) OVERRIDING SYSTEM VALUE VALUES (900, 2, 900, 'De outra empresa');
SELECT fn_mao_obra_catalogo(1);
CREATE FUNCTION ok(n TEXT, p BOOLEAN) RETURNS TEXT LANGUAGE sql AS $$ SELECT CASE WHEN p THEN 'ok' ELSE 'FALHOU' END || ' · ' || n $$;
CREATE FUNCTION barra(n TEXT, p_sql TEXT, p_msg TEXT DEFAULT '') RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN 'FALHOU · ' || n || ' (passou)';
EXCEPTION WHEN OTHERS THEN RETURN ok(n || ' (' || SQLERRM || ')', SQLERRM ILIKE '%' || p_msg || '%'); END $$;
CREATE FUNCTION item(p TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT id FROM catalogo_itens WHERE nome = p AND empresa_id = 1 $$;
-- id da sugestão pendente mais nova cujo título contém p
CREATE FUNCTION sug(p TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT max(id) FROM agente_sugestoes WHERE status = 'pendente' AND titulo ILIKE '%' || p || '%' $$;
GRANT EXECUTE ON FUNCTION ok(TEXT, BOOLEAN), barra(TEXT, TEXT, TEXT), item(TEXT), sug(TEXT) TO authenticated;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO eventos (id, empresa_id, nome, data_evento, hora_inicio, hora_fim, publico_estimado, criado_por) OVERRIDING SYSTEM VALUE VALUES
  (900, 1, 'Festa',  fn_hoje() + 30, '22:00', '08:00', 5000, '00000000-0000-0000-0000-000000000001'),
  (901, 1, 'Antiga', fn_hoje() - 20, '18:00', '23:00', 1000, '00000000-0000-0000-0000-000000000001'),
  (902, 1, 'Amanhã', fn_hoje() + 1,  '10:00', '20:00', NULL, '00000000-0000-0000-0000-000000000001');
INSERT INTO evento_equipe VALUES (900, '00000000-0000-0000-0000-000000000002', 'produtor_geral');
INSERT INTO evento_modulos (evento_id, modulo) VALUES (900, 'cronograma'), (902, 'cronograma'), (900, 'documentacao');

-- ========== Quem pode ==========
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT barra('produtor não roda agente', 'SELECT fn_agente_rodar(''dimensionamento'', 900)', 'gestor');
SELECT barra('produtor não registra leitura', 'SELECT fn_agente_registrar(''briefing'', 900, ''[]'', ''{}'', ''m'')', 'gestor');
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT barra('outra empresa não roda agente', 'SELECT fn_agente_rodar(''dimensionamento'', 900)', 'gestor');
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT barra('função interna fechada', 'SELECT fn_agente_gravar(''vigia'', 900, ''[]'', ''{}'')', 'permission');
SELECT barra('aplicar direto é fechado', 'SELECT fn_sugestao_aplicar(s) FROM (SELECT NULL::agente_sugestoes AS s) x', 'permission');
SELECT barra('agente desconhecido', 'SELECT fn_agente_rodar(''nada'', 900)', 'desconhecido');

-- ========== Dimensionamento ==========
SELECT ok('sem público só avisa', fn_agente_rodar('dimensionamento', 902)->'saida' ? 'aviso');
SELECT ok('5.000 pessoas: 2 sugestões', (fn_agente_rodar('dimensionamento', 900)->>'novas')::INT = 2);
SELECT ok('banheiros 63 e seguranças 50', sug('63 banheiros') IS NOT NULL AND sug('50 seguranças') IS NOT NULL);
SELECT ok('rodar de novo não repete', (r->>'novas')::INT = 0 AND (r->>'ja_pendentes')::INT = 2) FROM fn_agente_rodar('dimensionamento', 900) r;
SELECT fn_sugestao_decidir(sug('63 banheiros'), true) IS NOT NULL;
SELECT ok('aprovar banheiros cria item, linha e liga a memória', p.quantidade_final = 63 AND m.ativo)
  FROM v_planilha p, evento_modulos m WHERE p.evento_id = 900 AND p.tipo_memoria = 'banheiro' AND m.evento_id = 900 AND m.modulo = 'banheiro';
SELECT fn_sugestao_decidir(sug('50 seguranças'), true) IS NOT NULL;
SELECT ok('aprovar seguranças cria item com 50', quantidade = 50) FROM planilha_itens WHERE evento_id = 900 AND catalogo_item_id = (SELECT id FROM catalogo_itens WHERE mao_obra = 'seguranca' AND empresa_id = 1);
UPDATE eventos SET publico_estimado = 8000 WHERE id = 900;
SELECT ok('público subiu: vira aviso, não mexe no lançado', (fn_agente_rodar('dimensionamento', 900)->>'novas')::INT = 2 AND sug('63 lançados, o público pede 100') IS NOT NULL AND sug('50 previstos, o público pede 80') IS NOT NULL);
UPDATE eventos SET publico_estimado = 5000 WHERE id = 900;
SELECT fn_agente_rodar('dimensionamento', 900) IS NOT NULL;
SELECT ok('público voltou: aviso pendente sai sozinho', sug('o público pede') IS NULL);

-- ========== Cronograma reverso ==========
SELECT ok('sem a tela Cronograma só avisa', fn_agente_rodar('cronograma', 901)->'saida' ? 'aviso');
INSERT INTO planilha_itens (id, evento_id, catalogo_item_id) OVERRIDING SYSTEM VALUE VALUES (950, 900, item('Gerador')), (951, 900, item('Gradil e tendas')), (952, 902, item('Gerador')), (953, 900, item('Barman'));
INSERT INTO setores (id, evento_id, nome) OVERRIDING SYSTEM VALUE VALUES (950, 900, 'Portaria');
INSERT INTO mem_gradil_tenda (evento_id, planilha_item_id, item, setor_id) VALUES (900, 951, 'gradil', 950);
SELECT ok('só estruturas (sem Staff)', (fn_agente_rodar('cronograma', 900)->>'novas')::INT = 3 AND sug('Barman') IS NULL);
SELECT ok('setor vem da memória', dados->>'setor' = 'Portaria' AND motivo LIKE 'Padrão da categoria Estrutura geral%') FROM agente_sugestoes WHERE id = sug('Gradil e tendas');
SELECT fn_sugestao_decidir(sug('Gradil e tendas'), true) IS NOT NULL;
SELECT ok('aprovar cria a linha no setor, D-3 a D-1 e D+1 a D+2, sem manhã após madrugada',
    count(*) FILTER (WHERE fase = 'montagem') = 6 AND min(dia_relativo) = -3 AND max(dia_relativo) = 2 AND count(*) FILTER (WHERE fase = 'desmontagem') = 3
    AND count(*) FILTER (WHERE fase = 'operacao') = 2 AND min(l.setor_id) = 950)
  FROM cronograma_linhas l JOIN cronograma_marcacoes m ON m.linha_id = l.id WHERE l.planilha_item_id = 951;
SELECT fn_sugestao_decidir(sug('Gerador'), true) IS NOT NULL;
SELECT ok('sem memória vai para o setor Geral, criado na hora', s.nome = 'Geral') FROM cronograma_linhas l JOIN setores s ON s.id = l.setor_id WHERE l.planilha_item_id = 950;
SELECT fn_agente_rodar('cronograma', 902) IS NOT NULL;
SELECT ok('com histórico usa o outro evento e não marca o passado', motivo LIKE 'Como foi%' AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(dados->'marcacoes') m WHERE (m->>'dia')::INT < -1))
  FROM agente_sugestoes WHERE evento_id = 902 AND agente = 'cronograma';
INSERT INTO setores (id, evento_id, nome) OVERRIDING SYSTEM VALUE VALUES (960, 902, 'Palco');
INSERT INTO cronograma_linhas (evento_id, setor_id, planilha_item_id) VALUES (902, 960, 952);
SELECT barra('item que já entrou no cronograma não duplica', 'SELECT fn_sugestao_decidir(' || (SELECT id FROM agente_sugestoes WHERE evento_id = 902 AND agente = 'cronograma') || ', true)', 'já está no cronograma');
SELECT ok('erro ao aprovar deixa pendente', status = 'pendente') FROM agente_sugestoes WHERE evento_id = 902 AND agente = 'cronograma';

-- ========== Mudança de data ==========
INSERT INTO hoteis (id, empresa_id, nome) OVERRIDING SYSTEM VALUE VALUES (900, 1, 'Center');
INSERT INTO atracoes (id, evento_id, nome, show_em) OVERRIDING SYSTEM VALUE VALUES (900, 900, 'Banda', '2027-01-27 23:00-03'), (901, 900, 'Sem data', NULL);
INSERT INTO hospedagens (id, atracao_id, hotel_id, checkin, checkout) OVERRIDING SYSTEM VALUE VALUES (900, 900, 900, '2027-01-26', '2027-01-28');
INSERT INTO transportes (id, atracao_id, veiculo, trecho, saida_em) OVERRIDING SYSTEM VALUE VALUES (900, 900, 'van', 'ida_show', '2027-01-27 20:00-03');
UPDATE eventos SET nome = 'Festa!' WHERE id = 900;
SELECT ok('mudar outro campo não sugere nada', count(*) = 0) FROM agente_sugestoes WHERE agente = 'mudanca_data';
UPDATE eventos SET data_evento = data_evento + 7 WHERE id = 900;
SELECT ok('mudou a data: hotel, van e show', count(*) = 3) FROM agente_sugestoes WHERE agente = 'mudanca_data' AND status = 'pendente';
SELECT ok('nada mudou ainda', checkin = '2027-01-26') FROM hospedagens WHERE id = 900;
UPDATE eventos SET data_evento = data_evento + 3 WHERE id = 900;
SELECT ok('mudou de novo: soma e não duplica', count(*) = 3 AND bool_or(dados->'depois'->>'checkin' = '2027-02-05')) FROM agente_sugestoes WHERE agente = 'mudanca_data' AND status = 'pendente';
SELECT fn_sugestao_decidir(sug('Hospedagem em Center'), true) IS NOT NULL;
SELECT ok('aprovar move o hotel 10 dias', checkin = '2027-02-05' AND checkout = '2027-02-07') FROM hospedagens WHERE id = 900;
UPDATE transportes SET saida_em = '2027-02-06 19:00-03' WHERE id = 900;
SELECT barra('alguém mexeu na van: aprovação recusada', 'SELECT fn_sugestao_decidir(' || sug('Transporte') || ', true)', 'Alguém mudou');
SELECT ok('a mudança da pessoa ficou', saida_em = '2027-02-06 19:00-03') FROM transportes WHERE id = 900;
SELECT ok('título do show tem a hora de Brasília', titulo LIKE '%show de 27/01 23:00 para 06/02 23:00%') FROM agente_sugestoes WHERE id = sug('Lineup · Banda');
UPDATE eventos SET data_evento = data_evento - 10 WHERE id = 900;
SELECT ok('voltou à data original: show sai da lista', sug('Lineup · Banda') IS NULL);

-- ========== Leituras (Edge Function) ==========
SELECT barra('ação fora do agente', 'SELECT fn_agente_registrar(''check'', 900, ''[{"chave":"a","acao":"preco_catalogo","titulo":"x"}]'', ''{}'', ''m'')', 'inválida');
SELECT barra('sugestão sem título', 'SELECT fn_agente_registrar(''briefing'', 900, ''[{"chave":"a","acao":"item_criar"}]'', ''{}'', ''m'')', 'inválida');
SELECT barra('sugestão sem ação', 'SELECT fn_agente_registrar(''briefing'', 900, ''[{"chave":"a","titulo":"x"}]'', ''{}'', ''m'')', 'inválida');
SELECT fn_agente_registrar('briefing', 900, jsonb_build_array(
  jsonb_build_object('chave','m','acao','ligar_modulo','titulo','Ligar Artístico','dados','{"modulo":"artistico"}'::jsonb),
  jsonb_build_object('chave','i','acao','item_criar','titulo','Pôr 2 Ambulância','dados',jsonb_build_object('catalogo_item_id', item('Ambulância'),'quantidade',2)),
  jsonb_build_object('chave','s','acao','item_criar','titulo','Pôr Internet','dados',jsonb_build_object('catalogo_item_id', item('Internet'))),
  jsonb_build_object('chave','x','acao','item_criar','titulo','Item alheio','dados','{"catalogo_item_id":900}'::jsonb)), '{}', 'claude-teste', 100, 20) IS NOT NULL;
SELECT ok('aprovar várias: 3 entram, a de outra empresa volta com erro', count(*) FILTER (WHERE x ? 'erro') = 1 AND count(*) = 4)
  FROM jsonb_array_elements(fn_sugestoes_decidir((SELECT array_agg(id) FROM agente_sugestoes WHERE agente = 'briefing'), true)) x;
SELECT ok('tela ligada', ativo) FROM evento_modulos WHERE evento_id = 900 AND modulo = 'artistico';
SELECT ok('quantidade do texto, ou 1 como na tela', count(*) = 2) FROM planilha_itens WHERE evento_id = 900 AND ((catalogo_item_id = item('Ambulância') AND quantidade = 2) OR (catalogo_item_id = item('Internet') AND quantidade = 1));
SELECT ok('item da outra empresa não entrou', count(*) = 0) FROM planilha_itens WHERE catalogo_item_id = 900;
SELECT ok('decidida não volta', (fn_agente_registrar('briefing', 900, '[{"chave":"m","acao":"ligar_modulo","titulo":"De novo"}]', '{}', 'm')->>'ja_decididas')::INT = 1);

-- Documentação
SELECT fn_agente_registrar('documentacao', 900, jsonb_build_array(jsonb_build_object('chave','d','acao','documento_dados','titulo','AVCB lido',
  'dados', jsonb_build_object('documento_id', d.id, 'antes', '{"validade":null}'::jsonb, 'depois', jsonb_build_object('validade', fn_hoje() + 10, 'protocolo', 'P-1')))), '{}', 'm') IS NOT NULL
  FROM documentos d JOIN tipos_documento t ON t.id = d.tipo_id WHERE d.evento_id = 900 AND t.nome = 'AVCB';
SELECT fn_sugestao_decidir(sug('AVCB lido'), true) IS NOT NULL;
SELECT ok('aprovar grava validade e protocolo', count(*) = 1) FROM documentos WHERE evento_id = 900 AND validade = fn_hoje() + 10 AND protocolo = 'P-1';
SELECT ok('vence antes do evento: vira aviso', (fn_agente_rodar('documentacao', 900)->>'novas')::INT = 1 AND sug('AVCB vence em') IS NOT NULL);
SELECT fn_sugestao_decidir(sug('AVCB vence em'), true) IS NOT NULL;
SELECT ok('ponto de atenção com o nome do agente', count(*) = 1) FROM pontos_atencao_comentarios WHERE texto LIKE 'Sugerido pelo agente Documentação%';

-- Rider: custo do artista
SELECT fn_agente_registrar('rider', 900, jsonb_build_array(jsonb_build_object('chave','r','acao','item_atualizar','titulo','Hotel da Banda','dados',
  jsonb_build_object('planilha_item_id', id, 'antes', '{"quantidade":0}'::jsonb, 'depois', '{"quantidade":10,"observacao":"4 single, 3 duplo"}'::jsonb))), '{}', 'm') IS NOT NULL
  FROM v_planilha WHERE atracao_id = 900 AND artistico = 'hotel';
SELECT fn_sugestao_decidir(sug('Hotel da Banda'), true) IS NOT NULL;
SELECT ok('rider preenche o hotel do artista', quantidade = 10 AND observacao = '4 single, 3 duplo') FROM v_planilha WHERE atracao_id = 900 AND artistico = 'hotel';

-- Check
SELECT fn_agente_registrar('check', 900, '[{"chave":"c1","acao":"conferencia","titulo":"Gradil divergente","dados":{"planilha_item_id":951,"fase":"montagem","status":"divergente","observacao":"faltam grades"}}]', '{}', 'm') IS NOT NULL;
SELECT fn_sugestao_decidir(sug('Gradil divergente'), true) IS NOT NULL;
SELECT ok('check grava a conferência', status = 'divergente' AND conferido_por = auth.uid()) FROM conferencias WHERE planilha_item_id = 951;
SELECT fn_agente_registrar('check', 902, '[{"chave":"c2","acao":"conferencia","titulo":"Item de outro evento","dados":{"planilha_item_id":951,"status":"conforme"}}]', '{}', 'm') IS NOT NULL;
SELECT barra('alvo de outro evento é recusado', 'SELECT fn_sugestao_decidir(' || sug('Item de outro evento') || ', true)', 'não existe mais');

-- ========== Fechamento ==========
SELECT ok('antes do fim só avisa', fn_agente_rodar('fechamento', 900)->'saida' ? 'aviso');
INSERT INTO planilha_itens (evento_id, catalogo_item_id, quantidade, frequencia, valor_unitario, fornecedor_nome, situacao) VALUES
  (901, item('Gerador'), 2, 3, 100, 'Fulano', 'estimado'), (901, item('Gerador'), 1, 6, 200, 'fulano', 'estimado'), (901, item('Internet'), 1, 1, 50, NULL, 'estimado');
UPDATE planilha_itens SET situacao = 'aprovado', valor_unitario = valor_unitario * 1.5 WHERE evento_id = 901 AND catalogo_item_id = item('Gerador');
SELECT ok('estimado 1.800, fechado 2.700, 2 estouros', (r->'saida'->>'estimado')::NUMERIC = 1800 AND (r->'saida'->>'fechado')::NUMERIC = 2700 AND jsonb_array_length(r->'saida'->'estouros') = 2)
  FROM fn_agente_rodar('fechamento', 901) r;
SELECT ok('avisa o que ficou aberto', sug('ficaram sem valor fechado: Internet') IS NOT NULL);
SELECT fn_sugestao_decidir(sug('Gerador: R$ 225,00'), true) IS NOT NULL;
SELECT ok('preço médio com diárias no catálogo', valor_unitario = 225 AND quantidade = 12 AND fornecedor_nome IS NOT NULL) FROM catalogo_precos;
SELECT ok('preço confirmado não é sugerido de novo', (fn_agente_rodar('fechamento', 901)->>'ja_decididas')::INT = 0 AND sug('Gerador: R$') IS NULL);
SELECT barra('ninguém grava preço direto', 'INSERT INTO catalogo_precos (empresa_id, catalogo_item_id, evento_nome, data_evento, valor_unitario, quantidade) VALUES (1, 1, ''x'', now(), 1, 1)', 'permission');
DELETE FROM eventos WHERE id = 901;
SELECT ok('apagar o evento mantém o preço', count(*) = 1) FROM catalogo_precos WHERE evento_id IS NULL AND evento_nome = 'Antiga';
