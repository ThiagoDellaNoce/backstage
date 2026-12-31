// Contas da Documentação (etapas, prazos e dependências), sem tela nem banco.
import { diasEntre, dx, hoje, somarDias } from '../app/js/util.js';
import { plural } from './comum/texto.js';

export const ETAPAS = ['pendente', 'protocolado', 'em_analise', 'aprovado'];
export const STATUS_DOC = {
  pendente: { nome: 'Pendente', tag: 'bad' },
  protocolado: { nome: 'Protocolado', tag: 'info' },
  em_analise: { nome: 'Em análise', tag: 'warn' },
  aprovado: { nome: 'Aprovado', tag: 'ok' },
  indeferido: { nome: 'Indeferido', tag: 'bad' },
};

export const nomeDoc = (d) => d.tipos_documento?.nome || d.descricao || 'Documento';
export const dataBr = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');

/** O próximo passo de um clique (Protocolar pede o número, por isso é à parte). */
export const etapaSeguinte = (status) => ({ protocolado: 'em_analise', em_analise: 'aprovado' }[status]);

/** Situação do prazo: { texto, tag }, ou null sem prazo. */
export function prazoInfo(doc, dataEvento, h = hoje()) {
  if (doc.prazo_dia_relativo == null) return null;
  const data = somarDias(dataEvento, doc.prazo_dia_relativo), n = diasEntre(h, data);
  const info = (texto, tag) => ({ texto: `${dataBr(data)} · ${texto}`, tag });
  if (doc.status === 'aprovado' || n > 5) return info(dx(doc.prazo_dia_relativo), '');
  if (n < 0) return info(`atrasado ${plural(-n, 'dia', 'dias')}`, 'bad');
  return info(n === 0 ? 'vence hoje' : `vence em ${plural(n, 'dia', 'dias')}`, 'warn');
}

/** Quem vence antes vem primeiro; sem prazo, no fim. */
export const porPrazo = (docs) => [...docs].sort((a, b) => (a.prazo_dia_relativo ?? 999) - (b.prazo_dia_relativo ?? 999) || nomeDoc(a).localeCompare(nomeDoc(b)));

export function indicadores(docs, dataEvento, h = hoje()) {
  const comPrazo = (tag) => docs.filter((d) => prazoInfo(d, dataEvento, h)?.tag === tag).length;
  const comStatus = (status) => docs.filter((d) => d.status === status).length;
  return { aprovados: comStatus('aprovado'), atrasados: comPrazo('bad'), vencendo: comPrazo('warn'), indeferidos: comStatus('indeferido') };
}

/** O documento `deId` depende de `alvoId`, direto ou por outros? Evita um documento depender dele mesmo. */
export function depende(docs, deId, alvoId) {
  const vistos = new Set();
  for (let d = docs.find((x) => x.id === deId); d && !vistos.has(d.id); d = docs.find((x) => x.id === d.depende_de_id)) {
    if (d.depende_de_id === alvoId) return true;
    vistos.add(d.id);
  }
  return false;
}
