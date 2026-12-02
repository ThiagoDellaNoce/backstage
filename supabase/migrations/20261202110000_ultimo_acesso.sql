-- =====================================================================
-- Backstage · migration 25 (02/12/2026)
-- Último acesso de cada usuário (tela Controle geral → Novos usuários).
-- O sistema chama fn_registrar_acesso() ao abrir uma tela (no máximo a
-- cada 30 min por navegador). Fica numa tabela própria para não encher o
-- Histórico com uma linha por visita.
-- =====================================================================

CREATE TABLE usuario_acessos (
  usuario_id     UUID PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  ultimo_acesso  TIMESTAMPTZ NOT NULL DEFAULT now(),
  acessos        INT NOT NULL DEFAULT 1
);
COMMENT ON TABLE usuario_acessos IS 'Último acesso de cada usuário. Só o planejamento lê; grava só por fn_registrar_acesso().';

ALTER TABLE usuario_acessos ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON usuario_acessos FOR SELECT
  USING (fn_sou_planejamento() AND EXISTS (SELECT 1 FROM usuarios u WHERE u.id = usuario_id AND u.empresa_id = fn_minha_empresa()));
GRANT SELECT ON usuario_acessos TO authenticated;

CREATE OR REPLACE FUNCTION fn_registrar_acesso() RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO usuario_acessos (usuario_id)
  SELECT id FROM usuarios WHERE id = auth.uid() AND ativo
  ON CONFLICT (usuario_id) DO UPDATE SET ultimo_acesso = now(), acessos = usuario_acessos.acessos + 1;
$$;
REVOKE ALL ON FUNCTION fn_registrar_acesso() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_registrar_acesso() TO authenticated;

-- Ponto de partida: o último login do Google de cada um (quando existir essa coluna no Supabase)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'auth' AND table_name = 'users' AND column_name = 'last_sign_in_at') THEN
    EXECUTE 'INSERT INTO usuario_acessos (usuario_id, ultimo_acesso)
             SELECT u.id, a.last_sign_in_at FROM usuarios u JOIN auth.users a ON a.id = u.id
             WHERE a.last_sign_in_at IS NOT NULL
             ON CONFLICT (usuario_id) DO NOTHING';
  END IF;
END $$;
