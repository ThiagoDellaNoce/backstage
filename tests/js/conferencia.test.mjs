// Contas da Conferência em campo (UC25): fase de hoje, ordem dos itens, conforme ou divergente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { conforme, divergente, faseDeHoje, grupos, progresso, recebido, visiveis } from '../../telas/conferencia-regras.js';

const EV = { data_evento: '2026-12-13', data_fim: null };
const item = (id, campos) => ({ id, item_nome: `Item ${id}`, situacao: 'aprovado', quantidade_final: 10, atracao_id: null, categoria_ordem: 1, ordem: id, ...campos });

test('abre na fase de hoje', () => {
  assert.equal(faseDeHoje(EV, '2026-12-01'), 'montagem');
  assert.equal(faseDeHoje(EV, '2026-12-12'), 'montagem');
  assert.equal(faseDeHoje(EV, '2026-12-13'), 'operacao');
  assert.equal(faseDeHoje(EV, '2026-12-14'), 'desmontagem');
  assert.equal(faseDeHoje({ ...EV, data_fim: '2026-12-15' }, '2026-12-15'), 'operacao');
});

test('mostra os itens fechados; os outros só a pedido ou se já foram conferidos', () => {
  const itens = [item(1), item(2, { situacao: 'orcado' }), item(3, { situacao: 'cancelado' }), item(4, { atracao_id: 9 }), item(5, { situacao: 'estimado' }), item(6, { situacao: 'concluido' })];
  const ids = (todos, conf = new Map()) => visiveis(itens, conf, todos).map((i) => i.id);
  assert.deepEqual(ids(false), [1, 6]);
  assert.deepEqual(ids(true), [1, 2, 5, 6]);
  assert.deepEqual(ids(false, new Map([[2, { status: 'divergente' }], [5, { status: 'a_conferir' }]])), [1, 2, 6]);
});

test('ordem: hoje, dias que passaram, próximos e sem dia no cronograma', () => {
  const itens = [item(1), item(2), item(3), item(4), item(5), item(6)];
  const dias = [[2, 'montagem', -3], [2, 'montagem', -2], [3, 'montagem', -5], [4, 'montagem', -1], [5, 'montagem', -2], [6, 'operacao', 0], [null, 'montagem', -2]]
    .map(([planilha_item_id, fase, dia_relativo]) => ({ planilha_item_id, fase, dia_relativo }));
  assert.deepEqual(grupos(itens, dias, 'montagem', -2).map((g) => [g.titulo, g.itens.map((i) => i.id)]),
    [['Hoje, D-2', [2, 5]], ['D-5', [3]], ['D-1', [4]], ['Sem dia no cronograma', [1, 6]]]);
  assert.deepEqual(grupos([item(1)], [], 'montagem', -2).map((g) => g.titulo), ['']);   // nada marcado: sem título
});

test('dentro do dia, na ordem da planilha', () => {
  const itens = [item(1, { categoria_ordem: 2 }), item(2, { ordem: 8 }), item(3, { ordem: 7 })];
  assert.deepEqual(grupos(itens, [], 'montagem', 0)[0].itens.map((i) => i.id), [3, 2, 1]);
});

test('conforme: um toque preenche a quantidade contratada', () => {
  assert.deepEqual(conforme(item(1)), { status: 'conforme', qtd_contratada: 10, qtd_recebida: 10, observacao: null });
  assert.deepEqual(conforme(item(1, { quantidade_final: null })), { status: 'conforme', qtd_contratada: null, qtd_recebida: null, observacao: null });
});

test('número digitado: igual é conforme, diferente é divergente, vazio volta a conferir', () => {
  assert.deepEqual(recebido(item(1), '10'), conforme(item(1)));
  assert.deepEqual(recebido(item(1), '8,5'), { status: 'divergente', qtd_contratada: 10, qtd_recebida: 8.5 });
  assert.deepEqual(recebido(item(1), '0'), { status: 'divergente', qtd_contratada: 10, qtd_recebida: 0 });
  assert.deepEqual(recebido(item(1), ' '), { status: 'a_conferir', qtd_contratada: null, qtd_recebida: null, observacao: null });
  for (const ruim of ['abc', '-2']) assert.equal(recebido(item(1), ruim), null);
});

test('divergente sem mexer na quantidade: guarda o contratado de agora', () => {
  assert.deepEqual(divergente(item(1)), { status: 'divergente', qtd_contratada: 10 });
});

test('progresso: conferidos, divergências e porcentagem', () => {
  const conf = new Map([[1, { status: 'conforme' }], [2, { status: 'divergente' }], [3, { status: 'a_conferir' }], [9, { status: 'divergente' }]]);
  assert.deepEqual(progresso([item(1), item(2), item(3), item(4)], conf), { total: 4, feitos: 2, divergencias: 1, porcento: 50 });
  assert.deepEqual(progresso([], conf), { total: 0, feitos: 0, divergencias: 0, porcento: 0 });
});
