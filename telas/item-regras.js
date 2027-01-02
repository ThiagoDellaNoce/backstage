// Contas do Detalhe do item (sem acesso ao banco nem à tela).
import { brl, dinBr, FECHADO, MEMORIA_COM_VALOR, MEMORIAS, numBr } from '../app/js/util.js';
import { lerCampo } from './planilha-regras.js';

const NUMEROS = { quantidade: 'Quantidade', frequencia: 'Frequência (diárias)', valor_unitario: 'Valor unitário (R$)' };

/** Valor em R$; vazio vale zero. */
export const reais = (v) => brl.format(Number(v) || 0);

/** O item como aparece no formulário. */
export const camposDoItem = (i) => ({
  situacao: i.situacao, status_producao: i.status_producao, unidade: i.unidade, responsavel_id: i.responsavel_id ?? '',
  descritivo: i.descritivo ?? '', fornecedor_nome: i.fornecedor_nome ?? '', observacao: i.observacao ?? '',
  quantidade: numBr(i.quantidade_final), frequencia: numBr(i.frequencia), valor_unitario: MEMORIA_COM_VALOR.has(i.tipo_memoria) ? '' : dinBr(i.valor_unitario),
});

/** O que mudou no formulário `v`, pronto para gravar, ou { erro }. ed: o que dá para editar (editaveis). */
export function mudancas(item, v, ed) {
  const c = {};
  const guardar = (nome, valor) => { if (valor !== (item[nome] ?? null)) c[nome] = valor; };
  for (const n of ['descritivo', 'fornecedor_nome', 'observacao']) guardar(n, v[n].trim() || null);
  guardar('responsavel_id', v.responsavel_id || null);
  for (const n of ['situacao', 'status_producao', 'unidade']) guardar(n, v[n] ?? null);
  for (const [n, rotulo] of Object.entries(NUMEROS)) {
    if (!ed[n]) continue;
    const { numero, problema } = lerCampo(n, v[n]);
    if (problema) return { erro: problema === 'texto' ? `${rotulo}: use só números (ex.: 1.234,50).` : problema === 'zero' ? 'A frequência precisa ser maior que zero.' : 'Valores não podem ser negativos.' };
    if (numero !== Number(item[n])) c[n] = numero;
  }
  return c;
}

/**
 * Em que ordem gravar. Saindo de Estimado, a situação vai antes: assim a estimativa guardada é a antiga, não o valor novo.
 * Nos outros casos vai depois, porque aprovar trava os valores.
 */
export function emEtapas({ situacao, ...resto }, situacaoAtual) {
  const etapas = [resto, { situacao }].filter((e) => Object.values(e).some((v) => v !== undefined));
  return situacaoAtual === 'estimado' ? etapas.reverse() : etapas;
}

/** Por que o campo está travado ('' = não está). */
export function motivoTrava(item, ed, campo) {
  if (ed[campo]) return '';
  const memoria = MEMORIAS[item.tipo_memoria];
  if (item.tem_dias && campo !== 'valor_unitario') return 'vem da aba Mão de obra (soma dos dias)';
  if (memoria && (campo === 'quantidade' || MEMORIA_COM_VALOR.has(item.tipo_memoria))) return `vem da memória ${memoria}`;
  return FECHADO.has(item.situacao) ? 'item aprovado: só gestor e planejamento alteram' : 'só produtores e gestão alteram';
}

/** Dias do item no cronograma: [{ fase, de, ate }] em dias relativos, na ordem das fases. */
export const resumoCronograma = (linhas) => ['montagem', 'operacao', 'desmontagem'].flatMap((fase) => {
  const dias = linhas.filter((l) => l.fase === fase && l.dia_relativo != null).map((l) => l.dia_relativo);
  return dias.length ? [{ fase, de: Math.min(...dias), ate: Math.max(...dias) }] : [];
});
