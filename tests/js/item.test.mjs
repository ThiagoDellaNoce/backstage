// Contas do Detalhe do item: o que mudou, em que ordem se grava, por que um campo está travado e os dias no cronograma.
import test from 'node:test';
import assert from 'node:assert/strict';
import { camposDoItem, emEtapas, motivoTrava, mudancas, resumoCronograma } from '../../telas/item-regras.js';

const item = { descritivo: 'UTI', fornecedor_nome: null, observacao: null, responsavel_id: null, situacao: 'estimado', status_producao: 'pendente', unidade: 'UND',
  quantidade: 2, quantidade_final: 2, frequencia: 1, valor_unitario: 750, tipo_memoria: 'nenhuma' };
const livre = { quantidade: true, frequencia: true, valor_unitario: true };
const mudou = (v, i = item, ed = livre) => mudancas(i, { ...camposDoItem(i), ...v }, ed);

test('só o que mudou, sem espaços nas pontas', () => {
  assert.deepEqual(mudou({}), {});
  assert.deepEqual(mudou({ descritivo: ' UTI ' }), {});
  assert.deepEqual(mudou({ descritivo: '', fornecedor_nome: ' A ', responsavel_id: 'u1' }), { descritivo: null, fornecedor_nome: 'A', responsavel_id: 'u1' });
  assert.deepEqual(mudou({ quantidade: '1.234,5', valor_unitario: '' }), { quantidade: 1234.5, valor_unitario: 0 });
  assert.deepEqual(mudou({ frequencia: '' }), {});   // vazio = 1 diária
});
test('campo travado não entra', () => assert.deepEqual(mudou({ quantidade: '9' }, item, { ...livre, quantidade: false }), {}));
test('números errados', () => {
  assert.match(mudou({ quantidade: 'x' }).erro, /^Quantidade: use só números/);
  assert.equal(mudou({ valor_unitario: '-1' }).erro, 'Valores não podem ser negativos.');
  assert.equal(mudou({ frequencia: '0' }).erro, 'A frequência precisa ser maior que zero.');
});
test('memória que calcula o valor: o campo do valor unitário fica vazio', () => assert.equal(camposDoItem({ ...item, tipo_memoria: 'piso_fechamento' }).valor_unitario, ''));

test('ordem: saindo de Estimado a situação vai antes; nos outros casos, depois', () => {
  assert.deepEqual(emEtapas({ situacao: 'orcado', quantidade: 3 }, 'estimado'), [{ situacao: 'orcado' }, { quantidade: 3 }]);
  assert.deepEqual(emEtapas({ situacao: 'aprovado', quantidade: 3 }, 'orcado'), [{ quantidade: 3 }, { situacao: 'aprovado' }]);
  assert.deepEqual(emEtapas({ situacao: 'aprovado' }, 'orcado'), [{ situacao: 'aprovado' }]);
  assert.deepEqual(emEtapas({ quantidade: 3 }, 'orcado'), [{ quantidade: 3 }]);
});

test('por que o campo está travado', () => {
  const nada = {};
  assert.equal(motivoTrava(item, livre, 'quantidade'), '');
  assert.equal(motivoTrava({ ...item, tem_dias: 2 }, nada, 'quantidade'), 'vem da aba Mão de obra (soma dos dias)');
  assert.equal(motivoTrava({ ...item, tipo_memoria: 'piso_fechamento' }, nada, 'valor_unitario'), 'vem da memória Piso e fechamentos');
  assert.equal(motivoTrava({ ...item, tipo_memoria: 'barricada', situacao: 'aprovado' }, nada, 'valor_unitario'), 'item aprovado: só gestor e planejamento alteram');
  assert.equal(motivoTrava(item, nada, 'frequencia'), 'só produtores e gestão alteram');
});

test('dias no cronograma por fase', () => {
  const l = (dia_relativo, fase) => ({ dia_relativo, fase });
  assert.deepEqual(resumoCronograma([l(1, 'desmontagem'), l(-3, 'montagem'), l(-5, 'montagem'), l(0, null)]),
    [{ fase: 'montagem', de: -5, ate: -3 }, { fase: 'desmontagem', de: 1, ate: 1 }]);
});
