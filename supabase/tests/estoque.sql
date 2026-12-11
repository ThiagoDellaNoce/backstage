-- Teste do Estoque e da Lista de frete (migration 29). Rodar depois de stub + migrations + seed (o seed traz os dados da planilha).
-- Usuários: 1 Della (planejamento) · 2 Diego (produtor_geral, na equipe do evento A) · 3 Fora (produtor_geral, fora da equipe)
-- Cada linha mostra "ok" ou "FALHOU".
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;
INSERT INTO auth.users VALUES
  ('00000000-0000-0000-0000-000000000001','della@exp'),('00000000-0000-0000-0000-000000000002','diego@exp'),
  ('00000000-0000-0000-0000-000000000003','fora@exp');
INSERT INTO usuarios (id, empresa_id, nome, email, papel) VALUES
  ('00000000-0000-0000-0000-000000000001',1,'Della','della@exp','planejamento'),
  ('00000000-0000-0000-0000-000000000002',1,'Diego','diego@exp','produtor_geral'),
  ('00000000-0000-0000-0000-000000000003',1,'Fora','fora@exp','produtor_geral');

CREATE FUNCTION t_bloqueia(p_sql TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'FALHOU: passou sem erro';
EXCEPTION WHEN OTHERS THEN
  RETURN 'ok (bloqueado: ' || SQLERRM || ')';
END $$;
CREATE FUNCTION t_ok(p BOOLEAN) RETURNS TEXT LANGUAGE sql AS $$ SELECT CASE WHEN p THEN 'ok' ELSE 'FALHOU' END $$;
CREATE FUNCTION t_dep(p_nome TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT id FROM estoque_depositos WHERE nome = p_nome $$;
GRANT EXECUTE ON FUNCTION t_bloqueia(TEXT), t_ok(BOOLEAN), t_dep(TEXT) TO authenticated;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';

-- ---------------------------------------------------------------------
SELECT 'B1a 4 depósitos' AS teste, t_ok(count(*) = 4) AS r FROM estoque_depositos;
SELECT 'B1b 5 itens' AS teste, t_ok(count(*) = 5) AS r FROM estoque_itens;
SELECT 'B1c grade: total 16, disponível 16, no 4º andar' AS teste,
  t_ok(total = 16 AND disponivel = 16 AND no_deposito = 16) AS r FROM v_estoque_saldo WHERE id = 5;
SELECT 'B1d letras: 1 em manutenção, disponível 0' AS teste,
  t_ok(total = 1 AND manutencao = 1 AND disponivel = 0) AS r FROM v_estoque_saldo WHERE id = 1;
SELECT 'B1e necessidades' AS teste, t_ok(count(*) = 2) AS r FROM estoque_necessidades;
SELECT 'B1f módulo frete existe' AS teste, t_ok(count(*) = 1) AS r FROM modulos WHERE codigo = 'frete';

-- Eventos A (Diego na equipe) e B
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES
  (1,'Evento A','2026-12-20','00000000-0000-0000-0000-000000000001'),
  (1,'Evento B','2026-12-22','00000000-0000-0000-0000-000000000001');
INSERT INTO evento_equipe VALUES (1,'00000000-0000-0000-0000-000000000002','produtor_geral');

-- B2 lista de frete do evento A: 2× grade (4º andar) + avulso
INSERT INTO frete_grupos (evento_id, nome, ordem) VALUES (1, 'Estrutura', 1);
INSERT INTO frete_itens (evento_id, grupo_id, ordem, estoque_item_id, quantidade, deposito_id)
  VALUES (1, 1, 1, 5, 2, t_dep('4º andar'));
INSERT INTO frete_itens (evento_id, grupo_id, ordem, nome, quantidade) VALUES (1, 1, 2, 'Água', 10);
SELECT 'B2a reservado 2, disponível 14' AS teste, t_ok(reservado = 2 AND disponivel = 14) AS r FROM v_estoque_saldo WHERE id = 5;
SELECT 'B2b avulso não reserva' AS teste, t_ok(sum(reservado) = 2) AS r FROM v_frete_itens WHERE evento_id = 1;
SELECT 'B2c item do estoque sem depósito' AS teste,
  t_bloqueia($$INSERT INTO frete_itens (evento_id, estoque_item_id, quantidade) VALUES (1, 5, 1)$$) AS r;
SELECT 'B2d avulso sem nome' AS teste,
  t_bloqueia($$INSERT INTO frete_itens (evento_id, quantidade) VALUES (1, 1)$$) AS r;
UPDATE eventos SET status = 'encerrado' WHERE id = 1;
SELECT 'B2e evento encerrado não reserva' AS teste, t_ok(reservado = 0 AND disponivel = 16) AS r FROM v_estoque_saldo WHERE id = 5;
UPDATE eventos SET status = 'planejamento' WHERE id = 1;

-- B3 saída de 2 pela linha
INSERT INTO estoque_movimentos (tipo, estoque_item_id, de_deposito_id, evento_id, frete_item_id, quantidade, responsavel)
  VALUES ('saida', 5, t_dep('4º andar'), 1, 1, 2, 'Jean');
SELECT 'B3a reservado 0, fora 2, no depósito 14' AS teste,
  t_ok(reservado = 0 AND fora = 2 AND no_deposito = 14 AND total = 16) AS r FROM v_estoque_saldo WHERE id = 5;
SELECT 'B3b linha: saiu 2, fora 2' AS teste, t_ok(saiu = 2 AND fora = 2) AS r FROM v_frete_itens WHERE id = 1;
SELECT 'B3c nome do evento guardado e lançado por Della' AS teste,
  t_ok(evento_nome = 'Evento A' AND usuario_id = '00000000-0000-0000-0000-000000000001' AND origem = 'deposito') AS r
  FROM estoque_movimentos WHERE frete_item_id = 1;

-- B4 saída maior do que o depósito tem
SELECT 'B4 saída de 20' AS teste,
  t_bloqueia($$INSERT INTO estoque_movimentos (tipo, estoque_item_id, de_deposito_id, evento_id, quantidade) VALUES ('saida', 5, t_dep('4º andar'), 2, 20)$$) AS r;

-- B5 retorno 1 ok + 1 com avaria
INSERT INTO estoque_movimentos (tipo, estoque_item_id, para_deposito_id, evento_id, frete_item_id, quantidade)
  VALUES ('retorno', 5, t_dep('4º andar'), 1, 1, 1);
INSERT INTO estoque_movimentos (tipo, origem, estoque_item_id, evento_id, frete_item_id, quantidade, observacao)
  VALUES ('manutencao', 'evento', 5, 1, 1, 1, 'Quebrou');
SELECT 'B5a fora 0, manutenção 1, no depósito 15' AS teste,
  t_ok(fora = 0 AND manutencao = 1 AND no_deposito = 15 AND total = 16) AS r FROM v_estoque_saldo WHERE id = 5;
SELECT 'B5b linha: voltou 1, manutenção 1, fora 0' AS teste, t_ok(voltou = 1 AND manutencao = 1 AND fora = 0) AS r FROM v_frete_itens WHERE id = 1;
SELECT 'B5c retorno de mais 1' AS teste,
  t_bloqueia($$INSERT INTO estoque_movimentos (tipo, estoque_item_id, para_deposito_id, evento_id, quantidade) VALUES ('retorno', 5, t_dep('4º andar'), 1, 1)$$) AS r;
SELECT 'B5d tipo e lugares incoerentes' AS teste,
  t_bloqueia($$INSERT INTO estoque_movimentos (tipo, estoque_item_id, para_deposito_id, quantidade) VALUES ('saida', 5, t_dep('CDL'), 1)$$) AS r;
INSERT INTO estoque_movimentos (tipo, estoque_item_id, para_deposito_id, quantidade) VALUES ('retorno_manutencao', 5, t_dep('4º andar'), 1);
SELECT 'B5e volta da manutenção' AS teste, t_ok(manutencao = 0 AND no_deposito = 16) AS r FROM v_estoque_saldo WHERE id = 5;

-- B6 transferência de 5 para o CDL
INSERT INTO estoque_movimentos (tipo, estoque_item_id, de_deposito_id, para_deposito_id, quantidade)
  VALUES ('transferencia', 5, t_dep('4º andar'), t_dep('CDL'), 5);
SELECT 'B6 4º andar 11, CDL 5' AS teste,
  t_ok(string_agg(d.nome || '=' || v.qtd, ',' ORDER BY d.nome) = '4º andar=11,CDL=5') AS r
  FROM v_estoque_deposito v JOIN estoque_depositos d ON d.id = v.deposito_id WHERE v.item_id = 5 AND v.qtd <> 0;

-- B7 desativar depósito
SELECT 'B7a desativar CDL com peças' AS teste, t_bloqueia($$UPDATE estoque_depositos SET ativo = false WHERE nome = 'CDL'$$) AS r;
UPDATE estoque_depositos SET ativo = false WHERE nome = 'Salinha Yasmini';
SELECT 'B7b desativar vazio' AS teste, t_ok(NOT ativo) AS r FROM estoque_depositos WHERE nome = 'Salinha Yasmini';
UPDATE estoque_depositos SET ativo = true WHERE nome = 'Salinha Yasmini';

-- B8 ajuste de contagem
INSERT INTO estoque_movimentos (tipo, estoque_item_id, para_deposito_id, quantidade, observacao)
  VALUES ('ajuste', 5, t_dep('CDL'), -1, 'Contagem');
SELECT 'B8a ajuste −1' AS teste, t_ok(total = 15) AS r FROM v_estoque_saldo WHERE id = 5;
SELECT 'B8b ajuste zero' AS teste,
  t_bloqueia($$INSERT INTO estoque_movimentos (tipo, estoque_item_id, para_deposito_id, quantidade) VALUES ('ajuste', 5, t_dep('CDL'), 0)$$) AS r;
SELECT 'B8c saída com quantidade negativa' AS teste,
  t_bloqueia($$INSERT INTO estoque_movimentos (tipo, estoque_item_id, de_deposito_id, evento_id, quantidade) VALUES ('saida', 5, t_dep('CDL'), 2, -1)$$) AS r;

-- B9 evento B: sai 3, perde 1, 1 em manutenção; excluir o evento não devolve nada ao depósito
INSERT INTO frete_itens (evento_id, estoque_item_id, quantidade, deposito_id) VALUES (2, 5, 3, t_dep('CDL'));
INSERT INTO estoque_movimentos (tipo, estoque_item_id, de_deposito_id, evento_id, frete_item_id, quantidade)
  SELECT 'saida', 5, t_dep('CDL'), 2, id, 3 FROM frete_itens WHERE evento_id = 2;
INSERT INTO estoque_movimentos (tipo, origem, estoque_item_id, evento_id, quantidade) VALUES ('perda', 'evento', 5, 2, 1);
INSERT INTO estoque_movimentos (tipo, origem, estoque_item_id, evento_id, quantidade) VALUES ('manutencao', 'evento', 5, 2, 1);
SELECT 'B9a antes: no depósito 12, fora 1, manutenção 1, perdido 1' AS teste,
  t_ok(no_deposito = 12 AND fora = 1 AND manutencao = 1 AND perdido = 1 AND total = 14) AS r FROM v_estoque_saldo WHERE id = 5;
DELETE FROM eventos WHERE id = 2;
SELECT 'B9b depois: os mesmos números' AS teste,
  t_ok(no_deposito = 12 AND fora = 1 AND manutencao = 1 AND perdido = 1 AND total = 14) AS r FROM v_estoque_saldo WHERE id = 5;
SELECT 'B9c movimentos ficam com o nome do evento' AS teste,
  t_ok(count(*) = 3 AND bool_and(evento_id IS NULL)) AS r FROM estoque_movimentos WHERE evento_nome = 'Evento B';
SELECT 'B9d lista do evento B apagada' AS teste, t_ok(count(*) = 0) AS r FROM frete_itens WHERE evento_id = 2;
INSERT INTO estoque_movimentos (tipo, estoque_item_id, para_deposito_id, quantidade) VALUES ('retorno', 5, t_dep('CDL'), 1);
SELECT 'B9f fora 0 depois do retorno sem evento' AS teste, t_ok(fora = 0) AS r FROM v_estoque_saldo WHERE id = 5;

-- B10 posição (local, prateleira, caixa) aparece mesmo sem peças
INSERT INTO estoque_posicoes (estoque_item_id, deposito_id, local, prateleira, caixa) VALUES (5, t_dep('Jardim Espanha'), 'Galpão', 'P4', 'C1');
SELECT 'B10 posição sem peças' AS teste, t_ok(qtd = 0 AND prateleira = 'P4') AS r
  FROM v_estoque_deposito WHERE item_id = 5 AND deposito_id = t_dep('Jardim Espanha');

-- ---------------------------------------------------------------------
-- Permissões
-- Evento C (sem o Diego) reserva 3 cestos
INSERT INTO eventos (empresa_id, nome, data_evento, criado_por) VALUES (1,'Evento C','2026-12-28','00000000-0000-0000-0000-000000000001');
INSERT INTO frete_itens (evento_id, estoque_item_id, quantidade, deposito_id) SELECT id, 2, 3, t_dep('4º andar') FROM eventos WHERE nome = 'Evento C';

SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
SELECT 'P8a Diego vê a reserva de um evento fora da equipe no saldo' AS teste,
  t_ok(reservado = 3 AND disponivel = 7) AS r FROM v_estoque_saldo WHERE id = 2;
SELECT 'P8b e no depósito' AS teste, t_ok(reservado = 3) AS r FROM v_estoque_deposito WHERE item_id = 2 AND deposito_id = t_dep('4º andar');
SELECT 'P8c reservas com o nome do evento' AS teste, t_ok(count(*) = 1 AND min(evento_nome) = 'Evento C') AS r
  FROM v_estoque_reservas WHERE estoque_item_id = 2;
SELECT 'P8d mas não a linha da lista' AS teste, t_ok(count(*) = 0) AS r FROM frete_itens WHERE estoque_item_id = 2;
SELECT 'P1a Diego cria item' AS teste, t_bloqueia($$INSERT INTO estoque_itens (empresa_id, nome) VALUES (1, 'X')$$) AS r;
SELECT 'P1b Diego cria depósito' AS teste, t_bloqueia($$INSERT INTO estoque_depositos (empresa_id, nome) VALUES (1, 'X')$$) AS r;
SELECT 'P1c Diego vê o estoque' AS teste, t_ok(count(*) = 5) AS r FROM v_estoque_saldo;
INSERT INTO estoque_movimentos (tipo, estoque_item_id, de_deposito_id, evento_id, quantidade, usuario_id)
  VALUES ('saida', 2, t_dep('4º andar'), 1, 1, '00000000-0000-0000-0000-000000000001');
SELECT 'P2 Diego registra saída (lançado por ele)' AS teste,
  t_ok(usuario_id = '00000000-0000-0000-0000-000000000002') AS r FROM estoque_movimentos WHERE estoque_item_id = 2 AND tipo = 'saida';
WITH x AS (DELETE FROM estoque_movimentos WHERE estoque_item_id = 2 RETURNING 1)
SELECT 'P3 Diego apaga movimento' AS teste, t_ok(count(*) = 0) AS r FROM x;
INSERT INTO frete_itens (evento_id, nome, quantidade) VALUES (1, 'Gelo', 5);
SELECT 'P4a Diego mexe na lista do evento A' AS teste, t_ok(count(*) = 1) AS r FROM frete_itens WHERE nome = 'Gelo';
UPDATE frete_itens SET separado = true WHERE nome = 'Gelo';
SELECT 'P4b separado por Diego' AS teste, t_ok(separado_por = '00000000-0000-0000-0000-000000000002' AND separado_em IS NOT NULL) AS r
  FROM frete_itens WHERE nome = 'Gelo';
INSERT INTO estoque_necessidades (empresa_id, nome) VALUES (1, 'Lacres');
INSERT INTO frete_listas (evento_id, imagem) VALUES (1, '{"fita":"SÁB 12.12"}')
  ON CONFLICT (evento_id) DO UPDATE SET imagem = excluded.imagem;
SELECT 'H2 Diego salva as opções da imagem' AS teste, t_ok(imagem->>'fita' = 'SÁB 12.12') AS r FROM frete_listas WHERE evento_id = 1;
SELECT 'P5 Diego pede necessidade' AS teste, t_ok(criado_por = '00000000-0000-0000-0000-000000000002') AS r FROM estoque_necessidades WHERE nome = 'Lacres';
SELECT 'S1a Diego lê foto do estoque' AS teste, t_ok(fn_acesso_foto_estoque('estoque/5/x.jpg', false)) AS r;
SELECT 'S1b Diego envia foto' AS teste,
  t_bloqueia($$INSERT INTO storage.objects (bucket_id, name) VALUES ('anexos', 'estoque/5/x.jpg')$$) AS r;

SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
SELECT 'P4c Fora não vê a lista do evento A' AS teste, t_ok(count(*) = 0) AS r FROM frete_itens;
SELECT 'P4d Fora não insere na lista do evento A' AS teste,
  t_bloqueia($$INSERT INTO frete_itens (evento_id, nome, quantidade) VALUES (1, 'X', 1)$$) AS r;

SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
INSERT INTO storage.objects (bucket_id, name) VALUES ('anexos', 'estoque/5/x.jpg');
SELECT 'S1c Della envia foto' AS teste, t_ok(count(*) = 1) AS r FROM storage.objects WHERE name = 'estoque/5/x.jpg';
SELECT 'S1d foto de item que não existe' AS teste,
  t_bloqueia($$INSERT INTO storage.objects (bucket_id, name) VALUES ('anexos', 'estoque/999/x.jpg')$$) AS r;
WITH x AS (DELETE FROM estoque_movimentos WHERE estoque_item_id = 2 AND tipo = 'saida' RETURNING 1)
SELECT 'P6 Della desfaz movimento' AS teste, t_ok(count(*) = 1) AS r FROM x;
SELECT 'P7 apagar entrada que deixaria saldo negativo' AS teste,
  t_bloqueia($$DELETE FROM estoque_movimentos WHERE estoque_item_id = 5 AND tipo = 'entrada'$$) AS r;
SELECT 'H1 histórico registra frete e depósitos' AS teste,
  t_ok(count(DISTINCT tabela) >= 3) AS r FROM historico WHERE tabela IN ('frete_itens', 'frete_grupos', 'estoque_depositos', 'estoque_necessidades');
RESET ROLE;
