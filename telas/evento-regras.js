// Contas da Visão geral do evento (sem acesso ao banco nem à tela). `itens` = linhas da v_planilha. Cancelado não conta em lugar nenhum.
import { diasEntre, FASE, FECHADO, hoje, PERIODO, somarDias } from '../app/js/util.js';

const CONTRATADO = new Set(['contratado', 'pagamento_solicitado', 'concluido']);
const TIPO_MARCO = { documento: 'Prazo', passagem_som: 'Passagem de som', show: 'Show' };
const soma = (lista, valor) => lista.reduce((t, x) => t + (Number(valor(x)) || 0), 0);
const valor = (i) => i.valor_total;
const validos = (itens) => itens.filter((i) => i.situacao !== 'cancelado');

/** Junta por chave, na ordem em que aparecem: [[chave, linhas]]. */
function agrupar(lista, chave) {
  const m = new Map();
  for (const x of lista) m.set(chave(x), [...m.get(chave(x)) || [], x]);
  return [...m];
}

/**
 * total: todos · orcado: esperando aprovação · fechado: de aprovado em diante · aberto: o resto.
 * estimativa e diferenca: o que se estimava para os fechados que têm estimativa guardada, e quanto mudou.
 */
export function somar(itens) {
  const contam = validos(itens), orcados = contam.filter((i) => i.situacao === 'orcado'), fechados = contam.filter((i) => FECHADO.has(i.situacao));
  const comEstimativa = fechados.filter((i) => i.valor_estimado != null);
  const total = soma(contam, valor), orcado = soma(orcados, valor), fechado = soma(fechados, valor), estimativa = soma(comEstimativa, (i) => i.valor_estimado);
  return { itens: contam.length, total, orcado, fechado, aberto: total - orcado - fechado,
    nEstimado: contam.filter((i) => i.situacao === 'estimado').length, nOrcado: orcados.length, nFechado: fechados.length,
    estimativa, diferenca: soma(comEstimativa, valor) - estimativa };
}

export const porCategoria = (itens) => agrupar([...itens].sort((a, b) => a.categoria_ordem - b.categoria_ordem), (i) => i.categoria_nome)
  .map(([nome, linhas]) => ({ nome, ...somar(linhas) }));

/** Maior valor primeiro; "Sem responsável" por último. */
export const porResponsavel = (itens, usuarios) => agrupar(validos(itens), (i) => i.responsavel_id || '').map(([id, linhas]) => {
  const { nome, papel } = usuarios.find((u) => u.id === id) || { nome: id ? 'Usuário' : 'Sem responsável' };
  return { id, nome, papel, ...somar(linhas) };
}).sort((a, b) => !a.id - !b.id || b.total - a.total || a.nome.localeCompare(b.nome));

export function contratacao(itens) {
  const total = validos(itens).length, contratados = itens.filter((i) => CONTRATADO.has(i.situacao)).length;
  return { contratados, aContratar: total - contratados, total, pct: total ? Math.round((contratados / total) * 100) : 0 };
}

/** [{ nome, itens: [nome do item] }], juntando nomes iguais (sem diferenciar maiúsculas). */
export const fornecedoresSemCadastro = (itens) => agrupar(itens.filter((i) => i.fornecedor_sem_cadastro), (i) => i.fornecedor_nome.trim().toLowerCase())
  .map(([, linhas]) => ({ nome: linhas[0].fornecedor_nome, itens: linhas.map((i) => i.item_nome) })).sort((a, b) => a.nome.localeCompare(b.nome));

/** Agenda de hoje a depois de amanhã: [{ data, dia (relativo ao evento), itens: [texto] }]. */
export const proximosDias = (dataEvento, cronograma, marcos, h = hoje()) => [0, 1, 2].map((n) => {
  const data = somarDias(h, n), dia = diasEntre(dataEvento, data);
  const fases = agrupar(cronograma.filter((c) => c.data === data && c.fase), (c) => c.fase).map(([fase, linhas]) => {
    const periodos = Object.keys(PERIODO).filter((p) => linhas.some((l) => l.periodo === p)).map((p) => PERIODO[p]).join(', ');
    return `${FASE[fase]}: ${[...new Set(linhas.map((l) => l.titulo))].join(', ')}${periodos && ` · ${periodos}`}`;
  });
  const doDia = marcos.filter((m) => m.dia_relativo === dia).map((m) => {
    const hora = m.horario && ` · ${new Date(m.horario).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    return `${TIPO_MARCO[m.tipo] || m.tipo}: ${m.titulo}${hora || ''}`;
  });
  return { data, dia, itens: [...fases, ...doDia] };
});
