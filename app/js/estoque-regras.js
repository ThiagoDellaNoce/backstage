// Regras do Estoque e da Lista de frete, sem tela e sem banco (testadas em tests/js/estoque-regras.test.mjs).
// "Linha" = uma linha de v_frete_itens (quantidade, saiu, voltou, manutencao, perda, fora, reservado…).
import { numBr } from './util.js';

export const TIPOS_ITEM = ['Bebidas', 'Ferragem', 'Segurança', 'Tecidos', 'Volumosos', 'Elétrica', 'Esportivo',
  'Ativação', 'Hidráulica', 'Lonas', 'Sinalização', 'Estrutura'];

export const TIPO_MOV = {
  saida: { nome: 'Saída', tag: 'warn' },
  retorno: { nome: 'Retorno', tag: 'ok' },
  reserva: { nome: 'Reserva', tag: '' },
  manutencao: { nome: 'Manutenção', tag: 'bad' },
  retorno_manutencao: { nome: 'Volta da manutenção', tag: 'info' },
  perda: { nome: 'Perda', tag: 'bad' },
  entrada: { nome: 'Entrada (compra)', tag: 'ok' },
  transferencia: { nome: 'Transferência', tag: 'info' },
  ajuste: { nome: 'Ajuste de contagem', tag: '' },
};

export const SITUACAO_NEC = {
  a_comprar: { nome: 'A comprar', tag: 'warn' },
  comprado: { nome: 'Comprado', tag: 'ok' },
  cancelado: { nome: 'Cancelado', tag: '' },
};

export const ETAPAS_FRETE = [
  { codigo: 'montando', nome: 'Montando a lista' },
  { codigo: 'separando', nome: 'Separando no depósito' },
  { codigo: 'saiu', nome: 'Saiu' },
  { codigo: 'voltou', nome: 'Voltou' },
];

const n = (v) => Number(v) || 0;
const texto = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());
const doEstoque = (l) => l.estoque_item_id != null;

/** Situação do item para a coluna Status. */
export function statusItem(saldo, item) {
  if (item?.situacao === 'baixado') return { nome: 'Baixado', tag: '' };
  if (n(saldo?.total) > 0 && n(saldo?.manutencao) >= n(saldo?.total)) return { nome: 'Em manutenção', tag: 'bad' };
  return { nome: 'Ativo', tag: 'ok' };
}

/** Blocos da lista na ordem da tela, da folha e da imagem: linhas sem grupo primeiro, depois os grupos. */
export function ordenarFrete(grupos, linhas) {
  const porOrdem = (a, b) => n(a.ordem) - n(b.ordem) || n(a.id) - n(b.id);
  const ls = [...linhas].sort(porOrdem);
  const blocos = [];
  const soltas = ls.filter((l) => l.grupo_id == null || !grupos.some((g) => g.id === l.grupo_id));
  if (soltas.length) blocos.push({ grupo: null, linhas: soltas });
  for (const g of [...grupos].sort(porOrdem)) blocos.push({ grupo: g, linhas: ls.filter((l) => l.grupo_id === g.id) });
  return blocos;
}

/** Em que etapa a lista está (conta só as linhas do estoque; lista só de avulsos usa todas para "separado"). */
export function etapaFrete(linhas) {
  const est = linhas.filter(doEstoque);
  const base = est.length ? est : linhas;
  const separados = base.filter((l) => l.separado).length;
  const saiu = est.filter((l) => n(l.saiu) > 0).length;
  const voltou = est.filter((l) => n(l.saiu) > 0 && n(l.saiu) >= n(l.quantidade) && n(l.fora) <= 0).length;
  let codigo = 'montando';
  if (est.length && voltou === est.length) codigo = 'voltou';
  else if (saiu > 0) codigo = 'saiu';
  else if (separados > 0) codigo = 'separando';
  return { codigo, estoque: est.length, total: base.length, separados, saiu, voltou };
}

/**
 * Linhas da janela Registrar saída: só itens do estoque com algo por sair.
 * noDeposito = { 'item:deposito': quantidade no depósito }; linhas iguais dividem o que há, na ordem da lista.
 */
export function linhasSaida(linhas, noDeposito) {
  const resta = { ...noDeposito };
  return linhas.filter((l) => doEstoque(l) && n(l.quantidade) - n(l.saiu) > 0).map((l) => {
    const chave = `${l.estoque_item_id}:${l.deposito_id}`;
    const pendente = n(l.quantidade) - n(l.saiu);
    const max = Math.max(0, Math.min(pendente, n(resta[chave])));
    resta[chave] = n(resta[chave]) - max;
    const aviso = max >= pendente ? '' : max === 0 ? 'nada no depósito' : `só ${numBr(max)} no depósito`;
    return { id: l.id, estoque_item_id: l.estoque_item_id, deposito_id: l.deposito_id, nome: l.item_nome,
      pendente, max, qtd: max, marcado: max > 0, aviso };
  });
}

/** Movimentos de saída das linhas marcadas. cab = { evento_id, responsavel, data, transporte, volta_prevista } */
export function movimentosSaida(escolhas, cab) {
  return escolhas.filter((e) => e.marcado && n(e.qtd) > 0).map((e) => ({
    tipo: 'saida', estoque_item_id: e.estoque_item_id, de_deposito_id: e.deposito_id, evento_id: cab.evento_id,
    frete_item_id: e.id, quantidade: n(e.qtd), responsavel: texto(cab.responsavel), data: texto(cab.data),
    transporte: texto(cab.transporte), volta_prevista: texto(cab.volta_prevista),
  }));
}

