-- =====================================================================
-- Backstage · migration 29 (11/12/2026)
-- Estoque e Lista de frete (design: docs/superpowers/specs/2026-12-11-estoque-design.md)
--
-- • Depósitos (lugares físicos) separados do item; o item pode estar em vários.
-- • Livro de movimentos: cada movimento leva uma quantidade de um lugar para outro
--   (depósito, fora no evento, manutenção, perdido). O saldo é a soma; um gatilho
--   barra qualquer lugar que ficaria negativo.
-- • Lista de frete do evento: grupos, itens do estoque (reservam) e avulsos (não mexem
--   no estoque). Reserva = qtd da linha − o que já saiu por ela (saída baixa a reserva),
--   só em eventos que não estão encerrados nem cancelados.
-- • Excluir evento: os movimentos ficam (evento_id vira nulo, o nome fica em evento_nome);
--   a lista de frete do evento é apagada.
-- • estoque_itens e estoque_movimentos estavam vazios: os ajustes não perdem dados.
-- =====================================================================

DROP VIEW IF EXISTS v_estoque_saldo;

-- ---------------------------------------------------------------------
-- Depósitos
-- ---------------------------------------------------------------------
CREATE TABLE estoque_depositos (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id   BIGINT NOT NULL REFERENCES empresas(id),
  nome         TEXT NOT NULL CHECK (btrim(nome) <> ''),
  endereco     TEXT,
  responsavel  TEXT,
  contato      TEXT,
  como_chegar  TEXT,
  ativo        BOOLEAN NOT NULL DEFAULT true,
  ordem        INT NOT NULL DEFAULT 0,
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, nome)
);
COMMENT ON TABLE estoque_depositos IS 'Lugares físicos onde o material da empresa fica (4º andar, CDL…)';

-- ---------------------------------------------------------------------
-- Itens (campos da planilha CONTROLE DE ESTOQUE)
-- ---------------------------------------------------------------------
ALTER TABLE estoque_itens RENAME COLUMN categoria TO tipo;
ALTER TABLE estoque_itens
  DROP COLUMN qtd_total,
  DROP COLUMN localizacao,
  ADD COLUMN tipo_produto   TEXT,
  ADD COLUMN grupo          TEXT,
  ADD COLUMN subgrupo       TEXT,
  ADD COLUMN valor          NUMERIC(12,2),
  ADD COLUMN custo_unitario NUMERIC(12,2),
  ADD COLUMN lote           TEXT,
  ADD COLUMN validade       DATE,
  ADD COLUMN situacao       TEXT NOT NULL DEFAULT 'ativo' CHECK (situacao IN ('ativo', 'baixado')),
  ADD COLUMN observacao     TEXT,
  ADD COLUMN foto_caminho   TEXT,
  ADD COLUMN criado_em      TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE estoque_itens ADD CONSTRAINT estoque_itens_nome_check CHECK (btrim(nome) <> '');
COMMENT ON COLUMN estoque_itens.tipo IS 'Bebidas, Ferragem, Segurança, Tecidos, Volumosos, Elétrica, Esportivo, Ativação, Hidráulica, Lonas, Sinalização, Estrutura';
COMMENT ON COLUMN estoque_itens.situacao IS 'ativo ou baixado (não usa mais). Em manutenção é calculado pelos movimentos.';

-- Onde o item fica dentro de cada depósito (a quantidade vem dos movimentos)
CREATE TABLE estoque_posicoes (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  estoque_item_id  BIGINT NOT NULL REFERENCES estoque_itens(id) ON DELETE CASCADE,
  deposito_id      BIGINT NOT NULL REFERENCES estoque_depositos(id),
  local            TEXT,
  prateleira       TEXT,
  caixa            TEXT,
  UNIQUE (estoque_item_id, deposito_id)
);

