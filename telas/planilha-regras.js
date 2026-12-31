// Regras dos itens da planilha (sem acesso ao banco nem à tela). Usadas na Planilha e no Detalhe do item.
import { pode } from '../app/js/permissoes.js';
import { FECHADO, lerNumero, LIMITE_CONTRATO, MEMORIA_COM_VALOR } from '../app/js/util.js';
import { combina } from './comum/texto.js';

export const temMemoria = (item) => !!item.tipo_memoria && item.tipo_memoria !== 'nenhuma';

/** O que pode ser editado, conforme a memória e a situação. De aprovado em diante, só gestor e planejamento (admin). */
export function editaveis(item, admin) {
  const livre = !FECHADO.has(item.situacao) || !!admin, valores = livre && pode('item.quantidade'), pelaMemoria = MEMORIA_COM_VALOR.has(item.tipo_memoria);
  return {
    quantidade: valores && !temMemoria(item) && !item.tem_dias,   // tem_dias: a quantidade vem da aba Mão de obra
    frequencia: valores && !pelaMemoria && !item.tem_dias,
    valor_unitario: valores && !pelaMemoria,
    situacao: livre, remover: livre,
  };
}

/** Evento com "Exigir contratos?" e item acima do limite, com valor e não cancelado. */
export const precisaContrato = (item, evento) => evento.exige_contratos !== false && !['cancelado', 'sem_valor'].includes(item.situacao) && Number(item.valor_total) > LIMITE_CONTRATO;

/** Soma dos itens; cancelado não conta. */
export const totalDe = (itens) => itens.reduce((t, i) => t + (i.situacao === 'cancelado' ? 0 : Number(i.valor_total) || 0), 0);

/** [{ id, nome, itens }] na ordem das categorias. Item ainda não ordenado à mão (ordem 0) fica no fim, por nome. */
export function agrupar(itens) {
  const m = new Map(), ordem = (i) => i.ordem || Infinity;
  for (const i of [...itens].sort((a, b) => a.categoria_ordem - b.categoria_ordem || (ordem(a) === ordem(b) ? 0 : ordem(a) - ordem(b)) || a.item_nome.localeCompare(b.item_nome))) {
    if (!m.has(i.categoria_id)) m.set(i.categoria_id, { id: i.categoria_id, nome: i.categoria_nome, itens: [] });
    m.get(i.categoria_id).itens.push(i);
  }
  return [...m.values()];
}

export const SEM_FILTRO = { categoria: '', situacoes: new Set(), busca: '' };
export const temFiltro = ({ categoria, situacoes, busca }) => !!(categoria || situacoes.size || busca.trim());
export const filtrar = (itens, { categoria, situacoes, busca }) => itens.filter((i) => (!categoria || String(i.categoria_id) === categoria)
  && (!situacoes.size || situacoes.has(i.situacao)) && combina(busca, [i.item_nome, i.descritivo, i.fornecedor_nome]));

/** Lê quantidade, frequência ou valor unitário: { numero } ou { problema: 'texto' | 'negativo' | 'zero' }. Vazio: 0, ou 1 diária. */
export function lerCampo(campo, texto) {
  const numero = lerNumero(texto) ?? (campo === 'frequencia' ? 1 : 0);
  if (Number.isNaN(numero)) return { problema: 'texto' };
  if (numero < 0) return { problema: 'negativo' };
  return campo === 'frequencia' && !numero ? { problema: 'zero' } : { numero };
}

/** Outra linha do mesmo item, logo abaixo. copiar: leva também fornecedor, responsável e valores (as linhas da memória não vão). */
export function copiaDoItem(item, { descritivo, copiar }) {
  const { catalogo_item_id, unidade, ordem, fornecedor_nome, responsavel_id, frequencia, valor_unitario } = item;
  return { catalogo_item_id, descritivo, unidade, ordem: ordem ? ordem + 1 : 0, quantidade: temMemoria(item) ? 0 : copiar ? item.quantidade : 1,
    ...(copiar && { fornecedor_nome, responsavel_id, frequencia, valor_unitario }) };
}
