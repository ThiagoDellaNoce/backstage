// Contas da tela Eventos: filtros e situação dos documentos.
import { diasEntre, somarDias } from '../app/js/util.js';

export const PERIODOS = { proximos: 'Próximos e recentes', mes: 'Este mês', passados: 'Passados', todos: 'Todos os períodos' };
export const FECHADOS = ['encerrado', 'cancelado'];
const RECENTES = 14;   // dias que um evento concluído continua na lista padrão

export const fimDe = (e) => e.data_fim || e.data_evento;
const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Aplica busca, status e período; devolve a lista já ordenada. */
export function filtrar(eventos, f, hoje) {
  const mes = hoje.slice(0, 7);
  const termo = semAcento(f.q.trim());
  const noPeriodo = {
    proximos: (e) => fimDe(e) >= somarDias(hoje, -RECENTES),
    passados: (e) => fimDe(e) < hoje,
    mes: (e) => e.data_evento.slice(0, 7) <= mes && fimDe(e).slice(0, 7) >= mes,
    todos: () => true,
  }[f.periodo];
  const sentido = f.periodo === 'passados' ? -1 : 1;
  return eventos
    .filter((e) => (!f.status || e.status === f.status) && noPeriodo(e) && semAcento([e.nome, e.local, e.cidade, e.contratante].join(' ')).includes(termo))
    .sort((a, b) => sentido * a.data_evento.localeCompare(b.data_evento));
}

/** Selos de documentos de um evento: [{ tag, texto }]. */
export function selosDocumentos(evento, docs, hoje) {
  if (FECHADOS.includes(evento.status) || !docs.length) return [];
  const n = { indeferido: 0, atrasado: 0, pendente: 0 };
  for (const d of docs) {
    if (d.status === 'aprovado') continue;
    if (d.status === 'indeferido') n.indeferido++;
    else if (d.prazo_dia_relativo != null && diasEntre(hoje, somarDias(evento.data_evento, d.prazo_dia_relativo)) < 0) n.atrasado++;
    else n.pendente++;
  }
  const selos = Object.entries(n).filter(([, q]) => q)
    .map(([nome, q]) => ({ tag: nome === 'pendente' ? 'warn' : 'bad', texto: q === 1 ? `1 doc ${nome}` : `${q} docs ${nome}s` }));
  return selos.length ? selos : [{ tag: 'ok', texto: 'Docs em dia' }];
}
