-- Visões do banco como estão hoje. Gerado por `npm run banco:retrato`: não edite, crie uma migration.
-- As r_* são as mesmas tabelas e visões, com os valores em R$ vazios para quem não pode ver (docs/permissoes.md).
-- Em produção, v_tarefas e r_v_tarefas têm uma coluna a mais: cronograma_linha_id, antes de frete_fase (CLAUDE.md, Mão de obra).

CREATE VIEW r_estoque_itens WITH (security_barrier=true) AS
 SELECT id,
    empresa_id,
    nome,
    tipo,
    unidade,
    tipo_produto,
    grupo,
    subgrupo,
    NULL::numeric AS valor,
    NULL::numeric AS custo_unitario,
    lote,
    validade,
    situacao,
    observacao,
    foto_caminho,
    criado_em
   FROM estoque_itens
  WHERE (empresa_id = ( SELECT fn_minha_empresa() AS fn_minha_empresa));

CREATE VIEW r_fornecedores WITH (security_barrier=true) AS
 SELECT id,
    empresa_id,
    nome,
    NULL::text AS cnpj,
    categoria,
    contato,
    telefone,
    email,
    NULL::text AS dados_bancarios,
    ativo,
    criado_em,
    atualizado_em,
    NULL::text AS pix,
    cidade,
    observacao
   FROM fornecedores
  WHERE (empresa_id = ( SELECT fn_minha_empresa() AS fn_minha_empresa));

CREATE VIEW r_mem_banheiro WITH (security_barrier=true) AS
 SELECT id,
    evento_id,
    planilha_item_id,
    tipo_memoria,
    setor_id,
    referencial,
    local,
    quantidade,
    quantidade_pne,
    total,
    ordem,
    NULL::numeric AS valor_unit_normal,
    NULL::numeric AS valor_unit_pne,
    NULL::numeric AS valor_normal,
    NULL::numeric AS valor_pne,
    NULL::numeric AS valor_total
   FROM mem_banheiro
  WHERE fn_acesso_evento(evento_id);

CREATE VIEW r_mem_cenografia WITH (security_barrier=true) AS
 SELECT id,
    evento_id,
    planilha_item_id,
    tipo_memoria,
    setor_id,
    item,
    descritivo,
    NULL::numeric AS preco_unitario,
    quantidade,
    NULL::numeric AS total,
    NULL::numeric AS teto_orcamentario,
    NULL::boolean AS acima_do_teto,
    local_aplicacao,
    cor,
    ordem
   FROM mem_cenografia
  WHERE fn_acesso_evento(evento_id);

CREATE VIEW r_mem_com_visual WITH (security_barrier=true) AS
 SELECT id,
    evento_id,
    planilha_item_id,
    tipo_memoria,
    setor_id,
    item,
    codigo,
    largura,
    altura,
    m2,
    NULL::numeric AS valor_total,
    ordem
   FROM mem_com_visual
  WHERE fn_acesso_evento(evento_id);

CREATE VIEW r_mem_forracao WITH (security_barrier=true) AS
 SELECT id,
    evento_id,
    planilha_item_id,
    tipo_memoria,
    setor_id,
    item,
    codigo,
    estilo,
    largura,
    altura,
    m2,
    NULL::numeric AS preco_unitario,
    quantidade,
    NULL::numeric AS total,
    local_aplicacao,
    cor,
    ordem
   FROM mem_forracao
  WHERE fn_acesso_evento(evento_id);

CREATE VIEW r_mem_gradil_tenda WITH (security_barrier=true) AS
 SELECT id,
    evento_id,
    planilha_item_id,
    tipo_memoria,
    setor_id,
    item,
    posicionamento,
    estilo,
    quantidade,
    largura,
    comprimento,
    altura,
    tendas_m2,
    lonas_m2,
    gradil_ml,
    NULL::numeric AS valor_unitario,
    NULL::numeric AS valor_total,
    ordem,
    NULL::numeric AS valor_manual,
    NULL::numeric AS valor_final
   FROM mem_gradil_tenda
  WHERE fn_acesso_evento(evento_id);