-- ---------------------------------------------------------------------
-- Lista de frete do evento
-- ---------------------------------------------------------------------
CREATE TABLE frete_listas (
  evento_id     BIGINT PRIMARY KEY REFERENCES eventos(id) ON DELETE CASCADE,
  imagem        JSONB NOT NULL DEFAULT '{}',
  alterado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
  alterado_por  UUID REFERENCES usuarios(id) DEFAULT auth.uid()
);
COMMENT ON COLUMN frete_listas.imagem IS 'Opções da imagem para o celular (texto da fita, seção, rodapé, tema, tamanho…)';

CREATE TABLE frete_grupos (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  evento_id  BIGINT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  nome       TEXT NOT NULL CHECK (btrim(nome) <> ''),
  ordem      INT NOT NULL DEFAULT 0,
  UNIQUE (id, evento_id)
);

CREATE TABLE frete_itens (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  evento_id        BIGINT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  grupo_id         BIGINT,
  ordem            INT NOT NULL DEFAULT 0,
  estoque_item_id  BIGINT REFERENCES estoque_itens(id),
  nome             TEXT,
  quantidade       NUMERIC NOT NULL CHECK (quantidade > 0),
  deposito_id      BIGINT REFERENCES estoque_depositos(id),
  separado         BOOLEAN NOT NULL DEFAULT false,
  separado_por     UUID REFERENCES usuarios(id),
  separado_em      TIMESTAMPTZ,
  observacao       TEXT,
  criado_em        TIMESTAMPTZ NOT NULL DEFAULT now(),
  criado_por       UUID REFERENCES usuarios(id) DEFAULT auth.uid(),
  alterado_em      TIMESTAMPTZ NOT NULL DEFAULT now(),
  alterado_por     UUID REFERENCES usuarios(id) DEFAULT auth.uid(),
  FOREIGN KEY (grupo_id, evento_id) REFERENCES frete_grupos(id, evento_id) ON DELETE SET NULL (grupo_id),
  -- do estoque (com depósito de onde sai) ou avulso (só o nome; não mexe no estoque)
  CONSTRAINT frete_itens_origem CHECK (
    (estoque_item_id IS NOT NULL AND deposito_id IS NOT NULL)
    OR (estoque_item_id IS NULL AND deposito_id IS NULL AND btrim(coalesce(nome, '')) <> ''))
);
COMMENT ON TABLE frete_itens IS 'Linhas da lista de frete: item do estoque (reserva) ou avulso (compra, não mexe no estoque)';

-- ---------------------------------------------------------------------
-- Movimentos (livro): de um lugar para outro
-- ---------------------------------------------------------------------
ALTER TABLE estoque_movimentos DROP CONSTRAINT estoque_movimentos_tipo_check;
ALTER TABLE estoque_movimentos DROP CONSTRAINT estoque_movimentos_quantidade_check;
ALTER TABLE estoque_movimentos DROP CONSTRAINT estoque_movimentos_evento_id_fkey;
ALTER TABLE estoque_movimentos
  ADD CONSTRAINT estoque_movimentos_evento_id_fkey FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE SET NULL;
