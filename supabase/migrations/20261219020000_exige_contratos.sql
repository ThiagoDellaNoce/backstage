-- =====================================================================
-- Backstage · migration 34 (19/12/2026)
-- "Exigir contratos?" no evento (pedido do Della, item 1 de 19/12).
--   · Evento novo nasce com Não (padrão false).
--   · Os eventos que já existiam ficam com Sim (o ADD COLUMN com DEFAULT true
--     preenche sem UPDATE: nenhum gatilho roda e nada mais muda neles).
--   · Com Não, somem os avisos "Precisa de contrato" da Planilha e do
--     Detalhe do item. As tarefas e o Vigia continuam avisando.
--   · Só gestor e planejamento mudam depois (gatilho abaixo).
-- =====================================================================

ALTER TABLE eventos ADD COLUMN exige_contratos BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE eventos ALTER COLUMN exige_contratos SET DEFAULT false;
COMMENT ON COLUMN eventos.exige_contratos IS 'Itens acima de R$ 2.000 cobram contrato na Planilha e no Detalhe do item. Só gestor/planejamento mudam.';

CREATE OR REPLACE FUNCTION fn_evento_exige_contratos() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Só gestão e planejamento mudam o "Exigir contratos?" do evento.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_evento_exige_contratos
  BEFORE UPDATE OF exige_contratos ON eventos
  FOR EACH ROW WHEN (OLD.exige_contratos IS DISTINCT FROM NEW.exige_contratos)
  EXECUTE FUNCTION fn_evento_exige_contratos();

-- Novo evento passa a gravar o "Exigir contratos?" (sem o campo: Não)
CREATE OR REPLACE FUNCTION fn_criar_evento(p_evento JSONB, p_modulos TEXT[], p_equipe JSONB DEFAULT '[]')
RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id BIGINT;
BEGIN
  IF NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Só gestor e planejamento podem criar eventos.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO eventos (empresa_id, nome, contratante, local, cidade, data_evento, data_fim, hora_inicio, hora_fim, publico_estimado, exige_contratos, criado_por)
  VALUES (
    fn_minha_empresa(),
    nullif(trim(p_evento->>'nome'), ''),
    nullif(trim(p_evento->>'contratante'), ''),
    nullif(trim(p_evento->>'local'), ''),
    nullif(trim(p_evento->>'cidade'), ''),
    (p_evento->>'data_evento')::DATE,
    nullif(p_evento->>'data_fim', '')::DATE,
    nullif(p_evento->>'hora_inicio', '')::TIME,
    nullif(p_evento->>'hora_fim', '')::TIME,
    nullif(p_evento->>'publico_estimado', '')::INT,
    coalesce((p_evento->>'exige_contratos')::BOOLEAN, false),
    auth.uid()
  )
  RETURNING id INTO v_id;

  INSERT INTO evento_modulos (evento_id, modulo, ativo, alterado_por)
  SELECT v_id, m.codigo, m.codigo = ANY (coalesce(p_modulos, '{}')), auth.uid()
  FROM modulos m
  WHERE NOT m.sempre_ativo AND m.disponivel;

  INSERT INTO evento_equipe (evento_id, usuario_id, papel)
  SELECT v_id, u.id, coalesce((x->>'papel')::papel_usuario, u.papel)
  FROM jsonb_array_elements(coalesce(p_equipe, '[]')) x
  JOIN usuarios u ON u.id = (x->>'usuario_id')::UUID
  WHERE u.empresa_id = fn_minha_empresa() AND u.ativo
  ON CONFLICT DO NOTHING;

  RETURN v_id;
END $$;