CREATE VIEW r_mem_piso_fechamento WITH (security_barrier=true) AS
 SELECT id,
    evento_id,
    planilha_item_id,
    tipo_memoria,
    setor_id,
    item,
    posicionamento,
    altura,
    quantidade,
    largura,
    comprimento,
    area_m2,
    metragem_linear,
    NULL::numeric AS valor_unitario,
    NULL::numeric AS valor,
    ordem
   FROM mem_piso_fechamento
  WHERE fn_acesso_evento(evento_id);

CREATE VIEW r_planilha_itens WITH (security_barrier=true) AS
 SELECT id,
    evento_id,
    catalogo_item_id,
    tipo_memoria,
    descritivo,
    observacao,
    fornecedor_id,
    responsavel_id,
    unidade,
    quantidade,
    NULL::numeric AS valor_unitario,
    frequencia,
    status_producao,
    ordem,
    arquivado,
    criado_em,
    atualizado_em,
    fornecedor_nome,
    situacao,
    NULL::numeric AS valor_estimado,
    criado_por,
    atracao_id
   FROM planilha_itens
  WHERE fn_acesso_evento(evento_id);

CREATE VIEW r_v_planilha WITH (security_invoker=true) AS
 SELECT id,
    evento_id,
    catalogo_item_id,
    tipo_memoria,
    descritivo,
    observacao,
    fornecedor_id,
    responsavel_id,
    unidade,
    quantidade,
    valor_unitario,
    frequencia,
    status_producao,
    ordem,
    arquivado,
    criado_em,
    atualizado_em,
    fornecedor_nome,
    situacao,
    valor_estimado,
    criado_por,
    atracao_id,
    item_nome,
    categoria_id,
    categoria_nome,
    categoria_ordem,
    quantidade_final,
    valor_total,
    fornecedor_sem_cadastro,
    valor_estimado_ref,
    artistico
   FROM fn_r_v_planilha() fn_r_v_planilha(id, evento_id, catalogo_item_id, tipo_memoria, descritivo, observacao, fornecedor_id, responsavel_id, unidade, quantidade, valor_unitario, frequencia, status_producao, ordem, arquivado, criado_em, atualizado_em, fornecedor_nome, situacao, valor_estimado, criado_por, atracao_id, item_nome, categoria_id, categoria_nome, categoria_ordem, quantidade_final, valor_total, fornecedor_sem_cadastro, valor_estimado_ref, artistico);

CREATE VIEW r_v_tarefas WITH (security_invoker=true) AS
 SELECT id,
    empresa_id,
    evento_id,
    planilha_item_id,
    ponto_id,
    tipo,
    titulo,
    descricao,
    responsavel_id,
    prazo,
    status,
    criado_por,
    criado_em,
    atualizado_em,
    concluida_por,
    concluida_em,
    frete_fase,
    titulo_final,
    atrasada,
    evento_nome,
    data_evento,
    dias_para_evento,
    responsavel_nome,
    criado_por_nome,
    item_nome,
    categoria_nome,
    item_situacao,
    item_descritivo,
    item_unidade,
    item_frequencia,
    item_valor_unitario,
    item_responsavel_id,
    item_responsavel_nome,
    tipo_memoria,
    item_fornecedor,
    item_quantidade,
    item_valor,
    item_valor_estimado,
    comentarios,
    atracao_id,
    atracao_nome,
    frete_itens,
    frete_saidos,
    frete_avulsos,
    mao_obra_data
   FROM fn_r_v_tarefas() fn_r_v_tarefas(id, empresa_id, evento_id, planilha_item_id, ponto_id, tipo, titulo, descricao, responsavel_id, prazo, status, criado_por, criado_em, atualizado_em, concluida_por, concluida_em, frete_fase, titulo_final, atrasada, evento_nome, data_evento, dias_para_evento, responsavel_nome, criado_por_nome, item_nome, categoria_nome, item_situacao, item_descritivo, item_unidade, item_frequencia, item_valor_unitario, item_responsavel_id, item_responsavel_nome, tipo_memoria, item_fornecedor, item_quantidade, item_valor, item_valor_estimado, comentarios, atracao_id, atracao_nome, frete_itens, frete_saidos, frete_avulsos, mao_obra_data);