ALTER TABLE estoque_movimentos ALTER COLUMN data TYPE TIMESTAMPTZ USING data::TIMESTAMPTZ;
ALTER TABLE estoque_movimentos ALTER COLUMN data SET DEFAULT now();
ALTER TABLE estoque_movimentos ALTER COLUMN usuario_id SET DEFAULT auth.uid();
ALTER TABLE estoque_movimentos
  ADD COLUMN origem            TEXT,
  ADD COLUMN de_deposito_id    BIGINT REFERENCES estoque_depositos(id),
  ADD COLUMN para_deposito_id  BIGINT REFERENCES estoque_depositos(id),
  ADD COLUMN evento_nome       TEXT,
  ADD COLUMN frete_item_id     BIGINT REFERENCES frete_itens(id) ON DELETE SET NULL,
  ADD COLUMN responsavel       TEXT,
  ADD COLUMN volta_prevista    DATE,
  ADD COLUMN transporte        TEXT,
  ADD COLUMN criado_em         TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE estoque_movimentos
  ADD CONSTRAINT estoque_movimentos_tipo_check CHECK (tipo IN
    ('entrada', 'ajuste', 'saida', 'retorno', 'manutencao', 'retorno_manutencao', 'perda', 'transferencia')),
  ADD CONSTRAINT estoque_movimentos_quantidade_check CHECK (quantidade <> 0 AND (tipo = 'ajuste' OR quantidade > 0)),
  ADD CONSTRAINT estoque_movimentos_origem_check CHECK (origem IN ('externo', 'deposito', 'evento', 'manutencao')),
  -- de onde sai e para onde vai, conforme o tipo
  ADD CONSTRAINT estoque_movimentos_lugares CHECK (CASE tipo
    WHEN 'entrada'            THEN origem = 'externo' AND de_deposito_id IS NULL AND para_deposito_id IS NOT NULL
    WHEN 'ajuste'             THEN origem = 'externo' AND de_deposito_id IS NULL AND para_deposito_id IS NOT NULL
    WHEN 'saida'              THEN origem = 'deposito' AND de_deposito_id IS NOT NULL AND para_deposito_id IS NULL
    WHEN 'retorno'            THEN origem = 'evento' AND de_deposito_id IS NULL AND para_deposito_id IS NOT NULL
    WHEN 'manutencao'         THEN origem IN ('deposito', 'evento') AND para_deposito_id IS NULL
                                   AND (de_deposito_id IS NOT NULL) = (origem = 'deposito')
    WHEN 'retorno_manutencao' THEN origem = 'manutencao' AND de_deposito_id IS NULL AND para_deposito_id IS NOT NULL
    WHEN 'perda'              THEN origem IN ('deposito', 'evento', 'manutencao') AND para_deposito_id IS NULL
                                   AND (de_deposito_id IS NOT NULL) = (origem = 'deposito')
    WHEN 'transferencia'      THEN origem = 'deposito' AND de_deposito_id IS NOT NULL AND para_deposito_id IS NOT NULL
                                   AND de_deposito_id <> para_deposito_id
  END);
ALTER TABLE estoque_movimentos ALTER COLUMN origem SET NOT NULL;
COMMENT ON COLUMN estoque_movimentos.responsavel IS 'Quem levou ou devolveu (texto livre: o pessoal do depósito pode não ter login)';
COMMENT ON COLUMN estoque_movimentos.usuario_id IS 'Lançado por (preenchido pelo banco)';
COMMENT ON COLUMN estoque_movimentos.evento_nome IS 'Cópia do nome do evento, para o histórico continuar legível se o evento for excluído';
CREATE INDEX ON estoque_movimentos (evento_id);
CREATE INDEX ON estoque_movimentos (frete_item_id);
CREATE INDEX ON frete_itens (evento_id);
CREATE INDEX ON frete_itens (estoque_item_id);

