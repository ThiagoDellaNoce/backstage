-- =====================================================================
-- Backstage · migration 35 (19/12/2026)
-- Cadastros de fornecedores e hotéis (item 2 de 19/12, decisões do Della):
--   · fornecedor ganha PIX, cidade, observações e VÁRIAS categorias do
--     catálogo (tabela fornecedor_categorias); a coluna antiga `categoria`
--     (texto, vazia) fica sem uso;
--   · hotel ganha telefone, e-mail, observações e ativo;
--   · tirar da lista = DESATIVAR sempre (ninguém apaga: o DELETE sai das regras);
--   · nome repetido não entra (mesma comparação da planilha: sem diferenciar
--     maiúsculas e espaços; hotel = nome + cidade);
--   · todos da empresa leem (inclusive dados bancários e PIX); só gestor e
--     planejamento cadastram e editam.
-- Só acrescenta colunas/tabela e troca as regras de escrita.
-- =====================================================================

ALTER TABLE fornecedores ADD COLUMN pix TEXT, ADD COLUMN cidade TEXT, ADD COLUMN observacao TEXT;
COMMENT ON COLUMN fornecedores.categoria IS 'Sem uso desde a migration 35 (categorias em fornecedor_categorias).';

ALTER TABLE hoteis ADD COLUMN telefone TEXT, ADD COLUMN email TEXT, ADD COLUMN observacao TEXT,
                   ADD COLUMN ativo BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX fornecedores_nome_unico ON fornecedores (empresa_id, fn_nome_chave(nome));
CREATE UNIQUE INDEX hoteis_nome_cidade_unico ON hoteis (empresa_id, fn_nome_chave(nome), coalesce(fn_nome_chave(cidade), ''));

-- Categorias do catálogo que o fornecedor atende (várias)
CREATE TABLE fornecedor_categorias (
  fornecedor_id BIGINT NOT NULL REFERENCES fornecedores(id) ON DELETE CASCADE,
  categoria_id  BIGINT NOT NULL REFERENCES categorias(id) ON DELETE CASCADE,
  PRIMARY KEY (fornecedor_id, categoria_id)
);
ALTER TABLE fornecedor_categorias ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON fornecedor_categorias FOR SELECT
  USING (EXISTS (SELECT 1 FROM fornecedores f WHERE f.id = fornecedor_id AND f.empresa_id = fn_minha_empresa()));
CREATE POLICY incluir ON fornecedor_categorias FOR INSERT
  WITH CHECK (fn_sou_admin() AND EXISTS (SELECT 1 FROM fornecedores f WHERE f.id = fornecedor_id AND f.empresa_id = fn_minha_empresa()));
CREATE POLICY tirar ON fornecedor_categorias FOR DELETE
  USING (fn_sou_admin() AND EXISTS (SELECT 1 FROM fornecedores f WHERE f.id = fornecedor_id AND f.empresa_id = fn_minha_empresa()));
GRANT SELECT, INSERT, DELETE ON fornecedor_categorias TO authenticated;

-- Escrita: só gestor/planejamento, sem apagar (desativar = ativo false)
DROP POLICY IF EXISTS editar ON fornecedores;
CREATE POLICY incluir ON fornecedores FOR INSERT WITH CHECK (empresa_id = fn_minha_empresa() AND fn_sou_admin());
CREATE POLICY alterar ON fornecedores FOR UPDATE USING (empresa_id = fn_minha_empresa() AND fn_sou_admin())
  WITH CHECK (empresa_id = fn_minha_empresa() AND fn_sou_admin());

DROP POLICY IF EXISTS editar ON hoteis;
CREATE POLICY incluir ON hoteis FOR INSERT WITH CHECK (empresa_id = fn_minha_empresa() AND fn_sou_admin());
CREATE POLICY alterar ON hoteis FOR UPDATE USING (empresa_id = fn_minha_empresa() AND fn_sou_admin())
  WITH CHECK (empresa_id = fn_minha_empresa() AND fn_sou_admin());