CREATE VIEW v_cronograma WITH (security_invoker=true) AS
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
     LEFT JOIN r_planilha_itens pi ON ((pi.id = l.planilha_item_id)))
     LEFT JOIN catalogo_itens c ON ((c.id = pi.catalogo_item_id)))
     LEFT JOIN cronograma_marcacoes m ON ((m.linha_id = l.id)));

CREATE VIEW v_cronograma_marcos WITH (security_invoker=true) AS
 SELECT d.evento_id,
    'documento'::text AS tipo,
    t.nome AS titulo,
    d.prazo_dia_relativo AS dia_relativo,
    NULL::timestamp with time zone AS horario
   FROM (documentos d
     JOIN tipos_documento t ON ((t.id = d.tipo_id)))
  WHERE (d.prazo_dia_relativo IS NOT NULL)
UNION ALL
 SELECT a.evento_id,
    'passagem_som'::text AS tipo,
    a.nome AS titulo,
    ((a.passagem_som_em)::date - e.data_evento) AS dia_relativo,
    a.passagem_som_em AS horario
   FROM (atracoes a
     JOIN eventos e ON ((e.id = a.evento_id)))
  WHERE (a.passagem_som_em IS NOT NULL)
UNION ALL
 SELECT a.evento_id,
    'show'::text AS tipo,
    a.nome AS titulo,
    ((a.show_em)::date - e.data_evento) AS dia_relativo,
    a.show_em AS horario
   FROM (atracoes a
     JOIN eventos e ON ((e.id = a.evento_id)))
  WHERE (a.show_em IS NOT NULL);

CREATE VIEW v_estoque_deposito WITH (security_invoker=true) AS
 WITH q AS (
         SELECT v_estoque_lugares.item_id,
            v_estoque_lugares.deposito_id,
            sum(v_estoque_lugares.qtd) AS qtd
           FROM v_estoque_lugares
          WHERE (v_estoque_lugares.lugar = 'deposito'::text)
          GROUP BY v_estoque_lugares.item_id, v_estoque_lugares.deposito_id
        ), r AS (
         SELECT fn_estoque_reservas.estoque_item_id AS item_id,
            fn_estoque_reservas.deposito_id,
            sum(fn_estoque_reservas.reservado) AS reservado
           FROM fn_estoque_reservas() fn_estoque_reservas(frete_item_id, evento_id, evento_nome, data_evento, estoque_item_id, deposito_id, reservado, criado_em, criado_por)
          GROUP BY fn_estoque_reservas.estoque_item_id, fn_estoque_reservas.deposito_id
        ), chaves AS (
         SELECT q_1.item_id,
            q_1.deposito_id
           FROM q q_1
        UNION
         SELECT r_1.item_id,
            r_1.deposito_id
           FROM r r_1
        UNION
         SELECT estoque_posicoes.estoque_item_id,
            estoque_posicoes.deposito_id
           FROM estoque_posicoes
        )
 SELECT c.item_id,
    c.deposito_id,
    (p.id IS NOT NULL) AS guardado,
    p.local,
    p.prateleira,
    p.caixa,
    COALESCE(q.qtd, (0)::numeric) AS qtd,
    COALESCE(r.reservado, (0)::numeric) AS reservado,
    (COALESCE(q.qtd, (0)::numeric) - COALESCE(r.reservado, (0)::numeric)) AS disponivel
   FROM (((chaves c
     LEFT JOIN q ON (((q.item_id = c.item_id) AND (q.deposito_id = c.deposito_id))))
     LEFT JOIN r ON (((r.item_id = c.item_id) AND (r.deposito_id = c.deposito_id))))
     LEFT JOIN estoque_posicoes p ON (((p.estoque_item_id = c.item_id) AND (p.deposito_id = c.deposito_id))));

