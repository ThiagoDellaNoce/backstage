import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escalaLista, encolherAteCaber, ALTURA_ITEM, ALTURA_GRUPO } from '../../app/js/frete-imagem-calc.js';

const itens = (n) => Array.from({ length: n }, () => ({ tipo: 'item' }));
const soma = (a) => a.reduce((s, x) => s + x, 0);

test('escalaLista: a lista do CIA (3 grupos + 14 itens) cabe e ocupa a altura toda', () => {
  const linhas = [{ tipo: 'grupo' }, ...itens(6), { tipo: 'grupo' }, ...itens(4), { tipo: 'grupo' }, ...itens(4)];
  const r = escalaLista(linhas, 1500);
  assert.ok(r.k >= 0.6 && r.k <= 1.22, `k = ${r.k}`);
  assert.ok(Math.abs(soma(r.alturas) - 1500) < 1);
  // item cresce mais que grupo na sobra (peso 2 × 1,3)
  assert.ok(r.alturas[1] - ALTURA_ITEM * r.k > r.alturas[0] - ALTURA_GRUPO * r.k);
});

test('escalaLista: muitos itens encolhem até 0,6 (e não passam disso)', () => {
  const r = escalaLista(itens(60), 1500);
  assert.equal(r.k, 0.6);
  assert.equal(r.alturas[0], ALTURA_ITEM * 0.6);
});

test('escalaLista: poucos itens crescem até 1,22', () => {
  assert.equal(escalaLista(itens(3), 1500).k, 1.22);
  assert.deepEqual(escalaLista([], 1500), { k: 1, alturas: [] });
});

test('encolherAteCaber: nome longo encolhe só o necessário, com mínimo de 30 px', () => {
  const medir = (t) => t * 20;               // largura = 20 × tamanho da letra
  assert.equal(encolherAteCaber(medir, 62, 2000), 62);   // cabe: não mexe
  assert.equal(encolherAteCaber(medir, 62, 1000), 50);   // 50 × 20 = 1000
  assert.equal(encolherAteCaber(medir, 62, 100), 30);    // mínimo
});
