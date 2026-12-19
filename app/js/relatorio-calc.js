// Relatório (beta) · contas puras, usadas pela aba Relatório do evento e pela tela Relatórios (comparação e pacotes).
// Sem banco e sem tela: testado em tests/js/relatorio.test.mjs.
//
// Modo do valor (escolhido na tela): 'fechado' = aprovado, contratado, pagamento solicitado e concluído · 'estimado' = tudo menos cancelado.

export const FECHADAS = new Set(['aprovado', 'contratado', 'pagamento_solicitado', 'concluido']);
export const entra = (situacao, modo) => (modo === 'fechado' ? FECHADAS.has(situacao) : situacao !== 'cancelado');

/** Medidas físicas (v_relatorio_medidas): nome e unidade, na ordem em que aparecem. */
export const MEDIDAS = [
  { k: 'piso_m2', nome: 'Piso', un: 'm²' },
  { k: 'fechamento_ml', nome: 'Fechamento', un: 'm' },
  { k: 'tenda_m2', nome: 'Área de tendas', un: 'm²' },
  { k: 'tendas', nome: 'Tendas', un: 'un.' },
  { k: 'lona_m2', nome: 'Fechamento em lona', un: 'm²' },
  { k: 'gradil_ml', nome: 'Gradil', un: 'm' },
  { k: 'balcoes', nome: 'Balcões', un: 'un.' },
  { k: 'banheiros', nome: 'Banheiros', un: 'un.' },
  { k: 'banheiros_pne', nome: 'Banheiros PNE', un: 'un.' },
  { k: 'barricadas', nome: 'Barricadas', un: 'peças' },
  { k: 'led_m2', nome: 'Painel de LED', un: 'm²' },
  { k: 'mesas', nome: 'Mesas', un: 'un.' },
  { k: 'cadeiras', nome: 'Cadeiras', un: 'un.' },
  { k: 'com_visual_m2', nome: 'Comunicação visual', un: 'm²' },
  { k: 'forracao_m2', nome: 'Forração', un: 'm²' },
  { k: 'cenografia', nome: 'Cenografia', un: 'un.' },
  { k: 'mobilia', nome: 'Mobília', un: 'un.' },
];

/** Unidade da quantidade que sobe da memória para o item (v_memoria_resultado). */
export const UNIDADE_MEMORIA = {
  piso_fechamento: 'm² de piso', gradil_tenda: 'm² de tenda', barricada: 'peças', banheiro: 'un.', painel_led: 'm²',
  com_visual: 'm²', forracao: 'm²', cenografia: 'un.', mesas_cadeiras: 'mesas + cadeiras', mobilia: 'un.',
};

const num = (v) => Number(v) || 0;
const r2 = (v) => Math.round(v * 100) / 100;
export const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// ---------- períodos ----------
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const PERIODOS = { mes: 'Mês', bimestre: 'Bimestre', trimestre: 'Trimestre', semestre: 'Semestre', ano: 'Ano' };
const TAM = { mes: 1, bimestre: 2, trimestre: 3, semestre: 6, ano: 12 };

/** Período de uma data: { k: '2026-B1', nome: '1º bim. 2026', ordem } */
export function periodoDe(iso, tipo) {
  const ano = Number(iso.slice(0, 4)), mes = Number(iso.slice(5, 7));
  const n = Math.ceil(mes / TAM[tipo]);
  if (tipo === 'ano') return { k: String(ano), nome: String(ano), ordem: ano * 100 };
  if (tipo === 'mes') return { k: `${ano}-${String(mes).padStart(2, '0')}`, nome: `${MES[mes - 1]}/${String(ano).slice(2)}`, ordem: ano * 100 + mes };
  const letra = { bimestre: 'B', trimestre: 'T', semestre: 'S' }[tipo];
  const nome = { bimestre: 'bim.', trimestre: 'tri.', semestre: 'sem.' }[tipo];
  return { k: `${ano}-${letra}${n}`, nome: `${n}º ${nome} ${String(ano).slice(2)}`, ordem: ano * 100 + n };
}

/** Todos os períodos de um ano, em ordem (para as colunas ficarem fixas, com ou sem evento). */
export function periodosDoAno(ano, tipo) {
  const qtd = 12 / TAM[tipo];
  return Array.from({ length: qtd }, (_, i) => periodoDe(`${ano}-${String(i * TAM[tipo] + 1).padStart(2, '0')}-15`, tipo));
}

// ---------- um evento ----------
/**
 * Resumo padronizado de um evento (mesmos números para todos, para dar para comparar).
 * @param d { evento: {publico_estimado, data_evento, data_fim}, itens: v_planilha[], medidas: v_relatorio_medidas[],
 *            linhasCrono: [{setor_id, planilha_item_id, cronograma_marcacoes: [{dia_relativo, fase}]}],
 *            tarefas: [{tipo, status, prazo, criado_em, concluida_em}], atracoes: n, hospedagens: n, quartos: n, trechos: n }
 */