CREATE VIEW v_estoque_lugares WITH (security_invoker=true) AS
 SELECT item_id,
    lugar,
    deposito_id,
    evento_id,
    sum(qtd) AS qtd
   FROM ( SELECT estoque_movimentos.estoque_item_id AS item_id,
            'deposito'::text AS lugar,
            estoque_movimentos.de_deposito_id AS deposito_id,
            NULL::bigint AS evento_id,
            (- estoque_movimentos.quantidade) AS qtd
           FROM estoque_movimentos
          WHERE (estoque_movimentos.de_deposito_id IS NOT NULL)
        UNION ALL
         SELECT estoque_movimentos.estoque_item_id,
            'deposito'::text,
            estoque_movimentos.para_deposito_id,
            NULL::bigint,
            estoque_movimentos.quantidade
           FROM estoque_movimentos
          WHERE (estoque_movimentos.para_deposito_id IS NOT NULL)
        UNION ALL
         SELECT estoque_movimentos.estoque_item_id,
            'evento'::text,
            NULL::bigint,
            estoque_movimentos.evento_id,
            estoque_movimentos.quantidade
           FROM estoque_movimentos
          WHERE (estoque_movimentos.tipo = 'saida'::text)
        UNION ALL
         SELECT estoque_movimentos.estoque_item_id,
            'evento'::text,
            NULL::bigint,
            estoque_movimentos.evento_id,
            (- estoque_movimentos.quantidade)
           FROM estoque_movimentos
          WHERE (estoque_movimentos.origem = 'evento'::text)
        UNION ALL
         SELECT estoque_movimentos.estoque_item_id,
            'manutencao'::text,
            NULL::bigint,
            NULL::bigint,
            estoque_movimentos.quantidade
           FROM estoque_movimentos
          WHERE (estoque_movimentos.tipo = 'manutencao'::text)
        UNION ALL
         SELECT estoque_movimentos.estoque_item_id,
            'manutencao'::text,
            NULL::bigint,
            NULL::bigint,
            (- estoque_movimentos.quantidade)
           FROM estoque_movimentos
          WHERE (estoque_movimentos.origem = 'manutencao'::text)
        UNION ALL
         SELECT estoque_movimentos.estoque_item_id,
            'perdido'::text,
            NULL::bigint,
            NULL::bigint,
            estoque_movimentos.quantidade
           FROM estoque_movimentos
          WHERE (estoque_movimentos.tipo = 'perda'::text)) d
  GROUP BY item_id, lugar, deposito_id, evento_id;

CREATE VIEW v_estoque_reservas WITH (security_invoker=true) AS
 SELECT frete_item_id,
    evento_id,
    evento_nome,
    data_evento,
    estoque_item_id,
    deposito_id,
    reservado,
    criado_em,
    criado_por
   FROM fn_estoque_reservas() fn_estoque_reservas(frete_item_id, evento_id, evento_nome, data_evento, estoque_item_id, deposito_id, reservado, criado_em, criado_por);

CREATE VIEW v_estoque_saldo WITH (security_invoker=true) AS
 SELECT i.id,
    i.empresa_id,
    COALESCE(l.no_deposito, (0)::numeric) AS no_deposito,
    COALESCE(l.fora, (0)::numeric) AS fora,
    COALESCE(l.manutencao, (0)::numeric) AS manutencao,
    COALESCE(l.perdido, (0)::numeric) AS perdido,
    ((COALESCE(l.no_deposito, (0)::numeric) + COALESCE(l.fora, (0)::numeric)) + COALESCE(l.manutencao, (0)::numeric)) AS total,
    COALESCE(r.reservado, (0)::numeric) AS reservado,
    (COALESCE(l.no_deposito, (0)::numeric) - COALESCE(r.reservado, (0)::numeric)) AS disponivel
   FROM ((r_estoque_itens i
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

CREATE VIEW v_evento_dimensionamento WITH (security_invoker=true) AS
 SELECT e.id AS evento_id,
    p.codigo,
    p.nome,
    p.unidade,
    p.pessoas_por_unidade,
    p.ordem,
    (ceil(((e.publico_estimado)::numeric / p.pessoas_por_unidade)))::integer AS necessario
   FROM (eventos e
     JOIN parametros_dimensionamento p ON ((p.empresa_id = e.empresa_id)))
  WHERE (e.publico_estimado IS NOT NULL);

CREATE VIEW v_frete_itens WITH (security_invoker=true) AS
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
     LEFT JOIN r_estoque_itens i ON ((i.id = f.estoque_item_id)))
     LEFT JOIN ( SELECT estoque_movimentos.frete_item_id,
            sum(estoque_movimentos.quantidade) FILTER (WHERE (estoque_movimentos.tipo = 'saida'::text)) AS saiu,
            sum(estoque_movimentos.quantidade) FILTER (WHERE (estoque_movimentos.tipo = 'retorno'::text)) AS voltou,
            sum(estoque_movimentos.quantidade) FILTER (WHERE ((estoque_movimentos.tipo = 'manutencao'::text) AND (estoque_movimentos.origem = 'evento'::text))) AS manutencao,
            sum(estoque_movimentos.quantidade) FILTER (WHERE ((estoque_movimentos.tipo = 'perda'::text) AND (estoque_movimentos.origem = 'evento'::text))) AS perda
           FROM estoque_movimentos
          WHERE (estoque_movimentos.frete_item_id IS NOT NULL)
          GROUP BY estoque_movimentos.frete_item_id) m ON ((m.frete_item_id = f.id)));

