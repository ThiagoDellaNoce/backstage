-- =====================================================================
-- Backstage · migration 21 (02/12/2026)
-- Horário de início e de término do evento + duração da passagem de som
-- (grade da lineup no Artístico).
--
-- Regra do término: termina em (data_fim, ou data_evento) às hora_fim;
-- se isso não passar do início, é no dia seguinte (ex.: 22:00 → 08:00).
-- =====================================================================

ALTER TABLE eventos ADD COLUMN IF NOT EXISTS hora_inicio TIME;
ALTER TABLE eventos ADD COLUMN IF NOT EXISTS hora_fim TIME;

ALTER TABLE atracoes ADD COLUMN IF NOT EXISTS passagem_som_min INT CHECK (passagem_som_min > 0);

-- Novo evento passa a gravar os horários
CREATE OR REPLACE FUNCTION fn_criar_evento(p_evento JSONB, p_modulos TEXT[], p_equipe JSONB DEFAULT '[]')
RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id BIGINT;
BEGIN
  IF NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Só gestor e planejamento podem criar eventos.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO eventos (empresa_id, nome, contratante, local, cidade, data_evento, data_fim, hora_inicio, hora_fim, publico_estimado, criado_por)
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
