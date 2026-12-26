-- Desfaz a migration 42 (permissões por tipo de usuário): as regras voltam a ser as de antes, sem perder nenhum dado.
-- Rodar inteiro, de uma vez, no SQL Editor do Supabase. Voltar também o site para a versão anterior: o site novo lê as visões r_*.
-- Os dois papéis da migration 41 (produtor_mao_obra, produtor_estrutural) ficam: o PostgreSQL não apaga valor de enum.
-- Gerado comparando o banco antes e depois; conferido com ida e volta (o banco fica idêntico ao de antes).

BEGIN;

-- ---------- 1. Tira as regras novas ----------
DROP POLICY ler ON agente_sugestoes;
DROP POLICY alterar ON anexos;
DROP POLICY apagar ON anexos;
DROP POLICY incluir ON anexos;
DROP POLICY ler ON anexos;
DROP POLICY acesso ON atracao_custos;
DROP POLICY alterar ON atracoes;
DROP POLICY apagar ON atracoes;
DROP POLICY incluir ON atracoes;
DROP POLICY ler ON atracoes;
DROP POLICY alterar ON cronograma_linhas;
DROP POLICY apagar ON cronograma_linhas;
DROP POLICY incluir ON cronograma_linhas;
DROP POLICY ler ON cronograma_linhas;
DROP POLICY alterar ON documentos;
DROP POLICY apagar ON documentos;
DROP POLICY incluir ON documentos;
DROP POLICY ler ON documentos;
DROP POLICY ler ON estoque_itens;
DROP POLICY ler ON estoque_movimentos;
DROP POLICY registrar ON estoque_movimentos;
DROP POLICY alterar ON estoque_necessidades;
DROP POLICY apagar ON estoque_necessidades;
DROP POLICY incluir ON estoque_necessidades;
DROP POLICY ler ON estoque_necessidades;
DROP POLICY ler ON estoque_posicoes;
DROP POLICY ler ON evento_equipe;
DROP POLICY mudar ON evento_equipe;
DROP POLICY editar_evento ON eventos;
DROP POLICY incluir ON fornecedor_categorias;
DROP POLICY ler ON fornecedor_categorias;
DROP POLICY tirar ON fornecedor_categorias;
DROP POLICY ler ON fornecedores;
DROP POLICY alterar ON frete_grupos;
DROP POLICY apagar ON frete_grupos;
DROP POLICY incluir ON frete_grupos;
DROP POLICY ler ON frete_grupos;
DROP POLICY alterar ON frete_itens;
DROP POLICY apagar ON frete_itens;
DROP POLICY incluir ON frete_itens;
DROP POLICY ler ON frete_itens;
DROP POLICY ler ON historico;
DROP POLICY alterar ON hospedagens;
DROP POLICY apagar ON hospedagens;
DROP POLICY incluir ON hospedagens;
DROP POLICY ler ON hospedagens;
DROP POLICY alterar ON hoteis;
DROP POLICY incluir ON hoteis;
DROP POLICY alterar ON mem_banheiro;
DROP POLICY apagar ON mem_banheiro;
DROP POLICY incluir ON mem_banheiro;
DROP POLICY ler ON mem_banheiro;
DROP POLICY alterar ON mem_barricada;
DROP POLICY apagar ON mem_barricada;
DROP POLICY incluir ON mem_barricada;
DROP POLICY ler ON mem_barricada;
DROP POLICY alterar ON mem_cenografia;
DROP POLICY apagar ON mem_cenografia;
DROP POLICY incluir ON mem_cenografia;
DROP POLICY ler ON mem_cenografia;
DROP POLICY alterar ON mem_com_visual;
DROP POLICY apagar ON mem_com_visual;
DROP POLICY incluir ON mem_com_visual;
DROP POLICY ler ON mem_com_visual;
DROP POLICY alterar ON mem_forracao;
DROP POLICY apagar ON mem_forracao;
DROP POLICY incluir ON mem_forracao;
DROP POLICY ler ON mem_forracao;
DROP POLICY alterar ON mem_gradil_tenda;
DROP POLICY apagar ON mem_gradil_tenda;
DROP POLICY incluir ON mem_gradil_tenda;
DROP POLICY ler ON mem_gradil_tenda;
DROP POLICY alterar ON mem_mesas_cadeiras;
DROP POLICY apagar ON mem_mesas_cadeiras;
DROP POLICY incluir ON mem_mesas_cadeiras;
DROP POLICY ler ON mem_mesas_cadeiras;
DROP POLICY alterar ON mem_mobilia;
DROP POLICY apagar ON mem_mobilia;
DROP POLICY incluir ON mem_mobilia;
DROP POLICY ler ON mem_mobilia;
DROP POLICY alterar ON mem_painel_led;
DROP POLICY apagar ON mem_painel_led;
DROP POLICY incluir ON mem_painel_led;
DROP POLICY ler ON mem_painel_led;
DROP POLICY alterar ON mem_piso_fechamento;
DROP POLICY apagar ON mem_piso_fechamento;
DROP POLICY incluir ON mem_piso_fechamento;
DROP POLICY ler ON mem_piso_fechamento;
DROP POLICY ler ON modelo_modulos;
DROP POLICY mudar ON modelo_modulos;
DROP POLICY ler ON planilha_alteracoes;
DROP POLICY alterar ON planilha_itens;
DROP POLICY apagar ON planilha_itens;
DROP POLICY incluir ON planilha_itens;
DROP POLICY ler ON planilha_itens;
DROP POLICY alterar ON roomlist;
DROP POLICY apagar ON roomlist;
DROP POLICY incluir ON roomlist;
DROP POLICY ler ON roomlist;
DROP POLICY alterar ON setores;
DROP POLICY apagar ON setores;
DROP POLICY incluir ON setores;
DROP POLICY ler ON setores;
DROP POLICY apagar ON tarefas;
DROP POLICY criar ON tarefas;
DROP POLICY ler ON tarefas_atividade;
DROP POLICY alterar ON transportes;
DROP POLICY apagar ON transportes;
DROP POLICY incluir ON transportes;
DROP POLICY ler ON transportes;
DROP POLICY editar ON usuarios;
DROP POLICY anexos_apagar ON storage.objects;
DROP POLICY anexos_ler ON storage.objects;
DROP TRIGGER trg_permissao_agentes ON agente_execucoes;
DROP TRIGGER trg_permissao_agentes ON agente_sugestoes;
DROP TRIGGER trg_permissao_ativo ON fornecedores;
DROP TRIGGER trg_permissao_ativo ON hoteis;
DROP TRIGGER trg_permissao_item ON planilha_itens;
DROP TRIGGER trg_permissao_tarefa ON tarefas;