CREATE VIEW v_memoria_resultado WITH (security_invoker=true) AS
 SELECT mem_com_visual.planilha_item_id,
    sum(mem_com_visual.m2) AS quantidade,
    sum(mem_com_visual.valor_total) AS valor
   FROM mem_com_visual
  GROUP BY mem_com_visual.planilha_item_id
UNION ALL
 SELECT mem_forracao.planilha_item_id,
    sum(mem_forracao.m2) AS quantidade,
    sum(mem_forracao.total) AS valor
   FROM mem_forracao
  GROUP BY mem_forracao.planilha_item_id
UNION ALL
 SELECT mem_cenografia.planilha_item_id,
    sum(mem_cenografia.quantidade) AS quantidade,
    sum(mem_cenografia.total) AS valor
   FROM mem_cenografia
  GROUP BY mem_cenografia.planilha_item_id
UNION ALL
 SELECT mem_piso_fechamento.planilha_item_id,
    sum(mem_piso_fechamento.area_m2) AS quantidade,
    sum(mem_piso_fechamento.valor) AS valor
   FROM mem_piso_fechamento
  GROUP BY mem_piso_fechamento.planilha_item_id
UNION ALL
 SELECT mem_gradil_tenda.planilha_item_id,
    sum(mem_gradil_tenda.tendas_m2) AS quantidade,
    sum(mem_gradil_tenda.valor_final) AS valor
   FROM mem_gradil_tenda
  GROUP BY mem_gradil_tenda.planilha_item_id
UNION ALL
 SELECT mem_banheiro.planilha_item_id,
    sum(mem_banheiro.total) AS quantidade,
    sum(mem_banheiro.valor_total) AS valor
   FROM mem_banheiro
  GROUP BY mem_banheiro.planilha_item_id
UNION ALL
 SELECT mem_barricada.planilha_item_id,
    sum(mem_barricada.quantidade) AS quantidade,
    NULL::numeric AS valor
   FROM mem_barricada
  GROUP BY mem_barricada.planilha_item_id
UNION ALL
 SELECT mem_painel_led.planilha_item_id,
    sum(mem_painel_led.metros_totais) AS quantidade,
    NULL::numeric AS valor
   FROM mem_painel_led
  GROUP BY mem_painel_led.planilha_item_id
UNION ALL
 SELECT mem_mesas_cadeiras.planilha_item_id,
    sum((mem_mesas_cadeiras.mesas + mem_mesas_cadeiras.cadeiras)) AS quantidade,
    NULL::numeric AS valor
   FROM mem_mesas_cadeiras
  GROUP BY mem_mesas_cadeiras.planilha_item_id
UNION ALL
 SELECT mem_mobilia.planilha_item_id,
    sum(mem_mobilia.quantidade) AS quantidade,
    NULL::numeric AS valor
   FROM mem_mobilia
  GROUP BY mem_mobilia.planilha_item_id
