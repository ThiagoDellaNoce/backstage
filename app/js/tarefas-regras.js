// Tarefas: regras e contas, sem banco e sem tela. Usadas pelas telas de tarefas e pelos relatórios.
import { hoje } from './util.js';

/** Fica com o Planejamento (todos do papel): sem o produtor do evento (logística no custo do artista, geral no frete) e a tarefa diária da Mão de obra. */
export const ehDoPlanejamento = (t) => (!!t.mao_obra_data && !t.responsavel_id) || (t.tipo !== 'aprovar' && t.tipo !== 'manual' && !t.responsavel_id && (!!t.atracao_id || t.tipo === 'frete'));

/** Situação da tarefa quanto ao prazo. Cores validadas para daltonismo (com legenda e números ao lado). */
export const DESEMPENHO = {
  no_prazo: { nome: 'Concluída no prazo', cor: '#2fa86a' },
  com_atraso: { nome: 'Concluída com atraso', cor: '#c4892b' },
  em_dia: { nome: 'Aberta no prazo', cor: '#9a66e0' },
  atrasada: { nome: 'Aberta atrasada', cor: '#d4604f' },
};
export const DESEMPENHOS = Object.keys(DESEMPENHO);

/** Dia (AAAA-MM-DD), no fuso do navegador, de um timestamp do banco. */
export const diaLocal = (ts) => (ts ? hoje(new Date(ts)) : '');

/** no_prazo · com_atraso · em_dia · atrasada (cancelada = null, não conta). */
export function desempenhoDe(t, h = hoje()) {
  if (t.status === 'cancelada') return null;
  if (t.status === 'concluida') return diaLocal(t.concluida_em) <= t.prazo ? 'no_prazo' : 'com_atraso';
  return t.prazo < h ? 'atrasada' : 'em_dia';
}

/** Produtor a quem a tarefa conta: o responsável; Aprovar conta para quem aprovou (aberta: "gestao"). */
export function produtorDe(t) {
  if (t.tipo === 'aprovar') return t.status !== 'aberta' && t.concluida_por ? t.concluida_por : 'gestao';
  return t.responsavel_id || (ehDoPlanejamento(t) ? 'planejamento' : '');
}
/** Valor de "Sem responsável" nos filtros por produtor ('' já quer dizer todos). */
export const NINGUEM = 'ninguem';
export function nomeProdutor(id, usuarios) {
  if (id === 'gestao') return 'Gestão (aprovações)';
  if (id === 'planejamento') return 'Planejamento (artístico sem logística)';
  if (!id) return 'Sem responsável';
  return usuarios.find((x) => x.id === id)?.nome || 'Usuário removido';
}

/** Junta as tarefas numa linha de desempenho: quantas de cada situação, `pct` no prazo e `media` de dias até concluir (null = ainda não dá para dizer). */
export function somarTarefas(tarefas, h = hoje()) {
  const x = { no_prazo: 0, com_atraso: 0, em_dia: 0, atrasada: 0, total: 0 };
  let dias = 0, feitas = 0;
  for (const t of tarefas) {
    const d = desempenhoDe(t, h);
    if (!d) continue;
    x[d]++; x.total++;
    if (t.status === 'concluida' && t.concluida_em) { feitas++; dias += Math.max(0, (Date.parse(t.concluida_em) - Date.parse(t.criado_em)) / 864e5); }
  }
  const base = x.no_prazo + x.com_atraso + x.atrasada;   // aberta no prazo ainda não conta nem a favor nem contra
  x.pct = base ? Math.round((x.no_prazo / base) * 100) : null;
  x.media = feitas ? dias / feitas : null;
  return x;
}
