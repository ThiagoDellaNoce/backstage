// Contas da Planilha de trabalho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agrupar, copiaDoItem, editaveis, filtrar, lerCampo, precisaContrato, totalDe } from '../../telas/planilha-regras.js';

const i = (id, resto) => ({ id, categoria_id: 1, categoria_nome: 'A', categoria_ordem: 1, item_nome: `Item ${id}`, tipo_memoria: 'nenhuma', situacao: 'estimado', valor_total: 10, ordem: 0, ...resto });

test('o que dá para editar', () => {
  const e = (x, admin) => Object.entries(editaveis(i(1, x), admin)).filter(([, v]) => v).map(([k]) => k);
  assert.deepEqual(e({}), ['quantidade', 'frequencia', 'valor_unitario', 'situacao', 'remover']);
  assert.deepEqual(e({ tipo_memoria: 'barricada' }), ['frequencia', 'valor_unitario', 'situacao', 'remover']);
  assert.deepEqual(e({ tipo_memoria: 'piso_fechamento' }), ['situacao', 'remover']);
  assert.deepEqual(e({ tem_dias: true }), ['valor_unitario', 'situacao', 'remover']);
  assert.deepEqual(e({ situacao: 'aprovado' }), []);
  assert.equal(e({ situacao: 'aprovado' }, true).length, 5);
});
test('precisa de contrato', () => {
  const p = (x, evento = { exige_contratos: true }) => precisaContrato(i(1, { valor_total: 2000.01, ...x }), evento);
  assert.deepEqual([p({}), p({ valor_total: 2000 }), p({ situacao: 'cancelado' }), p({}, { exige_contratos: false })], [true, false, false, false]);
});
test('agrupa por categoria; sem ordem fica no fim, por nome; cancelado não soma', () => {
  const g = agrupar([i(1, { item_nome: 'Z' }), i(2, { item_nome: 'B' }), i(3, { ordem: 20 }), i(4, { ordem: 10, situacao: 'cancelado' }), i(5, { categoria_id: 2, categoria_nome: 'Antes', categoria_ordem: 0 })]);
  assert.deepEqual(g.map((x) => [x.nome, x.itens.map((y) => y.id), totalDe(x.itens)]), [['Antes', [5], 10], ['A', [4, 3, 2, 1], 30]]);
});
test('filtros juntos', () => {
  const l = [i(1, { descritivo: 'Calção' }), i(2, { categoria_id: 2 }), i(3, { situacao: 'orcado', fornecedor_nome: 'Calca' })];
  const f = (x) => filtrar(l, { categoria: '', situacoes: new Set(), busca: '', ...x }).map((y) => y.id);
  assert.deepEqual([f({}), f({ categoria: '2' }), f({ busca: ' calca' }), f({ situacoes: new Set(['orcado', 'aprovado']) })], [[1, 2, 3], [2], [1, 3], [3]]);
});
test('número digitado', () => {
  assert.deepEqual(['1.234,5', '', 'x', '-1', '0'].map((t) => lerCampo('frequencia', t)), [{ numero: 1234.5 }, { numero: 1 }, { problema: 'texto' }, { problema: 'negativo' }, { problema: 'zero' }]);
  assert.deepEqual(['', '0'].map((t) => lerCampo('quantidade', t)), [{ numero: 0 }, { numero: 0 }]);
});
test('cópia do item', () => {
  const item = i(1, { catalogo_item_id: 4, unidade: 'UND', ordem: 30, quantidade: 7, frequencia: 2, valor_unitario: 5, fornecedor_nome: 'F', responsavel_id: 'u' });
  const basico = { catalogo_item_id: 4, descritivo: '2ª', unidade: 'UND', ordem: 31, quantidade: 1 };
  assert.deepEqual(copiaDoItem(item, { descritivo: '2ª', copiar: false }), basico);
  assert.deepEqual(copiaDoItem(item, { descritivo: '2ª', copiar: true }), { ...basico, quantidade: 7, frequencia: 2, valor_unitario: 5, fornecedor_nome: 'F', responsavel_id: 'u' });
  assert.equal(copiaDoItem({ ...item, tipo_memoria: 'barricada', ordem: 0 }, { copiar: true }).quantidade, 0);
  assert.equal(copiaDoItem({ ...item, ordem: 0 }, { copiar: true }).ordem, 0);
});