UNION ALL
 SELECT d.planilha_item_id,
    (sum(d.quantidade))::numeric AS quantidade,
    sum(((d.quantidade)::numeric * pi.valor_unitario)) AS valor
   FROM (mao_obra_dias d
     JOIN planilha_itens pi ON ((pi.id = d.planilha_item_id)))
  GROUP BY d.planilha_item_id;

CREATE VIEW v_planilha WITH (security_invoker=true) AS
 SELECT pi.id,
    pi.evento_id,
    pi.catalogo_item_id,
    pi.tipo_memoria,
    pi.descritivo,
    pi.observacao,
    pi.fornecedor_id,
    pi.responsavel_id,
    pi.unidade,
    pi.quantidade,
    pi.valor_unitario,
    pi.frequencia,
    pi.status_producao,
    pi.ordem,
    pi.arquivado,
    pi.criado_em,
    pi.atualizado_em,
    pi.fornecedor_nome,
    pi.situacao,
    pi.valor_estimado,
    pi.criado_por,
    pi.atracao_id,
    c.nome AS item_nome,
    cat.id AS categoria_id,
    cat.nome AS categoria_nome,
    cat.ordem AS categoria_ordem,
    COALESCE(mr.quantidade, pi.quantidade) AS quantidade_final,
    t.valor_total,
    ((pi.fornecedor_nome IS NOT NULL) AND (pi.fornecedor_id IS NULL)) AS fornecedor_sem_cadastro,
        CASE
            WHEN (pi.situacao = 'estimado'::situacao_valor) THEN t.valor_total
            ELSE pi.valor_estimado
        END AS valor_estimado_ref,
    c.artistico
   FROM ((((planilha_itens pi
     JOIN catalogo_itens c ON ((c.id = pi.catalogo_item_id)))
     JOIN categorias cat ON ((cat.id = c.categoria_id)))
     LEFT JOIN v_memoria_resultado mr ON ((mr.planilha_item_id = pi.id)))
     CROSS JOIN LATERAL ( SELECT (COALESCE(mr.valor, ((COALESCE(mr.quantidade, pi.quantidade) * pi.frequencia) * pi.valor_unitario)))::numeric(14,2) AS valor_total) t)
  WHERE (NOT pi.arquivado);

