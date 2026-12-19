-- Atividade avulsa vira tarefa (migration 38). Rodar depois de stub + migrations + seed.
-- Della (planejamento) · Paulo (produtor_geral, na equipe) · Rita (arquiteto, fora da equipe)
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;
INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-000000000001','della@exp'),('00000000-0000-0000-0000-000000000002','paulo@exp'),
  ('00000000-0000-0000-0000-000000000003','rita@exp');
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','della@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Paulo','paulo@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000003',1,'Rita','rita@exp','arquiteto');

CREATE FUNCTION t_ok(p BOOLEAN) RETURNS TEXT LANGUAGE sql AS $$ SELECT CASE WHEN p THEN 'ok' ELSE 'FALHOU' END $$;
CREATE FUNCTION t_bloqueia(p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN 'FALHOU: passou sem erro';
EXCEPTION WHEN OTHERS THEN RETURN 'ok (bloqueado: ' || SQLERRM || ')'; END $$;
CREATE FUNCTION t_linha(p_titulo TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT id FROM cronograma_linhas WHERE titulo = p_titulo $$;
CREATE FUNCTION t_tarefa(p_titulo TEXT) RETURNS SETOF tarefas LANGUAGE sql AS $$
  SELECT * FROM tarefas WHERE cronograma_linha_id = t_linha(p_titulo) ORDER BY id DESC LIMIT 1 $$;
GRANT EXECUTE ON FUNCTION t_ok(BOOLEAN), t_bloqueia(TEXT), t_linha(TEXT), t_tarefa(TEXT) TO authenticated;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES (1, 'Festa', fn_hoje() + 30, '00000000-0000-0000-0000-000000000001');
INSERT INTO evento_equipe (evento_id, usuario_id, papel) SELECT id, '00000000-0000-0000-0000-000000000002', 'produtor_geral' FROM eventos WHERE nome = 'Festa';
INSERT INTO setores (evento_id, nome, ordem) SELECT id, 'Geral', 1 FROM eventos WHERE nome = 'Festa';
INSERT INTO cronograma_linhas (evento_id, setor_id, titulo, ordem)
SELECT e.id, s.id, x, 1 FROM eventos e JOIN setores s ON s.evento_id = e.id, unnest(ARRAY['Limpeza pré do espaço', 'Material gráfico']) x WHERE e.nome = 'Festa';

-- 1. Cria a tarefa: manual, prazo hoje + 2, título da atividade, responsável da equipe
SELECT fn_atividade_tarefa(t_linha('Limpeza pré do espaço'), '00000000-0000-0000-0000-000000000002') IS NOT NULL AS criou;
SELECT t_ok(tipo = 'manual' AND prazo = fn_hoje() + 2 AND titulo = 'Limpeza pré do espaço' AND responsavel_id = '00000000-0000-0000-0000-000000000002'
            AND descricao LIKE '%setor Geral%') AS tarefa_certa FROM t_tarefa('Limpeza pré do espaço');
SELECT t_bloqueia($$SELECT fn_atividade_tarefa(t_linha('Limpeza pré do espaço'), '00000000-0000-0000-0000-000000000002')$$) AS so_uma_aberta;
SELECT t_bloqueia($$SELECT fn_atividade_tarefa(t_linha('Material gráfico'), '00000000-0000-0000-0000-000000000003')$$) AS fora_da_equipe;

-- 2. Paulo (equipe, não criou a tarefa) renomeia a atividade e troca o responsável pelo cronograma
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
UPDATE cronograma_linhas SET titulo = 'Limpeza do espaço' WHERE id = t_linha('Limpeza pré do espaço');
SELECT t_ok(titulo = 'Limpeza do espaço') AS renomeou_tarefa FROM t_tarefa('Limpeza do espaço');
SELECT fn_atividade_responsavel(t_linha('Limpeza do espaço'), '00000000-0000-0000-0000-000000000001');
SELECT t_ok(responsavel_id = '00000000-0000-0000-0000-000000000001') AS trocou_resp FROM t_tarefa('Limpeza do espaço');
SELECT t_bloqueia($$SELECT fn_atividade_responsavel(t_linha('Material gráfico'), '00000000-0000-0000-0000-000000000002')$$) AS sem_tarefa_aberta;

-- 3. Rita (fora da equipe) não cria
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT t_bloqueia($$SELECT fn_atividade_tarefa((SELECT id FROM cronograma_linhas WHERE titulo = 'Material gráfico'), '00000000-0000-0000-0000-000000000002')$$) AS rita_bloqueada;

-- 4. Apagar a atividade cancela a tarefa (fica no histórico, sem a linha)
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
SELECT fn_atividade_tarefa(t_linha('Material gráfico'), '00000000-0000-0000-0000-000000000002') IS NOT NULL AS criou2;
CREATE TEMP TABLE t_ids AS SELECT id FROM tarefas WHERE cronograma_linha_id = t_linha('Material gráfico');
DELETE FROM cronograma_linhas WHERE titulo = 'Material gráfico';
SELECT t_ok(status = 'cancelada' AND cronograma_linha_id IS NULL) AS apagar_cancela FROM tarefas WHERE id = (SELECT id FROM t_ids);
SELECT t_ok(texto LIKE '%saiu do cronograma%') AS motivo FROM tarefas_atividade WHERE tarefa_id = (SELECT id FROM t_ids) ORDER BY id DESC LIMIT 1;

-- 5. Concluir a tarefa (pela pessoa) e depois criar outra é permitido
UPDATE tarefas SET status = 'concluida' WHERE cronograma_linha_id = t_linha('Limpeza do espaço');
SELECT fn_atividade_tarefa(t_linha('Limpeza do espaço'), '00000000-0000-0000-0000-000000000002') IS NOT NULL AS nova_depois_de_concluir;

-- 6. Estrutura (linha com item) não vira tarefa
INSERT INTO planilha_itens (evento_id, catalogo_item_id) SELECT e.id, (SELECT min(c.id) FROM catalogo_itens c JOIN categorias k ON k.id = c.categoria_id WHERE k.entra_no_cronograma) FROM eventos e WHERE e.nome = 'Festa';
INSERT INTO cronograma_linhas (evento_id, setor_id, planilha_item_id, ordem)
SELECT e.id, s.id, p.id, 2 FROM eventos e JOIN setores s ON s.evento_id = e.id JOIN planilha_itens p ON p.evento_id = e.id WHERE e.nome = 'Festa';
SELECT t_bloqueia($$SELECT fn_atividade_tarefa((SELECT id FROM cronograma_linhas WHERE planilha_item_id IS NOT NULL), '00000000-0000-0000-0000-000000000002')$$) AS estrutura_nao;

-- 7. Apagar o evento leva tudo junto sem erro
DELETE FROM eventos WHERE nome = 'Festa';
SELECT t_ok(count(*) = 0) AS evento_apagado FROM tarefas WHERE titulo LIKE 'Limpeza%';
