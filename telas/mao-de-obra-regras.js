// Contas da Mão de obra (puras, testadas em tests/js/mao-de-obra.test.mjs).
import { diasEntre, dx, somarDias } from '../app/js/util.js';

/** Os 5 quadros, na ordem da tela, um embaixo do outro. id = catalogo_itens.mao_obra (migration 43). */
export const QUADROS = [
  { id: 'carregador', nome: 'Carregadores' },
  { id: 'seguranca', nome: 'Seguranças' },
  { id: 'brigadista', nome: 'Brigadistas' },
  { id: 'limpeza', nome: 'Limpeza' },
  { id: 'barman', nome: 'Barman' },
];

/** Lê a célula: vazio ou 0 → 0 (sem gente no dia); só número inteiro; inválido → NaN. */
export function lerPessoas(txt) {
  const s = String(txt ?? '').trim();
  if (!s) return 0;
  return /^\d{1,4}$/.test(s) ? Number(s) : NaN;
}

/** Diárias do fornecedor: soma das pessoas de todos os dias (Map dia → pessoas). */
export const diarias = (dias) => [...dias.values()].reduce((s, n) => s + n, 0);

/** Valor final da linha. Com dias marcados: diárias × unitário. Sem dias: o que foi digitado na planilha (qtd × freq. × unitário). */
export function valorFinal(l) {
  const unit = Number(l.valor_unitario) || 0;
  const qtd = l.dias.size ? diarias(l.dias) : (Number(l.quantidade) || 0) * (Number(l.frequencia) || 1);
  return Math.round(qtd * unit * 100) / 100;
}

/** Totais de um conjunto de linhas (cancelada não soma): { diarias, valor, porDia: Map }. */
export function totais(linhas) {
  const t = { diarias: 0, valor: 0, porDia: new Map() };
  for (const l of linhas) {
    if (l.situacao === 'cancelado') continue;
    t.diarias += diarias(l.dias);
    t.valor += valorFinal(l);
    for (const [d, n] of l.dias) t.porDia.set(d, (t.porDia.get(d) || 0) + n);
  }
  return t;
}

/** Primeiro e último dia da grade: D-7 até 3 dias depois do evento, esticando para caber o que já foi marcado. */
export function periodo(evento, linhas) {
  const duracao = evento.data_fim ? Math.max(0, diasEntre(evento.data_evento, evento.data_fim)) : 0;
  const usados = linhas.flatMap((l) => [...l.dias.keys()]);
  return { de: Math.min(-7, ...usados), ate: Math.max(duracao + 3, ...usados), duracao };
}

/** Um dia da grade: nome ("D-2", "EV", ou "EV 2" em evento de vários dias), data (dd/mm) e classes do realce. */
export function diaDaGrade(evento, d, duracao, hoje) {
  const noEvento = d >= 0 && d <= duracao, data = somarDias(evento.data_evento, d);
  return {
    d, nome: !noEvento ? dx(d) : duracao ? `EV ${d + 1}` : 'EV', data: data.split('-').reverse().slice(0, 2).join('/'),
    classe: `${noEvento ? ' ev' : ''}${data === hoje ? ' hoje' : ''}`,
  };
}
