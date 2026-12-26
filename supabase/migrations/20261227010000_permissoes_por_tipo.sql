-- =====================================================================
-- Backstage · migration 42 (27/12/2026)
-- Permissões por tipo de usuário, conforme o mapa marcado pelo Della em 26/12/2026.
--
-- Tipos: gestor · planejamento · produtor (arquiteto e todos os produtores) · freelancer.
--   Produtor   : não edita o evento nem a equipe, quase não apaga, não vê PIX/CNPJ/banco; cadastra fornecedor e hotel.
--   Freelancer : além disso, não vê nem altera nenhum valor em R$, não adiciona item e não cria tarefa.
--   Gestor     : passa a ler o Histórico; não mexe no cadastro de usuários (é do planejamento).
--
-- Como os valores somem: o RLS filtra linhas, não colunas. As tabelas com R$ deixam de responder para quem não pode ver,
-- e as visões r_* mostram as mesmas linhas com as colunas de valor vazias. A tela troca a tabela pela visão sozinha
-- (js/permissoes.js). Quem pode ver valores continua lendo as tabelas de sempre.
--
-- PUBLICAR JUNTO COM O SITE: com esta migration e o site antigo, a lista de fornecedores aparece vazia para os produtores.
-- Desfazer: supabase/desfazer/20261227010000_permissoes_por_tipo.sql
-- =====================================================================

-- ---------- 1. Quem é a pessoa ----------
CREATE FUNCTION fn_tipo_usuario() RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE papel WHEN 'gestor' THEN 'gestor' WHEN 'planejamento' THEN 'planejamento' WHEN 'freelance' THEN 'freelancer' ELSE 'produtor' END
  FROM usuarios WHERE id = auth.uid() AND ativo
