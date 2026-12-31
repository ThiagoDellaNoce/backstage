// Peças de lista usadas pelas telas em React: busca, plural e mudança de ordem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combina, plural } from '../../telas/comum/texto.js';
import { mover, novaOrdem } from '../../telas/comum/ordem.js';

test('busca ignora acento, maiúscula, espaço em volta e campo vazio', () => {
  assert.ok(combina(' ATELIE ', ['Ateliê Cenário', null]));
  assert.ok(combina('uberaba', ['X', 'Uberaba']));
  assert.ok(combina('', [null]));
  assert.ok(!combina('null', [null, 'X']));
});

test('plural', () => {
  assert.equal(plural(1, 'item', 'itens'), '1 item');
  assert.equal(plural(0, 'item', 'itens'), '0 itens');
});

test('mover põe antes ou depois do alvo e, sem mudança, devolve a mesma lista', () => {
  const ids = [1, 2, 3, 4];
  assert.deepEqual(mover(ids, 4, 1, false), [4, 1, 2, 3]);
  assert.deepEqual(mover(ids, 1, 3, true), [2, 3, 1, 4]);
  assert.equal(mover(ids, 2, 1, true), ids);
  assert.equal(mover(ids, 2, 2, true), ids);
});

test('nova ordem: de 10 em 10, só o que mudou', () => {
  const itens = [{ id: 1, ordem: 10 }, { id: 2, ordem: 20 }, { id: 3, ordem: 0 }];
  assert.deepEqual(novaOrdem([1, 3, 2], itens), [{ id: 3, ordem: 20 }, { id: 2, ordem: 30 }]);
  assert.deepEqual(novaOrdem([1, 2], itens), []);
});
