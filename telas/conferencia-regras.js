// Contas da Conferência em campo. Sem tela nem banco (testado em tests/js/conferencia.test.mjs).
import { diasEntre, dx, FECHADO, lerNumero } from '../app/js/util.js';

/** Fase do dia: antes do evento, montagem; nos dias dele, operação; depois, desmontagem. */
export function faseDeHoje({ data_evento, data_fim }, hoje) {
  if (hoje < data_evento) return 'montagem';
  return hoje <= (data_fim || data_evento) ? 'operacao' : 'desmontagem';
}

const conferido = (c) => c?.status === 'conforme' || c?.status === 'divergente';

/** Dá para conferir: tudo menos cancelado e custo de artista (fica na aba Artístico). */
const conferivel = (i) => i.situacao !== 'cancelado' && !i.atracao_id;
export const naoFechados = (itens) => itens.filter((i) => conferivel(i) && !FECHADO.has(i.situacao)).length;

/** Itens da tela: os fechados e os já conferidos; com `todos`, também os que ainda não fecharam. conferencias: Map por item. */
export const visiveis = (itens, conferencias, todos) => itens.filter((i) => conferivel(i) && (todos || FECHADO.has(i.situacao) || conferido(conferencias.get(i.id))));

/** Dia do item na fase: hoje, se ele tem hoje marcado; senão, o primeiro dia. Sem marcação: null. */
function diaDoItem(id, dias, fase, diaHoje) {
  const dele = dias.filter((d) => d.planilha_item_id === id && d.fase === fase).map((d) => d.dia_relativo);
  if (!dele.length) return null;
  return dele.includes(diaHoje) ? diaHoje : Math.min(...dele);
}

/** Itens por dia do cronograma: hoje, dias que passaram, próximos dias e, no fim, os sem dia. Devolve [{ dia, titulo, itens }]. */
export function grupos(itens, dias, fase, diaHoje) {
  const porDia = new Map();
  for (const i of [...itens].sort((a, b) => a.categoria_ordem - b.categoria_ordem || a.ordem - b.ordem || a.id - b.id)) {
    const dia = diaDoItem(i.id, dias, fase, diaHoje);
    porDia.set(dia, [...(porDia.get(dia) || []), i]);
  }
  const peso = (dia) => (dia === diaHoje ? -Infinity : dia ?? Infinity);
  const titulo = (dia) => (dia === null ? (porDia.size > 1 ? 'Sem dia no cronograma' : '') : dia === diaHoje ? `Hoje, ${dx(dia)}` : dx(dia));
  return [...porDia.keys()].sort((a, b) => (peso(a) < peso(b) ? -1 : 1)).map((dia) => ({ dia, titulo: titulo(dia), itens: porDia.get(dia) }));
}

export const diaDeHoje = (evento, hoje) => diasEntre(evento.data_evento, hoje);

// ---------- o que cada ação grava ----------
const contratado = (item) => item.quantidade_final ?? null;
export const conforme = (item) => ({ status: 'conforme', qtd_contratada: contratado(item), qtd_recebida: contratado(item), observacao: null });
export const divergente = (item) => ({ status: 'divergente', qtd_contratada: contratado(item) });

/** O que foi digitado em "Chegou". Vazio desfaz a conferência; null = não é uma quantidade. */
export function recebido(item, texto) {
  const n = lerNumero(texto);
  if (n === null) return { status: 'a_conferir', qtd_contratada: null, qtd_recebida: null, observacao: null };
  if (Number.isNaN(n) || n < 0) return null;
  return n === contratado(item) ? conforme(item) : { ...divergente(item), qtd_recebida: n };
}

export function progresso(itens, conferencias) {
  const feitos = itens.filter((i) => conferido(conferencias.get(i.id))).length;
  const divergencias = itens.filter((i) => conferencias.get(i.id)?.status === 'divergente').length;
  return { total: itens.length, feitos, divergencias, porcento: itens.length ? Math.round((feitos / itens.length) * 100) : 0 };
}