-- Necessidades (lista de compras)
CREATE TABLE estoque_necessidades (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id  BIGINT NOT NULL REFERENCES empresas(id),
  nome        TEXT NOT NULL CHECK (btrim(nome) <> ''),
  para_que    TEXT,
  situacao    TEXT NOT NULL DEFAULT 'a_comprar' CHECK (situacao IN ('a_comprar', 'comprado', 'cancelado')),
  criado_por  UUID REFERENCES usuarios(id) DEFAULT auth.uid(),
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Visões
-- ---------------------------------------------------------------------
-- Saldo de cada lugar: depósito, fora no evento (evento_id nulo = sem evento/evento excluído), manutenção, perdido
CREATE VIEW v_estoque_lugares WITH (security_invoker = true) AS
SELECT item_id, lugar, deposito_id, evento_id, sum(qtd) AS qtd
FROM (
  SELECT estoque_item_id AS item_id, 'deposito' AS lugar, de_deposito_id AS deposito_id, NULL::BIGINT AS evento_id, -quantidade AS qtd
    FROM estoque_movimentos WHERE de_deposito_id IS NOT NULL
  UNION ALL
  SELECT estoque_item_id, 'deposito', para_deposito_id, NULL, quantidade
    FROM estoque_movimentos WHERE para_deposito_id IS NOT NULL
  UNION ALL
  SELECT estoque_item_id, 'evento', NULL, evento_id, quantidade FROM estoque_movimentos WHERE tipo = 'saida'
  UNION ALL
  SELECT estoque_item_id, 'evento', NULL, evento_id, -quantidade FROM estoque_movimentos WHERE origem = 'evento'
  UNION ALL
  SELECT estoque_item_id, 'manutencao', NULL, NULL, quantidade FROM estoque_movimentos WHERE tipo = 'manutencao'
  UNION ALL
  SELECT estoque_item_id, 'manutencao', NULL, NULL, -quantidade FROM estoque_movimentos WHERE origem = 'manutencao'
  UNION ALL
  SELECT estoque_item_id, 'perdido', NULL, NULL, quantidade FROM estoque_movimentos WHERE tipo = 'perda'
) d
GROUP BY item_id, lugar, deposito_id, evento_id;

-- Linhas da lista de frete com o que saiu, voltou, foi para manutenção, perdeu, está fora e está reservado
CREATE VIEW v_frete_itens WITH (security_invoker = true) AS
SELECT f.*,
       coalesce(i.nome, f.nome) AS item_nome,
       coalesce(m.saiu, 0)       AS saiu,
       coalesce(m.voltou, 0)     AS voltou,
       coalesce(m.manutencao, 0) AS manutencao,
       coalesce(m.perda, 0)      AS perda,
       coalesce(m.saiu, 0) - coalesce(m.voltou, 0) - coalesce(m.manutencao, 0) - coalesce(m.perda, 0) AS fora,
       CASE WHEN f.estoque_item_id IS NOT NULL AND e.status NOT IN ('encerrado', 'cancelado')
            THEN greatest(f.quantidade - coalesce(m.saiu, 0), 0) ELSE 0 END AS reservado
FROM frete_itens f
JOIN eventos e ON e.id = f.evento_id
LEFT JOIN estoque_itens i ON i.id = f.estoque_item_id
LEFT JOIN (
  SELECT frete_item_id,
         sum(quantidade) FILTER (WHERE tipo = 'saida')                          AS saiu,
         sum(quantidade) FILTER (WHERE tipo = 'retorno')                        AS voltou,
         sum(quantidade) FILTER (WHERE tipo = 'manutencao' AND origem = 'evento') AS manutencao,
         sum(quantidade) FILTER (WHERE tipo = 'perda' AND origem = 'evento')      AS perda
  FROM estoque_movimentos WHERE frete_item_id IS NOT NULL GROUP BY frete_item_id
) m ON m.frete_item_id = f.id;

-- Reservas de todos os eventos da empresa (o saldo vale para todos, mesmo quem não está na equipe do evento;
-- a lista de frete em si continua só para quem acessa o evento)
CREATE FUNCTION fn_estoque_reservas() RETURNS TABLE (
  frete_item_id BIGINT, evento_id BIGINT, evento_nome TEXT, data_evento DATE,
  estoque_item_id BIGINT, deposito_id BIGINT, reservado NUMERIC, criado_em TIMESTAMPTZ, criado_por UUID)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT f.id, f.evento_id, e.nome, e.data_evento, f.estoque_item_id, f.deposito_id, f.reservado, f.criado_em, f.criado_por
  FROM v_frete_itens f JOIN eventos e ON e.id = f.evento_id
  WHERE f.reservado > 0 AND e.empresa_id = fn_minha_empresa()
$$;
CREATE VIEW v_estoque_reservas WITH (security_invoker = true) AS SELECT * FROM fn_estoque_reservas();

-- Item × depósito: quantidade, reservado, disponível e onde fica
CREATE VIEW v_estoque_deposito WITH (security_invoker = true) AS
WITH q AS (
  SELECT item_id, deposito_id, sum(qtd) AS qtd FROM v_estoque_lugares WHERE lugar = 'deposito' GROUP BY 1, 2
), r AS (
  SELECT estoque_item_id AS item_id, deposito_id, sum(reservado) AS reservado FROM fn_estoque_reservas() GROUP BY 1, 2
), chaves AS (
  SELECT item_id, deposito_id FROM q
  UNION SELECT item_id, deposito_id FROM r
  UNION SELECT estoque_item_id, deposito_id FROM estoque_posicoes
)
SELECT c.item_id, c.deposito_id, p.id IS NOT NULL AS guardado, p.local, p.prateleira, p.caixa,
       coalesce(q.qtd, 0) AS qtd,
       coalesce(r.reservado, 0) AS reservado,
       coalesce(q.qtd, 0) - coalesce(r.reservado, 0) AS disponivel
FROM chaves c
LEFT JOIN q ON q.item_id = c.item_id AND q.deposito_id = c.deposito_id
LEFT JOIN r ON r.item_id = c.item_id AND r.deposito_id = c.deposito_id
LEFT JOIN estoque_posicoes p ON p.estoque_item_id = c.item_id AND p.deposito_id = c.deposito_id;

-- Saldo por item (refeita)
CREATE VIEW v_estoque_saldo WITH (security_invoker = true) AS
SELECT i.id, i.empresa_id,
       coalesce(l.no_deposito, 0) AS no_deposito,
       coalesce(l.fora, 0)        AS fora,
       coalesce(l.manutencao, 0)  AS manutencao,
       coalesce(l.perdido, 0)     AS perdido,
       coalesce(l.no_deposito, 0) + coalesce(l.fora, 0) + coalesce(l.manutencao, 0) AS total,
       coalesce(r.reservado, 0)   AS reservado,
       coalesce(l.no_deposito, 0) - coalesce(r.reservado, 0) AS disponivel
FROM estoque_itens i
LEFT JOIN (
  SELECT item_id,
         sum(qtd) FILTER (WHERE lugar = 'deposito')   AS no_deposito,
         sum(qtd) FILTER (WHERE lugar = 'evento')     AS fora,
         sum(qtd) FILTER (WHERE lugar = 'manutencao') AS manutencao,
         sum(qtd) FILTER (WHERE lugar = 'perdido')    AS perdido
  FROM v_estoque_lugares GROUP BY item_id
) l ON l.item_id = i.id
LEFT JOIN (
  SELECT estoque_item_id AS item_id, sum(reservado) AS reservado FROM fn_estoque_reservas() GROUP BY 1
) r ON r.item_id = i.id;

-- ---------------------------------------------------------------------
-- Gatilhos
-- ---------------------------------------------------------------------
-- Antes de gravar o movimento: trava o item, lançado por, origem padrão, nome do evento, coerência
CREATE FUNCTION fn_estoque_movimento_antes() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_empresa BIGINT;
  v_linha   RECORD;
BEGIN
  PERFORM pg_advisory_xact_lock(7349, NEW.estoque_item_id::INT);
  IF TG_OP = 'UPDATE' AND OLD.estoque_item_id <> NEW.estoque_item_id THEN
    PERFORM pg_advisory_xact_lock(7349, OLD.estoque_item_id::INT);
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.usuario_id := coalesce(auth.uid(), NEW.usuario_id);
    NEW.criado_em := now();
  END IF;

  SELECT empresa_id INTO v_empresa FROM estoque_itens WHERE id = NEW.estoque_item_id;

  -- Linha da lista de frete: o evento e o item vêm dela
  -- (só ao lançar ou trocar a linha: ao excluir o evento a linha some e o banco só limpa as ligações)
  IF NEW.frete_item_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.frete_item_id IS DISTINCT FROM OLD.frete_item_id) THEN
    SELECT * INTO v_linha FROM frete_itens WHERE id = NEW.frete_item_id;
    IF NOT FOUND OR v_linha.estoque_item_id IS DISTINCT FROM NEW.estoque_item_id THEN
      RAISE EXCEPTION 'A linha da lista de frete não é deste item';
    END IF;
    NEW.evento_id := v_linha.evento_id;
  END IF;

  IF NEW.origem IS NULL THEN
    NEW.origem := CASE
      WHEN NEW.tipo IN ('entrada', 'ajuste') THEN 'externo'
      WHEN NEW.tipo IN ('saida', 'transferencia') THEN 'deposito'
      WHEN NEW.tipo = 'retorno' THEN 'evento'
      WHEN NEW.tipo = 'retorno_manutencao' THEN 'manutencao'
      WHEN NEW.de_deposito_id IS NOT NULL THEN 'deposito'
      ELSE 'evento' END;
  END IF;

  IF NEW.evento_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.evento_id IS DISTINCT FROM OLD.evento_id) THEN
    IF NOT EXISTS (SELECT 1 FROM eventos WHERE id = NEW.evento_id AND empresa_id = v_empresa) THEN
      RAISE EXCEPTION 'O evento não é da mesma empresa do item';
    END IF;
    NEW.evento_nome := (SELECT nome FROM eventos WHERE id = NEW.evento_id);
  END IF;

  IF EXISTS (SELECT 1 FROM estoque_depositos d
             WHERE d.id IN (NEW.de_deposito_id, NEW.para_deposito_id) AND d.empresa_id <> v_empresa) THEN
    RAISE EXCEPTION 'O depósito não é da mesma empresa do item';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_estoque_movimento_antes BEFORE INSERT OR UPDATE ON estoque_movimentos
  FOR EACH ROW EXECUTE FUNCTION fn_estoque_movimento_antes();

