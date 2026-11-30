-- =====================================================================
-- Backstage · migration 7 (30/11/2026)
-- Histórico completo, só para o PLANEJAMENTO.
--  1. historico ganha empresa_id e evento_id (filtro e separação entre empresas).
--  2. Todas as tabelas de trabalho passam a registrar criação, edição e remoção.
--  3. Leitura do histórico: só papel "planejamento", e só da própria empresa.
-- =====================================================================

ALTER TABLE historico
  ADD COLUMN empresa_id BIGINT,
  ADD COLUMN evento_id  BIGINT;

-- Preenche o que já existe
UPDATE historico h SET evento_id = CASE
    WHEN h.tabela = 'eventos' THEN nullif(h.registro_id, '')::BIGINT
    ELSE nullif(coalesce(h.depois->>'evento_id', h.antes->>'evento_id'), '')::BIGINT END;
UPDATE historico h SET empresa_id = coalesce(
    nullif(coalesce(h.depois->>'empresa_id', h.antes->>'empresa_id'), '')::BIGINT,
    (SELECT e.empresa_id FROM eventos e WHERE e.id = h.evento_id),
    (SELECT u.empresa_id FROM usuarios u WHERE u.id = h.usuario_id));

CREATE INDEX IF NOT EXISTS historico_empresa_em ON historico (empresa_id, em DESC);
CREATE INDEX IF NOT EXISTS historico_evento ON historico (evento_id);

-- Gatilho genérico: descobre evento e empresa de cada linha
CREATE OR REPLACE FUNCTION fn_historico() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_linha   JSONB := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  v_evento  BIGINT;
  v_empresa BIGINT;
BEGIN
  v_evento := CASE TG_TABLE_NAME
    WHEN 'eventos' THEN (v_linha->>'id')::BIGINT
    WHEN 'cronograma_marcacoes' THEN (SELECT l.evento_id FROM cronograma_linhas l WHERE l.id = (v_linha->>'linha_id')::BIGINT)
    WHEN 'atracao_custos' THEN (SELECT a.evento_id FROM atracoes a WHERE a.id = (v_linha->>'atracao_id')::BIGINT)
    WHEN 'hospedagens'    THEN (SELECT a.evento_id FROM atracoes a WHERE a.id = (v_linha->>'atracao_id')::BIGINT)
    WHEN 'transportes'    THEN (SELECT a.evento_id FROM atracoes a WHERE a.id = (v_linha->>'atracao_id')::BIGINT)
    WHEN 'roomlist' THEN (SELECT a.evento_id FROM hospedagens h JOIN atracoes a ON a.id = h.atracao_id WHERE h.id = (v_linha->>'hospedagem_id')::BIGINT)
    ELSE nullif(v_linha->>'evento_id', '')::BIGINT END;
  v_empresa := coalesce(
    nullif(v_linha->>'empresa_id', '')::BIGINT,
    (SELECT e.empresa_id FROM eventos e WHERE e.id = v_evento),
    (SELECT u.empresa_id FROM usuarios u WHERE u.id = auth.uid()));

  INSERT INTO historico (tabela, registro_id, acao, antes, depois, usuario_id, evento_id, empresa_id)
  VALUES (TG_TABLE_NAME,
          coalesce((to_jsonb(NEW)->>'id'), (to_jsonb(OLD)->>'id'), ''),
          TG_OP,
          CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
          CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END,
          auth.uid(), v_evento, v_empresa);
  RETURN coalesce(NEW, OLD);
END $$;

-- Tabelas que passam a registrar (as 4 de antes continuam)
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'evento_equipe', 'setores',
    'mem_com_visual', 'mem_forracao', 'mem_cenografia', 'mem_piso_fechamento', 'mem_gradil_tenda',
    'mem_banheiro', 'mem_barricada', 'mem_painel_led', 'mem_mesas_cadeiras', 'mem_mobilia',
    'cronograma_linhas', 'cronograma_marcacoes', 'conferencias', 'anexos',
    'atracoes', 'atracao_custos', 'hospedagens', 'roomlist', 'transportes',
    'usuarios', 'frases_do_dia', 'parametros_dimensionamento', 'fornecedores', 'hoteis', 'categorias',
    'catalogo_itens', 'modelos_evento', 'modelo_modulos', 'tipos_documento',
    'estoque_itens', 'estoque_movimentos'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_hist_%1$s ON %1$I', t);
    EXECUTE format('CREATE TRIGGER trg_hist_%1$s AFTER INSERT OR UPDATE OR DELETE ON %1$I
                    FOR EACH ROW EXECUTE FUNCTION fn_historico()', t);
  END LOOP;
END $$;

-- Só o planejamento lê o histórico (e só da própria empresa)
CREATE OR REPLACE FUNCTION fn_sou_planejamento() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = auth.uid() AND ativo AND papel = 'planejamento')
$$;

DROP POLICY IF EXISTS ler ON historico;
CREATE POLICY ler ON historico FOR SELECT USING (fn_sou_planejamento() AND empresa_id = fn_minha_empresa());
