// Importação de planilha · 1/2: lê as abas do .xlsx (já abertas por xlsx-ler.js) e devolve os dados crus,
// sem decidir nada. Acha cada aba pelo nome e cada coluna pelo título (tolerante a acento, maiúscula e ordem),
// então funciona com o MOLDE v3 e com planilhas de eventos que mexeram um pouco no modelo.
// Puro (sem banco e sem tela): testado em tests/js/importar.test.mjs.

/** "Maquinário/Serviços " → "maquinario servicos" */
export const chave = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

/** Número da célula: número mesmo, ou texto no jeito brasileiro ("1.234,50", "R$ 20"). "-" e vazio → null. */
export function numero(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean' || v == null) return null;
  let s = String(v).trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (!s || /^[-–—]+$/.test(s)) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const texto = (v) => (v == null || typeof v === 'boolean' ? '' : String(v).replace(/\s+/g, ' ').trim());
const textoUtil = (v) => { const t = texto(v); return /^[-–—]+$/.test(t) ? '' : t; };

// ---------- Abas ----------
/** Memórias: como achar a aba, as colunas (regex no título já normalizado) e quais são obrigatórias. */
export const MEMORIAS_ABAS = {
  piso_fechamento: { aba: /piso/, campos: {
    item: /^item$/, posicionamento: /^(posicionamento|local)/, altura: /^altura/, quantidade: /^(qtd|quantidade)$/,
    largura: /^largura/, comprimento: /^comprimento/, area_m2: /^area/, metragem_linear: /^metragem/, valor_unitario: /^valor un/, valor: /^valor$/ },
    obrig: ['item', 'quantidade'] },
  gradil_tenda: { aba: /gradil|tenda/, campos: {
    item: /^item$/, posicionamento: /^(posicionamento|local)/, estilo: /^estilo/, quantidade: /^(qtd|quantidade)$/,
    largura: /^largura/, comprimento: /^comprimento/, altura: /^altura/, tendas: /^tendas/, lonas: /^fechamento lona/, gradil: /^gradil/,
    valor_unitario: /^valor unit/, valor_total: /^valor (t t|total)/ },
    obrig: ['item', 'quantidade'] },
  banheiro: { aba: /banheiro/, campos: {
    referencial: /^referencial/, setor: /^setor$/, local: /^local$/, quantidade: /^(qtd|quantidade)$/, quantidade_pne: /^(qtd|quantidade) pne$/ },
    obrig: ['quantidade'] },
  barricada: { aba: /barricada/, campos: { tipo_peca: /^tipo/, setor: /^setor$/, quantidade: /^(qtd|quantidade)$/ }, obrig: ['tipo_peca', 'quantidade'] },
  painel_led: { aba: /led/, campos: {
    local: /^local$/, descricao: /^descri/, dimensao: /^dimens/, largura: /^largura/, altura: /^altura/, metros: /^metros/ },
    obrig: ['local'] },
  com_visual: { aba: /comunicacao visual/, campos: {
    item: /^item$/, codigo: /^codigo/, largura: /^largura/, altura: /^altura/, m2: /^m 2$|^m2$|^m$/, valor_total: /^valor( total)?$/ },
    obrig: ['item'] },
  forracao: { aba: /forracao/, campos: {
    item: /^item$/, codigo: /^codigo/, estilo: /^estilo/, largura: /^largura/, altura: /^altura/, preco_unitario: /^preco/,
    quantidade: /^(qtd|quantidade)$/, local_aplicacao: /^local/, cor: /^cor$/ },
    obrig: ['item'] },
  cenografia: { aba: /cenografia/, campos: {
    item: /^item$/, descritivo: /^descri/, preco_unitario: /^preco/, quantidade: /^(qtd|quantidade)$/, teto_orcamentario: /^teto/,
    local_aplicacao: /^local/, cor: /^cor$/ },
    obrig: ['item'] },
  mesas_cadeiras: { aba: /mesa/, campos: { local: /^local$/, descricao: /^descri/, mesas: /^mesas?$/, cadeiras: /^cadeiras?$/, tipo: /^tipo$/ }, obrig: ['mesas', 'cadeiras'] },
  mobilia: { aba: /mobilia/, campos: { local: /^local$/, item: /^item$/, quantidade: /^(qtd|quantidade)$/, fornecedor: /^fornecedor/ }, obrig: ['item', 'quantidade'] },
};

const PLANILHA_CAMPOS = {
  status: /^status$/, contrato: /^contrato$/, producao: /^producao$/, pagamento: /^pagamento$/, categoria: /^categoria$/,
  item: /^item$/, descritivo: /^descritivo/, observacao: /^observac/, fornecedor: /^fornecedor/,
  qtd: /^(qtd|quantidade)$/, freq: /^fr\w*quencia$|^diarias?$/, und: /^(und|un|unidade)( de medida)?$/,
  qtd_total: /^(quantidade|qtd) total$/, unit: /^valor unit/, total: /^valor total$|^total$/,
  responsavel: /^respons/, nf: /^nota fiscal$|^nf$/,
};

const CRONOGRAMA_CAMPOS = {
  setor: /^setor$/, id: /^id$/, servico: /^servic/, item: /^item$/, fornecedor: /^fornecedor/, dias: /^dias$/,
};

/** Qual memória uma aba (ou uma referência numa fórmula) representa. */
export function tipoDaAba(nome) {
  const k = chave(nome);
  for (const [tipo, d] of Object.entries(MEMORIAS_ABAS)) if (d.aba.test(k)) return tipo;
  return null;
}

/**
 * Acha a linha de títulos: a primeira (até a 15ª) que tem todas as colunas obrigatórias.
 * Devolve { linha, col: { campo: coluna } } ou null.
 */
export function acharCabecalho(aba, campos, obrig, maxLinha = 15) {
  for (let l = 0; l < Math.min(aba.linhas, maxLinha); l++) {
    const col = {};
    for (let c = 0; c < aba.colunas; c++) {
      const t = chave(texto(aba.celula(l, c)?.v));
      if (!t) continue;
      for (const [campo, re] of Object.entries(campos)) {
        if (col[campo] == null && re.test(t)) { col[campo] = c; break; }
      }
    }
    if (obrig.every((o) => col[o] != null)) return { linha: l, col };
  }
  return null;
}

const valorDe = (aba, l, col, campo) => (col[campo] == null ? undefined : aba.celula(l, col[campo])?.v);
const formulaDe = (aba, l, col, campo) => (col[campo] == null ? '' : aba.celula(l, col[campo])?.f || '');

/** Abas citadas numa fórmula: "='PISO E FECHAMENTOS'!$G$8" → [{ aba: 'PISO E FECHAMENTOS', coluna: 6 }] */
export function referencias(formula) {
  const out = [];
  for (const m of String(formula || '').matchAll(/(?:'((?:[^']|'')+)'|([\p{L}\p{N}_.]+))!\$?([A-Z]{1,3})\$?\d+/gu)) {
    let c = 0;
    for (const ch of m[3]) c = c * 26 + (ch.charCodeAt(0) - 64);
    out.push({ aba: (m[1] || m[2]).replace(/''/g, "'"), coluna: c - 1 });
  }
  return out;
}

