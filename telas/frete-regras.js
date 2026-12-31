// Contas da tela Lista de frete (sem acesso ao banco nem à tela). As de saída, retorno, folha e imagem ficam em app/js/estoque-regras.js.
import { N, somar } from './estoque-regras.js';

export const FILTROS = {
  tudo: { nome: 'Mostrar tudo', f: () => true },
  estoque: { nome: 'Só do estoque', f: (l) => !!l.estoque_item_id },
  avulsos: { nome: 'Só avulsos', f: (l) => !l.estoque_item_id },
  separar: { nome: 'Falta separar', f: (l) => !l.separado },
};

const lugar = ({ porDeposito }, itemId, depositoId) => porDeposito.find((p) => p.item_id === itemId && p.deposito_id === depositoId);
export const disponivelEm = (base, itemId, depositoId) => N(lugar(base, itemId, depositoId)?.disponivel);
/** O que esta linha pode usar do depósito dela: o disponível mais o que ela mesma já reservou. */
export const podeUsar = (base, l) => disponivelEm(base, l.estoque_item_id, l.deposito_id) + N(l.reservado);

/** Depósitos de onde o item pode sair: os ativos que têm ou guardam o item, e o `atual`. */
export const depositosDoItem = (base, itemId, atual) => base.depositos.filter((d) => {
  const p = lugar(base, itemId, d.id);
  return d.id === atual || (d.ativo && p && (N(p.qtd) > 0 || p.guardado));
});

/** Depósito sugerido para um item novo: o ativo com mais disponível. */
export function melhorDeposito(base, itemId) {
  const ativos = base.depositos.filter((d) => d.ativo);
  const lugares = base.porDeposito.filter((p) => p.item_id === itemId && ativos.some((d) => d.id === p.deposito_id))
    .sort((a, b) => N(b.disponivel) - N(a.disponivel) || N(b.qtd) - N(a.qtd));
  return lugares[0]?.deposito_id ?? ativos[0]?.id;
}

export const proximaOrdem = (linhas, grupoId) => Math.max(0, ...linhas.filter((l) => (l.grupo_id ?? null) === (grupoId ?? null)).map((l) => l.ordem)) + 1;
/** O que gravar para o grupo ficar na ordem de `ids`: [{ id, grupo_id, ordem }], só o que mudou. */
export const ordemDoGrupo = (ids, grupoId, linhas) => ids.map((id, i) => ({ id, grupo_id: grupoId, ordem: i + 1 }))
  .filter((n) => { const l = linhas.find((x) => x.id === n.id); return (l.grupo_id ?? null) !== grupoId || l.ordem !== n.ordem; });

export function resumoDaLista(linhas) {
  const doEstoque = linhas.filter((l) => l.estoque_item_id);
  return {
    doEstoque: doEstoque.length, avulsos: linhas.length - doEstoque.length,
    reservadas: somar(doEstoque, (l) => l.reservado), fora: somar(doEstoque, (l) => l.fora),
    pendentes: doEstoque.filter((l) => N(l.quantidade) > N(l.saiu)).length,
    ultima: [...linhas].sort((a, b) => String(b.alterado_em).localeCompare(String(a.alterado_em)))[0],
  };
}