$$;
-- Vê valores em R$: todos menos o freelancer (e menos quem não tem cadastro ativo)
CREATE FUNCTION fn_ve_valores() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT coalesce(fn_tipo_usuario() <> 'freelancer', false) $$;
-- As políticas abaixo conferem a empresa sem depender de ler a tabela com valores
CREATE FUNCTION fn_estoque_item_da_empresa(p_item BIGINT) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM estoque_itens WHERE id = p_item AND empresa_id = fn_minha_empresa()) $$;
CREATE FUNCTION fn_fornecedor_da_empresa(p_fornecedor BIGINT) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM fornecedores WHERE id = p_fornecedor AND empresa_id = fn_minha_empresa()) $$;
REVOKE ALL ON FUNCTION fn_tipo_usuario(), fn_ve_valores(), fn_estoque_item_da_empresa(BIGINT), fn_fornecedor_da_empresa(BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_tipo_usuario(), fn_ve_valores(), fn_estoque_item_da_empresa(BIGINT), fn_fornecedor_da_empresa(BIGINT) TO authenticated;

-- ---------- 2. Visões sem valores (r_*) ----------
-- Gravar pela visão: só colunas à vista, só linhas de eventos (ou da empresa) da pessoa. Os gatilhos das tabelas continuam valendo.
CREATE FUNCTION fn_r_gravar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tab     TEXT   := TG_ARGV[0];
  v_ocultas TEXT[] := string_to_array(TG_ARGV[1], ',');
  v_novo    JSONB  := to_jsonb(NEW);
  v_velho   JSONB;
  v_reg     JSONB;
  v_cols    TEXT;
  c         TEXT;
BEGIN
  FOREACH c IN ARRAY v_ocultas LOOP
    IF coalesce(v_novo->>c, '') !~ '^(0+(\.0*)?|false)?$' THEN
      RAISE EXCEPTION 'Você não tem permissão para gravar este campo.' USING ERRCODE = '42501';
    END IF;
  END LOOP;
  v_novo := v_novo - v_ocultas;

  IF v_novo ? 'empresa_id' THEN
    IF (v_novo->>'empresa_id')::BIGINT IS DISTINCT FROM fn_minha_empresa() OR NOT fn_ve_valores() THEN
      RAISE EXCEPTION 'Sem permissão para gravar aqui.' USING ERRCODE = '42501';
    END IF;
  ELSIF NOT coalesce(fn_acesso_evento((v_novo->>'evento_id')::BIGINT), false) THEN
    RAISE EXCEPTION 'Você não está na equipe deste evento.' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_novo := jsonb_strip_nulls(v_novo) - 'id';
  ELSE
    v_velho := to_jsonb(OLD);
    SELECT coalesce(jsonb_object_agg(key, value), '{}') INTO v_novo FROM jsonb_each(v_novo) WHERE value IS DISTINCT FROM v_velho->key;
    IF v_novo ?| ARRAY['id', 'evento_id', 'empresa_id', 'planilha_item_id', 'tipo_memoria', 'atracao_id', 'catalogo_item_id', 'criado_por', 'criado_em'] THEN
      RAISE EXCEPTION 'Este campo não se altera.' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- só colunas que existem na tabela e não são calculadas pelo banco
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO v_cols FROM pg_attribute
   WHERE attrelid = format('public.%I', v_tab)::regclass AND attnum > 0 AND NOT attisdropped AND attgenerated = '' AND v_novo ? attname::TEXT;
  IF v_cols IS NULL THEN RETURN NEW; END IF;   -- nada mudou

  IF TG_OP = 'INSERT' THEN
    EXECUTE format('INSERT INTO %1$I (%2$s) SELECT %2$s FROM jsonb_populate_record(NULL::%1$I, $1) RETURNING to_jsonb(%1$I.*)', v_tab, v_cols)
      INTO v_reg USING v_novo;
  ELSE
    EXECUTE format('UPDATE %1$I SET (%2$s) = (SELECT %2$s FROM jsonb_populate_record(NULL::%1$I, $1)) WHERE id = $2 RETURNING to_jsonb(%1$I.*)', v_tab, v_cols)
      INTO v_reg USING v_novo, OLD.id;
  END IF;
  NEW := jsonb_populate_record(NEW, v_reg - v_ocultas);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION fn_r_gravar() FROM PUBLIC, anon, authenticated;

CREATE VIEW r_planilha_itens WITH (security_barrier = true) AS
SELECT
  id, evento_id, catalogo_item_id, tipo_memoria, descritivo, observacao, fornecedor_id, responsavel_id, unidade,
  quantidade, NULL::numeric AS valor_unitario, frequencia, status_producao, NULL::text AS pagamento_ref_externa,
  ordem, arquivado, criado_em, atualizado_em, fornecedor_nome, situacao, NULL::numeric AS valor_estimado, criado_por,
  atracao_id
FROM planilha_itens WHERE fn_acesso_evento(evento_id);
REVOKE ALL ON r_planilha_itens FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON r_planilha_itens TO authenticated;
CREATE TRIGGER trg_r_gravar INSTEAD OF UPDATE ON r_planilha_itens FOR EACH ROW
  EXECUTE FUNCTION fn_r_gravar('planilha_itens', 'valor_unitario,valor_estimado,pagamento_ref_externa');

CREATE VIEW r_mem_piso_fechamento WITH (security_barrier = true) AS
SELECT
  id, evento_id, planilha_item_id, tipo_memoria, setor_id, item, posicionamento, altura, quantidade, largura,
  comprimento, area_m2, metragem_linear, NULL::numeric AS valor_unitario, NULL::numeric AS valor, ordem
FROM mem_piso_fechamento WHERE fn_acesso_evento(evento_id);
REVOKE ALL ON r_mem_piso_fechamento FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON r_mem_piso_fechamento TO authenticated;
CREATE TRIGGER trg_r_gravar INSTEAD OF INSERT OR UPDATE ON r_mem_piso_fechamento FOR EACH ROW
  EXECUTE FUNCTION fn_r_gravar('mem_piso_fechamento', 'valor_unitario,valor');

CREATE VIEW r_mem_gradil_tenda WITH (security_barrier = true) AS
SELECT
  id, evento_id, planilha_item_id, tipo_memoria, setor_id, item, posicionamento, estilo, quantidade, largura,
  comprimento, altura, tendas_m2, lonas_m2, gradil_ml, NULL::numeric AS valor_unitario, NULL::numeric AS valor_total,
  ordem, NULL::numeric AS valor_manual, NULL::numeric AS valor_final
FROM mem_gradil_tenda WHERE fn_acesso_evento(evento_id);
REVOKE ALL ON r_mem_gradil_tenda FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON r_mem_gradil_tenda TO authenticated;
CREATE TRIGGER trg_r_gravar INSTEAD OF INSERT OR UPDATE ON r_mem_gradil_tenda FOR EACH ROW
  EXECUTE FUNCTION fn_r_gravar('mem_gradil_tenda', 'valor_unitario,valor_total,valor_manual,valor_final');

CREATE VIEW r_mem_banheiro WITH (security_barrier = true) AS
SELECT
  id, evento_id, planilha_item_id, tipo_memoria, setor_id, referencial, local, quantidade, quantidade_pne, total,
  ordem, NULL::numeric AS valor_unit_normal, NULL::numeric AS valor_unit_pne, NULL::numeric AS valor_normal,
  NULL::numeric AS valor_pne, NULL::numeric AS valor_total
FROM mem_banheiro WHERE fn_acesso_evento(evento_id);
REVOKE ALL ON r_mem_banheiro FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON r_mem_banheiro TO authenticated;
CREATE TRIGGER trg_r_gravar INSTEAD OF INSERT OR UPDATE ON r_mem_banheiro FOR EACH ROW
  EXECUTE FUNCTION fn_r_gravar('mem_banheiro', 'valor_unit_normal,valor_unit_pne,valor_normal,valor_pne,valor_total');

CREATE VIEW r_mem_com_visual WITH (security_barrier = true) AS
SELECT
  id, evento_id, planilha_item_id, tipo_memoria, setor_id, item, codigo, largura, altura, m2,
  NULL::numeric AS valor_total, ordem
FROM mem_com_visual WHERE fn_acesso_evento(evento_id);
REVOKE ALL ON r_mem_com_visual FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON r_mem_com_visual TO authenticated;
CREATE TRIGGER trg_r_gravar INSTEAD OF INSERT OR UPDATE ON r_mem_com_visual FOR EACH ROW
  EXECUTE FUNCTION fn_r_gravar('mem_com_visual', 'valor_total');

CREATE VIEW r_mem_forracao WITH (security_barrier = true) AS
SELECT
  id, evento_id, planilha_item_id, tipo_memoria, setor_id, item, codigo, estilo, largura, altura, m2,
  NULL::numeric AS preco_unitario, quantidade, NULL::numeric AS total, local_aplicacao, cor, ordem
FROM mem_forracao WHERE fn_acesso_evento(evento_id);
REVOKE ALL ON r_mem_forracao FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON r_mem_forracao TO authenticated;
CREATE TRIGGER trg_r_gravar INSTEAD OF INSERT OR UPDATE ON r_mem_forracao FOR EACH ROW
  EXECUTE FUNCTION fn_r_gravar('mem_forracao', 'preco_unitario,total');

CREATE VIEW r_mem_cenografia WITH (security_barrier = true) AS
SELECT
  id, evento_id, planilha_item_id, tipo_memoria, setor_id, item, descritivo, NULL::numeric AS preco_unitario,
  quantidade, NULL::numeric AS total, NULL::numeric AS teto_orcamentario, NULL::boolean AS acima_do_teto,
  local_aplicacao, cor, ordem
FROM mem_cenografia WHERE fn_acesso_evento(evento_id);
REVOKE ALL ON r_mem_cenografia FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON r_mem_cenografia TO authenticated;
CREATE TRIGGER trg_r_gravar INSTEAD OF INSERT OR UPDATE ON r_mem_cenografia FOR EACH ROW
  EXECUTE FUNCTION fn_r_gravar('mem_cenografia', 'preco_unitario,total,teto_orcamentario,acima_do_teto');

CREATE VIEW r_fornecedores WITH (security_barrier = true) AS
SELECT
  id, empresa_id, nome, NULL::text AS cnpj, categoria, contato, telefone, email, NULL::text AS dados_bancarios, ativo,
  criado_em, atualizado_em, NULL::text AS pix, cidade, observacao
FROM fornecedores WHERE empresa_id = (SELECT fn_minha_empresa());
REVOKE ALL ON r_fornecedores FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON r_fornecedores TO authenticated;
CREATE TRIGGER trg_r_gravar INSTEAD OF INSERT OR UPDATE ON r_fornecedores FOR EACH ROW
  EXECUTE FUNCTION fn_r_gravar('fornecedores', 'cnpj,pix,dados_bancarios');

CREATE VIEW r_estoque_itens WITH (security_barrier = true) AS
SELECT
  id, empresa_id, nome, tipo, unidade, tipo_produto, grupo, subgrupo, NULL::numeric AS valor,
  NULL::numeric AS custo_unitario, lote, validade, situacao, observacao, foto_caminho, criado_em
FROM estoque_itens WHERE empresa_id = (SELECT fn_minha_empresa());
REVOKE ALL ON r_estoque_itens FROM PUBLIC, anon, authenticated;
GRANT SELECT ON r_estoque_itens TO authenticated;


-- Estas três não mostram valor: passam a ler o nome do item pela visão sem valores (mesmas colunas de antes)
CREATE OR REPLACE VIEW v_cronograma WITH (security_invoker = true) AS
 SELECT l.evento_id,
    s.id AS setor_id,
    s.nome AS setor,
    s.ordem AS setor_ordem,
    l.id AS linha_id,
    l.linha_pai_id,
    l.ordem AS linha_ordem,
    COALESCE(l.titulo, c.nome) AS titulo,
    l.planilha_item_id,
    m.dia_relativo,
    e.data_evento + m.dia_relativo AS data,
    m.periodo,
    m.fase
   FROM cronograma_linhas l
     JOIN setores s ON s.id = l.setor_id
     JOIN eventos e ON e.id = l.evento_id
     LEFT JOIN r_planilha_itens pi ON pi.id = l.planilha_item_id
     LEFT JOIN catalogo_itens c ON c.id = pi.catalogo_item_id
     LEFT JOIN cronograma_marcacoes m ON m.linha_id = l.id;

CREATE OR REPLACE VIEW v_frete_itens WITH (security_invoker = true) AS
 SELECT f.id,
    f.evento_id,
    f.grupo_id,
    f.ordem,
    f.estoque_item_id,
    f.nome,
    f.quantidade,
    f.deposito_id,
    f.separado,
    f.separado_por,
    f.separado_em,
    f.observacao,
    f.criado_em,
    f.criado_por,
    f.alterado_em,
    f.alterado_por,
    COALESCE(i.nome, f.nome) AS item_nome,
    COALESCE(m.saiu, 0::numeric) AS saiu,
    COALESCE(m.voltou, 0::numeric) AS voltou,
    COALESCE(m.manutencao, 0::numeric) AS manutencao,
    COALESCE(m.perda, 0::numeric) AS perda,
    COALESCE(m.saiu, 0::numeric) - COALESCE(m.voltou, 0::numeric) - COALESCE(m.manutencao, 0::numeric) - COALESCE(m.perda, 0::numeric) AS fora,
        CASE
            WHEN f.estoque_item_id IS NOT NULL AND (e.status <> ALL (ARRAY['encerrado'::status_evento, 'cancelado'::status_evento])) THEN GREATEST(f.quantidade - COALESCE(m.saiu, 0::numeric), 0::numeric)
            ELSE 0::numeric
        END AS reservado
   FROM frete_itens f
     JOIN eventos e ON e.id = f.evento_id
     LEFT JOIN r_estoque_itens i ON i.id = f.estoque_item_id
     LEFT JOIN ( SELECT estoque_movimentos.frete_item_id,
            sum(estoque_movimentos.quantidade) FILTER (WHERE estoque_movimentos.tipo = 'saida'::text) AS saiu,
            sum(estoque_movimentos.quantidade) FILTER (WHERE estoque_movimentos.tipo = 'retorno'::text) AS voltou,
            sum(estoque_movimentos.quantidade) FILTER (WHERE estoque_movimentos.tipo = 'manutencao'::text AND estoque_movimentos.origem = 'evento'::text) AS manutencao,
            sum(estoque_movimentos.quantidade) FILTER (WHERE estoque_movimentos.tipo = 'perda'::text AND estoque_movimentos.origem = 'evento'::text) AS perda
           FROM estoque_movimentos
          WHERE estoque_movimentos.frete_item_id IS NOT NULL
          GROUP BY estoque_movimentos.frete_item_id) m ON m.frete_item_id = f.id;

CREATE OR REPLACE VIEW v_estoque_saldo WITH (security_invoker = true) AS
 SELECT i.id,
    i.empresa_id,
    COALESCE(l.no_deposito, 0::numeric) AS no_deposito,
    COALESCE(l.fora, 0::numeric) AS fora,
    COALESCE(l.manutencao, 0::numeric) AS manutencao,
    COALESCE(l.perdido, 0::numeric) AS perdido,
    COALESCE(l.no_deposito, 0::numeric) + COALESCE(l.fora, 0::numeric) + COALESCE(l.manutencao, 0::numeric) AS total,
    COALESCE(r.reservado, 0::numeric) AS reservado,
    COALESCE(l.no_deposito, 0::numeric) - COALESCE(r.reservado, 0::numeric) AS disponivel
   FROM r_estoque_itens i
     LEFT JOIN ( SELECT v_estoque_lugares.item_id,
            sum(v_estoque_lugares.qtd) FILTER (WHERE v_estoque_lugares.lugar = 'deposito'::text) AS no_deposito,
            sum(v_estoque_lugares.qtd) FILTER (WHERE v_estoque_lugares.lugar = 'evento'::text) AS fora,
            sum(v_estoque_lugares.qtd) FILTER (WHERE v_estoque_lugares.lugar = 'manutencao'::text) AS manutencao,
            sum(v_estoque_lugares.qtd) FILTER (WHERE v_estoque_lugares.lugar = 'perdido'::text) AS perdido
           FROM v_estoque_lugares
          GROUP BY v_estoque_lugares.item_id) l ON l.item_id = i.id
     LEFT JOIN ( SELECT fn_estoque_reservas.estoque_item_id AS item_id,
            sum(fn_estoque_reservas.reservado) AS reservado
           FROM fn_estoque_reservas() fn_estoque_reservas(frete_item_id, evento_id, evento_nome, data_evento, estoque_item_id, deposito_id, reservado, criado_em, criado_por)
          GROUP BY fn_estoque_reservas.estoque_item_id) r ON r.item_id = i.id;
-- Planilha e tarefas sem os valores
CREATE FUNCTION fn_r_v_planilha() RETURNS SETOF v_planilha
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.* FROM v_planilha v
  CROSS JOIN LATERAL jsonb_populate_record(v, '{"valor_unitario": null, "valor_estimado": null, "valor_total": null, "valor_estimado_ref": null, "pagamento_ref_externa": null}') r
  WHERE fn_acesso_evento(v.evento_id)
$$;
CREATE FUNCTION fn_r_v_tarefas() RETURNS SETOF v_tarefas
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.* FROM v_tarefas v
  CROSS JOIN LATERAL jsonb_populate_record(v, '{"item_valor_unitario": null, "item_valor": null, "item_valor_estimado": null}') r
  WHERE fn_acesso_tarefa(v.evento_id, v.empresa_id, v.criado_por, v.responsavel_id)
$$;
REVOKE ALL ON FUNCTION fn_r_v_planilha(), fn_r_v_tarefas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_r_v_planilha(), fn_r_v_tarefas() TO authenticated;
CREATE VIEW r_v_planilha WITH (security_invoker = true) AS SELECT * FROM fn_r_v_planilha();
CREATE VIEW r_v_tarefas  WITH (security_invoker = true) AS SELECT * FROM fn_r_v_tarefas();
REVOKE ALL ON r_v_planilha, r_v_tarefas FROM PUBLIC, anon, authenticated;
GRANT SELECT ON r_v_planilha, r_v_tarefas TO authenticated;

-- Último valor orçado (catálogo): freelancer não recebe nada
CREATE OR REPLACE FUNCTION public.fn_ultimo_valor_orcado()
 RETURNS TABLE(catalogo_item_id bigint, valor_total numeric, valor_unitario numeric, quantidade numeric, frequencia numeric, quantidade_final numeric, situacao situacao_valor, fornecedor_nome text, evento_nome text, data_evento date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT ON (pi.catalogo_item_id)
         pi.catalogo_item_id,
         fn_valor_item(pi.id, pi.quantidade, pi.frequencia, pi.valor_unitario),
         pi.valor_unitario, pi.quantidade, pi.frequencia,
         coalesce(mr.quantidade, pi.quantidade),
         pi.situacao,
         coalesce(f.nome, pi.fornecedor_nome), e.nome, e.data_evento
  FROM planilha_itens pi
  JOIN eventos e ON e.id = pi.evento_id
  LEFT JOIN fornecedores f ON f.id = pi.fornecedor_id
  LEFT JOIN v_memoria_resultado mr ON mr.planilha_item_id = pi.id
  WHERE e.empresa_id = fn_minha_empresa()
    AND pi.situacao IN ('orcado', 'aprovado', 'contratado', 'pagamento_solicitado', 'concluido')
    AND NOT pi.arquivado
    AND fn_ve_valores()   -- migration 42
    AND fn_valor_item(pi.id, pi.quantidade, pi.frequencia, pi.valor_unitario) > 0
  ORDER BY pi.catalogo_item_id, e.data_evento DESC, pi.atualizado_em DESC
$function$;

-- ---------- 3. Tabelas com valores ----------
DROP POLICY acesso_evento ON planilha_itens;
CREATE POLICY ler     ON planilha_itens FOR SELECT USING (fn_acesso_evento(evento_id) AND (SELECT fn_ve_valores()));
CREATE POLICY incluir ON planilha_itens FOR INSERT WITH CHECK (fn_acesso_evento(evento_id) AND (SELECT fn_ve_valores()));
CREATE POLICY alterar ON planilha_itens FOR UPDATE USING (fn_acesso_evento(evento_id) AND (SELECT fn_ve_valores()))
  WITH CHECK (fn_acesso_evento(evento_id) AND (SELECT fn_ve_valores()));
CREATE POLICY apagar  ON planilha_itens FOR DELETE USING (fn_acesso_evento(evento_id) AND (SELECT fn_sou_admin()));   -- a tela arquiva

-- Memórias: só a gestão apaga linha; as 6 com R$ só respondem a quem vê valores
DO $$
DECLARE t TEXT; v_ver TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['mem_piso_fechamento', 'mem_gradil_tenda', 'mem_banheiro', 'mem_com_visual', 'mem_forracao', 'mem_cenografia',
                           'mem_barricada', 'mem_painel_led', 'mem_mesas_cadeiras', 'mem_mobilia'] LOOP
    v_ver := CASE WHEN t IN ('mem_barricada', 'mem_painel_led', 'mem_mesas_cadeiras', 'mem_mobilia') THEN 'fn_acesso_evento(evento_id)'
                  ELSE 'fn_acesso_evento(evento_id) AND (SELECT fn_ve_valores())' END;
    EXECUTE format('DROP POLICY acesso_evento ON %I', t);
    EXECUTE format('CREATE POLICY ler ON %I FOR SELECT USING (%s)', t, v_ver);
    EXECUTE format('CREATE POLICY incluir ON %I FOR INSERT WITH CHECK (%s)', t, v_ver);
    EXECUTE format('CREATE POLICY alterar ON %I FOR UPDATE USING (%s) WITH CHECK (%s)', t, v_ver, v_ver);
    EXECUTE format('CREATE POLICY apagar ON %I FOR DELETE USING (fn_acesso_evento(evento_id) AND (SELECT fn_sou_admin()))', t);
  END LOOP;
END $$;

DROP POLICY acesso ON atracao_custos;   -- tabela antiga, com cachê
CREATE POLICY acesso ON atracao_custos FOR ALL
  USING ((SELECT fn_ve_valores()) AND EXISTS (SELECT 1 FROM atracoes a WHERE a.id = atracao_id AND fn_acesso_evento(a.evento_id)))
  WITH CHECK ((SELECT fn_ve_valores()) AND EXISTS (SELECT 1 FROM atracoes a WHERE a.id = atracao_id AND fn_acesso_evento(a.evento_id)));

-- Estes gatilhos conferem o item na planilha: precisam enxergá-lo mesmo quando a pessoa não vê os valores
ALTER FUNCTION fn_cronograma_so_estruturas() SECURITY DEFINER SET search_path = public;
ALTER FUNCTION fn_anexo_entidade()           SECURITY DEFINER SET search_path = public;
ALTER FUNCTION fn_ponto_atencao()            SECURITY DEFINER SET search_path = public;
ALTER FUNCTION fn_memoria_trava_aprovado()   SECURITY DEFINER SET search_path = public;
ALTER FUNCTION fn_tarefa()                   SECURITY DEFINER SET search_path = public;

-- Item: etapa fechada não volta (só a gestão), e o que o freelancer não mexe
CREATE FUNCTION fn_permissao_item() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_ordem CONSTANT TEXT[] := ARRAY['aprovado', 'contratado', 'pagamento_solicitado', 'concluido'];
BEGIN
  IF auth.uid() IS NULL OR fn_sou_admin() THEN RETURN NEW; END IF;
  IF array_position(v_ordem, NEW.situacao::TEXT) < array_position(v_ordem, OLD.situacao::TEXT) THEN
    RAISE EXCEPTION 'Só gestor e planejamento voltam a situação de um item fechado.' USING ERRCODE = '42501';
  END IF;
  IF NOT fn_ve_valores() AND (
       NEW.quantidade IS DISTINCT FROM OLD.quantidade OR NEW.frequencia IS DISTINCT FROM OLD.frequencia
    OR NEW.valor_unitario IS DISTINCT FROM OLD.valor_unitario OR NEW.unidade IS DISTINCT FROM OLD.unidade
    OR NEW.arquivado IS DISTINCT FROM OLD.arquivado OR NEW.ordem IS DISTINCT FROM OLD.ordem
    OR (NEW.situacao IS DISTINCT FROM OLD.situacao AND OLD.situacao::TEXT = ANY (v_ordem))) THEN
    RAISE EXCEPTION 'Freelancer não altera quantidade, valores nem a ordem dos itens.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_permissao_item BEFORE UPDATE ON planilha_itens FOR EACH ROW EXECUTE FUNCTION fn_permissao_item();

-- ---------- 4. Cadastros ----------
DROP POLICY ler ON fornecedores;       -- PIX, CNPJ e banco: só gestão; os demais leem r_fornecedores
CREATE POLICY ler ON fornecedores FOR SELECT USING (empresa_id = fn_minha_empresa() AND (SELECT fn_sou_admin()));
DROP POLICY ler ON fornecedor_categorias;
DROP POLICY incluir ON fornecedor_categorias;
DROP POLICY tirar ON fornecedor_categorias;
CREATE POLICY ler     ON fornecedor_categorias FOR SELECT USING (fn_fornecedor_da_empresa(fornecedor_id));
CREATE POLICY incluir ON fornecedor_categorias FOR INSERT WITH CHECK ((SELECT fn_ve_valores()) AND fn_fornecedor_da_empresa(fornecedor_id));
CREATE POLICY tirar   ON fornecedor_categorias FOR DELETE USING ((SELECT fn_ve_valores()) AND fn_fornecedor_da_empresa(fornecedor_id));

DROP POLICY incluir ON hoteis;
DROP POLICY alterar ON hoteis;
CREATE POLICY incluir ON hoteis FOR INSERT WITH CHECK (empresa_id = fn_minha_empresa() AND (SELECT fn_ve_valores()));
CREATE POLICY alterar ON hoteis FOR UPDATE USING (empresa_id = fn_minha_empresa() AND (SELECT fn_ve_valores()))
  WITH CHECK (empresa_id = fn_minha_empresa() AND (SELECT fn_ve_valores()));

CREATE FUNCTION fn_permissao_ativo() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Só gestor e planejamento desativam ou reativam cadastros.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_permissao_ativo BEFORE UPDATE ON fornecedores FOR EACH ROW
  WHEN (OLD.ativo IS DISTINCT FROM NEW.ativo) EXECUTE FUNCTION fn_permissao_ativo();
CREATE TRIGGER trg_permissao_ativo BEFORE UPDATE ON hoteis FOR EACH ROW
  WHEN (OLD.ativo IS DISTINCT FROM NEW.ativo) EXECUTE FUNCTION fn_permissao_ativo();

-- ---------- 5. Estoque ----------
DROP POLICY ler ON estoque_itens;
CREATE POLICY ler ON estoque_itens FOR SELECT USING (empresa_id = fn_minha_empresa() AND (SELECT fn_ve_valores()));
DROP POLICY ler       ON estoque_movimentos;
DROP POLICY registrar ON estoque_movimentos;
CREATE POLICY ler       ON estoque_movimentos FOR SELECT USING (fn_estoque_item_da_empresa(estoque_item_id));
CREATE POLICY registrar ON estoque_movimentos FOR INSERT WITH CHECK (fn_estoque_item_da_empresa(estoque_item_id));
DROP POLICY ler ON estoque_posicoes;
CREATE POLICY ler ON estoque_posicoes FOR SELECT USING (fn_estoque_item_da_empresa(estoque_item_id));
CREATE OR REPLACE FUNCTION fn_acesso_foto_estoque(p_nome TEXT, p_escrever BOOLEAN) RETURNS BOOLEAN
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT split_part(p_nome, '/', 1) = 'estoque'
     AND split_part(p_nome, '/', 2) ~ '^[0-9]+$'
     AND fn_estoque_item_da_empresa(split_part(p_nome, '/', 2)::BIGINT)
     AND (NOT p_escrever OR fn_sou_admin());
$$;
DROP POLICY acesso ON estoque_necessidades;
CREATE POLICY ler     ON estoque_necessidades FOR SELECT USING (empresa_id = fn_minha_empresa());
CREATE POLICY incluir ON estoque_necessidades FOR INSERT WITH CHECK (empresa_id = fn_minha_empresa());
CREATE POLICY alterar ON estoque_necessidades FOR UPDATE USING (empresa_id = fn_minha_empresa()) WITH CHECK (empresa_id = fn_minha_empresa());
CREATE POLICY apagar  ON estoque_necessidades FOR DELETE USING (empresa_id = fn_minha_empresa() AND (SELECT fn_sou_admin()));

-- ---------- 6. Evento, equipe e usuários ----------
DROP POLICY editar_evento ON eventos;
CREATE POLICY editar_evento ON eventos FOR UPDATE USING (fn_acesso_evento(id) AND (SELECT fn_sou_admin()));
DROP POLICY acesso_evento ON evento_equipe;
CREATE POLICY ler   ON evento_equipe FOR SELECT USING (fn_acesso_evento(evento_id));
CREATE POLICY mudar ON evento_equipe FOR ALL USING (fn_acesso_evento(evento_id) AND (SELECT fn_sou_admin()))
  WITH CHECK (fn_acesso_evento(evento_id) AND (SELECT fn_sou_admin()));
DROP POLICY acesso ON modelo_modulos;
CREATE POLICY ler   ON modelo_modulos FOR SELECT USING (EXISTS (SELECT 1 FROM modelos_evento m WHERE m.id = modelo_id AND m.empresa_id = fn_minha_empresa()));
CREATE POLICY mudar ON modelo_modulos FOR ALL
  USING ((SELECT fn_sou_admin()) AND EXISTS (SELECT 1 FROM modelos_evento m WHERE m.id = modelo_id AND m.empresa_id = fn_minha_empresa()))
  WITH CHECK ((SELECT fn_sou_admin()) AND EXISTS (SELECT 1 FROM modelos_evento m WHERE m.id = modelo_id AND m.empresa_id = fn_minha_empresa()));
DROP POLICY editar ON usuarios;        -- papel e acesso: só planejamento (antes o gestor também, inclusive o próprio papel)
CREATE POLICY editar ON usuarios FOR ALL USING (empresa_id = fn_minha_empresa() AND (SELECT fn_sou_planejamento()))
  WITH CHECK (empresa_id = fn_minha_empresa() AND (SELECT fn_sou_planejamento()));

-- ---------- 7. Dentro do evento: a equipe cria e altera; apagar é da gestão ----------
DO $$
DECLARE t TEXT; v_atr CONSTANT TEXT := 'EXISTS (SELECT 1 FROM atracoes a WHERE a.id = atracao_id AND fn_acesso_evento(a.evento_id))';
        v_room CONSTANT TEXT := 'EXISTS (SELECT 1 FROM hospedagens h JOIN atracoes a ON a.id = h.atracao_id WHERE h.id = hospedagem_id AND fn_acesso_evento(a.evento_id))';
        v_cond TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['setores', 'cronograma_linhas', 'atracoes', 'documentos', 'frete_grupos', 'frete_itens', 'hospedagens', 'transportes', 'roomlist'] LOOP
    v_cond := CASE WHEN t IN ('hospedagens', 'transportes') THEN v_atr WHEN t = 'roomlist' THEN v_room ELSE 'fn_acesso_evento(evento_id)' END;
    EXECUTE format('DROP POLICY IF EXISTS acesso_evento ON %I', t);
    EXECUTE format('DROP POLICY IF EXISTS acesso ON %I', t);
    EXECUTE format('CREATE POLICY ler ON %I FOR SELECT USING (%s)', t, v_cond);
    EXECUTE format('CREATE POLICY incluir ON %I FOR INSERT WITH CHECK (%s)', t, v_cond);
    EXECUTE format('CREATE POLICY alterar ON %I FOR UPDATE USING (%s) WITH CHECK (%s)', t, v_cond, v_cond);
    EXECUTE format('CREATE POLICY apagar ON %I FOR DELETE USING ((SELECT fn_sou_admin()) AND %s)', t, v_cond);
  END LOOP;
END $$;

-- ---------- 8. Tarefas ----------
DROP POLICY criar ON tarefas;
CREATE POLICY criar ON tarefas FOR INSERT WITH CHECK (tipo = 'manual' AND (SELECT fn_ve_valores()) AND fn_acesso_tarefa(evento_id, empresa_id, auth.uid(), responsavel_id));
DROP POLICY apagar ON tarefas;
CREATE POLICY apagar ON tarefas FOR DELETE USING (tipo = 'manual' AND (SELECT fn_sou_admin()) AND fn_acesso_tarefa(evento_id, empresa_id, criado_por, responsavel_id));
-- O registro automático "valor unitário X → Y" não aparece para quem não vê valores
DROP POLICY ler ON tarefas_atividade;
CREATE POLICY ler ON tarefas_atividade FOR SELECT USING (
  EXISTS (SELECT 1 FROM tarefas t WHERE t.id = tarefa_id) AND ((SELECT fn_ve_valores()) OR NOT sistema OR texto NOT LIKE '%valor%'));

CREATE FUNCTION fn_permissao_tarefa() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR fn_tarefa_sistema() OR fn_sou_admin() THEN RETURN NEW; END IF;
  IF NOT fn_ve_valores() AND (to_jsonb(NEW) - ARRAY['status', 'atualizado_em', 'concluida_por', 'concluida_em'])
       IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status', 'atualizado_em', 'concluida_por', 'concluida_em']) THEN
    RAISE EXCEPTION 'Freelancer só conclui a tarefa: para mudar, fale com quem a criou.' USING ERRCODE = '42501';
  END IF;
  IF NEW.tipo <> 'manual' AND NEW.prazo IS DISTINCT FROM OLD.prazo AND auth.uid() IS DISTINCT FROM OLD.responsavel_id THEN
    RAISE EXCEPTION 'Só o responsável (ou gestor/planejamento) muda o prazo desta tarefa.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_permissao_tarefa BEFORE UPDATE ON tarefas FOR EACH ROW EXECUTE FUNCTION fn_permissao_tarefa();

CREATE OR REPLACE FUNCTION public.fn_tarefa_responder(p_tarefa bigint, p_acao text, p_motivo text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  t tarefas%ROWTYPE;
  v_sit situacao_valor;
BEGIN
  SELECT * INTO t FROM tarefas WHERE id = p_tarefa;   -- RLS: só vê o que pode
  IF NOT FOUND THEN RAISE EXCEPTION 'Tarefa não encontrada.' USING ERRCODE = 'P0002'; END IF;
  IF t.status <> 'aberta' THEN RAISE EXCEPTION 'Esta tarefa já foi fechada.' USING ERRCODE = '22023'; END IF;

  IF t.tipo = 'frete' THEN
    RAISE EXCEPTION 'A tarefa do frete anda sozinha: ela fecha quando todos os itens do estoque saírem.' USING ERRCODE = '42501';
  END IF;
  IF t.tipo IN ('negociar', 'contratar', 'pagamento') AND NOT fn_ve_valores() THEN   -- migration 42
    RAISE EXCEPTION 'Esta tarefa mexe com valores: peça a um produtor ou à gestão.' USING ERRCODE = '42501';
  END IF;
  IF t.tipo = 'aprovar' AND NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'Só gestor e planejamento respondem aprovações.' USING ERRCODE = '42501';
  END IF;
  IF t.tipo IN ('negociar', 'contratar', 'pagamento', 'manual') AND NOT fn_sou_admin()
     AND auth.uid() IS DISTINCT FROM t.responsavel_id AND auth.uid() IS DISTINCT FROM t.criado_por THEN
    RAISE EXCEPTION 'Só o responsável (ou gestor/planejamento) responde esta tarefa.' USING ERRCODE = '42501';
  END IF;

  IF p_acao = 'concluir' THEN
    v_sit := CASE t.tipo WHEN 'negociar' THEN 'orcado' WHEN 'aprovar' THEN 'aprovado' WHEN 'contratar' THEN 'contratado' WHEN 'pagamento' THEN 'pagamento_solicitado' END;
  ELSIF p_acao = 'devolver' AND t.tipo = 'aprovar' THEN
    IF length(btrim(coalesce(p_motivo, ''))) = 0 THEN
      RAISE EXCEPTION 'Diga o motivo para devolver.' USING ERRCODE = '22023';
    END IF;
    v_sit := 'estimado';
  ELSIF p_acao = 'cancelar_item' AND t.tipo = 'aprovar' THEN
    v_sit := 'cancelado';
  ELSE
    RAISE EXCEPTION 'Ação % não vale para a tarefa %.', p_acao, t.tipo USING ERRCODE = '22023';
  END IF;

  IF p_motivo IS NOT NULL AND length(btrim(p_motivo)) > 0 THEN
    INSERT INTO tarefas_atividade (tarefa_id, texto) VALUES (t.id, p_motivo);
  END IF;

  IF v_sit IS NULL THEN
    PERFORM set_config('backstage.tarefa_sistema', '1', true);
    UPDATE tarefas SET status = 'concluida' WHERE id = t.id;
    PERFORM set_config('backstage.tarefa_sistema', '', true);
  ELSE
    PERFORM set_config('backstage.tarefa_resposta',
      CASE WHEN p_acao = 'devolver' THEN 'Devolvido: ' || btrim(p_motivo) ELSE '' END, true);
    UPDATE planilha_itens SET situacao = v_sit WHERE id = t.planilha_item_id;   -- o gatilho fecha e abre as tarefas
    PERFORM set_config('backstage.tarefa_resposta', '', true);
  END IF;
END $function$;

-- ---------- 9. Anexos ----------
-- No item da planilha: contratos e orçamentos o produtor envia e abre; o freelancer só mexe em fotos. Apagar é da gestão, menos foto do item.
CREATE FUNCTION fn_ve_anexo(p_evento BIGINT, p_entidade TEXT, p_tipo TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT fn_acesso_evento(p_evento) AND (p_entidade <> 'planilha_item' OR p_tipo = 'foto' OR fn_ve_valores()) $$;
DROP POLICY acesso_evento ON anexos;
CREATE POLICY ler     ON anexos FOR SELECT USING (fn_ve_anexo(evento_id, entidade::TEXT, tipo::TEXT));
CREATE POLICY incluir ON anexos FOR INSERT WITH CHECK (fn_ve_anexo(evento_id, entidade::TEXT, tipo::TEXT));
CREATE POLICY alterar ON anexos FOR UPDATE USING (fn_acesso_evento(evento_id) AND (SELECT fn_sou_admin()))
  WITH CHECK (fn_acesso_evento(evento_id) AND (SELECT fn_sou_admin()));
CREATE POLICY apagar  ON anexos FOR DELETE USING (fn_acesso_evento(evento_id)
  AND ((SELECT fn_sou_admin()) OR (entidade::TEXT = 'planilha_item' AND tipo::TEXT = 'foto')));

-- O arquivo segue o registro: quem não vê o anexo não abre o arquivo; arquivo que ainda tem registro só a gestão apaga
-- (a tela apaga primeiro o registro, depois o arquivo)
CREATE FUNCTION fn_arquivo_liberado(p_nome TEXT, p_apagar BOOLEAN) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN p_apagar THEN fn_sou_admin() OR NOT EXISTS (SELECT 1 FROM anexos a WHERE a.storage_path = p_nome)
              ELSE NOT EXISTS (SELECT 1 FROM anexos a WHERE a.storage_path = p_nome AND NOT fn_ve_anexo(a.evento_id, a.entidade::TEXT, a.tipo::TEXT)) END $$;
REVOKE ALL ON FUNCTION fn_arquivo_liberado(TEXT, BOOLEAN), fn_ve_anexo(BIGINT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fn_arquivo_liberado(TEXT, BOOLEAN), fn_ve_anexo(BIGINT, TEXT, TEXT) TO authenticated;
DROP POLICY anexos_ler ON storage.objects;
DROP POLICY anexos_apagar ON storage.objects;
CREATE POLICY anexos_ler ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'anexos' AND public.fn_acesso_arquivo(name) AND public.fn_arquivo_liberado(name, false));
CREATE POLICY anexos_apagar ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'anexos' AND public.fn_acesso_arquivo(name) AND public.fn_arquivo_liberado(name, true));

-- ---------- 10. Histórico, última alteração e agentes ----------
DROP POLICY ler ON historico;
CREATE POLICY ler ON historico FOR SELECT USING ((SELECT fn_sou_admin()) AND empresa_id = fn_minha_empresa());
DROP POLICY ler ON planilha_alteracoes;
CREATE POLICY ler ON planilha_alteracoes FOR SELECT USING (fn_acesso_evento(evento_id) AND (SELECT fn_sou_admin()));
DROP POLICY ler ON agente_sugestoes;
CREATE POLICY ler ON agente_sugestoes FOR SELECT USING (fn_acesso_evento(evento_id) AND (SELECT fn_sou_admin()));

CREATE FUNCTION fn_permissao_agentes() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT fn_sou_admin() THEN
    RAISE EXCEPTION 'O Vigia e as sugestões são do gestor e do planejamento.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_permissao_agentes BEFORE INSERT ON agente_execucoes FOR EACH ROW EXECUTE FUNCTION fn_permissao_agentes();
CREATE TRIGGER trg_permissao_agentes BEFORE UPDATE ON agente_sugestoes FOR EACH ROW EXECUTE FUNCTION fn_permissao_agentes();
REVOKE ALL ON FUNCTION fn_permissao_item(), fn_permissao_ativo(), fn_permissao_tarefa(), fn_permissao_agentes() FROM PUBLIC, anon, authenticated;