-- Depois de gravar: nenhum lugar do item pode ficar negativo
CREATE FUNCTION fn_estoque_conferir_item(p_item BIGINT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r RECORD;
  v_nome TEXT;
BEGIN
  SELECT * INTO r FROM v_estoque_lugares WHERE item_id = p_item AND qtd < 0 AND lugar <> 'perdido' LIMIT 1;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT nome INTO v_nome FROM estoque_itens WHERE id = p_item;
  IF r.lugar = 'deposito' THEN
    RAISE EXCEPTION '"%": o depósito % ficaria com %. Confira a quantidade (ou registre um ajuste de contagem).',
      v_nome, (SELECT nome FROM estoque_depositos WHERE id = r.deposito_id), trim_scale(r.qtd);
  ELSIF r.lugar = 'evento' THEN
    RAISE EXCEPTION '"%": não tem tudo isso fora %.', v_nome,
      coalesce('no evento ' || (SELECT nome FROM eventos WHERE id = r.evento_id), 'sem evento');
  ELSE
    RAISE EXCEPTION '"%": não tem tudo isso em manutenção.', v_nome;
  END IF;
END $$;

CREATE FUNCTION fn_estoque_conferir() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP <> 'DELETE' THEN PERFORM fn_estoque_conferir_item(NEW.estoque_item_id); END IF;
  IF TG_OP <> 'INSERT' AND (TG_OP = 'DELETE' OR OLD.estoque_item_id <> NEW.estoque_item_id) THEN
    PERFORM fn_estoque_conferir_item(OLD.estoque_item_id);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_estoque_conferir AFTER INSERT OR UPDATE OR DELETE ON estoque_movimentos
  FOR EACH ROW EXECUTE FUNCTION fn_estoque_conferir();

-- Depósito só desativa vazio (sem peças e sem reservas)
CREATE FUNCTION fn_estoque_deposito_ativo() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT NEW.ativo AND OLD.ativo AND EXISTS (
       SELECT 1 FROM v_estoque_deposito WHERE deposito_id = NEW.id AND (qtd <> 0 OR reservado <> 0)) THEN
    RAISE EXCEPTION 'O depósito % ainda tem material. Transfira o que estiver nele antes de desativar.', OLD.nome;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_estoque_deposito_ativo BEFORE UPDATE OF ativo ON estoque_depositos
  FOR EACH ROW EXECUTE FUNCTION fn_estoque_deposito_ativo();

-- Linha da lista de frete: quem alterou, quem separou, item e depósito da empresa do evento
CREATE FUNCTION fn_frete_item() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_empresa BIGINT;
BEGIN
  SELECT empresa_id INTO v_empresa FROM eventos WHERE id = NEW.evento_id;
  IF NEW.estoque_item_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM estoque_itens WHERE id = NEW.estoque_item_id AND empresa_id = v_empresa) THEN
    RAISE EXCEPTION 'O item não é do estoque desta empresa';
  END IF;
  IF NEW.deposito_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM estoque_depositos WHERE id = NEW.deposito_id AND empresa_id = v_empresa) THEN
    RAISE EXCEPTION 'O depósito não é desta empresa';
  END IF;
  IF NEW.estoque_item_id IS NOT NULL THEN NEW.nome := NULL; END IF;
  NEW.alterado_em := now();
  NEW.alterado_por := coalesce(auth.uid(), NEW.alterado_por);
  IF TG_OP = 'INSERT' THEN NEW.criado_por := coalesce(auth.uid(), NEW.criado_por); END IF;
  IF NEW.separado AND (TG_OP = 'INSERT' OR NOT OLD.separado) THEN
    NEW.separado_por := auth.uid(); NEW.separado_em := now();
  ELSIF NOT NEW.separado THEN
    NEW.separado_por := NULL; NEW.separado_em := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_frete_item BEFORE INSERT OR UPDATE ON frete_itens
  FOR EACH ROW EXECUTE FUNCTION fn_frete_item();