// ---------- Planilha de trabalho ----------
function lerPlanilha(abas, avisos) {
  const candidatas = abas.filter((a) => /planilha/.test(chave(a.nome)) && !/blank|modelo em branco/.test(chave(a.nome)));
  let melhor = null;
  for (const aba of candidatas.length ? candidatas : abas) {
    const cab = acharCabecalho(aba, PLANILHA_CAMPOS, ['item']);
    if (!cab || (cab.col.qtd == null && cab.col.unit == null && cab.col.total == null)) continue;
    const linhas = [];
    let categoria = '';
    for (let l = cab.linha + 1; l < aba.linhas; l++) {
      const v = (campo) => valorDe(aba, l, cab.col, campo);
      const item = textoUtil(v('item'));
      if (texto(v('categoria'))) categoria = texto(v('categoria'));
      if (!item || chave(item) === 'item') continue;
      const refs = [...referencias(formulaDe(aba, l, cab.col, 'qtd')), ...referencias(formulaDe(aba, l, cab.col, 'qtd_total'))];
      const ref = refs.map((r) => ({ ...r, tipo: tipoDaAba(r.aba) })).find((r) => r.tipo);
      linhas.push({
        n: l + 1, item, categoria,
        status: texto(v('status')), contrato: textoUtil(v('contrato')), producao: texto(v('producao')), pagamento: texto(v('pagamento')),
        descritivo: textoUtil(v('descritivo')), observacao: textoUtil(v('observacao')), fornecedor: textoUtil(v('fornecedor')),
        qtd: numero(v('qtd')), freq: numero(v('freq')), und: textoUtil(v('und')), qtd_total: numero(v('qtd_total')),
        unit: numero(v('unit')), total: numero(v('total')), responsavel: textoUtil(v('responsavel')), nf: textoUtil(v('nf')),
        ref: ref ? { tipo: ref.tipo, aba: ref.aba, coluna: ref.coluna } : null,
      });
    }
    if (!melhor || linhas.length > melhor.linhas.length) melhor = { aba: aba.nome, linhas };
  }
  if (!melhor) avisos.push('Não achei a aba da Planilha de trabalho (precisa das colunas Item e Quantidade ou Valor).');
  return melhor || { aba: null, linhas: [] };
}

