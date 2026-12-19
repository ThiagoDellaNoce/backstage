-- =====================================================================
-- Backstage · migration 33 (19/12/2026)
-- Bugs: erros que acontecem no sistema, agrupados (o mesmo erro na mesma
-- tela vira uma linha só, com o número de ocorrências).
--   · o app (js/captura-bugs.js) manda erros de JavaScript e falhas do
--     Supabase por fn_registrar_bug(), origem 'app';
--   · o agente "Vigia de bugs" (tarefa agendada no Claude) lê os logs do
--     Supabase e registra os do servidor (origens 'banco', 'funcao', 'login');
--   · a tela Controle geral → Bugs lista tudo; só o planejamento vê.
-- Bug resolvido que volta a acontecer abre uma linha nova (reapareceu).
-- Bug ignorado continua contando, mas não gera aviso.
-- Só acrescenta: nada existente muda.
-- =====================================================================

CREATE TABLE bugs (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  empresa_id    BIGINT REFERENCES empresas(id) ON DELETE CASCADE,
  assinatura    TEXT NOT NULL,
  origem        TEXT NOT NULL CHECK (origem IN ('app', 'banco', 'funcao', 'login')),
  mensagem      TEXT NOT NULL,
  detalhe       TEXT,
  pagina        TEXT,
  contexto      JSONB NOT NULL DEFAULT '{}'::jsonb,
  ocorrencias   INT NOT NULL DEFAULT 1,
  pessoas       UUID[] NOT NULL DEFAULT '{}',
  primeiro_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultimo_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  status        TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'resolvido', 'ignorado')),
  reapareceu    BOOLEAN NOT NULL DEFAULT false,
  nota          TEXT,
  decidido_por  UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  decidido_em   TIMESTAMPTZ,
  avisado_em    TIMESTAMPTZ
);
COMMENT ON TABLE bugs IS 'Erros do sistema agrupados por assinatura. Grava só por fn_registrar_bug(); só o planejamento lê.';
COMMENT ON COLUMN bugs.avisado_em IS 'Quando o agente Vigia de bugs avisou no Claude. Nulo = ainda não avisado.';

CREATE UNIQUE INDEX bugs_assinatura_ativo ON bugs (assinatura) WHERE status IN ('aberto', 'ignorado');
CREATE INDEX bugs_ultimo_idx ON bugs (empresa_id, ultimo_em DESC);
CREATE INDEX bugs_aviso_idx ON bugs (primeiro_em) WHERE avisado_em IS NULL AND status = 'aberto';

ALTER TABLE bugs ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON bugs FOR SELECT USING (fn_sou_planejamento() AND empresa_id = fn_minha_empresa());
GRANT SELECT ON bugs TO authenticated;

-- Registra (ou soma) um bug. Pelo app: origem sempre 'app', pessoa = quem está logado.
-- Pelo servidor (agente, sem login): origem 'banco' | 'funcao' | 'login'.
CREATE OR REPLACE FUNCTION fn_registrar_bug(
  p_origem TEXT, p_mensagem TEXT, p_detalhe TEXT DEFAULT NULL, p_pagina TEXT DEFAULT NULL, p_contexto JSONB DEFAULT '{}'::jsonb
) RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_usuario UUID := auth.uid();
  v_empresa BIGINT;
  v_origem  TEXT := coalesce(nullif(p_origem, ''), 'app');
  v_msg     TEXT := left(coalesce(nullif(trim(p_mensagem), ''), 'Erro sem mensagem'), 500);
  v_pagina  TEXT := nullif(left(p_pagina, 300), '');
  v_norma   TEXT;
  v_assin   TEXT;
  v_id      BIGINT;
BEGIN
  IF v_usuario IS NOT NULL THEN
    SELECT empresa_id INTO v_empresa FROM usuarios WHERE id = v_usuario AND ativo;
    IF v_empresa IS NULL THEN RETURN NULL; END IF;           -- só usuários com acesso
    v_origem := 'app';
    -- trava contra enxurrada: no máximo 30 bugs diferentes por pessoa em 10 minutos
    IF (SELECT count(*) FROM bugs WHERE primeiro_em > now() - interval '10 minutes' AND v_usuario = ANY (pessoas)) >= 30 THEN
      RETURN NULL;
    END IF;
  ELSE
    v_empresa := coalesce((p_contexto ->> 'empresa_id')::bigint, (SELECT min(id) FROM empresas));
  END IF;
  IF v_origem NOT IN ('app', 'banco', 'funcao', 'login') THEN v_origem := 'app'; END IF;

  -- mesma mensagem (sem números e ids) na mesma tela (sem ?parâmetros) = mesmo bug
  v_norma := regexp_replace(lower(v_msg), '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '<id>', 'g');
  v_norma := regexp_replace(v_norma, '[0-9]+', '#', 'g');
  v_assin := md5(v_origem || '|' || v_norma || '|' || coalesce(split_part(v_pagina, '?', 1), ''));

  INSERT INTO bugs (empresa_id, assinatura, origem, mensagem, detalhe, pagina, contexto, pessoas, reapareceu)
  VALUES (v_empresa, v_assin, v_origem, v_msg, left(p_detalhe, 4000), v_pagina, coalesce(p_contexto, '{}'::jsonb) - 'empresa_id',
          CASE WHEN v_usuario IS NULL THEN '{}'::uuid[] ELSE ARRAY[v_usuario] END,
          EXISTS (SELECT 1 FROM bugs WHERE assinatura = v_assin AND status = 'resolvido'))
  ON CONFLICT (assinatura) WHERE status IN ('aberto', 'ignorado') DO UPDATE SET
    ocorrencias = bugs.ocorrencias + 1,
    ultimo_em   = now(),
    detalhe     = coalesce(EXCLUDED.detalhe, bugs.detalhe),
    pagina      = coalesce(EXCLUDED.pagina, bugs.pagina),
    contexto    = bugs.contexto || EXCLUDED.contexto,
    pessoas     = CASE WHEN v_usuario IS NULL OR v_usuario = ANY (bugs.pessoas) THEN bugs.pessoas ELSE bugs.pessoas || v_usuario END
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION fn_registrar_bug(TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_registrar_bug(TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated;

-- Marcar como resolvido / ignorado / reabrir (só o planejamento).
CREATE OR REPLACE FUNCTION fn_bug_status(p_id BIGINT, p_status TEXT, p_nota TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT fn_sou_planejamento() THEN RAISE EXCEPTION 'Só o planejamento muda a situação de um bug.'; END IF;
  IF p_status NOT IN ('aberto', 'resolvido', 'ignorado') THEN RAISE EXCEPTION 'Situação inválida: %', p_status; END IF;
  IF p_status <> 'resolvido' AND EXISTS (
    SELECT 1 FROM bugs a JOIN bugs b ON b.assinatura = a.assinatura AND b.id <> a.id AND b.status IN ('aberto', 'ignorado')
    WHERE a.id = p_id) THEN
    RAISE EXCEPTION 'Este erro já tem outra linha aberta. Use aquela.';
  END IF;
  UPDATE bugs SET status = p_status, decidido_por = auth.uid(), decidido_em = now(), nota = coalesce(nullif(trim(p_nota), ''), nota)
  WHERE id = p_id AND empresa_id = fn_minha_empresa();
END $$;
REVOKE ALL ON FUNCTION fn_bug_status(BIGINT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_bug_status(BIGINT, TEXT, TEXT) TO authenticated;
