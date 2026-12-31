// Ordem manual das linhas de uma tabela (contas; o arrastar fica em arrastar.jsx).

/** Põe `id` antes ou depois do `alvo`. Se nada muda, devolve a mesma lista. */
export function mover(ids, id, alvo, depois) {
  if (id === alvo) return ids;
  const novos = ids.filter((x) => x !== id);
  novos.splice(novos.indexOf(alvo) + (depois ? 1 : 0), 0, id);
  return novos.every((x, i) => x === ids[i]) ? ids : novos;
}

/** O que gravar para a ordem ficar como em `ids`: [{ id, ordem }], de 10 em 10, só o que mudou. */
export const novaOrdem = (ids, itens) => ids.map((id, i) => ({ id, ordem: (i + 1) * 10 }))
  .filter((n) => itens.find((x) => x.id === n.id).ordem !== n.ordem);
