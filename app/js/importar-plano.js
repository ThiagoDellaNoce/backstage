// Importação de planilha · 2/2: transforma o que foi lido (importar-ler.js) no que vai para o banco
// (fn_importar_planilha) e no resumo da tela. Puro: recebe os cadastros e as escolhas do Della e devolve tudo pronto.
//
// Regras combinadas (19/12/2026):
// - Sempre cria um evento NOVO.
// - Situação: CONTRATADO = Contratado (Pagamento SOLICITADO = Pagamento solicitado; CONCLUIDO = Concluído) ·
//   CONTRATAR = Aprovado · ORÇADO e CONFIRMAR = Orçado · EM NEGOCIAÇÃO e PENDENTE = Estimado (Sem valor se não tem valor) ·
//   NÃO CONTRATADO = Cancelado. Produção → status de produção. Contrato e Nota fiscal vão para a observação.
// - Responsável: liga pelo nome a um usuário; sem par, fica em branco e o nome vai para a observação.
// - Item fora do catálogo: a tela pergunta (ligar a um item, criar no catálogo ou ignorar a linha).
// - Memórias: as linhas da aba vão para o item do catálogo daquela memória (ex.: Piso e fechamentos). As linhas da
//   planilha que puxam o total da aba (ex.: Pisos e Fechamentos) viram esse item só, para não somar duas vezes.
// - Cronograma: célula com número ou pintada = dia marcado, manhã/tarde/noite; antes do dia 0 = Montagem,
//   do dia 0 ao término = Operação, depois = Desmontagem. Setores como estão na planilha.
import { chave } from './importar-ler.js';

export const NOME_MEMORIA = {
  piso_fechamento: 'Piso e fechamentos', gradil_tenda: 'Gradil e tendas', barricada: 'Barricadas',
  banheiro: 'Banheiros químicos', painel_led: 'Painel de LED', com_visual: 'Comunicação visual',
  forracao: 'Forração', cenografia: 'Cenografia geral', mesas_cadeiras: 'Mesas e cadeiras', mobilia: 'Mobília',
};

/** Linha do molde que ninguém preencheu: status Pendente (ou vazio) e nada de valor, fornecedor, descritivo ou responsável. */
export function linhaVazia(l) {
  const qtdPropria = l.qtd > 0 && !l.ref;
  return !qtdPropria && !(l.unit > 0) && !(l.total > 0) && !l.fornecedor && !l.descritivo && !l.observacao && !l.responsavel
    && ['', 'pendente'].includes(chave(l.status));
}

// ---------- situação ----------
export function situacaoDe(l) {
  const s = chave(l.status), pg = chave(l.pagamento);
  const temValor = (l.unit > 0) || (l.total > 0);
  if (s === 'contratado') return pg === 'solicitado' ? 'pagamento_solicitado' : pg === 'concluido' ? 'concluido' : 'contratado';
  if (s === 'contratar') return 'aprovado';
  if (s === 'orcado' || s === 'confirmar') return 'orcado';
  if (s === 'nao contratado') return 'cancelado';
  return temValor ? 'estimado' : 'sem_valor'; // PENDENTE, EM NEGOCIAÇÃO, vazio ou outro
}
const STATUS_CONHECIDOS = new Set(['', 'contratado', 'contratar', 'orcado', 'confirmar', 'nao contratado', 'pendente', 'em negociacao']);

export function producaoDe(txt) {
  const k = chave(txt);
  if (k === 'em andamento' || k === 'solicitado') return 'em_andamento';
  if (k === 'concluido') return 'concluido';
  return 'pendente';
}

// ---------- pessoas ----------
/** Liga um nome da planilha a um usuário pelas palavras do nome ("Fernando Olliver" → Olliver). Sem par único → null. */
export function acharUsuario(nome, usuarios) {
  const tokens = new Set(chave(nome).split(' ').filter((t) => t.length >= 3));
  if (!tokens.size) return null;
  let melhor = null, pontos = 0, empate = false;
  for (const u of usuarios) {
    const p = chave(u.nome).split(' ').filter((t) => tokens.has(t)).length;
    if (p > pontos) { melhor = u; pontos = p; empate = false; } else if (p && p === pontos) empate = true;
  }
  return pontos && !empate ? melhor : null;
}