-- ---------- 2. Volta as visões e as funções de antes ----------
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
    (e.data_evento + m.dia_relativo) AS data,
    m.periodo,
    m.fase
   FROM (((((cronograma_linhas l
     JOIN setores s ON ((s.id = l.setor_id)))
     JOIN eventos e ON ((e.id = l.evento_id)))
     LEFT JOIN planilha_itens pi ON ((pi.id = l.planilha_item_id)))
     LEFT JOIN catalogo_itens c ON ((c.id = pi.catalogo_item_id)))
     LEFT JOIN cronograma_marcacoes m ON ((m.linha_id = l.id)));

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
    COALESCE(m.saiu, (0)::numeric) AS saiu,
    COALESCE(m.voltou, (0)::numeric) AS voltou,
    COALESCE(m.manutencao, (0)::numeric) AS manutencao,
    COALESCE(m.perda, (0)::numeric) AS perda,
    (((COALESCE(m.saiu, (0)::numeric) - COALESCE(m.voltou, (0)::numeric)) - COALESCE(m.manutencao, (0)::numeric)) - COALESCE(m.perda, (0)::numeric)) AS fora,
        CASE
            WHEN ((f.estoque_item_id IS NOT NULL) AND (e.status <> ALL (ARRAY['encerrado'::status_evento, 'cancelado'::status_evento]))) THEN GREATEST((f.quantidade - COALESCE(m.saiu, (0)::numeric)), (0)::numeric)
            ELSE (0)::numeric
        END AS reservado
   FROM (((frete_itens f
     JOIN eventos e ON ((e.id = f.evento_id)))
     LEFT JOIN estoque_itens i ON ((i.id = f.estoque_item_id)))
     LEFT JOIN ( SELECT estoque_movimentos.frete_item_id,
            sum(estoque_movimentos.quantidade) FILTER (WHERE (estoque_movimentos.tipo = 'saida'::text)) AS saiu,
            sum(estoque_movimentos.quantidade) FILTER (WHERE (estoque_movimentos.tipo = 'retorno'::text)) AS voltou,
            sum(estoque_movimentos.quantidade) FILTER (WHERE ((estoque_movimentos.tipo = 'manutencao'::text) AND (estoque_movimentos.origem = 'evento'::text))) AS manutencao,
            sum(estoque_movimentos.quantidade) FILTER (WHERE ((estoque_movimentos.tipo = 'perda'::text) AND (estoque_movimentos.origem = 'evento'::text))) AS perda
           FROM estoque_movimentos
          WHERE (estoque_movimentos.frete_item_id IS NOT NULL)
          GROUP BY estoque_movimentos.frete_item_id) m ON ((m.frete_item_id = f.id)));