export function resumoEvento(d, modo = 'fechado', hoje = new Date().toISOString().slice(0, 10)) {
  const itens = (d.itens || []).filter((i) => !i.arquivado);
  const valor = (i) => num(i.valor_total);
  const valores = {
    estimado: r2(itens.filter((i) => i.situacao !== 'cancelado').reduce((s, i) => s + valor(i), 0)),
    orcado: r2(itens.filter((i) => i.situacao === 'orcado').reduce((s, i) => s + valor(i), 0)),
    fechado: r2(itens.filter((i) => FECHADAS.has(i.situacao)).reduce((s, i) => s + valor(i), 0)),
  };
  valores.pctFechado = valores.estimado ? Math.round((valores.fechado / valores.estimado) * 100) : 0;
  const conta = itens.filter((i) => entra(i.situacao, modo));
  const total = r2(conta.reduce((s, i) => s + valor(i), 0));
  const publico = num(d.evento?.publico_estimado);

  const porCat = new Map();
  for (const i of conta) {
    const c = porCat.get(i.categoria_nome) || { nome: i.categoria_nome, ordem: i.categoria_ordem ?? 99, valor: 0, itens: 0 };
    c.valor += valor(i); c.itens++;
    porCat.set(i.categoria_nome, c);
  }
  const porForn = new Map();
  for (const i of conta) {
    if (!i.fornecedor_nome) continue;
    const k = i.fornecedor_nome.trim().toLowerCase();
    const f = porForn.get(k) || { nome: i.fornecedor_nome.trim(), valor: 0, itens: 0 };
    f.valor += valor(i); f.itens++;
    porForn.set(k, f);
  }
  const medidas = {};
  for (const m of d.medidas || []) if (entra(m.situacao, modo)) medidas[m.medida] = r2((medidas[m.medida] || 0) + num(m.quantidade));

  // cronograma: dias distintos de cada fase (pelas linhas de estrutura e atividades)
  const fases = { montagem: new Set(), operacao: new Set(), desmontagem: new Set() };
  const setores = new Set();
  let linhas = 0;
  for (const l of d.linhasCrono || []) {
    linhas++; setores.add(l.setor_id);
    for (const m of l.cronograma_marcacoes || []) fases[m.fase]?.add(m.dia_relativo);
  }
  const todos = [...fases.montagem, ...fases.operacao, ...fases.desmontagem];
  const crono = {
    montagem: fases.montagem.size, operacao: fases.operacao.size, desmontagem: fases.desmontagem.size,
    inicio: todos.length ? Math.min(...todos) : null, fim: todos.length ? Math.max(...todos) : null, setores: setores.size, linhas,
  };

  // tarefas: canceladas não contam; "no prazo" = concluídas até o prazo ÷ (concluídas + abertas atrasadas), como no Desempenho
  const ts = (d.tarefas || []).filter((t) => t.status !== 'cancelada');
  const dia = (ts_) => (ts_ ? String(ts_).slice(0, 10) : null);
  const concl = ts.filter((t) => t.status === 'concluida');
  const atrasadas = ts.filter((t) => t.status === 'aberta' && t.prazo < hoje);
  const noPrazo = concl.filter((t) => !t.prazo || dia(t.concluida_em) <= t.prazo).length;
  const base = concl.length + atrasadas.length;
  const duracoes = concl.filter((t) => t.criado_em && t.concluida_em).map((t) => (Date.parse(t.concluida_em) - Date.parse(t.criado_em)) / 86400000);
  const porTipo = {};
  for (const t of ts) {
    const x = (porTipo[t.tipo] ||= { abertas: 0, concluidas: 0, atrasadas: 0 });
    if (t.status === 'concluida') x.concluidas++; else { x.abertas++; if (t.prazo < hoje) x.atrasadas++; }
  }
  const tarefas = {
    total: ts.length, abertas: ts.length - concl.length, concluidas: concl.length, atrasadas: atrasadas.length,
    noPrazoPct: base ? Math.round((noPrazo / base) * 100) : null,
    mediaDias: duracoes.length ? Math.round((duracoes.reduce((s, x) => s + x, 0) / duracoes.length) * 10) / 10 : null,
    porTipo,
  };

  const art = conta.filter((i) => i.artistico);
  const artistico = {
    atracoes: num(d.atracoes), hospedagens: num(d.hospedagens), quartos: num(d.quartos), trechos: num(d.trechos),
    custo: r2(art.reduce((s, i) => s + valor(i), 0)),
    cache: r2(art.filter((i) => i.artistico === 'cache').reduce((s, i) => s + valor(i), 0)),
  };

  return {
    valores, total, publico, custoPessoa: publico ? r2(total / publico) : null,
    nItens: conta.length, nFornecedores: porForn.size,
    categorias: [...porCat.values()].map((c) => ({ ...c, valor: r2(c.valor) })).sort((a, b) => b.valor - a.valor),
    topItens: [...conta].sort((a, b) => valor(b) - valor(a)).slice(0, 10)
      .map((i) => ({ nome: i.item_nome, descritivo: i.descritivo && i.descritivo.length > 90 ? `${i.descritivo.slice(0, 88).trim()}…` : i.descritivo, categoria: i.categoria_nome, fornecedor: i.fornecedor_nome, valor: valor(i) })),
    fornecedores: [...porForn.values()].map((f) => ({ ...f, valor: r2(f.valor) })).sort((a, b) => b.valor - a.valor),
    medidas, crono, tarefas, artistico,
  };
}

