-- =====================================================================
-- Backstage · migration 27 (09/12/2026)
-- Anexos no Supabase Storage: contratos, orçamentos, fotos e outros
-- arquivos dos itens da planilha e dos documentos do evento.
-- Bucket privado "anexos" (até 25 MB por arquivo). Cada arquivo fica em
--   {evento_id}/{entidade}/{entidade_id}/{código}-{nome-seguro}
-- e quem acessa o evento (equipe, gestor, planejamento) lê, envia e apaga.
-- =====================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('anexos', 'anexos', false, 26214400)
ON CONFLICT (id) DO NOTHING;

-- Tabela anexos (v0.3): tipo, tamanho, evento obrigatório e caminho dentro da pasta do evento
ALTER TABLE anexos
  ADD COLUMN tipo TEXT NOT NULL DEFAULT 'outro' CHECK (tipo IN ('contrato', 'orcamento', 'foto', 'outro')),
  ADD COLUMN tamanho_bytes BIGINT;
ALTER TABLE anexos ALTER COLUMN evento_id SET NOT NULL;
ALTER TABLE anexos ALTER COLUMN enviado_por SET DEFAULT auth.uid();
ALTER TABLE anexos ADD CONSTRAINT anexos_caminho_do_evento CHECK (split_part(storage_path, '/', 1) = evento_id::TEXT);
COMMENT ON COLUMN anexos.tipo IS 'contrato, orcamento, foto ou outro';

-- Acesso ao arquivo = acesso ao evento da 1ª pasta do caminho
CREATE OR REPLACE FUNCTION fn_acesso_arquivo(p_nome TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE WHEN split_part(p_nome, '/', 1) ~ '^[0-9]+$'
              THEN fn_acesso_evento(split_part(p_nome, '/', 1)::BIGINT)
              ELSE false END;
$$;

CREATE POLICY anexos_ler ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'anexos' AND fn_acesso_arquivo(name));
CREATE POLICY anexos_enviar ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'anexos' AND fn_acesso_arquivo(name));
CREATE POLICY anexos_apagar ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'anexos' AND fn_acesso_arquivo(name));
-- Sem UPDATE: arquivo não é trocado; apaga e envia de novo.

-- O anexo precisa ser de algo do mesmo evento
CREATE OR REPLACE FUNCTION fn_anexo_entidade() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE ok BOOLEAN;
BEGIN
  ok := CASE NEW.entidade
    WHEN 'planilha_item' THEN EXISTS (SELECT 1 FROM planilha_itens x WHERE x.id = NEW.entidade_id AND x.evento_id = NEW.evento_id)
    WHEN 'documento'     THEN EXISTS (SELECT 1 FROM documentos x     WHERE x.id = NEW.entidade_id AND x.evento_id = NEW.evento_id)
    WHEN 'conferencia'   THEN EXISTS (SELECT 1 FROM conferencias x   WHERE x.id = NEW.entidade_id AND x.evento_id = NEW.evento_id)
    WHEN 'atracao'       THEN EXISTS (SELECT 1 FROM atracoes x       WHERE x.id = NEW.entidade_id AND x.evento_id = NEW.evento_id)
    WHEN 'evento'        THEN NEW.entidade_id = NEW.evento_id
    ELSE false END;
  IF NOT ok THEN RAISE EXCEPTION 'O anexo não pertence a este evento'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_anexo_entidade BEFORE INSERT OR UPDATE ON anexos
  FOR EACH ROW EXECUTE FUNCTION fn_anexo_entidade();