CREATE OR REPLACE VIEW v_estoque_saldo WITH (security_invoker = true) AS
 SELECT i.id,
    i.empresa_id,
    COALESCE(l.no_deposito, (0)::numeric) AS no_deposito,
    COALESCE(l.fora, (0)::numeric) AS fora,
    COALESCE(l.manutencao, (0)::numeric) AS manutencao,
    COALESCE(l.perdido, (0)::numeric) AS perdido,
    ((COALESCE(l.no_deposito, (0)::numeric) + COALESCE(l.fora, (0)::numeric)) + COALESCE(l.manutencao, (0)::numeric)) AS total,
    COALESCE(r.reservado, (0)::numeric) AS reservado,
    (COALESCE(l.no_deposito, (0)::numeric) - COALESCE(r.reservado, (0)::numeric)) AS disponivel
   FROM ((estoque_itens i
     LEFT JOIN ( SELECT v_estoque_lugares.item_id,
            sum(v_estoque_lugares.qtd) FILTER (WHERE (v_estoque_lugares.lugar = 'deposito'::text)) AS no_deposito,
            sum(v_estoque_lugares.qtd) FILTER (WHERE (v_estoque_lugares.lugar = 'evento'::text)) AS fora,
            sum(v_estoque_lugares.qtd) FILTER (WHERE (v_estoque_lugares.lugar = 'manutencao'::text)) AS manutencao,
            sum(v_estoque_lugares.qtd) FILTER (WHERE (v_estoque_lugares.lugar = 'perdido'::text)) AS perdido
           FROM v_estoque_lugares
          GROUP BY v_estoque_lugares.item_id) l ON ((l.item_id = i.id)))
     LEFT JOIN ( SELECT fn_estoque_reservas.estoque_item_id AS item_id,
            sum(fn_estoque_reservas.reservado) AS reservado
           FROM fn_estoque_reservas() fn_estoque_reservas(frete_item_id, evento_id, evento_nome, data_evento, estoque_item_id, deposito_id, reservado, criado_em, criado_por)
          GROUP BY fn_estoque_reservas.estoque_item_id) r ON ((r.item_id = i.id)));

