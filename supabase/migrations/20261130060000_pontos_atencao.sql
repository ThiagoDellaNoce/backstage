-- =====================================================================
-- Backstage · migration 13 (30/11/2026)
-- Pontos de atenção levantados pela equipe (sobre um item da planilha ou geral do evento),
-- com prioridade 0–100, status e comentários.
--  • Quem está na equipe do evento levanta pontos e comenta.
--  • Só gestor/planejamento mudam o status e apagam pontos.
--  • Quem levantou (ou gestor/planejamento) edita mensagem e prioridade; o texto anterior fica guardado em "edicoes".
-- =====================================================================

CREATE TYPE status_ponto AS ENUM ('aberto', 'em_andamento', 'resolvido', 'descartado');

CREATE TABLE pontos_atencao (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  evento_id         BIGINT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  planilha_item_id  BIGINT REFERENCES planilha_itens(id) ON DELETE CASCADE,   -- vazio = ponto geral do evento
  mensagem          TEXT NOT NULL CHECK (length(btrim(mensagem)) > 0),
  prioridade        INT NOT NULL DEFAULT 50 CHECK (prioridade BETWEEN 0 AND 100),
  status            status_ponto NOT NULL DEFAULT 'aberto',
  edicoes           JSONB NOT NULL DEFAULT '[]',     -- textos anteriores: [{ texto, em, por }]
  criado_por        UUID REFERENCES usuarios(id),
  criado_em         TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolvido_por     UUID REFERENCES usuarios(id),
  resolvido_em      TIMESTAMPTZ
);
CREATE INDEX pontos_atencao_evento ON pontos_atencao (evento_id, status);
CREATE INDEX pontos_atencao_item ON pontos_atencao (planilha_item_id);

CREATE TABLE pontos_atencao_comentarios (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ponto_id    BIGINT NOT NULL REFERENCES pontos_atencao(id) ON DELETE CASCADE,
  evento_id   BIGINT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,   -- preenchido pelo gatilho (para o RLS)
  usuario_id  UUID REFERENCES usuarios(id),
  texto       TEXT NOT NULL CHECK (length(btrim(texto)) > 0),
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX pontos_atencao_comentarios_ponto ON pontos_atencao_comentarios (ponto_id);

-- Regras do ponto
CREATE OR REPLACE FUNCTION fn_ponto_atencao() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_admin BOOLEAN := auth.uid() IS NULL OR fn_sou_admin();
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.planilha_item_id IS NOT NULL THEN
      SELECT evento_id INTO NEW.evento_id FROM planilha_itens WHERE id = NEW.planilha_item_id;
    END IF;
    NEW.criado_por := coalesce(auth.uid(), NEW.criado_por);
    NEW.criado_em := now(); NEW.atualizado_em := now(); NEW.edicoes := '[]';
    IF NEW.status <> 'aberto' AND NOT v_admin THEN
      RAISE EXCEPTION 'Só gestor e planejamento mudam o status do ponto de atenção.' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IN ('resolvido', 'descartado') THEN NEW.resolvido_por := auth.uid(); NEW.resolvido_em := now(); END IF;
    RETURN NEW;
  END IF;

  -- UPDATE: o que não muda
  NEW.evento_id := OLD.evento_id; NEW.planilha_item_id := OLD.planilha_item_id;
  NEW.criado_por := OLD.criado_por; NEW.criado_em := OLD.criado_em;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT v_admin THEN
      RAISE EXCEPTION 'Só gestor e planejamento mudam o status do ponto de atenção.' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IN ('resolvido', 'descartado') THEN NEW.resolvido_por := auth.uid(); NEW.resolvido_em := now();
    ELSE NEW.resolvido_por := NULL; NEW.resolvido_em := NULL; END IF;
  ELSE
    NEW.resolvido_por := OLD.resolvido_por; NEW.resolvido_em := OLD.resolvido_em;
  END IF;

  IF (NEW.mensagem IS DISTINCT FROM OLD.mensagem OR NEW.prioridade IS DISTINCT FROM OLD.prioridade)
     AND NOT v_admin AND OLD.criado_por IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Só quem levantou o ponto (ou gestor/planejamento) edita a mensagem e a prioridade.' USING ERRCODE = '42501';
  END IF;
  IF NEW.mensagem IS DISTINCT FROM OLD.mensagem THEN
    NEW.edicoes := OLD.edicoes || jsonb_build_array(jsonb_build_object('texto', OLD.mensagem, 'em', now(), 'por', auth.uid()));
  ELSE
    NEW.edicoes := OLD.edicoes;
  END IF;
  NEW.atualizado_em := now();
  RETURN NEW;
END $$;
CREATE TRIGGER trg_ponto_atencao BEFORE INSERT OR UPDATE ON pontos_atencao
  FOR EACH ROW EXECUTE FUNCTION fn_ponto_atencao();

-- Comentário: evento e autor vêm do ponto e do login
CREATE OR REPLACE FUNCTION fn_ponto_comentario() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT evento_id INTO NEW.evento_id FROM pontos_atencao WHERE id = NEW.ponto_id;
    NEW.usuario_id := coalesce(auth.uid(), NEW.usuario_id);
    NEW.criado_em := now();
  ELSE
    NEW.ponto_id := OLD.ponto_id; NEW.evento_id := OLD.evento_id; NEW.usuario_id := OLD.usuario_id; NEW.criado_em := OLD.criado_em;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_ponto_comentario BEFORE INSERT OR UPDATE ON pontos_atencao_comentarios
  FOR EACH ROW EXECUTE FUNCTION fn_ponto_comentario();

-- Permissões
ALTER TABLE pontos_atencao ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler    ON pontos_atencao FOR SELECT USING (fn_acesso_evento(evento_id));
CREATE POLICY criar  ON pontos_atencao FOR INSERT WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY editar ON pontos_atencao FOR UPDATE USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY apagar ON pontos_atencao FOR DELETE USING (fn_acesso_evento(evento_id) AND fn_sou_admin());

ALTER TABLE pontos_atencao_comentarios ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler    ON pontos_atencao_comentarios FOR SELECT USING (fn_acesso_evento(evento_id));
CREATE POLICY criar  ON pontos_atencao_comentarios FOR INSERT WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY editar ON pontos_atencao_comentarios FOR UPDATE
  USING (fn_acesso_evento(evento_id) AND usuario_id = auth.uid()) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY apagar ON pontos_atencao_comentarios FOR DELETE
  USING (fn_acesso_evento(evento_id) AND (usuario_id = auth.uid() OR fn_sou_admin()));

GRANT SELECT, INSERT, UPDATE, DELETE ON pontos_atencao, pontos_atencao_comentarios TO authenticated;

-- Histórico (migration 7)
CREATE TRIGGER trg_hist_pontos_atencao AFTER INSERT OR UPDATE OR DELETE ON pontos_atencao
  FOR EACH ROW EXECUTE FUNCTION fn_historico();
CREATE TRIGGER trg_hist_pontos_atencao_comentarios AFTER INSERT OR UPDATE OR DELETE ON pontos_atencao_comentarios
  FOR EACH ROW EXECUTE FUNCTION fn_historico();