CREATE FUNCTION fn_criado_por() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.criado_por := coalesce(auth.uid(), NEW.criado_por);
  RETURN NEW;
END $$;
CREATE TRIGGER trg_criado_por BEFORE INSERT ON estoque_necessidades
  FOR EACH ROW EXECUTE FUNCTION fn_criado_por();

-- ---------------------------------------------------------------------
-- Permissões (RLS) · docs/permissoes.md
-- ---------------------------------------------------------------------
-- Depósitos: todos da empresa leem; gestor/planejamento editam
ALTER TABLE estoque_depositos ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON estoque_depositos FOR SELECT USING (empresa_id = fn_minha_empresa());
CREATE POLICY editar ON estoque_depositos FOR ALL USING (empresa_id = fn_minha_empresa() AND fn_sou_admin())
  WITH CHECK (empresa_id = fn_minha_empresa() AND fn_sou_admin());

-- Posições: como o item
ALTER TABLE estoque_posicoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON estoque_posicoes FOR SELECT
  USING (EXISTS (SELECT 1 FROM estoque_itens i WHERE i.id = estoque_item_id AND i.empresa_id = fn_minha_empresa()));
CREATE POLICY editar ON estoque_posicoes FOR ALL
  USING (fn_sou_admin() AND EXISTS (SELECT 1 FROM estoque_itens i WHERE i.id = estoque_item_id AND i.empresa_id = fn_minha_empresa()))
  WITH CHECK (fn_sou_admin()
    AND EXISTS (SELECT 1 FROM estoque_itens i WHERE i.id = estoque_item_id AND i.empresa_id = fn_minha_empresa())
    AND EXISTS (SELECT 1 FROM estoque_depositos d WHERE d.id = deposito_id AND d.empresa_id = fn_minha_empresa()));