// ---------- quantidades ----------
/** Quantidade, diárias e valor unitário de uma linha (quando falta um, deduz pelo valor total). */
export function valoresDe(l) {
  let q = l.qtd, f = l.freq > 0 ? l.freq : 1, u = l.unit;
  const t = l.total;
  if (!(u > 0) && t > 0) {
    if (q > 0) u = t / (q * f);
    else { q = 1; f = 1; u = t; }
  }
  if (!(q > 0) && u > 0 && t > 0) q = t / (u * f);
  return { quantidade: q > 0 ? q : 0, frequencia: f, valor_unitario: u > 0 ? Math.round(u * 100) / 100 : 0 };
}

const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pos = (v) => (n(v) != null && v > 0 ? v : null);
const t = (v) => (v == null || typeof v === 'number' ? (v == null ? null : String(v)) : String(v).trim() || null);

// ---------- memórias: linha da aba → campos da tabela mem_* ----------
const ITEM_PISO = { piso: 'piso', escada: 'escada', arquibancada: 'arquibancada', fechamento: 'fechamento', rampa: 'rampa' };
const ITEM_GRADIL = { tenda: 'tenda', balcao: 'balcao', gradil: 'gradil', 'fechamento em lona': 'fechamento_lona', 'fechamento lona': 'fechamento_lona', lona: 'fechamento_lona' };
const ESTILO_GRADIL = { tubular: 'tubular', balcao: 'balcao', gradil: 'gradil', lona: 'lona', calhada: 'calhada', arco: 'arco', avance: 'avance' };
const PECA = { 'barricada reta': 'reta', reta: 'reta', 'curva direita': 'curva_direita', 'curva esquerda': 'curva_esquerda' };
const MATERIAL = { madeira: 'madeira', plastico: 'plastico' };

/** "5 x 3", "5x3m", "5,0 X 3,0" → [5, 3] */
export function dimensao(txt) {
  const m = /(\d+(?:[.,]\d+)?)\s*m?\s*[x×*]\s*(\d+(?:[.,]\d+)?)/i.exec(String(txt || ''));
  return m ? [Number(m[1].replace(',', '.')), Number(m[2].replace(',', '.'))] : null;
}

/**
 * Converte uma linha de memória. Devolve { campos, setor } ou { erro } (linha ignorada, com o motivo).
 * @param precos  valor unitário vindo da planilha para a linha sem preço (ex.: { area_m2: 80, metragem_linear: 35 })
 */
