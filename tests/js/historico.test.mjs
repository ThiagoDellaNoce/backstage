// Regras do Histórico (telas/historico-regras.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agrupar, contarTabelas, filtrar, mudancas, nomes, porDia, porUsuario } from '../../telas/historico-regras.js';

const r = (id, tabela, acao, extra = {}) => ({ id, tabela, registro_id: String(id), acao, antes: null, depois: null, usuario_id: 'u1', evento_id: 1, em: '2026-12-01T12:00:00Z', ...extra });
const semNomes = { usuarios: [{ id: 'u1', nome: 'Ana' }], eventos: [{ id: 1, nome: 'Festa' }], catalogo: [{ id: 4, nome: 'Palco' }], tipos: [] };

test('mudancas: só edição, sem campos automáticos', () => {
  assert.deepEqual(mudancas(r(1, 'x', 'INSERT', { depois: { a: 1 } })), []);
  assert.deepEqual(mudancas(r(1, 'x', 'UPDATE', { antes: { a: 1, b: 2, atualizado_em: 1 }, depois: { a: 1, b: 3, atualizado_em: 2 } })), [{ campo: 'b', de: 2, para: 3 }]);
});

test('agrupar: leva para o evento só o que é da mesma transação e ação, sem mexer na lista original', () => {
  const lista = [r(1, 'eventos', 'INSERT'), r(2, 'setores', 'INSERT'), r(3, 'setores', 'INSERT', { em: '2026-12-01T13:00:00Z' }), r(4, 'setores', 'DELETE'), r(5, 'eventos', 'UPDATE')];
  const g = agrupar(lista);
  assert.deepEqual(g.map((x) => [x.id, x.juntos.map((j) => j.id)]), [[1, [2]], [3, []], [4, []], [5, []]]);
  assert.equal(lista.length, 5);
  assert.equal('juntos' in lista[0], false);
  assert.deepEqual(contarTabelas([r(1, 'setores'), r(2, 'setores'), r(3, 'nova')]), [['Setor', 2], ['nova', 1]]);
});

test('nomes: evento apagado, pessoa removida e descrições', () => {
  const n = nomes({ ...semNomes, registros: [r(1, 'eventos', 'DELETE', { registro_id: '9', antes: { nome: 'Velha' } })] });
  assert.equal(n.evento(9), 'Velha (excluído)');
  assert.equal(n.evento(8), 'Evento 8 (excluído)');
  assert.equal(n.evento(null), '—');
  assert.equal(n.usuario('outro'), 'Usuário removido');
  assert.equal(n.usuario(null), 'Sistema / SQL');
  assert.equal(n.descricao(r(1, 'planilha_itens', 'INSERT', { depois: { catalogo_item_id: 4 } })), 'Palco');
  assert.equal(n.descricao(r(1, 'mao_obra_dias', 'INSERT', { depois: { dia_relativo: 1, quantidade: 1 } })), 'D+1 · 1 pessoa');
  assert.equal(n.descricao(r(1, 'evento_modulos', 'UPDATE', { depois: { modulo: 'cronograma', ativo: false } })), 'Cronograma (desligada)');
});

test('filtrar junta os filtros e busca pelos nomes', () => {
  const lista = [r(1, 'setores', 'INSERT', { depois: { nome: 'VIP' } }), r(2, 'planilha_itens', 'UPDATE', { usuario_id: null })];
  const n = nomes({ ...semNomes, registros: lista });
  const f = (x) => filtrar(lista, { usuario: '', acao: '', area: '', evento: '', busca: '', ...x }, n).map((y) => y.id);
  assert.deepEqual(f({}), [1, 2]);
  assert.deepEqual(f({ busca: ' ana ' }), [1]);
  assert.deepEqual(f({ area: 'Planilha', acao: 'UPDATE', evento: '1' }), [2]);
  assert.deepEqual(f({ usuario: 'u1', acao: 'UPDATE' }), []);
});

test('gráficos: por pessoa e por dia', () => {
  const lista = [r(1, 'x', 'INSERT', { usuario_id: null }), r(2, 'x', 'UPDATE'), r(3, 'x', 'DELETE', { em: '2026-11-20T12:00:00Z' })];
  assert.deepEqual(porUsuario(lista).map((x) => [x.id, x.total]), [['u1', 2], ['', 1]]);
  assert.equal(porDia([], null, '2026-12-01').length, 7);
  const dias = porDia(lista, null, '2026-12-01');
  assert.equal(dias.length, 12);
  assert.deepEqual([dias[0].DELETE, dias.at(-1).total], [1, 2]);
  assert.equal(porDia(lista, 1, '2026-12-01')[0].total, 2);
});