-- Movimentos: todos da empresa leem e registram; só gestor/planejamento desfazem (apagam) ou corrigem
DROP POLICY acesso ON estoque_movimentos;
CREATE POLICY ler ON estoque_movimentos FOR SELECT
  USING (EXISTS (SELECT 1 FROM estoque_itens i WHERE i.id = estoque_item_id AND i.empresa_id = fn_minha_empresa()));
CREATE POLICY registrar ON estoque_movimentos FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM estoque_itens i WHERE i.id = estoque_item_id AND i.empresa_id = fn_minha_empresa()));
CREATE POLICY corrigir ON estoque_movimentos FOR UPDATE
  USING (fn_sou_admin() AND EXISTS (SELECT 1 FROM estoque_itens i WHERE i.id = estoque_item_id AND i.empresa_id = fn_minha_empresa()))
  WITH CHECK (fn_sou_admin() AND EXISTS (SELECT 1 FROM estoque_itens i WHERE i.id = estoque_item_id AND i.empresa_id = fn_minha_empresa()));
CREATE POLICY desfazer ON estoque_movimentos FOR DELETE
  USING (fn_sou_admin() AND EXISTS (SELECT 1 FROM estoque_itens i WHERE i.id = estoque_item_id AND i.empresa_id = fn_minha_empresa()));