// ---------- vários eventos ----------
/**
 * Tabela de pacotes: uma linha por item do catálogo, com a soma por período.
 * @param itens   v_planilha de vários eventos
 * @param eventos { [id]: {data_evento} }
 * @returns { periodos: [{k, nome}], linhas: [{ catalogo_item_id, nome, categoria, unidade, por: {k: {qtd, qtdDia, valor, eventos}}, total, ... }] }
 */
export function pacotes(itens, eventos, tipo, modo, periodos) {
  const linhas = new Map();
  for (const i of itens) {
    const ev = eventos[i.evento_id];
    if (!ev || i.arquivado || !entra(i.situacao, modo)) continue;
    const p = periodoDe(ev.data_evento, tipo);
    const qtd = num(i.quantidade_final), freq = num(i.frequencia) || 1, valor = num(i.valor_total);
    let l = linhas.get(i.catalogo_item_id);
    if (!l) {
      l = { catalogo_item_id: i.catalogo_item_id, nome: i.item_nome, categoria: i.categoria_nome, ordemCat: i.categoria_ordem ?? 99,
        unidades: new Map(), memoria: i.tipo_memoria && i.tipo_memoria !== 'nenhuma' ? i.tipo_memoria : null,
        por: {}, total: { qtd: 0, qtdDia: 0, valor: 0 }, eventos: new Set(), precos: [], fornecedores: new Map() };
      linhas.set(i.catalogo_item_id, l);
    }
    if (!l.memoria) { const u = (i.unidade || 'UND').trim(); l.unidades.set(u, (l.unidades.get(u) || 0) + 1); }
    const c = (l.por[p.k] ||= { qtd: 0, qtdDia: 0, valor: 0, eventos: new Set() });
    c.qtd += qtd; c.qtdDia += qtd * freq; c.valor += valor; c.eventos.add(i.evento_id);
    l.total.qtd += qtd; l.total.qtdDia += qtd * freq; l.total.valor += valor; l.eventos.add(i.evento_id);
    if (qtd > 0 && valor > 0) l.precos.push(valor / (qtd * freq));
    if (i.fornecedor_nome) {
      const k = i.fornecedor_nome.trim();
      l.fornecedores.set(k, (l.fornecedores.get(k) || 0) + valor);
    }
  }
  const saida = [...linhas.values()].map((l) => {
    const forn = [...l.fornecedores.entries()].sort((a, b) => b[1] - a[1]);
    const unidade = l.memoria ? UNIDADE_MEMORIA[l.memoria] : ([...l.unidades.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'UND');
    return {
      catalogo_item_id: l.catalogo_item_id, nome: l.nome, categoria: l.categoria, ordemCat: l.ordemCat, unidade,
      por: Object.fromEntries(Object.entries(l.por).map(([k, c]) => [k, { qtd: r2(c.qtd), qtdDia: r2(c.qtdDia), valor: r2(c.valor), eventos: c.eventos.size }])),
      total: { qtd: r2(l.total.qtd), qtdDia: r2(l.total.qtdDia), valor: r2(l.total.valor) },
      eventos: l.eventos.size,
      precoMedio: l.total.qtdDia > 0 && l.total.valor > 0 ? r2(l.total.valor / l.total.qtdDia) : null,
      precoMin: l.precos.length ? r2(Math.min(...l.precos)) : null,
      precoMax: l.precos.length ? r2(Math.max(...l.precos)) : null,
      nFornecedores: forn.length, principal: forn[0]?.[0] || null,
    };
  }).sort((a, b) => a.ordemCat - b.ordemCat || b.total.valor - a.total.valor);
  return { periodos, linhas: saida };
}

/** Medidas físicas somadas por período: { [medida]: { [periodo]: qtd, total } } */
export function medidasPorPeriodo(medidas, eventos, tipo, modo) {
  const saida = {};
  for (const m of medidas) {
    const ev = eventos[m.evento_id];
    if (!ev || !entra(m.situacao, modo)) continue;
    const p = periodoDe(ev.data_evento, tipo);
    const x = (saida[m.medida] ||= { total: 0 });
    x[p.k] = r2((x[p.k] || 0) + num(m.quantidade));
    x.total = r2(x.total + num(m.quantidade));
  }
  return saida;
}

/** Texto para colar no Excel (tabulado; números com vírgula decimal). */
export function tsv(linhas) {
  const cel = (v) => (typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? '').replace(/[\t\n\r]+/g, ' '));
  return linhas.map((l) => l.map(cel).join('\t')).join('\n');
}
