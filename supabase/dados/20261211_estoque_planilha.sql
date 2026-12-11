-- Backstage · dados do estoque vindos da planilha CONTROLE_DE_ESTOQUE.xlsx (11/12/2026)
-- Rodar UMA vez no Supabase, depois da migration 29 (o seed.sql local traz o mesmo conteúdo).
-- A planilha não diz o depósito de cada item: entram no 4º andar com aviso na observação
-- (corrigir na tela do item com "Transferir").
DO $$
DECLARE
  v_emp BIGINT := (SELECT id FROM empresas WHERE nome = 'EXP Produções');
  v_dep BIGINT;
BEGIN
  IF v_emp IS NULL OR EXISTS (SELECT 1 FROM estoque_itens WHERE empresa_id = v_emp) THEN
    RAISE NOTICE 'Estoque já tem itens (ou a empresa não existe): nada foi importado.';
    RETURN;
  END IF;

  INSERT INTO estoque_depositos (empresa_id, nome, ordem) VALUES
    (v_emp, '4º andar', 1), (v_emp, 'Jardim Espanha', 2), (v_emp, 'CDL', 3), (v_emp, 'Salinha Yasmini', 4)
  ON CONFLICT (empresa_id, nome) DO NOTHING;
  v_dep := (SELECT id FROM estoque_depositos WHERE empresa_id = v_emp AND nome = '4º andar');

  INSERT INTO estoque_itens (id, empresa_id, nome, observacao) OVERRIDING SYSTEM VALUE VALUES
    (1, v_emp, 'Letras "Vem pra cia"',             'Importado da planilha: confira o depósito'),
    (2, v_emp, 'Cesto de lixo aramado',             'Importado da planilha: confira o depósito'),
    (3, v_emp, 'Placa de banheiro masculino preta', 'Importado da planilha: confira o depósito'),
    (4, v_emp, 'Placa de caixa preta',              'Importado da planilha: confira o depósito'),
    (5, v_emp, 'Grade de planta (dfex rio)',        'Importado da planilha: confira o depósito');
  PERFORM setval(pg_get_serial_sequence('estoque_itens', 'id'), (SELECT max(id) FROM estoque_itens));

  INSERT INTO estoque_posicoes (estoque_item_id, deposito_id) SELECT id, v_dep FROM estoque_itens WHERE id BETWEEN 1 AND 5;
  INSERT INTO estoque_movimentos (tipo, estoque_item_id, para_deposito_id, quantidade, observacao) VALUES
    ('entrada', 1, v_dep, 1,  'Importado da planilha CONTROLE DE ESTOQUE'),
    ('entrada', 2, v_dep, 10, 'Importado da planilha CONTROLE DE ESTOQUE'),
    ('entrada', 3, v_dep, 1,  'Importado da planilha CONTROLE DE ESTOQUE'),
    ('entrada', 4, v_dep, 1,  'Importado da planilha CONTROLE DE ESTOQUE'),
    ('entrada', 5, v_dep, 16, 'Importado da planilha CONTROLE DE ESTOQUE');
  INSERT INTO estoque_movimentos (tipo, estoque_item_id, de_deposito_id, quantidade, observacao)
    VALUES ('manutencao', 1, v_dep, 1, 'M quebrado');

  INSERT INTO estoque_necessidades (empresa_id, nome) VALUES (v_emp, 'Caixa para copos'), (v_emp, 'Estante para lonas');
END $$;
