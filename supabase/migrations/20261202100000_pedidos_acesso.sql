-- =====================================================================
-- Backstage · migration 24 (02/12/2026)
-- Pedidos de acesso: quem entra com o Google da EXP e ainda não está em
-- `usuarios` vira um pedido. O planejamento aceita (escolhendo o papel),
-- recusa ou revoga o acesso na tela Controle geral → Novos usuários.
-- Acaba com o INSERT manual em `usuarios`.
-- =====================================================================

CREATE TABLE acesso_pedidos (
  id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email         TEXT NOT NULL,
  nome          TEXT,
  status        TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aceito', 'recusado')),
  pedido_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultimo_login  TIMESTAMPTZ NOT NULL DEFAULT now(),
  tentativas    INT NOT NULL DEFAULT 1,
  decidido_por  UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  decidido_em   TIMESTAMPTZ
);
COMMENT ON TABLE acesso_pedidos IS 'Logins do Google da EXP sem cadastro. Só o planejamento lê; muda só pelas funções fn_*_acesso.';

ALTER TABLE acesso_pedidos ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON acesso_pedidos FOR SELECT USING (fn_sou_planejamento());
GRANT SELECT ON acesso_pedidos TO authenticated;

-- Chamada no login por quem não conseguiu entrar. Devolve a situação:
-- 'ativo' (já tem acesso), 'revogado', 'pendente', 'recusado' ou 'dominio'.
CREATE OR REPLACE FUNCTION fn_pedir_acesso(p_nome TEXT DEFAULT NULL) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_email TEXT;
  v_ativo BOOLEAN;
  v_status TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sem login.'; END IF;
  SELECT lower(email) INTO v_email FROM auth.users WHERE id = auth.uid();
  IF v_email IS NULL OR v_email NOT LIKE '%@exp.rec.br' THEN RETURN 'dominio'; END IF;

  SELECT ativo INTO v_ativo FROM usuarios WHERE id = auth.uid();
  IF FOUND THEN RETURN CASE WHEN v_ativo THEN 'ativo' ELSE 'revogado' END; END IF;

  INSERT INTO acesso_pedidos (id, email, nome)
  VALUES (auth.uid(), v_email, nullif(trim(left(p_nome, 120)), ''))
  ON CONFLICT (id) DO UPDATE
    SET ultimo_login = now(), tentativas = acesso_pedidos.tentativas + 1,
        nome = coalesce(acesso_pedidos.nome, EXCLUDED.nome),
        -- aceito e depois apagado de usuarios: volta a ser pedido
        status = CASE WHEN acesso_pedidos.status = 'aceito' THEN 'pendente' ELSE acesso_pedidos.status END
  RETURNING status INTO v_status;
  RETURN v_status;
END $$;

-- Aceita um pedido (ou reativa um usuário revogado), com o papel escolhido.
CREATE OR REPLACE FUNCTION fn_aceitar_acesso(p_usuario UUID, p_papel papel_usuario, p_nome TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  p acesso_pedidos;
BEGIN
  IF NOT fn_sou_planejamento() THEN RAISE EXCEPTION 'Só o planejamento libera acesso.'; END IF;

  IF EXISTS (SELECT 1 FROM usuarios WHERE id = p_usuario) THEN
    UPDATE usuarios SET ativo = true, papel = p_papel, nome = coalesce(nullif(trim(p_nome), ''), nome), atualizado_em = now()
    WHERE id = p_usuario AND empresa_id = fn_minha_empresa();
    IF NOT FOUND THEN RAISE EXCEPTION 'Usuário de outra empresa.'; END IF;
  ELSE
    SELECT * INTO p FROM acesso_pedidos WHERE id = p_usuario;
    IF NOT FOUND THEN RAISE EXCEPTION 'Pedido de acesso não encontrado.'; END IF;
    INSERT INTO usuarios (id, empresa_id, nome, email, papel)
    VALUES (p.id, fn_minha_empresa(), coalesce(nullif(trim(p_nome), ''), p.nome, split_part(p.email, '@', 1)), p.email, p_papel);
  END IF;

  UPDATE acesso_pedidos SET status = 'aceito', decidido_por = auth.uid(), decidido_em = now() WHERE id = p_usuario;
END $$;

-- Recusa um pedido pendente (a pessoa continua sem entrar; pode ser aceita depois).
CREATE OR REPLACE FUNCTION fn_recusar_acesso(p_usuario UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT fn_sou_planejamento() THEN RAISE EXCEPTION 'Só o planejamento recusa acesso.'; END IF;
  UPDATE acesso_pedidos SET status = 'recusado', decidido_por = auth.uid(), decidido_em = now()
  WHERE id = p_usuario AND status = 'pendente';
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido pendente não encontrado.'; END IF;
END $$;

-- Revoga o acesso de quem já entrava (usuarios.ativo = false). Nada é apagado.
CREATE OR REPLACE FUNCTION fn_revogar_acesso(p_usuario UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT fn_sou_planejamento() THEN RAISE EXCEPTION 'Só o planejamento revoga acesso.'; END IF;
  IF p_usuario = auth.uid() THEN RAISE EXCEPTION 'Você não pode revogar o próprio acesso.'; END IF;
  UPDATE usuarios SET ativo = false, atualizado_em = now()
  WHERE id = p_usuario AND empresa_id = fn_minha_empresa() AND ativo;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuário ativo não encontrado.'; END IF;
END $$;

REVOKE ALL ON FUNCTION fn_pedir_acesso(TEXT), fn_aceitar_acesso(UUID, papel_usuario, TEXT),
  fn_recusar_acesso(UUID), fn_revogar_acesso(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_pedir_acesso(TEXT), fn_aceitar_acesso(UUID, papel_usuario, TEXT),
  fn_recusar_acesso(UUID), fn_revogar_acesso(UUID) TO authenticated;
