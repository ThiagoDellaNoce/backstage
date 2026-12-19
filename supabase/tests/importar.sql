-- Importar planilha (migrations 36 e 37). Rodar depois de stub + migrations + seed.
-- Della (planejamento) importa; Paulo (produtor_geral) é barrado. Sem tarefas e com tarefas.
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;
INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-000000000001','della@exp'),('00000000-0000-0000-0000-000000000002','paulo@exp');
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','della@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Paulo','paulo@exp','produtor_geral');

CREATE FUNCTION t_ok(p BOOLEAN) RETURNS TEXT LANGUAGE sql AS $$ SELECT CASE WHEN p THEN 'ok' ELSE 'FALHOU' END $$;
CREATE FUNCTION t_cat(p_tipo TEXT) RETURNS BIGINT LANGUAGE sql AS $$
  SELECT id FROM catalogo_itens WHERE tipo_memoria::TEXT = p_tipo ORDER BY ordem LIMIT 1 $$;
-- monta e chama a importação (p_tarefas liga/desliga as tarefas automáticas)
CREATE FUNCTION t_importar(p_nome TEXT, p_tarefas BOOLEAN) RETURNS BIGINT LANGUAGE sql AS $$
  SELECT fn_importar_planilha(
    jsonb_build_object('nome', p_nome, 'data_evento', '2027-03-27'), ARRAY['piso_fechamento','banheiro','cronograma'], '[]', p_tarefas,
    jsonb_build_array(jsonb_build_object('chave', 'C:novo', 'categoria_id', (SELECT min(id) FROM categorias), 'nome', 'Palco móvel teste', 'unidade', 'UND')),
    jsonb_build_array(
      jsonb_build_object('chave', 'L1', 'catalogo_chave', 'C:novo', 'quantidade', 1, 'valor_unitario', 15000, 'situacao', 'estimado'),
      jsonb_build_object('chave', 'M:piso', 'catalogo_item_id', t_cat('piso_fechamento'), 'valor_unitario', 80, 'situacao', 'contratado'),
      jsonb_build_object('chave', 'M:banh', 'catalogo_item_id', t_cat('banheiro'), 'valor_unitario', 100, 'situacao', 'orcado')),
    '["2.00 PISTA"]',
    jsonb_build_array(
      jsonb_build_object('tipo', 'piso_fechamento', 'item_chave', 'M:piso', 'campos', jsonb_build_object('item', 'piso', 'quantidade', 2, 'largura', 10, 'comprimento', 20, 'area_m2', 400, 'valor_unitario', 80)),
      jsonb_build_object('tipo', 'piso_fechamento', 'item_chave', 'M:piso', 'campos', jsonb_build_object('item', 'fechamento', 'quantidade', 10, 'metragem_linear', 23, 'valor_unitario', 35)),
      jsonb_build_object('tipo', 'banheiro', 'item_chave', 'M:banh', 'setor', '2.00 PISTA', 'campos', jsonb_build_object('quantidade', 10, 'quantidade_pne', 2, 'valor_unit_normal', 100, 'valor_unit_pne', 100))),
    jsonb_build_array(
      jsonb_build_object('setor', '2.00 PISTA', 'titulo', 'Pisos', 'item_chave', 'M:piso', 'dias', '[{"dia":-2,"fase":"montagem"},{"dia":0,"fase":"operacao"}]'::jsonb),
      jsonb_build_object('setor', 'GERAL', 'titulo', 'Limpeza do espaço', 'dias', '[{"dia":-1,"fase":"montagem"},{"dia":500,"fase":"desmontagem"}]'::jsonb))
  ) $$;
GRANT EXECUTE ON FUNCTION t_ok(BOOLEAN), t_cat(TEXT), t_importar(TEXT, BOOLEAN) TO authenticated;

SET ROLE authenticated;

-- 1. Produtor não importa
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
DO $$ BEGIN PERFORM t_importar('Barrado', false); RAISE NOTICE 'FALHOU: produtor importou';
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'ok (produtor bloqueado: %)', SQLERRM; END $$;

-- 2. Planejamento importa sem tarefas
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT t_importar('Importado sem tarefas', false) AS evento_sem;
SELECT t_ok(count(*) = 3) AS tres_itens FROM planilha_itens WHERE evento_id = (SELECT id FROM eventos WHERE nome = 'Importado sem tarefas');
SELECT t_ok(count(*) = 0) AS sem_tarefas FROM tarefas WHERE evento_id = (SELECT id FROM eventos WHERE nome = 'Importado sem tarefas');
SELECT t_ok(valor_total = 32805) AS piso_pela_memoria FROM v_planilha
 WHERE evento_id = (SELECT id FROM eventos WHERE nome = 'Importado sem tarefas') AND tipo_memoria = 'piso_fechamento';  -- 400×80 + 23×35
SELECT t_ok(valor_total = 1200) AS banheiro_com_preco FROM v_planilha
 WHERE evento_id = (SELECT id FROM eventos WHERE nome = 'Importado sem tarefas') AND tipo_memoria = 'banheiro';
SELECT t_ok(count(*) = 9) AS crono_3_periodos_e_dia_fora_ignorado FROM cronograma_marcacoes m JOIN cronograma_linhas l ON l.id = m.linha_id
 WHERE l.evento_id = (SELECT id FROM eventos WHERE nome = 'Importado sem tarefas');  -- (2 + 1) dias × 3; o D+500 fica de fora
SELECT t_ok(count(*) = 2) AS setores_criados FROM setores WHERE evento_id = (SELECT id FROM eventos WHERE nome = 'Importado sem tarefas');
SELECT t_ok(count(*) = 1) AS catalogo_novo FROM catalogo_itens WHERE nome = 'Palco móvel teste';
SELECT t_ok(current_setting('backstage.sem_tarefas', true) IS DISTINCT FROM '1') AS flag_desligada;

-- 3. Com tarefas; o catálogo novo é reaproveitado (mesmo nome)
SELECT t_importar('Importado com tarefas', true) AS evento_com;
SELECT t_ok(count(*) = 3) AS tarefas_criadas FROM tarefas WHERE evento_id = (SELECT id FROM eventos WHERE nome = 'Importado com tarefas');
SELECT t_ok(count(*) = 1) AS catalogo_sem_duplicar FROM catalogo_itens WHERE nome = 'Palco móvel teste';

-- 4. Item sem tarefa ganha a tarefa quando a situação muda
UPDATE planilha_itens SET situacao = 'orcado'
 WHERE evento_id = (SELECT id FROM eventos WHERE nome = 'Importado sem tarefas') AND situacao = 'estimado';
SELECT t_ok(count(*) = 1) AS tarefa_nasce_depois FROM tarefas WHERE evento_id = (SELECT id FROM eventos WHERE nome = 'Importado sem tarefas');

-- 5. Relatório (migration 39): medidas das memórias do evento importado; produtor não lê
SELECT t_ok(quantidade = 400) AS rel_piso FROM v_relatorio_medidas
 WHERE evento_id = (SELECT id FROM eventos WHERE nome = 'Importado sem tarefas') AND medida = 'piso_m2';
SELECT t_ok(quantidade = 23) AS rel_fechamento FROM v_relatorio_medidas
 WHERE evento_id = (SELECT id FROM eventos WHERE nome = 'Importado sem tarefas') AND medida = 'fechamento_ml';
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT t_ok(count(*) = 0) AS rel_produtor_nao_le FROM v_relatorio_medidas;
