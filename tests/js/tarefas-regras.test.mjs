// Desempenho das tarefas: a mesma conta vale para o Desempenho, o Controle de tarefas e os Relatórios.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { desempenhoDe, produtorDe, nomeProdutor, somarTarefas } from '../../app/js/tarefas-regras.js';
import { resumoEvento } from '../../telas/relatorio-regras.js';

process.env.TZ = 'America/Sao_Paulo';
const HOJE = '2026-12-20';
const feita = (extra) => ({ status: 'concluida', prazo: '2026-12-10', criado_em: '2026-12-01T10:00:00Z', concluida_em: '2026-12-03T10:00:00Z', ...extra });
const aberta = (prazo) => ({ status: 'aberta', prazo });

test('situação da tarefa quanto ao prazo', () => {
  assert.equal(desempenhoDe(feita(), HOJE), 'no_prazo');
  assert.equal(desempenhoDe(feita({ concluida_em: '2026-12-11T10:00:00-03:00' }), HOJE), 'com_atraso');
  assert.equal(desempenhoDe(aberta(HOJE), HOJE), 'em_dia');
  assert.equal(desempenhoDe(aberta('2026-12-19'), HOJE), 'atrasada');
  assert.equal(desempenhoDe({ status: 'cancelada' }, HOJE), null);
});

test('concluída às 22h do último dia (já é o dia seguinte em Londres) está no prazo, também no relatório', () => {
  const t = feita({ concluida_em: '2026-12-11T01:00:00Z' });
  assert.equal(desempenhoDe(t, HOJE), 'no_prazo');
  assert.equal(resumoEvento({ tarefas: [t] }, 'fechado', HOJE).tarefas.noPrazoPct, 100);
});

test('a quem a tarefa conta', () => {
  assert.equal(produtorDe({ tipo: 'aprovar', status: 'aberta', responsavel_id: 'a' }), 'gestao');
  assert.equal(produtorDe({ tipo: 'aprovar', status: 'concluida', concluida_por: 'b' }), 'b');
  assert.equal(produtorDe({ tipo: 'negociar', responsavel_id: 'a' }), 'a');
  assert.equal(produtorDe({ tipo: 'manual' }), '');
  assert.equal(produtorDe({ tipo: 'manual', mao_obra_data: '2026-12-02' }), 'planejamento');
  assert.equal(nomeProdutor('a', [{ id: 'a', nome: 'Ana' }]), 'Ana');
  assert.equal(nomeProdutor('x', []), 'Usuário removido');
  assert.equal(nomeProdutor('', []), 'Sem responsável');
});

test('soma: canceladas fora; aberta no prazo não pesa no %; média da criação à conclusão', () => {
  const x = somarTarefas([feita(), feita({ concluida_em: '2026-12-11T10:00:00Z' }), aberta('2026-12-01'), aberta('2026-12-30'), { status: 'cancelada' }], HOJE);
  assert.deepEqual([x.total, x.no_prazo, x.com_atraso, x.atrasada, x.em_dia, x.pct, x.media], [4, 1, 1, 1, 1, 33, 6]);
  const nada = somarTarefas([], HOJE);
  assert.deepEqual([nada.total, nada.pct, nada.media], [0, null, null]);
});