DROP VIEW r_planilha_itens, r_mem_piso_fechamento, r_mem_gradil_tenda, r_mem_banheiro, r_mem_com_visual, r_mem_forracao, r_mem_cenografia, r_fornecedores, r_estoque_itens, r_v_planilha, r_v_tarefas;
DROP FUNCTION fn_r_v_planilha();
DROP FUNCTION fn_r_v_tarefas();
CREATE OR REPLACE FUNCTION public.fn_acesso_foto_estoque(p_nome text, p_escrever boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT split_part(p_nome, '/', 1) = 'estoque'
     AND split_part(p_nome, '/', 2) ~ '^[0-9]+$'
     AND EXISTS (SELECT 1 FROM estoque_itens i
                 WHERE i.id = split_part(p_nome, '/', 2)::BIGINT AND i.empresa_id = fn_minha_empresa())
     AND (NOT p_escrever OR fn_sou_admin());
$function$;

ALTER FUNCTION fn_anexo_entidade() SECURITY INVOKER;
ALTER FUNCTION fn_cronograma_so_estruturas() SECURITY INVOKER;
ALTER FUNCTION fn_cronograma_so_estruturas() RESET search_path;
ALTER FUNCTION fn_memoria_trava_aprovado() SECURITY INVOKER;
ALTER FUNCTION fn_ponto_atencao() SECURITY INVOKER;
ALTER FUNCTION fn_tarefa() SECURITY INVOKER;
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
    AND fn_valor_item(pi.id, pi.quantidade, pi.frequencia, pi.valor_unitario) > 0
  ORDER BY pi.catalogo_item_id, e.data_evento DESC, pi.atualizado_em DESC
$function$;


-- ---------- 3. Volta as regras de antes ----------
CREATE POLICY ler ON agente_sugestoes FOR SELECT USING (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON anexos FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso ON atracao_custos FOR ALL USING ((EXISTS ( SELECT 1
   FROM atracoes a
  WHERE ((a.id = atracao_custos.atracao_id) AND fn_acesso_evento(a.evento_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM atracoes a
  WHERE ((a.id = atracao_custos.atracao_id) AND fn_acesso_evento(a.evento_id)))));
CREATE POLICY acesso_evento ON atracoes FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON cronograma_linhas FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON documentos FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY ler ON estoque_itens FOR SELECT USING ((empresa_id = fn_minha_empresa()));
CREATE POLICY ler ON estoque_movimentos FOR SELECT USING ((EXISTS ( SELECT 1
   FROM estoque_itens i
  WHERE ((i.id = estoque_movimentos.estoque_item_id) AND (i.empresa_id = fn_minha_empresa())))));
CREATE POLICY registrar ON estoque_movimentos FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM estoque_itens i
  WHERE ((i.id = estoque_movimentos.estoque_item_id) AND (i.empresa_id = fn_minha_empresa())))));
CREATE POLICY acesso ON estoque_necessidades FOR ALL USING ((empresa_id = fn_minha_empresa())) WITH CHECK ((empresa_id = fn_minha_empresa()));
CREATE POLICY ler ON estoque_posicoes FOR SELECT USING ((EXISTS ( SELECT 1
   FROM estoque_itens i
  WHERE ((i.id = estoque_posicoes.estoque_item_id) AND (i.empresa_id = fn_minha_empresa())))));
CREATE POLICY acesso_evento ON evento_equipe FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY editar_evento ON eventos FOR UPDATE USING (fn_acesso_evento(id));
CREATE POLICY incluir ON fornecedor_categorias FOR INSERT WITH CHECK ((fn_sou_admin() AND (EXISTS ( SELECT 1
   FROM fornecedores f
  WHERE ((f.id = fornecedor_categorias.fornecedor_id) AND (f.empresa_id = fn_minha_empresa()))))));
CREATE POLICY ler ON fornecedor_categorias FOR SELECT USING ((EXISTS ( SELECT 1
   FROM fornecedores f
  WHERE ((f.id = fornecedor_categorias.fornecedor_id) AND (f.empresa_id = fn_minha_empresa())))));
CREATE POLICY tirar ON fornecedor_categorias FOR DELETE USING ((fn_sou_admin() AND (EXISTS ( SELECT 1
   FROM fornecedores f
  WHERE ((f.id = fornecedor_categorias.fornecedor_id) AND (f.empresa_id = fn_minha_empresa()))))));
CREATE POLICY ler ON fornecedores FOR SELECT USING ((empresa_id = fn_minha_empresa()));
CREATE POLICY acesso ON frete_grupos FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso ON frete_itens FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY ler ON historico FOR SELECT USING ((fn_sou_planejamento() AND (empresa_id = fn_minha_empresa())));
CREATE POLICY acesso ON hospedagens FOR ALL USING ((EXISTS ( SELECT 1
   FROM atracoes a
  WHERE ((a.id = hospedagens.atracao_id) AND fn_acesso_evento(a.evento_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM atracoes a
  WHERE ((a.id = hospedagens.atracao_id) AND fn_acesso_evento(a.evento_id)))));
CREATE POLICY alterar ON hoteis FOR UPDATE USING (((empresa_id = fn_minha_empresa()) AND fn_sou_admin())) WITH CHECK (((empresa_id = fn_minha_empresa()) AND fn_sou_admin()));
CREATE POLICY incluir ON hoteis FOR INSERT WITH CHECK (((empresa_id = fn_minha_empresa()) AND fn_sou_admin()));
CREATE POLICY acesso_evento ON mem_banheiro FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON mem_barricada FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON mem_cenografia FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON mem_com_visual FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON mem_forracao FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON mem_gradil_tenda FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON mem_mesas_cadeiras FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON mem_mobilia FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON mem_painel_led FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON mem_piso_fechamento FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso ON modelo_modulos FOR ALL USING ((EXISTS ( SELECT 1
   FROM modelos_evento m
  WHERE ((m.id = modelo_modulos.modelo_id) AND (m.empresa_id = fn_minha_empresa()))))) WITH CHECK (fn_sou_admin());
CREATE POLICY ler ON planilha_alteracoes FOR SELECT USING (fn_acesso_evento(evento_id));
CREATE POLICY acesso_evento ON planilha_itens FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY acesso ON roomlist FOR ALL USING ((EXISTS ( SELECT 1
   FROM (hospedagens h
     JOIN atracoes a ON ((a.id = h.atracao_id)))
  WHERE ((h.id = roomlist.hospedagem_id) AND fn_acesso_evento(a.evento_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM (hospedagens h
     JOIN atracoes a ON ((a.id = h.atracao_id)))
  WHERE ((h.id = roomlist.hospedagem_id) AND fn_acesso_evento(a.evento_id)))));
CREATE POLICY acesso_evento ON setores FOR ALL USING (fn_acesso_evento(evento_id)) WITH CHECK (fn_acesso_evento(evento_id));
CREATE POLICY apagar ON tarefas FOR DELETE USING (((tipo = 'manual'::tipo_tarefa) AND fn_acesso_tarefa(evento_id, empresa_id, criado_por, responsavel_id) AND ((criado_por = auth.uid()) OR fn_sou_admin())));
CREATE POLICY criar ON tarefas FOR INSERT WITH CHECK (((tipo = 'manual'::tipo_tarefa) AND fn_acesso_tarefa(evento_id, empresa_id, auth.uid(), responsavel_id)));
CREATE POLICY ler ON tarefas_atividade FOR SELECT USING ((EXISTS ( SELECT 1
   FROM tarefas t
  WHERE (t.id = tarefas_atividade.tarefa_id))));
CREATE POLICY acesso ON transportes FOR ALL USING ((EXISTS ( SELECT 1
   FROM atracoes a
  WHERE ((a.id = transportes.atracao_id) AND fn_acesso_evento(a.evento_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM atracoes a
  WHERE ((a.id = transportes.atracao_id) AND fn_acesso_evento(a.evento_id)))));
CREATE POLICY editar ON usuarios FOR ALL USING (((empresa_id = fn_minha_empresa()) AND fn_sou_admin())) WITH CHECK (((empresa_id = fn_minha_empresa()) AND fn_sou_admin()));
CREATE POLICY anexos_apagar ON storage.objects FOR DELETE TO authenticated USING (((bucket_id = 'anexos'::text) AND fn_acesso_arquivo(name)));
CREATE POLICY anexos_ler ON storage.objects FOR SELECT TO authenticated USING (((bucket_id = 'anexos'::text) AND fn_acesso_arquivo(name)));

DROP FUNCTION fn_arquivo_liberado(text,boolean);
DROP FUNCTION fn_estoque_item_da_empresa(bigint);
DROP FUNCTION fn_fornecedor_da_empresa(bigint);
DROP FUNCTION fn_permissao_agentes();
DROP FUNCTION fn_permissao_ativo();
DROP FUNCTION fn_permissao_item();
DROP FUNCTION fn_permissao_tarefa();
DROP FUNCTION fn_r_gravar();
DROP FUNCTION fn_tipo_usuario();
DROP FUNCTION fn_ve_anexo(bigint,text,text);
DROP FUNCTION fn_ve_valores();

COMMIT;