export function converterMemoria(tipo, r, precos = {}) {
  switch (tipo) {
    case 'piso_fechamento': {
      const item = ITEM_PISO[chave(r.item)];
      if (!item) return { erro: `item “${r.item}” não é Piso, Escada, Arquibancada, Fechamento ou Rampa` };
      const qtd = pos(r.quantidade);
      if (!qtd) return { erro: 'sem quantidade' };
      const fech = item === 'fechamento';
      let area = pos(r.area_m2), ml = pos(r.metragem_linear);
      if (!fech && area == null && pos(r.largura) && pos(r.comprimento)) area = r.largura * r.comprimento * qtd;
      const unit = pos(r.valor_unitario) ?? (fech ? precos.metragem_linear : precos.area_m2) ?? null;
      return { campos: {
        item, posicionamento: t(r.posicionamento), altura: pos(r.altura), quantidade: qtd, largura: pos(r.largura), comprimento: pos(r.comprimento),
        area_m2: fech ? null : area, metragem_linear: fech ? ml : null, valor_unitario: unit } };
    }
    case 'gradil_tenda': {
      const item = ITEM_GRADIL[chave(r.item)];
      if (!item) return { erro: `item “${r.item}” não é Tenda, Balcão, Gradil ou Fechamento em lona` };
      const qtd = pos(r.quantidade);
      if (!qtd) return { erro: 'sem quantidade' };
      // sem preço na linha: usa o da planilha. Tenda no sistema é qtd × unitário (preço por tenda), na planilha é m² × unitário,
      // então o preço por tenda = preço do m² × largura × comprimento (dá o mesmo total).
      const porTenda = precos.tendas && pos(r.largura) && pos(r.comprimento) ? Math.round(precos.tendas * r.largura * r.comprimento * 100) / 100 : null;
      const porItem = { tenda: porTenda, fechamento_lona: precos.lonas, gradil: precos.gradil, balcao: null };
      return { campos: {
        item, posicionamento: t(r.posicionamento), estilo: ESTILO_GRADIL[chave(r.estilo)] || null, quantidade: qtd,
        largura: pos(r.largura), comprimento: pos(r.comprimento), altura: pos(r.altura),
        valor_unitario: pos(r.valor_unitario) ?? porItem[item] ?? null } };
    }
    case 'banheiro': {
      const q = pos(r.quantidade), p = pos(r.quantidade_pne);
      if (!q && !p) return { erro: 'sem quantidade' };
      // a aba não tem preço: usa o valor unitário da linha da planilha (normal e PNE), senão o total viraria zero
      const u = precos.unitario ?? null;
      return { setor: t(r.setor), campos: { referencial: t(r.referencial), local: t(r.local), quantidade: Math.round(q || 0), quantidade_pne: Math.round(p || 0),
        valor_unit_normal: u, valor_unit_pne: u } };
    }
    case 'barricada': {
      const peca = PECA[chave(r.tipo_peca)];
      if (!peca) return { erro: `peça “${r.tipo_peca}” não é Barricada reta, Curva direita ou Curva esquerda` };
      const q = pos(r.quantidade);
      if (!q) return { erro: 'sem quantidade' };
      return { setor: t(r.setor), campos: { tipo_peca: peca, quantidade: Math.round(q) } };
    }
    case 'painel_led': {
      let larg = pos(r.largura), alt = pos(r.altura);
      const desc = [t(r.descricao), t(r.dimensao)].filter(Boolean).join(' · ') || null;
      if (!(larg && alt)) {
        const d = dimensao(r.dimensao);
        if (d) [larg, alt] = d;
        else if (pos(r.metros)) { larg = r.metros; alt = 1; }
      }
      if (!(larg && alt)) return { erro: 'sem dimensão nem metros' };
      return { campos: { local: t(r.local), descricao: desc, largura: larg, altura: alt } };
    }
    case 'com_visual':
      if (!t(r.item)) return { erro: 'sem item' };
      return { campos: { item: t(r.item), codigo: t(r.codigo), largura: pos(r.largura), altura: pos(r.altura), valor_total: pos(r.valor_total) } };
    case 'forracao':
      if (!t(r.item)) return { erro: 'sem item' };
      return { campos: {
        item: t(r.item), codigo: t(r.codigo), estilo: t(r.estilo), largura: pos(r.largura), altura: pos(r.altura),
        preco_unitario: pos(r.preco_unitario), quantidade: pos(r.quantidade) ?? 1, local_aplicacao: t(r.local_aplicacao), cor: t(r.cor) } };
    case 'cenografia':
      if (!t(r.item)) return { erro: 'sem item' };
      return { campos: {
        item: t(r.item), descritivo: t(r.descritivo), preco_unitario: pos(r.preco_unitario), quantidade: pos(r.quantidade) ?? 1,
        teto_orcamentario: pos(r.teto_orcamentario), local_aplicacao: t(r.local_aplicacao), cor: t(r.cor) } };
    case 'mesas_cadeiras': {
      const m = pos(r.mesas), c = pos(r.cadeiras);
      if (!m && !c) return { erro: 'sem mesas nem cadeiras' };
      return { campos: { local: t(r.local), descricao: t(r.descricao), mesas: Math.round(m || 0), cadeiras: Math.round(c || 0), tipo: MATERIAL[chave(r.tipo)] || null } };
    }
    case 'mobilia': {
      const q = pos(r.quantidade);
      if (!t(r.item) || !q) return { erro: 'sem item ou quantidade' };
      return { fornecedor: t(r.fornecedor), campos: { local: t(r.local), item: t(r.item), quantidade: Math.round(q) } };
    }
    default: return { erro: 'memória desconhecida' };
  }
}

