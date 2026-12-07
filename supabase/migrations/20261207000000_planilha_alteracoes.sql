-- =====================================================================
-- Backstage · migration 26 (07/12/2026)
-- Última alteração de cada item da planilha (quando e por quem).
-- Conta a edição do próprio item e das linhas da memória de cálculo dele.
-- Mudar só a ordem não conta. A "última atualização geral" da planilha
-- é a mais recente do evento (inclui itens removidos).
-- Tabela própria: não dispara as travas, tarefas e histórico do item.
-- =====================================================================

CREATE TABLE planilha_alteracoes (
  planilha_item_id  BIGINT PRIMARY KEY REFERENCES planilha_itens(id) ON DELETE CASCADE,
  evento_id         BIGINT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  alterado_em       TIMESTAMPTZ NOT NULL DEFAULT now(),
  alterado_por      UUID REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX planilha_alteracoes_evento ON planilha_alteracoes (evento_id, alterado_em DESC);
COMMENT ON TABLE planilha_alteracoes IS 'Última alteração de cada item da planilha (item ou memória). Grava só por gatilho.';

ALTER TABLE planilha_alteracoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON planilha_alteracoes FOR SELECT USING (fn_acesso_evento(evento_id));
GRANT SELECT ON planilha_alteracoes TO authenticated;

-- Marca o item como alterado agora, por quem está logado
CREATE OR REPLACE FUNCTION fn_marcar_alteracao(p_item BIGINT) RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO planilha_alteracoes (planilha_item_id, evento_id, alterado_em, alterado_por)
  SELECT pi.id, pi.evento_id, now(), (SELECT u.id FROM usuarios u WHERE u.id = auth.uid())
    FROM planilha_itens pi WHERE pi.id = p_item
  ON CONFLICT (planilha_item_id) DO UPDATE
    SET alterado_em = EXCLUDED.alterado_em, alterado_por = EXCLUDED.alterado_por;
$$;
REVOKE ALL ON FUNCTION fn_marcar_alteracao(BIGINT) FROM PUBLIC, anon, authenticated;

-- Item da planilha: criação e edição (menos quando só a ordem muda)
CREATE OR REPLACE FUNCTION fn_planilha_alteracao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (to_jsonb(NEW) - 'ordem' - 'atualizado_em') = (to_jsonb(OLD) - 'ordem' - 'atualizado_em') THEN
    RETURN NULL;
  END IF;
  PERFORM fn_marcar_alteracao(NEW.id);
  RETURN NULL;
END $$;
CREATE TRIGGER trg_planilha_alteracao AFTER INSERT OR UPDATE ON planilha_itens
  FOR EACH ROW EXECUTE FUNCTION fn_planilha_alteracao();

-- Linhas das memórias: incluir, editar ou apagar conta como alteração do item
CREATE OR REPLACE FUNCTION fn_memoria_alteracao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP <> 'DELETE' THEN PERFORM fn_marcar_alteracao(NEW.planilha_item_id); END IF;
  IF TG_OP <> 'INSERT' AND (TG_OP = 'DELETE' OR OLD.planilha_item_id <> NEW.planilha_item_id) THEN
    PERFORM fn_marcar_alteracao(OLD.planilha_item_id);
  END IF;
  RETURN NULL;
END $$;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'mem_com_visual', 'mem_forracao', 'mem_cenografia', 'mem_piso_fechamento', 'mem_gradil_tenda',
    'mem_banheiro', 'mem_barricada', 'mem_painel_led', 'mem_mesas_cadeiras', 'mem_mobilia'
  ] LOOP
    EXECUTE format('CREATE TRIGGER trg_alteracao_%1$s AFTER INSERT OR UPDATE OR DELETE ON %1$I
                    FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()', t);
  END LOOP;
END $$;

-- Ponto de partida: o Histórico (item ou memória dele); sem histórico, o atualizado_em do item
INSERT INTO planilha_alteracoes (planilha_item_id, evento_id, alterado_em, alterado_por)
SELECT pi.id, pi.evento_id,
       coalesce(h.em, pi.atualizado_em),
       (SELECT u.id FROM usuarios u WHERE u.id = h.usuario_id)
  FROM planilha_itens pi
  LEFT JOIN LATERAL (
    SELECT x.em, x.usuario_id FROM historico x
     WHERE (x.tabela = 'planilha_itens' AND x.registro_id = pi.id::TEXT
            AND (x.acao <> 'UPDATE' OR (x.depois - 'ordem' - 'atualizado_em') IS DISTINCT FROM (x.antes - 'ordem' - 'atualizado_em')))
        OR (x.tabela LIKE 'mem\_%' AND coalesce(x.depois, x.antes)->>'planilha_item_id' = pi.id::TEXT)
     ORDER BY x.em DESC LIMIT 1
  ) h ON true
ON CONFLICT (planilha_item_id) DO NOTHING;
