-- =====================================================================
-- Backstage · migration 4 (29/11/2026)
-- Fornecedor do item da planilha em TEXTO LIVRE.
-- A planilha aceita qualquer nome de fornecedor, mesmo sem cadastro.
-- Se o nome bate com um fornecedor cadastrado (sem diferenciar maiúsculas,
-- acentos não são ignorados), o item é ligado a ele (fornecedor_id).
-- Quando um fornecedor é cadastrado (ou renomeado) depois, os itens com o
-- mesmo nome e ainda sem ligação são ligados sozinhos.
-- Item com fornecedor_nome preenchido e fornecedor_id vazio = "sem cadastro".
-- =====================================================================

ALTER TABLE planilha_itens ADD COLUMN fornecedor_nome TEXT;

-- Itens que já tinham fornecedor ligado ganham o nome
UPDATE planilha_itens pi SET fornecedor_nome = f.nome
FROM fornecedores f WHERE f.id = pi.fornecedor_id;

-- Normaliza o nome para comparar
CREATE OR REPLACE FUNCTION fn_nome_chave(p TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE AS $$ SELECT nullif(lower(regexp_replace(trim(p), '\s+', ' ', 'g')), '') $$;

-- Ao gravar o item: o nome manda; procura o cadastro da empresa do evento
CREATE OR REPLACE FUNCTION fn_planilha_fornecedor() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- veio só o id (ex.: escolhido numa lista): copia o nome do cadastro
  IF NEW.fornecedor_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.fornecedor_id IS DISTINCT FROM OLD.fornecedor_id)
     AND (TG_OP = 'INSERT' OR NEW.fornecedor_nome IS NOT DISTINCT FROM OLD.fornecedor_nome) THEN
    SELECT f.nome INTO NEW.fornecedor_nome FROM fornecedores f WHERE f.id = NEW.fornecedor_id;
    RETURN NEW;
  END IF;

  NEW.fornecedor_nome := nullif(regexp_replace(trim(coalesce(NEW.fornecedor_nome, '')), '\s+', ' ', 'g'), '');
  IF NEW.fornecedor_nome IS NULL THEN
    NEW.fornecedor_id := NULL;
  ELSE
    SELECT f.id INTO NEW.fornecedor_id
    FROM fornecedores f JOIN eventos e ON e.empresa_id = f.empresa_id
    WHERE e.id = NEW.evento_id AND f.ativo AND fn_nome_chave(f.nome) = fn_nome_chave(NEW.fornecedor_nome)
    ORDER BY f.id LIMIT 1;   -- sem cadastro: fica NULL
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_planilha_fornecedor
  BEFORE INSERT OR UPDATE OF fornecedor_nome, fornecedor_id ON planilha_itens
  FOR EACH ROW EXECUTE FUNCTION fn_planilha_fornecedor();

-- Fornecedor cadastrado ou renomeado: liga os itens da empresa com o mesmo nome que estão sem cadastro
CREATE OR REPLACE FUNCTION fn_fornecedor_cadastrado() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.ativo THEN
    UPDATE planilha_itens pi SET fornecedor_id = NEW.id
    FROM eventos e
    WHERE e.id = pi.evento_id AND e.empresa_id = NEW.empresa_id
      AND pi.fornecedor_id IS NULL
      AND fn_nome_chave(pi.fornecedor_nome) = fn_nome_chave(NEW.nome);
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_fornecedor_cadastrado
  AFTER INSERT OR UPDATE OF nome, ativo ON fornecedores
  FOR EACH ROW EXECUTE FUNCTION fn_fornecedor_cadastrado();

-- A visão expande pi.* na criação: recriar para incluir a coluna nova
DROP VIEW v_planilha;
CREATE VIEW v_planilha WITH (security_invoker = true) AS
SELECT
  pi.*,
  c.nome  AS item_nome,
  cat.id  AS categoria_id,
  cat.nome AS categoria_nome,
  cat.ordem AS categoria_ordem,
  coalesce(mr.quantidade, pi.quantidade) AS quantidade_final,
  coalesce(mr.valor,
           coalesce(mr.quantidade, pi.quantidade) * pi.frequencia * pi.valor_unitario)::NUMERIC(14,2) AS valor_total,
  (pi.fornecedor_nome IS NOT NULL AND pi.fornecedor_id IS NULL) AS fornecedor_sem_cadastro
FROM planilha_itens pi
JOIN catalogo_itens c ON c.id = pi.catalogo_item_id
JOIN categorias cat   ON cat.id = c.categoria_id
LEFT JOIN v_memoria_resultado mr ON mr.planilha_item_id = pi.id
WHERE NOT pi.arquivado;

GRANT SELECT ON v_planilha TO authenticated;
