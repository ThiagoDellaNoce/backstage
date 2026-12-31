// Contas da Visão geral do evento.
import test from 'node:test';
import assert from 'node:assert/strict';
import { contratacao, fornecedoresSemCadastro, porCategoria, porResponsavel, proximosDias, somar } from '../../telas/evento-regras.js';

const i = (situacao, valor_total, resto) => ({ situacao, valor_total, responsavel_id: null, ...resto });

test('somas: cancelado não conta; fechado = de aprovado em diante', () => {
  const s = somar([i('estimado', 10), i('orcado', '20'), i('aprovado', 30, { valor_estimado: 35 }), i('concluido', 5), i('sem_valor', null), i('cancelado', 99)]);
  assert.deepEqual(s, { itens: 5, total: 65, orcado: 20, fechado: 35, aberto: 10, nEstimado: 1, nOrcado: 1, nFechado: 2, estimativa: 35, diferenca: -5 });
});
test('por categoria, na ordem delas', () => {
  const l = porCategoria([i('estimado', 1, { categoria_nome: 'B', categoria_ordem: 2 }), i('orcado', 2, { categoria_nome: 'A', categoria_ordem: 1 }), i('estimado', 3, { categoria_nome: 'B', categoria_ordem: 2 })]);
  assert.deepEqual(l.map((c) => [c.nome, c.itens, c.total]), [['A', 1, 2], ['B', 2, 4]]);
});
test('por responsável: maior valor primeiro, sem responsável no fim', () => {
  const l = porResponsavel([i('estimado', 100), i('estimado', 1, { responsavel_id: 'a' }), i('aprovado', 5, { responsavel_id: 'b' }), i('cancelado', 9, { responsavel_id: 'c' }), i('orcado', 0, { responsavel_id: 'x' })],
    [{ id: 'a', nome: 'Ana', papel: 'gestor' }, { id: 'b', nome: 'Bia' }]);
  assert.deepEqual(l.map((r) => [r.nome, r.total]), [['Bia', 5], ['Ana', 1], ['Usuário', 0], ['Sem responsável', 100]]);
});
test('contratados × a contratar', () => {
  const s = (...l) => l.map((x) => i(x));
  assert.deepEqual(contratacao(s('sem_valor', 'estimado', 'orcado', 'aprovado', 'contratado', 'pagamento_solicitado', 'concluido', 'cancelado')), { contratados: 3, aContratar: 4, total: 7, pct: 43 });
  assert.deepEqual(contratacao([]), { contratados: 0, aContratar: 0, total: 0, pct: 0 });
});
test('fornecedores sem cadastro: mesmo nome junto, em ordem', () => {
  const f = (fornecedor_nome, item_nome, fornecedor_sem_cadastro = true) => ({ fornecedor_nome, item_nome, fornecedor_sem_cadastro });
  assert.deepEqual(fornecedoresSemCadastro([f('Zé', 'a'), f('Bar', 'b'), f('zé ', 'c'), f('Ok', 'd', false)]), [{ nome: 'Bar', itens: ['b'] }, { nome: 'Zé', itens: ['a', 'c'] }]);
});
test('agenda de 3 dias: cronograma por fase, depois os marcos', () => {
  const c = (titulo, periodo, data = '2026-12-02') => ({ titulo, periodo, data, fase: 'montagem' });
  const dias = proximosDias('2026-12-13', [c('Tenda', 'tarde'), c('Tenda', 'manha'), c('Palco', 'tarde'), c('Fora', 'tarde', '2026-12-09')],
    [{ tipo: 'documento', titulo: 'Alvará', dia_relativo: -11, horario: null }], '2026-12-01');
  assert.deepEqual(dias.map((d) => [d.data, d.dia]), [['2026-12-01', -12], ['2026-12-02', -11], ['2026-12-03', -10]]);
  assert.deepEqual(dias[1].itens, ['Montagem: Tenda, Palco · manhã, tarde', 'Prazo: Alvará']);
});