// ---------- Memórias ----------
function lerMemoria(aba, tipo) {
  const d = MEMORIAS_ABAS[tipo];
  const cab = acharCabecalho(aba, d.campos, d.obrig);
  if (!cab) return null;
  const linhas = [];
  // títulos das colunas, para saber o que cada referência da planilha soma (ex.: coluna G = "AREA M²")
  const titulos = {};
  for (const [campo, c] of Object.entries(cab.col)) titulos[c] = campo;
  for (let l = cab.linha + 1; l < aba.linhas; l++) {
    const r = { n: l + 1 };
    let algo = false, total = false, titulo = 0;
    for (const [campo, c] of Object.entries(cab.col)) {
      const cel = aba.celula(l, c);
      const v = cel?.v;
      r[campo] = typeof v === 'number' ? v : textoUtil(v);
      const k = typeof v === 'string' ? chave(v) : '';
      if (/(^| )total( |$)/.test(k)) total = true;             // "Total Madeira", "METRAGEM TOTAL"
      if (k && d.campos[campo].test(k)) titulo++;               // outro bloco de títulos ("ITEM | VALOR T.T.")
      // conta só o que foi digitado numa coluna obrigatória (fórmula sozinha = linha vazia do molde)
      if (d.obrig.includes(campo) && cel && !cel.f && r[campo] !== '' && r[campo] != null) algo = true;
    }
    if (titulo >= 1 && r[d.obrig[0]] && d.campos[d.obrig[0]].test(chave(String(r[d.obrig[0]])))) break;
    if (algo && !total) linhas.push(r);
  }
  return { aba: aba.nome, linhas, titulos };
}

/** Público da aba Banheiros ("PÚBLICO" | 3000), para sugerir no evento. */
function lerPublico(aba) {
  for (let l = 0; l < Math.min(aba.linhas, 6); l++) {
    for (let c = 0; c < aba.colunas; c++) {
      if (chave(texto(aba.celula(l, c)?.v)) === 'publico') {
        const n = numero(aba.celula(l, c + 1)?.v);
        if (n > 0) return n;
      }
    }
  }
  return null;
}

// ---------- Cronograma ----------
const marcada = (cel) => {
  if (!cel) return false;
  if (cel.pintada) return true;
  if (typeof cel.v === 'number') return cel.v > 0;
  const t = texto(cel.v);
  return !!t && !/^[-–—0]+$/.test(t) && !/^(nao|n)$/.test(chave(t));
};

function lerCronograma(aba) {
  const cab = acharCabecalho(aba, CRONOGRAMA_CAMPOS, ['setor', 'servico']);
  if (!cab) return null;
  const ultimaFixa = Math.max(...Object.values(cab.col));
  const dias = [];
  for (let c = ultimaFixa + 1; c < aba.colunas; c++) {
    const rot = aba.celula(cab.linha, c)?.v;
    const k = chave(texto(rot));
    let dia = null;
    if (typeof rot === 'number' && Number.isInteger(rot)) dia = rot;
    else if (/^(evento|d ?0|dia 0)$/.test(k)) dia = 0;
    else if (/^-?\s*\d+$/.test(texto(rot))) dia = Number(texto(rot).replace(/\s/g, ''));
    else { const m = /^d\s*([-+])\s*(\d+)$/i.exec(texto(rot)); if (m) dia = (m[1] === '-' ? -1 : 1) * Number(m[2]); }
    let data = null;
    for (let l = 0; l < cab.linha; l++) {
      const v = aba.celula(l, c)?.v;
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) { data = v; break; }
    }
    if (dia == null && !data) continue;
    dias.push({ col: c, dia, data });
  }
  const linhas = [];
  for (let l = cab.linha + 1; l < aba.linhas; l++) {
    const v = (campo) => textoUtil(valorDe(aba, l, cab.col, campo));
    const servico = v('servico'), item = v('item');
    if (!servico && !item) continue;
    const marcados = dias.map((d, i) => (marcada(aba.celula(l, d.col)) ? i : -1)).filter((i) => i >= 0);
    linhas.push({ n: l + 1, setor: v('setor'), servico, item, fornecedor: v('fornecedor'), marcados });
  }
  const evento = dias.find((d) => d.dia === 0);
  return { aba: aba.nome, dias, linhas, dataEvento: evento?.data || null };
}

/**
 * Lê tudo o que a importação usa.
 * @param pasta  resultado de lerXlsx
 * @returns { planilha: {aba, linhas}, memorias: { tipo: {aba, linhas, titulos} }, cronograma, sugestao: {publico, data_evento}, abas, avisos }
 */
export function lerImportacao(pasta) {
  const avisos = [];
  const planilha = lerPlanilha(pasta.abas, avisos);
  const memorias = {};
  let publico = null;
  for (const aba of pasta.abas) {
    const tipo = tipoDaAba(aba.nome);
    if (tipo === 'banheiro') publico ??= lerPublico(aba);
    if (!tipo || memorias[tipo]) continue;
    const m = lerMemoria(aba, tipo);
    if (m) memorias[tipo] = m;
  }
  let cronograma = null;
  const abaCrono = pasta.abas.find((a) => /cronograma/.test(chave(a.nome)));
  if (abaCrono) cronograma = lerCronograma(abaCrono);
  if (abaCrono && !cronograma) avisos.push(`Aba “${abaCrono.nome}”: não achei os títulos Setor e Serviço; o cronograma não será importado.`);
  return {
    planilha, memorias, cronograma,
    sugestao: { publico, data_evento: cronograma?.dataEvento || null },
    abas: pasta.abas.map((a) => a.nome),
    avisos,
  };
}
