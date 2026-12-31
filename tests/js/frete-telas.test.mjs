// Contas da tela Lista de frete: de que depósito sai, o que falta e a ordem que se grava.
import test from 'node:test';
import assert from 'node:assert/strict';
import { depositosDoItem, melhorDeposito, ordemDoGrupo, podeUsar, proximaOrdem, resumoDaLista } from '../../telas/frete-regras.js';

const base = { depositos: [{ id: 1, ativo: true }, { id: 2, ativo: true }, { id: 3, ativo: false }, { id: 4, ativo: true }],
  porDeposito: [{ item_id: 9, deposito_id: 1, qtd: 10, disponivel: 2 }, { item_id: 9, deposito_id: 2, qtd: 5, disponivel: 5 }, { item_id: 9, deposito_id: 3, qtd: 50, disponivel: 50 }, { item_id: 8, deposito_id: 4, qtd: 0, guardado: true }] };

test('melhor depósito: o ativo com mais disponível; item sem lugar usa o primeiro ativo', () => {
  assert.equal(melhorDeposito(base, 9), 2);
  assert.equal(melhorDeposito(base, 77), 1);
});

test('depósitos do item: os que têm ou guardam, e o que a linha já usa', () => {
  assert.deepEqual(depositosDoItem(base, 9).map((d) => d.id), [1, 2]);
  assert.deepEqual(depositosDoItem(base, 9, 3).map((d) => d.id), [1, 2, 3]);
  assert.deepEqual(depositosDoItem(base, 8).map((d) => d.id), [4]);
});

test('a linha pode usar o disponível mais o que ela mesma reservou', () => {
  assert.equal(podeUsar(base, { estoque_item_id: 9, deposito_id: 1, reservado: 3 }), 5);
  assert.equal(podeUsar(base, { estoque_item_id: 9, deposito_id: 4, reservado: 0 }), 0);
});

test('ordem: o novo vai para o fim do grupo, e só grava o que mudou', () => {
  const linhas = [{ id: 1, grupo_id: 5, ordem: 1 }, { id: 2, grupo_id: 5, ordem: 2 }, { id: 3, grupo_id: null, ordem: 9 }];
  assert.equal(proximaOrdem(linhas, 5), 3);
  assert.equal(proximaOrdem(linhas, null), 10);
  assert.equal(proximaOrdem(linhas, 6), 1);
  assert.deepEqual(ordemDoGrupo([1, 3, 2], 5, linhas), [{ id: 3, grupo_id: 5, ordem: 2 }, { id: 2, grupo_id: 5, ordem: 3 }]);
});

test('resumo da lista', () => {
  const l = (x) => ({ estoque_item_id: 1, quantidade: 5, saiu: 0, reservado: 0, fora: 0, ...x });
  const r = resumoDaLista([l({ reservado: 5, alterado_em: '1' }), l({ saiu: 5, fora: '2', alterado_em: '3' }), l({ estoque_item_id: null, alterado_em: '2' })]);
  assert.deepEqual([r.doEstoque, r.avulsos, r.reservadas, r.fora, r.pendentes, r.ultima.alterado_em], [2, 1, 5, 2, 1, '3']);
});