// ---------- datas ----------
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export function faseDoDia(dia, duracao) {
  if (dia < 0) return 'montagem';
  return dia <= duracao ? 'operacao' : 'desmontagem';
}

/**
 * Monta o plano da importação.
 * @param leitura   resultado de lerImportacao
 * @param ctx       { categorias:[{id,nome}], catalogo:[{id,nome,categoria_id,tipo_memoria,ativo,artistico,unidade,ordem}],
 *                    usuarios:[{id,nome,papel}], fornecedores:[{id,nome}], eu: uuid }
 * @param evento    { data_evento, data_fim } (para os dias do cronograma)
 * @param decisoes  { [chavePendente]: { acao: 'criar'|'ligar'|'ignorar', catalogo_item_id } }
 * @param opc       { pularVazias: true } — linhas do molde sem nada preenchido não viram item
 */
export function montarPlano(leitura, ctx, evento = {}, decisoes = {}, opc = {}) {
  const avisos = [...leitura.avisos];
  const cats = ctx.categorias.map((c) => ({ ...c, k: chave(c.nome) }));
  const extras = cats.find((c) => c.k === 'extras') || cats[cats.length - 1];
  const catalogo = ctx.catalogo.filter((i) => i.ativo !== false && !i.artistico);
  const porTipo = {};
  for (const i of [...catalogo].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))) if (i.tipo_memoria && i.tipo_memoria !== 'nenhuma') porTipo[i.tipo_memoria] ||= i;
  const catNaoCrono = new Set(ctx.categorias.filter((c) => c.entra_no_cronograma === false).map((c) => c.id));

  const categoriaDe = (txt) => {
    const k = chave(txt);
    const c = cats.find((x) => x.k === k) || cats.find((x) => k && (x.k.startsWith(k) || k.startsWith(x.k)));
    return c || null;
  };
  const acharNoCatalogo = (nome, catId) => {
    const k = chave(nome);
    return catalogo.find((i) => chave(i.nome) === k && i.categoria_id === catId) || catalogo.find((i) => chave(i.nome) === k) || null;
  };

  // memórias convertidas (antes, para saber quais têm linhas)
  const linhasPlanilha = leitura.planilha.linhas;
  const memorias = {}; // tipo → { linhas: [{campos, setor, fornecedor}], ignoradas: n }
  const memPrecos = {}; // tipo → { campo: valor unitário da planilha }
  // preço da planilha para as linhas de memória sem preço: por medida (coluna que a fórmula puxa) e o 1º valor unitário
  for (const l of linhasPlanilha) {
    const tipo = l.ref?.tipo || acharNoCatalogo(l.item, (categoriaDe(l.categoria) || extras).id)?.tipo_memoria;
    if (!tipo || tipo === 'nenhuma' || !(l.unit > 0)) continue;
    const campo = l.ref ? leitura.memorias[tipo]?.titulos?.[l.ref.coluna] : null;
    const p = (memPrecos[tipo] ||= {});
    if (campo) p[campo] ??= l.unit;
    p.unitario ??= l.unit;
  }
  for (const [tipo, m] of Object.entries(leitura.memorias)) {
    const ok = [], erros = [];
    for (const r of m.linhas) {
      const c = converterMemoria(tipo, r, memPrecos[tipo]);
      if (c.erro) erros.push(`linha ${r.n}: ${c.erro}`); else ok.push(c);
    }
    // linha do molde só com o nome do item (ex.: "PISO" sem medidas) não é aviso
    const reais = erros.filter((e) => !/sem quantidade|sem mesas|sem item ou|sem dimens/.test(e));
    if (reais.length) avisos.push(`${m.aba}: ${reais.length} linha(s) ignorada(s) — ${reais.slice(0, 3).join('; ')}${reais.length > 3 ? '…' : ''}`);
    if (ok.length) {
      if (!porTipo[tipo]) avisos.push(`${m.aba}: não há item com a memória ${NOME_MEMORIA[tipo]} no catálogo; as ${ok.length} linhas não serão importadas.`);
      else memorias[tipo] = { aba: m.aba, linhas: ok };
    }
  }

  // ---- linhas da planilha ----
  const usuarioDe = new Map();
  const resp = (nome) => {
    if (!nome) return null;
    if (!usuarioDe.has(nome)) usuarioDe.set(nome, acharUsuario(nome, ctx.usuarios));
    return usuarioDe.get(nome);
  };

  const pendentes = new Map();  // chave → { chave, nome, categoria_id, categoria, linhas, unidade }
  const respSemCadastro = new Set();
  const catsDesconhecidas = new Set();
  const statusDesconhecidos = new Set();
  const grupos = {}; // tipo → [linhas]
  const soltas = []; // { linha, catalogo_item_id | catalogo_chave }
  let ignoradas = 0;

  let vazias = 0;
  for (const l of linhasPlanilha) {
    const refComLinhas = l.ref?.tipo && memorias[l.ref.tipo];
    if (linhaVazia(l) && refComLinhas) { (grupos[l.ref.tipo] ||= []).push(l); continue; }
    if (linhaVazia(l) && opc.pularVazias !== false) {
      // linha do molde que ninguém preencheu: não vira item (mas, se puxa uma memória com linhas, o item da memória nasce igual)
      vazias++;
      continue;
    }
    let cat = categoriaDe(l.categoria);
    if (!cat) { if (l.categoria) catsDesconhecidas.add(l.categoria); cat = extras; }
    if (!STATUS_CONHECIDOS.has(chave(l.status))) statusDesconhecidos.add(l.status);
    const noCat = acharNoCatalogo(l.item, cat.id);
    const tipoRef = l.ref?.tipo && memorias[l.ref.tipo] ? l.ref.tipo : null;
    const tipoCat = noCat?.tipo_memoria && memorias[noCat.tipo_memoria] ? noCat.tipo_memoria : null;
    const tipo = tipoRef || tipoCat;
    if (tipo) { (grupos[tipo] ||= []).push(l); continue; }
    if (noCat) { soltas.push({ l, catalogo_item_id: noCat.id }); continue; }
    const k = `${cat.id}|${chave(l.item)}`;
    if (!pendentes.has(k)) pendentes.set(k, { chave: k, nome: l.item, categoria_id: cat.id, categoria: cat.nome, linhas: 0, unidade: l.und || null });
    pendentes.get(k).linhas++;
    const d = decisoes[k] || { acao: 'criar' };
    if (d.acao === 'ignorar') { ignoradas++; continue; }
    if (d.acao === 'ligar' && d.catalogo_item_id) {
      const alvo = ctx.catalogo.find((i) => i.id === Number(d.catalogo_item_id));
      if (alvo?.tipo_memoria && memorias[alvo.tipo_memoria]) { (grupos[alvo.tipo_memoria] ||= []).push(l); continue; }
      soltas.push({ l, catalogo_item_id: Number(d.catalogo_item_id) });
      continue;
    }
    soltas.push({ l, catalogo_chave: `C:${k}` });
  }
  if (catsDesconhecidas.size) avisos.push(`Categoria não reconhecida (${[...catsDesconhecidas].join(', ')}): os itens vão para ${extras.nome}.`);
  if (statusDesconhecidos.size) avisos.push(`Status não reconhecido (${[...statusDesconhecidos].join(', ')}): tratado como Pendente.`);

  // Contrato e Nota fiscal vão para a observação; os valores padrão do molde (Contrato PENDENTE, NF NÃO) não, para não poluir
  const observacaoDe = (l, extra = []) => {
    const u = resp(l.responsavel);
    if (l.responsavel && !u) respSemCadastro.add(l.responsavel);
    return [l.observacao, l.contrato && chave(l.contrato) !== 'pendente' && `Contrato: ${l.contrato}`,
      chave(l.nf) === 'sim' && 'Nota fiscal: SIM',
      l.responsavel && !u && `Responsável na planilha: ${l.responsavel}`, ...extra].filter(Boolean).join(' · ') || null;
  };
  const itemDe = (l, chaveItem, cat) => {
    const v = valoresDe(l);
    return {
      chave: chaveItem, ...cat, descritivo: l.descritivo || null, observacao: observacaoDe(l),
      fornecedor_nome: l.fornecedor || null, responsavel_id: resp(l.responsavel)?.id || null, unidade: l.und || null,
      quantidade: v.quantidade, frequencia: v.frequencia, valor_unitario: v.valor_unitario,
      situacao: situacaoDe(l), status_producao: producaoDe(l.producao), _linha: l.n, _nome: l.item, _total: l.total,
    };
  };

  const itens = [];
  const itemDaLinha = new Map(); // nº da linha → chave do item (para o cronograma)
  for (const { l, ...cat } of soltas) {
    const it = itemDe(l, `L${l.n}`, cat);
    itens.push(it);
    itemDaLinha.set(l.n, it.chave);
  }

  // grupos de memória: um item só, com os dados da 1ª linha; as outras ficam anotadas na observação
  const juntados = [];
  for (const tipo of Object.keys(memorias)) {
    const ls = grupos[tipo] || [];
    const alvo = porTipo[tipo];
    const chaveItem = `M:${tipo}`;
    let it;
    if (ls.length) {
      // a linha principal é a 1ª com valor ou fornecedor; as outras preenchidas ficam anotadas na observação
      const cheias = ls.filter((x) => !linhaVazia(x));
      const principal = cheias.find((x) => x.unit > 0 || x.total > 0 || x.fornecedor) || cheias[0] || ls[0];
      it = itemDe(principal, chaveItem, { catalogo_item_id: alvo.id });
      it.quantidade = 0;
      it.unidade = null;
      const outras = cheias.filter((x) => x !== principal)
        .map((x) => [x.item, x.status && x.status.toLowerCase(), x.fornecedor, x.unit > 0 && `unit. ${x.unit}`].filter(Boolean).join(', '));
      if (outras.length) it.observacao = [it.observacao, `Também na planilha: ${outras.join(' | ')}`].filter(Boolean).join(' · ');
      // situação: a mais atrasada entre as linhas preenchidas (não marca como contratado o que ainda está pendente)
      const ordem = ['sem_valor', 'estimado', 'orcado', 'aprovado', 'contratado', 'pagamento_solicitado', 'concluido'];
      const sits = (cheias.length ? cheias : [principal]).map(situacaoDe).filter((s) => s !== 'cancelado');
      if (sits.length) it.situacao = sits.sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b))[0];
      it._nome = [...new Set(ls.map((x) => x.item))].join(' + ');
      it._total = ls.reduce((s, x) => s + (x.total || 0), 0);
      for (const x of ls) itemDaLinha.set(x.n, chaveItem);
    } else {
      it = { chave: chaveItem, catalogo_item_id: alvo.id, descritivo: null, observacao: 'Criado pela importação para receber a memória.',
        fornecedor_nome: null, responsavel_id: null, unidade: null, quantidade: 0, frequencia: 1, valor_unitario: 0,
        situacao: 'sem_valor', status_producao: 'pendente', _linha: null, _nome: alvo.nome, _total: 0 };
    }
    itens.push(it);
    juntados.push({ tipo, item: alvo.nome, linhasPlanilha: [...new Set(ls.map((x) => x.item))], linhasMemoria: memorias[tipo].linhas.length, aba: memorias[tipo].aba });
  }

  // ---- catálogo novo ----
  const catalogoNovos = [];
  for (const p of pendentes.values()) {
    const d = decisoes[p.chave] || { acao: 'criar' };
    if (d.acao === 'criar') catalogoNovos.push({ chave: `C:${p.chave}`, categoria_id: p.categoria_id, nome: p.nome, unidade: p.unidade || 'UND' });
  }

  // ---- setores, memórias e cronograma ----
  const setores = [];
  const setorChave = new Map();
  const setor = (nome) => {
    const nm = (nome || '').trim() || 'Geral';
    const k = chave(nm) || 'geral';
    if (!setorChave.has(k)) { setorChave.set(k, nm); setores.push(nm); }
    return setorChave.get(k);
  };

  const cron = [];
  const duracao = evento.data_evento && evento.data_fim ? Math.max(0, diasEntre(evento.data_evento, evento.data_fim)) : 0;
  let diasFora = 0;
  if (leitura.cronograma) {
    const porNome = new Map();
    for (const l of linhasPlanilha) if (itemDaLinha.has(l.n)) porNome.set(chave(l.item), { chave: itemDaLinha.get(l.n), l });
    const catDoItem = (ch) => {
      const it = itens.find((i) => i.chave === ch);
      const id = it?.catalogo_item_id;
      const ci = ctx.catalogo.find((c) => c.id === id);
      if (ci) return ci.categoria_id;
      const novo = catalogoNovos.find((c) => c.chave === it?.catalogo_chave);
      return novo?.categoria_id;
    };
    const { dias, linhas } = leitura.cronograma;
    for (const r of linhas) {
      const alvo = porNome.get(chave(r.item)) || porNome.get(chave(r.servico));
      const item_chave = alvo && !catNaoCrono.has(catDoItem(alvo.chave)) ? alvo.chave : null;
      const marc = [];
      for (const i of r.marcados) {
        const d = dias[i];
        const dia = d.dia != null ? d.dia : (d.data && evento.data_evento ? diasEntre(evento.data_evento, d.data) : null);
        if (dia == null || dia < -120 || dia > 60) { diasFora++; continue; }
        if (!marc.some((x) => x.dia === dia)) marc.push({ dia, fase: faseDoDia(dia, duracao) });
      }
      cron.push({
        setor: setor(r.setor),
        titulo: [r.servico, r.item].filter(Boolean).join(' · ') + (r.fornecedor ? ` (${r.fornecedor})` : ''),
        item_chave, dias: marc,
      });
    }
    if (diasFora) avisos.push(`Cronograma: ${diasFora} dia(s) marcado(s) fora do intervalo D-120 a D+60 ficaram de fora.`);
  }

  const memoriasPayload = [];
  const fornSemCadastro = new Set();
  for (const [tipo, m] of Object.entries(memorias)) {
    for (const r of m.linhas) {
      const campos = { ...r.campos };
      if (tipo === 'mobilia' && r.fornecedor) {
        const f = ctx.fornecedores.find((x) => chave(x.nome) === chave(r.fornecedor));
        if (f) campos.fornecedor_id = f.id; else fornSemCadastro.add(r.fornecedor);
      }
      memoriasPayload.push({ tipo, item_chave: `M:${tipo}`, setor: r.setor ? setor(r.setor) : null, campos });
    }
  }
  if (fornSemCadastro.size) avisos.push(`Mobília: fornecedor sem cadastro (${[...fornSemCadastro].join(', ')}) — a linha entra sem fornecedor.`);

  // ---- telas, equipe e resumo ----
  const modulos = new Set();
  for (const it of itens) {
    const ci = ctx.catalogo.find((c) => c.id === it.catalogo_item_id);
    if (ci?.tipo_memoria && ci.tipo_memoria !== 'nenhuma') modulos.add(ci.tipo_memoria);
  }
  if (cron.length) modulos.add('cronograma');

  const equipe = [];
  for (const u of usuarioDe.values()) {
    if (u && u.id !== ctx.eu && !equipe.some((e) => e.usuario_id === u.id)) equipe.push({ usuario_id: u.id, papel: u.papel });
  }

  const situacoes = {};
  for (const it of itens) situacoes[it.situacao] = (situacoes[it.situacao] || 0) + 1;

  const limpar = (it) => Object.fromEntries(Object.entries(it).filter(([k]) => !k.startsWith('_')));
  return {
    payload: {
      catalogo: catalogoNovos,
      itens: itens.map(limpar),
      setores,
      memorias: memoriasPayload,
      cronograma: cron,
    },
    resumo: {
      linhasLidas: linhasPlanilha.length, itens: itens.length, ignoradas, vazias,
      valorPlanilha: linhasPlanilha.reduce((s, l) => s + (chave(l.status) === 'nao contratado' ? 0 : l.total || 0), 0),
      pendentes: [...pendentes.values()], juntados, respSemCadastro: [...respSemCadastro], situacoes,
      memoriaLinhas: memoriasPayload.length, cronogramaLinhas: cron.length,
      cronogramaDias: cron.reduce((s, c) => s + c.dias.length, 0), setores: setores.length,
      itensDetalhe: itens,
    },
    modulos, equipe, avisos,
  };
}