CREATE VIEW v_relatorio_medidas WITH (security_invoker=true) AS
 WITH linhas AS (
         SELECT mem_piso_fechamento.evento_id,
            mem_piso_fechamento.planilha_item_id,
            'piso_m2'::text AS medida,
            mem_piso_fechamento.area_m2 AS quantidade
           FROM mem_piso_fechamento
          WHERE (mem_piso_fechamento.item <> 'fechamento'::item_piso)
        UNION ALL
         SELECT mem_piso_fechamento.evento_id,
            mem_piso_fechamento.planilha_item_id,
            'fechamento_ml'::text,
            mem_piso_fechamento.metragem_linear
           FROM mem_piso_fechamento
          WHERE (mem_piso_fechamento.item = 'fechamento'::item_piso)
        UNION ALL
         SELECT mem_gradil_tenda.evento_id,
            mem_gradil_tenda.planilha_item_id,
            'tenda_m2'::text,
            mem_gradil_tenda.tendas_m2
           FROM mem_gradil_tenda
          WHERE (mem_gradil_tenda.item = 'tenda'::item_gradil_tenda)
        UNION ALL
         SELECT mem_gradil_tenda.evento_id,
            mem_gradil_tenda.planilha_item_id,
            'tendas'::text,
            mem_gradil_tenda.quantidade
           FROM mem_gradil_tenda
          WHERE (mem_gradil_tenda.item = 'tenda'::item_gradil_tenda)
        UNION ALL
         SELECT mem_gradil_tenda.evento_id,
            mem_gradil_tenda.planilha_item_id,
            'lona_m2'::text,
            mem_gradil_tenda.lonas_m2
           FROM mem_gradil_tenda
          WHERE (mem_gradil_tenda.item = 'fechamento_lona'::item_gradil_tenda)
        UNION ALL
         SELECT mem_gradil_tenda.evento_id,
            mem_gradil_tenda.planilha_item_id,
            'gradil_ml'::text,
            mem_gradil_tenda.gradil_ml
           FROM mem_gradil_tenda
          WHERE (mem_gradil_tenda.item = 'gradil'::item_gradil_tenda)
        UNION ALL
         SELECT mem_gradil_tenda.evento_id,
            mem_gradil_tenda.planilha_item_id,
            'balcoes'::text,
            mem_gradil_tenda.quantidade
           FROM mem_gradil_tenda
          WHERE (mem_gradil_tenda.item = 'balcao'::item_gradil_tenda)
        UNION ALL
         SELECT mem_banheiro.evento_id,
            mem_banheiro.planilha_item_id,
            'banheiros'::text,
            mem_banheiro.quantidade
           FROM mem_banheiro
        UNION ALL
         SELECT mem_banheiro.evento_id,
            mem_banheiro.planilha_item_id,
            'banheiros_pne'::text,
            mem_banheiro.quantidade_pne
           FROM mem_banheiro
        UNION ALL
         SELECT mem_barricada.evento_id,
            mem_barricada.planilha_item_id,
            'barricadas'::text,
            mem_barricada.quantidade
           FROM mem_barricada
        UNION ALL
         SELECT mem_painel_led.evento_id,
            mem_painel_led.planilha_item_id,
            'led_m2'::text,
            mem_painel_led.metros_totais
           FROM mem_painel_led
        UNION ALL
         SELECT mem_mesas_cadeiras.evento_id,
            mem_mesas_cadeiras.planilha_item_id,
            'mesas'::text,
            mem_mesas_cadeiras.mesas
           FROM mem_mesas_cadeiras
        UNION ALL
         SELECT mem_mesas_cadeiras.evento_id,
            mem_mesas_cadeiras.planilha_item_id,
            'cadeiras'::text,
            mem_mesas_cadeiras.cadeiras
           FROM mem_mesas_cadeiras
        UNION ALL
         SELECT mem_com_visual.evento_id,
            mem_com_visual.planilha_item_id,
            'com_visual_m2'::text,
            mem_com_visual.m2
           FROM mem_com_visual
        UNION ALL
         SELECT mem_forracao.evento_id,
            mem_forracao.planilha_item_id,
            'forracao_m2'::text,
            (mem_forracao.m2 * COALESCE(mem_forracao.quantidade, (1)::numeric))
           FROM mem_forracao
        UNION ALL
         SELECT mem_cenografia.evento_id,
            mem_cenografia.planilha_item_id,
            'cenografia'::text,
            mem_cenografia.quantidade
           FROM mem_cenografia
        UNION ALL
         SELECT mem_mobilia.evento_id,
            mem_mobilia.planilha_item_id,
            'mobilia'::text,
            mem_mobilia.quantidade
           FROM mem_mobilia
        )
 SELECT l.evento_id,
    l.planilha_item_id,
    p.situacao,
    l.medida,
    (sum(l.quantidade))::numeric(14,2) AS quantidade
   FROM (linhas l
     JOIN planilha_itens p ON (((p.id = l.planilha_item_id) AND (NOT p.arquivado))))
  WHERE fn_sou_admin()
  GROUP BY l.evento_id, l.planilha_item_id, p.situacao, l.medida
 HAVING (sum(l.quantidade) IS NOT NULL);

