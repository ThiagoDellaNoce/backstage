// Contas do Cronograma (dias, fases, marcos e resumos), sem tela nem banco.
import { MEMORIAS_CONFIG } from '../app/js/memoria-config.js';
import { dx, numBr } from '../app/js/util.js';

export const PERIODOS = [['manha', 'ma'], ['tarde', 'ta'], ['noite', 'no']];   // [código, como aparece na grade]
export const FASES = ['montagem', 'operacao', 'desmontagem'];
export const LETRA = { montagem: 'M', operacao: 'O', desmontagem: 'D' };
const MARCO = { documento: ['◆', 'Prazo de documento'], passagem_som: ['♪', 'Passagem de som'], show: ['★', 'Show'] };

/** O que um clique faz: vazio → M → O → D → vazio (null). */
export const faseSeguinte = (fase) => FASES[FASES.indexOf(fase) + 1] ?? null;

/** Primeiro e último dia da grade: D-7 ao fim + 2, mais largo se `usados` pedir (até 60 dias de distância). */
export function diasDaGrade(duracao, usados) {
  return [Math.min(-7, ...usados.filter((d) => d >= -60)), Math.max(duracao + 2, ...usados.filter((d) => d <= 60))];
}

export const noEvento = (d, duracao) => d >= 0 && d <= duracao;
export const rotuloDoDia = (d, duracao) => (!noEvento(d, duracao) ? dx(d) : duracao ? `EVENTO ${d + 1}` : 'EVENTO');

const periodoDe = (iso) => { const h = new Date(iso).getHours(); return h < 12 ? 'manha' : h < 18 ? 'tarde' : 'noite'; };
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Map 'dia|período' → { simbolos, texto }. */
export function marcosPorPeriodo(marcos) {
  const grupos = new Map();
  for (const m of marcos.filter((x) => x.dia_relativo != null)) {
    const k = `${m.dia_relativo}|${m.horario ? periodoDe(m.horario) : 'manha'}`;
    grupos.set(k, [...(grupos.get(k) || []), m]);
  }
  return new Map([...grupos].map(([k, ms]) => [k, {
    simbolos: [...new Set(ms.map((m) => MARCO[m.tipo]?.[0] || '•'))].join(''),
    texto: ms.map((m) => `${MARCO[m.tipo]?.[1] || m.tipo}: ${m.titulo}${m.horario ? ` (${hora(m.horario)})` : ''}`).join('\n'),
  }]));
}

/** Uma linha de memória em uma frase (ex.: "Tenda · Entrada principal · 3 un."). */
export function resumoMemoria(tipo, l) {
  const cfg = MEMORIAS_CONFIG[tipo];
  if (!cfg) return `Linha ${l.id}`;
  const chave = cfg.chave || 'item', coluna = cfg.colunas.find((c) => c.campo === chave);
  const opcao = (coluna?.tipo === 'item' ? cfg.itens : coluna?.opcoes)?.find((o) => o.v === l[chave]);
  const partes = [opcao ? opcao.n : l[chave], l.posicionamento, chave !== 'local' && l.local, l.descricao, l.codigo].filter((x) => String(x || '').trim());
  if (l.quantidade != null && Number(l.quantidade) !== 1) partes.push(`${numBr(l.quantidade)} un.`);
  return [...new Set(partes)].join(' · ') || `Linha ${l.id}`;
}

/** A tarefa que aparece na atividade avulsa: a aberta; senão, a última concluída. */
export function tarefaDaAtividade(tarefas, linhaId) {
  const dela = tarefas.filter((t) => t.cronograma_linha_id === linhaId);
  return dela.find((t) => t.status === 'aberta') || dela.findLast((t) => t.status === 'concluida');
}