-- Necessidades: todos da empresa
ALTER TABLE estoque_necessidades ENABLE ROW LEVEL SECURITY;
CREATE POLICY acesso ON estoque_necessidades FOR ALL
  USING (empresa_id = fn_minha_empresa()) WITH CHECK (empresa_id = fn_minha_empresa());

-- Lista de frete: quem acessa o evento
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['frete_listas', 'frete_grupos', 'frete_itens'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY acesso ON %I FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id))', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- Foto do item: bucket "anexos", pasta estoque/{item_id}/… (lê a empresa; envia/apaga gestor e planejamento)
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_acesso_foto_estoque(p_nome TEXT, p_escrever BOOLEAN) RETURNS BOOLEAN
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT split_part(p_nome, '/', 1) = 'estoque'
     AND split_part(p_nome, '/', 2) ~ '^[0-9]+$'
     AND EXISTS (SELECT 1 FROM estoque_itens i
                 WHERE i.id = split_part(p_nome, '/', 2)::BIGINT AND i.empresa_id = fn_minha_empresa())
     AND (NOT p_escrever OR fn_sou_admin());
$$;
CREATE POLICY estoque_foto_ler ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'anexos' AND fn_acesso_foto_estoque(name, false));
CREATE POLICY estoque_foto_enviar ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'anexos' AND fn_acesso_foto_estoque(name, true));
CREATE POLICY estoque_foto_apagar ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'anexos' AND fn_acesso_foto_estoque(name, true));

-- ---------------------------------------------------------------------
-- Tela do checklist "Lista de frete" (ligada nos eventos que já existem)
-- ---------------------------------------------------------------------
INSERT INTO modulos (codigo, nome, grupo, pergunta, tipo_memoria, sempre_ativo, disponivel, ordem)
VALUES ('frete', 'Lista de frete', 'modulo', 'Vai ter lista de frete (material do depósito)?', NULL, false, true, 7);
INSERT INTO evento_modulos (evento_id, modulo, ativo) SELECT id, 'frete', true FROM eventos
ON CONFLICT (evento_id, modulo) DO NOTHING;

-- ---------------------------------------------------------------------
-- Histórico
-- ---------------------------------------------------------------------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['estoque_depositos', 'estoque_posicoes', 'estoque_necessidades',
                           'frete_listas', 'frete_grupos', 'frete_itens'] LOOP
    EXECUTE format('CREATE TRIGGER trg_hist_%1$s AFTER INSERT OR UPDATE OR DELETE ON %1$I
                    FOR EACH ROW EXECUTE FUNCTION fn_historico()', t);
  END LOOP;
END $$;