CREATE VIEW v_tarefas WITH (security_invoker=true) AS
 SELECT t.id,
    t.empresa_id,
    t.evento_id,
    t.planilha_item_id,
    t.ponto_id,
    t.tipo,
    t.titulo,
    t.descricao,
    t.responsavel_id,
    t.prazo,
    t.status,
    t.criado_por,
    t.criado_em,
    t.atualizado_em,
    t.concluida_por,
    t.concluida_em,
    t.frete_fase,
        CASE t.tipo
            WHEN 'manual'::tipo_tarefa THEN t.titulo
            WHEN 'negociar'::tipo_tarefa THEN format('Negocie o item %s no evento %s'::text, (c.nome || COALESCE((' · '::text || at.nome), ''::text)), e.nome)
            WHEN 'aprovar'::tipo_tarefa THEN format('Aprove o item %s no evento %s'::text, (c.nome || COALESCE((' · '::text || at.nome), ''::text)), e.nome)
            WHEN 'contratar'::tipo_tarefa THEN format('Contrate o item %s no evento %s'::text, (c.nome || COALESCE((' · '::text || at.nome), ''::text)), e.nome)
            WHEN 'pagamento'::tipo_tarefa THEN format('Gere a solicitação de pagamento do item %s no evento %s'::text, (c.nome || COALESCE((' · '::text || at.nome), ''::text)), e.nome)
            WHEN 'frete'::tipo_tarefa THEN
            CASE
                WHEN (COALESCE(fr.itens, 0) = 0) THEN format('Crie a lista de frete do evento %s'::text, e.nome)
                ELSE format('Faça o frete do evento %s · %s de %s itens saíram'::text, e.nome, fr.saidos, fr.itens)
            END
            ELSE NULL::text
        END AS titulo_final,
    ((t.status = 'aberta'::status_tarefa) AND (t.prazo < fn_hoje())) AS atrasada,
    e.nome AS evento_nome,
    e.data_evento,
    (e.data_evento - fn_hoje()) AS dias_para_evento,
    u.nome AS responsavel_nome,
    cr.nome AS criado_por_nome,
    c.nome AS item_nome,
    cat.nome AS categoria_nome,
    pi.situacao AS item_situacao,
    pi.descritivo AS item_descritivo,
    pi.unidade AS item_unidade,
    pi.frequencia AS item_frequencia,
    pi.valor_unitario AS item_valor_unitario,
    pi.responsavel_id AS item_responsavel_id,
    ir.nome AS item_responsavel_nome,
    pi.tipo_memoria,
    COALESCE(f.nome, pi.fornecedor_nome) AS item_fornecedor,
    COALESCE(mr.quantidade, pi.quantidade) AS item_quantidade,
    (COALESCE(mr.valor, ((COALESCE(mr.quantidade, pi.quantidade) * pi.frequencia) * pi.valor_unitario)))::numeric(14,2) AS item_valor,
        CASE
            WHEN (pi.situacao = 'estimado'::situacao_valor) THEN (COALESCE(mr.valor, ((COALESCE(mr.quantidade, pi.quantidade) * pi.frequencia) * pi.valor_unitario)))::numeric(14,2)
            ELSE pi.valor_estimado
        END AS item_valor_estimado,
    ( SELECT count(*) AS count
           FROM tarefas_atividade a
          WHERE ((a.tarefa_id = t.id) AND (NOT a.sistema))) AS comentarios,
    pi.atracao_id,
    at.nome AS atracao_nome,
    fr.itens AS frete_itens,
    fr.saidos AS frete_saidos,
    fr.avulsos AS frete_avulsos,
    t.mao_obra_data
   FROM (((((((((((tarefas t
     LEFT JOIN eventos e ON ((e.id = t.evento_id)))
     LEFT JOIN usuarios u ON ((u.id = t.responsavel_id)))
     LEFT JOIN usuarios cr ON ((cr.id = t.criado_por)))
     LEFT JOIN planilha_itens pi ON ((pi.id = t.planilha_item_id)))
     LEFT JOIN usuarios ir ON ((ir.id = pi.responsavel_id)))
     LEFT JOIN catalogo_itens c ON ((c.id = pi.catalogo_item_id)))
     LEFT JOIN categorias cat ON ((cat.id = c.categoria_id)))
     LEFT JOIN fornecedores f ON ((f.id = pi.fornecedor_id)))
     LEFT JOIN v_memoria_resultado mr ON ((mr.planilha_item_id = pi.id)))
     LEFT JOIN atracoes at ON ((at.id = pi.atracao_id)))
     LEFT JOIN LATERAL ( SELECT fn_frete_contagem.itens,
            fn_frete_contagem.saidos,
            fn_frete_contagem.avulsos
           FROM fn_frete_contagem(t.evento_id) fn_frete_contagem(itens, saidos, avulsos)
          WHERE (t.tipo = 'frete'::tipo_tarefa)) fr ON (true));
