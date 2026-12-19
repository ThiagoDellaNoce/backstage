-- Fornecedores do INTEGRABIXOS UDI 2026 (evento 25) viram cadastro (19/12/2026, decisão do Della: "cadastrar e ligar").
-- Rodar UMA vez, depois da migration 35.
--  1) cada nome digitado na planilha do evento e ainda sem cadastro vira um fornecedor, exatamente como está escrito
--     (nomes parecidos ficam separados; o Della junta depois se forem o mesmo);
--  2) o gatilho trg_fornecedor_cadastrado liga sozinho os itens com o mesmo nome (muda o "Alterado" desses itens);
--  3) cada fornecedor ganha as categorias dos itens dele na planilha.

INSERT INTO fornecedores (empresa_id, nome)
SELECT DISTINCT ON (fn_nome_chave(p.fornecedor_nome)) e.empresa_id, p.fornecedor_nome
FROM planilha_itens p
JOIN eventos e ON e.id = p.evento_id
WHERE p.evento_id = 25 AND p.fornecedor_nome IS NOT NULL AND p.fornecedor_id IS NULL
ORDER BY fn_nome_chave(p.fornecedor_nome), p.fornecedor_nome
ON CONFLICT DO NOTHING;

INSERT INTO fornecedor_categorias (fornecedor_id, categoria_id)
SELECT DISTINCT p.fornecedor_id, ci.categoria_id
FROM planilha_itens p
JOIN catalogo_itens ci ON ci.id = p.catalogo_item_id
WHERE p.evento_id = 25 AND p.fornecedor_id IS NOT NULL
ON CONFLICT DO NOTHING;
