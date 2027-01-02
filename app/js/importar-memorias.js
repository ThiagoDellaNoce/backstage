// Importação de planilha: converte cada linha das abas de memória nos campos da tabela mem_*.
import { chave } from './importar-ler.js';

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