/**
 * Movimentos do retorno. entradas = [{ linha, ok, avaria, perda, para_deposito_id, obs }]
 * Devolve { erro } ou { movs, resumo: { ok, avaria, perda, fica } }.
 */
export function movimentosRetorno(entradas, cab) {
  const movs = [];
  const resumo = { ok: 0, avaria: 0, perda: 0, fica: 0 };
  for (const e of entradas) {
    const l = e.linha;
    const v = { ok: e.ok, avaria: e.avaria, perda: e.perda };
    for (const k in v) {
      v[k] = e[k] == null || e[k] === '' ? 0 : Number(e[k]);
      if (!Number.isFinite(v[k]) || v[k] < 0) return { erro: `"${l.item_nome}": use um número de 0 para cima.` };
    }
    const soma = v.ok + v.avaria + v.perda;
    if (soma > n(l.fora)) {
      return { erro: `"${l.item_nome}": voltou + avaria + perda (${numBr(soma)}) passa do que está fora (${numBr(l.fora)}).` };
    }
    if (v.ok > 0 && !e.para_deposito_id) return { erro: `"${l.item_nome}": escolha para qual depósito voltou.` };
    const base = { estoque_item_id: l.estoque_item_id, evento_id: cab.evento_id, frete_item_id: l.id,
      responsavel: texto(cab.responsavel), data: texto(cab.data), observacao: texto(e.obs) };
    if (v.ok > 0) movs.push({ tipo: 'retorno', ...base, para_deposito_id: e.para_deposito_id, quantidade: v.ok });
    if (v.avaria > 0) movs.push({ tipo: 'manutencao', origem: 'evento', ...base, quantidade: v.avaria });
    if (v.perda > 0) movs.push({ tipo: 'perda', origem: 'evento', ...base, quantidade: v.perda });
    resumo.ok += v.ok; resumo.avaria += v.avaria; resumo.perda += v.perda; resumo.fica += n(l.fora) - soma;
  }
  if (!movs.length) return { erro: 'Nada para registrar: preencha quanto voltou.' };
  return { movs, resumo };
}

/** Páginas da folha A4 (FolhaEstoque): 30 linhas por página, numeração contínua, linhas vazias completam. */
export function paginasFolha(grupos, linhas, evento, porPagina = 30) {
  const cheias = ordenarFrete(grupos, linhas).flatMap((b) => b.linhas)
    .map((l) => ({ produto: l.item_nome || '', evento: evento?.nome || '', qtd: l.quantidade }));
  const total = Math.max(1, Math.ceil(cheias.length / porPagina)) * porPagina;
  const todas = Array.from({ length: total }, (_, i) => ({ n: i + 1, ...(cheias[i] || { produto: '', evento: '', qtd: '' }) }));
  const paginas = [];
  for (let i = 0; i < total; i += porPagina) paginas.push(todas.slice(i, i + porPagina));
  return paginas;
}

/** Dados do papel de parede (mesmo formato do artefato "Lista frete · papel de parede", modo lista). */
export function dadosImagem(evento, grupos, linhas, opcoes = {}) {
  const o = { grupos: true, quantidades: true, avulsos: true, soPendentes: false, ...opcoes };
  const entra = (l) => (doEstoque(l) ? !(o.soPendentes && n(l.saiu) >= n(l.quantidade)) : o.avulsos);
  const itens = [];
  let total = 0;
  for (const b of ordenarFrete(grupos, linhas.filter(entra))) {
    if (!b.linhas.length) continue;
    if (o.grupos && b.grupo) itens.push({ tipo: 'grupo', nome: b.grupo.nome.toUpperCase(), n: b.linhas.length });
    for (const l of b.linhas) {
      itens.push({ tipo: 'item', nome: l.item_nome || '', qtd: o.quantidades && n(l.quantidade) !== 1 ? numBr(l.quantidade) : '' });
      total++;
    }
  }
  return {
    fita: texto(o.fita) || 'LISTA DE FRETE',
    cabLbl: o.cabLbl ?? 'CHECKLIST',
    cabVal: texto(o.cabVal) || `${total} ${total === 1 ? 'ITEM' : 'ITENS'}`,
    secao: texto(o.secao) || 'CARGA',
    contagem: o.contagem ?? '',
    rodape: texto(o.rodape) || 'CHECKLIST DE FRETE',
    evento: evento?.nome || '',
    itens,
  };
}

/** Mensagem de erro do banco em português. */
export function mensagemErro(e) {
  const m = String(e?.message || e || '');
  const regras = [
    [/quantidade_check/, 'A quantidade precisa ser maior que zero.'],
    [/estoque_movimentos_lugares/, 'Confira de onde sai e para onde vai.'],
    [/frete_itens_origem/, 'Item do estoque precisa do depósito de onde sai; item avulso precisa de nome.'],
    [/estoque_depositos_empresa_id_nome_key/, 'Já existe um depósito com esse nome.'],
    [/estoque_posicoes_estoque_item_id_deposito_id_key/, 'O item já tem lugar neste depósito.'],
    [/row-level security|permission denied/, 'Você não tem permissão para isso.'],
    [/estoque_movimentos_estoque_item_id_fkey|frete_itens_estoque_item_id_fkey/,
      'Este item já foi movimentado ou está numa lista de frete: em vez de excluir, marque como Baixado.'],
    [/estoque_movimentos_(de|para)_deposito_id_fkey|frete_itens_deposito_id_fkey|estoque_posicoes_deposito_id_fkey/,
      'O depósito tem movimentos: em vez de excluir, desative.'],
  ];
  for (const [re, txt] of regras) if (re.test(m)) return txt;
  return m;
}
