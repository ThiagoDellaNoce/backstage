-- Agentes: medidas direto na memória, corrigir antes de aprovar e tarefas (migration 49). Depois de stub + migrations + seed. Tudo "ok".
-- 1 Della (planejamento) · 2 Diego (produtor, na equipe) · 3 Outra empresa
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON agente_execucoes, agente_sugestoes, catalogo_precos FROM authenticated;
INSERT INTO empresas (id, nome) OVERRIDING SYSTEM VALUE VALUES (2, 'Outra');
INSERT INTO auth.users SELECT ('00000000-0000-0000-0000-00000000000' || n)::uuid, n || '@exp' FROM generate_series(1, 3) n;
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','1@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Diego','2@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000003',2,'Outra','3@exp','planejamento');
SELECT fn_mao_obra_catalogo(1);
CREATE FUNCTION ok(n TEXT, p BOOLEAN) RETURNS TEXT LANGUAGE sql AS $$ SELECT CASE WHEN p THEN 'ok' ELSE 'FALHOU' END || ' · ' || n $$;
CREATE FUNCTION barra(n TEXT, p_sql TEXT, p_msg TEXT DEFAULT '') RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN 'FALHOU · ' || n || ' (passou)';
EXCEPTION WHEN OTHERS THEN RETURN ok(n || ' (' || SQLERRM || ')', SQLERRM ILIKE '%' || p_msg || '%'); END $$;
CREATE FUNCTION item(p TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT id FROM catalogo_itens WHERE nome = p AND empresa_id = 1 $$;
CREATE FUNCTION sug(p TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT max(id) FROM agente_sugestoes WHERE chave = p $$;
CREATE FUNCTION criado(p TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT resultado_id FROM agente_sugestoes WHERE id = sug(p) $$;
-- registra uma sugestão item_criar do briefing
CREATE FUNCTION propor(p_chave TEXT, p_item TEXT, p_dados JSONB) RETURNS JSONB LANGUAGE sql AS $$
  SELECT fn_agente_registrar('briefing', 900, jsonb_build_array(jsonb_build_object('chave', p_chave, 'acao', 'item_criar', 'titulo', p_chave,
    'dados', p_dados || jsonb_build_object('catalogo_item_id', item(p_item)))), '{}', 'm') $$;
GRANT EXECUTE ON FUNCTION ok(TEXT, BOOLEAN), barra(TEXT, TEXT, TEXT), item(TEXT), sug(TEXT), criado(TEXT), propor(TEXT, TEXT, JSONB) TO authenticated;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO eventos (id, empresa_id, nome, data_evento, publico_estimado, criado_por) OVERRIDING SYSTEM VALUE VALUES (900, 1, 'Festa', fn_hoje() + 30, 5000, auth.uid());
INSERT INTO evento_equipe VALUES (900, '00000000-0000-0000-0000-000000000002', 'produtor_geral');

-- ========== Medidas direto na memória ==========
SELECT propor('tendas', 'Gradil e tendas', '{"descritivo":"Bar","medidas":{"peca":"tenda","quantidade":6,"largura":10,"comprimento":10}}') IS NOT NULL;
SELECT propor('lona', 'Gradil e tendas', '{"medidas":{"peca":"fechamento_lona","quantidade":2,"largura":10}}') IS NOT NULL;
SELECT propor('gradil', 'Gradil e tendas', '{"medidas":{"peca":"gradil","quantidade":80}}') IS NOT NULL;
SELECT propor('piso', 'Piso e fechamentos', '{"medidas":{"peca":"piso","quantidade":2,"largura":10,"comprimento":5}}') IS NOT NULL;
SELECT propor('fechamento', 'Piso e fechamentos', '{"medidas":{"peca":"fechamento","quantidade":1,"comprimento":450}}') IS NOT NULL;
SELECT propor('led', 'Painel de LED', '{"descritivo":"Laterais","medidas":{"peca":"painel","quantidade":2,"largura":4,"altura":3}}') IS NOT NULL;
SELECT ok('nada entra antes de aprovar', count(*) = 0) FROM planilha_itens WHERE evento_id = 900;
SELECT ok('as 6 entram juntas', count(*) = 6 AND NOT bool_or(x ? 'erro')) FROM jsonb_array_elements(fn_sugestoes_decidir((SELECT array_agg(id) FROM agente_sugestoes), true)) x;
SELECT ok('6 tendas 10x10 = 600 m² na planilha', bool_or(p.quantidade_final = 600 AND p.descritivo = 'Bar' AND m.quantidade = 6 AND m.largura = 10 AND m.comprimento = 10))
  FROM v_planilha p JOIN mem_gradil_tenda m ON m.planilha_item_id = p.id WHERE p.id = criado('tendas');
SELECT ok('2 lonas de 10 m = 54 m², com 2,70 de altura', bool_or(lonas_m2 = 54 AND altura = 2.7 AND estilo = 'lona')) FROM mem_gradil_tenda WHERE planilha_item_id = criado('lona');
SELECT ok('80 gradis = 160 m lineares', bool_or(gradil_ml = 160 AND estilo = 'gradil')) FROM mem_gradil_tenda WHERE planilha_item_id = criado('gradil');
SELECT ok('2 pisos 10x5 = 100 m²', bool_or(p.quantidade_final = 100 AND m.area_m2 = 100)) FROM v_planilha p JOIN mem_piso_fechamento m ON m.planilha_item_id = p.id WHERE p.id = criado('piso');
SELECT ok('fechamento guarda os 450 m lineares', bool_or(metragem_linear = 450 AND area_m2 IS NULL)) FROM mem_piso_fechamento WHERE planilha_item_id = criado('fechamento');
SELECT ok('2 painéis 4x3 = 2 linhas e 24 m²', count(*) = 2 AND bool_and(p.quantidade_final = 24 AND m.local IS NOT NULL)) FROM v_planilha p JOIN mem_painel_led m ON m.planilha_item_id = p.id WHERE p.id = criado('led');
SELECT ok('as 3 memórias aparecem no evento', count(*) = 3) FROM evento_modulos WHERE evento_id = 900 AND ativo AND modulo IN ('gradil_tenda', 'piso_fechamento', 'painel_led');

-- medida ruim não entra pela metade
SELECT propor('peca_errada', 'Painel de LED', '{"medidas":{"peca":"tenda","quantidade":1,"largura":4,"comprimento":3}}') IS NOT NULL;
SELECT propor('sem_lado', 'Gradil e tendas', '{"medidas":{"peca":"tenda","quantidade":1,"largura":4}}') IS NOT NULL;
SELECT propor('led_demais', 'Painel de LED', '{"medidas":{"peca":"painel","quantidade":51,"largura":4,"altura":3}}') IS NOT NULL;
SELECT barra('medida de outra memória', 'SELECT fn_sugestao_decidir(' || sug('peca_errada') || ', true)', 'medida');
SELECT barra('medida incompleta', 'SELECT fn_sugestao_decidir(' || sug('sem_lado') || ', true)', 'medida');
SELECT barra('mais de 50 painéis', 'SELECT fn_sugestao_decidir(' || sug('led_demais') || ', true)', '50 pain');
SELECT ok('nenhum item ficou pela metade', count(*) = 6) FROM planilha_itens WHERE evento_id = 900;

-- ========== Tarefas ==========
SELECT ok('cada item aprovado ganhou a tarefa Negociar, para quem aprovou, em 3 dias', count(*) = 6 AND count(DISTINCT planilha_item_id) = 6)
  FROM tarefas WHERE evento_id = 900 AND tipo = 'negociar' AND status = 'aberta' AND responsavel_id = auth.uid() AND prazo = fn_hoje() + 3;
SELECT propor('recusado', 'Gerador', '{}') IS NOT NULL;
SELECT fn_sugestao_decidir(sug('recusado'), false) IS NOT NULL;
SELECT ok('recusar não cria item nem tarefa', count(*) = 6) FROM tarefas WHERE evento_id = 900;
SELECT fn_agente_registrar('briefing', 900, '[{"chave":"frete","acao":"ligar_modulo","titulo":"Ligar Lista de frete","dados":{"modulo":"frete"}}]', '{}', 'm') IS NOT NULL;
SELECT fn_sugestao_decidir(sug('frete'), true) IS NOT NULL;
SELECT ok('ligar a Lista de frete cria a tarefa dela, para o produtor geral', count(*) = 1) FROM tarefas
 WHERE evento_id = 900 AND tipo = 'frete' AND status = 'aberta' AND responsavel_id = '00000000-0000-0000-0000-000000000002';
SELECT fn_agente_rodar('dimensionamento', 900) IS NOT NULL;
SELECT fn_sugestoes_decidir((SELECT array_agg(id) FROM agente_sugestoes WHERE agente = 'dimensionamento'), true) IS NOT NULL;
SELECT ok('banheiros e seguranças do Dimensionamento também', count(*) = 8) FROM tarefas WHERE evento_id = 900 AND tipo = 'negociar' AND status = 'aberta';

-- ========== Corrigir antes de aprovar ==========
SELECT propor('seg', 'Rádios', '{"descritivo":"entre 45 e 50"}') IS NOT NULL;
SELECT ok('corrigir devolve a sugestão, ainda pendente', bool_or(r->>'status' = 'pendente' AND r->'dados'->>'quantidade' = '48' AND (r->'dados'->>'corrigido')::BOOLEAN))
  FROM fn_sugestao_corrigir(sug('seg'), '{"quantidade":48,"descritivo":"Equipe"}') r;
SELECT propor('seg', 'Rádios', '{"descritivo":"entre 45 e 50"}') IS NOT NULL;
SELECT ok('ler de novo não apaga a correção', bool_or(dados->>'quantidade' = '48')) FROM agente_sugestoes WHERE id = sug('seg');
SELECT fn_sugestao_decidir(sug('seg'), true) IS NOT NULL;
SELECT ok('entra o corrigido', bool_or(p.quantidade = 48 AND p.descritivo = 'Equipe')) FROM planilha_itens p WHERE p.id = criado('seg');
SELECT ok('a tarefa sai com o item corrigido', bool_or(titulo_final LIKE '%Rádios%' AND item_descritivo = 'Equipe')) FROM v_tarefas WHERE planilha_item_id = criado('seg');
SELECT barra('decidida não corrige', 'SELECT fn_sugestao_corrigir(' || sug('seg') || ', ''{"quantidade":1}'')', 'já foi decidida');

SELECT propor('tenda2', 'Gradil e tendas', '{"descritivo":"VIP","medidas":{"peca":"tenda","quantidade":2,"largura":10,"comprimento":10}}') IS NOT NULL;
SELECT fn_sugestao_corrigir(sug('tenda2'), '{"quantidade":3,"largura":5,"descritivo":""}') IS NOT NULL;
SELECT fn_sugestao_decidir(sug('tenda2'), true) IS NOT NULL;
SELECT ok('corrigir a medida refaz a conta e limpa o descritivo', bool_or(quantidade_final = 150 AND descritivo IS NULL)) FROM v_planilha WHERE id = criado('tenda2');

SELECT propor('ruim', 'Rádios', '{"quantidade":2}') IS NOT NULL;
SELECT barra('quantidade zero', 'SELECT fn_sugestao_corrigir(' || sug('ruim') || ', ''{"quantidade":0}'')', 'maior que zero');
SELECT barra('texto na quantidade', 'SELECT fn_sugestao_corrigir(' || sug('ruim') || ', ''{"quantidade":"muitos"}'')', 'maior que zero');
SELECT barra('outro campo', 'SELECT fn_sugestao_corrigir(' || sug('ruim') || ', ''{"catalogo_item_id":1}'')', 'corrigir');
SELECT barra('medida em item sem medida', 'SELECT fn_sugestao_corrigir(' || sug('ruim') || ', ''{"largura":1}'')', 'corrigir');
SELECT ok('quantidade apagada volta ao padrão', NOT r->'dados' ? 'quantidade') FROM fn_sugestao_corrigir(sug('ruim'), '{"quantidade":null}') r;
SELECT barra('função interna fechada', 'SELECT fn_agente_medidas(900, 1, ''{}'')', 'permission');
SELECT sug('ruim') AS ruim \gset
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT barra('produtor não corrige', 'SELECT fn_sugestao_corrigir(' || :ruim || ', ''{"quantidade":1}'')', 'gestor');
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT barra('outra empresa não corrige', 'SELECT fn_sugestao_corrigir(' || :ruim || ', ''{"quantidade":1}'')', 'não encontrada');
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

-- banheiros e custo do artista
INSERT INTO eventos (id, empresa_id, nome, data_evento, publico_estimado, criado_por) OVERRIDING SYSTEM VALUE VALUES (901, 1, 'Outra', fn_hoje() + 40, 800, auth.uid());
SELECT fn_agente_rodar('dimensionamento', 901) IS NOT NULL;
SELECT barra('meio banheiro', 'SELECT fn_sugestao_corrigir(' || id || ', ''{"quantidade":1.5}'')', 'inteiro') FROM agente_sugestoes WHERE evento_id = 901 AND acao = 'banheiro_linha';
SELECT fn_sugestao_corrigir(id, '{"quantidade":14}') IS NOT NULL FROM agente_sugestoes WHERE evento_id = 901 AND acao = 'banheiro_linha';
SELECT fn_sugestao_decidir(id, true) IS NOT NULL FROM agente_sugestoes WHERE evento_id = 901 AND acao = 'banheiro_linha';
SELECT ok('banheiros corrigidos para 14', bool_or(quantidade_final = 14)) FROM v_planilha WHERE evento_id = 901 AND tipo_memoria = 'banheiro';
INSERT INTO atracoes (id, evento_id, nome) OVERRIDING SYSTEM VALUE VALUES (900, 900, 'Banda');
SELECT fn_agente_registrar('rider', 900, jsonb_build_array(jsonb_build_object('chave', 'hotel', 'acao', 'item_atualizar', 'titulo', 'Hotel', 'dados',
  jsonb_build_object('planilha_item_id', id, 'antes', '{"observacao":null}'::jsonb, 'depois', '{"observacao":"4 single"}'::jsonb))), '{}', 'm') IS NOT NULL
  FROM v_planilha WHERE atracao_id = 900 AND artistico = 'hotel';
SELECT fn_sugestao_corrigir(sug('hotel'), '{"quantidade":4,"observacao":"4 single, 2 noites"}') IS NOT NULL;
SELECT fn_sugestao_decidir(sug('hotel'), true) IS NOT NULL;
SELECT ok('hotel entra com a quantidade e a observação corrigidas', bool_or(quantidade = 4 AND observacao = '4 single, 2 noites')) FROM v_planilha WHERE atracao_id = 900 AND artistico = 'hotel';
