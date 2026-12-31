import test from 'node:test';
import assert from 'node:assert/strict';
import { diasDaGrade, faseSeguinte, marcosPorPeriodo, resumoMemoria, rotuloDoDia, tarefaDaAtividade } from '../../telas/cronograma-regras.js';

test('fase seguinte: vazio → M → O → D → vazio', () => {
  assert.deepEqual([undefined, 'montagem', 'operacao', 'desmontagem'].map(faseSeguinte), ['montagem', 'operacao', 'desmontagem', null]);
});

test('dias da grade: D-7 ao fim + 2, estica para caber o que existe, até 60 dias', () => {
  assert.deepEqual(diasDaGrade(0, []), [-7, 2]);
  assert.deepEqual(diasDaGrade(1, [-3, 0]), [-7, 3]);
  assert.deepEqual(diasDaGrade(0, [-15, 9]), [-15, 9]);
  assert.deepEqual(diasDaGrade(0, [-90, 200]), [-7, 2]);
});

test('nome do dia: EVENTO, EVENTO 1, 2… e D-x', () => {
  assert.deepEqual([-1, 0, 1].map((d) => rotuloDoDia(d, 0)), ['D-1', 'EVENTO', 'D+1']);
  assert.deepEqual([0, 1, 2].map((d) => rotuloDoDia(d, 1)), ['EVENTO 1', 'EVENTO 2', 'D+2']);
});

test('marcos caem no período do horário; sem horário, de manhã; sem dia não entram', () => {
  const m = (tipo, titulo, dia_relativo, horario = null) => ({ tipo, titulo, dia_relativo, horario });
  const r = marcosPorPeriodo([m('documento', 'AVCB', -5), m('show', 'A', 0, '2026-12-13T18:00'), m('show', 'B', 0, '2026-12-13T22:30'), m('passagem_som', 'A', 0, '2026-12-13T12:00'), m('show', 'C', null)]);
  assert.deepEqual([...r], [
    ['-5|manha', { simbolos: '◆', texto: 'Prazo de documento: AVCB' }],
    ['0|noite', { simbolos: '★', texto: 'Show: A (18:00)\nShow: B (22:30)' }],
    ['0|tarde', { simbolos: '♪', texto: 'Passagem de som: A (12:00)' }],
  ]);
});

test('linha da memória em uma frase, sem repetir', () => {
  assert.equal(resumoMemoria('gradil_tenda', { id: 1, item: 'tenda', posicionamento: 'Bilheteria', quantidade: 2 }), 'Tenda · Bilheteria · 2 un.');
  assert.equal(resumoMemoria('gradil_tenda', { id: 1, item: 'tenda', posicionamento: ' ', quantidade: 1 }), 'Tenda');
  assert.equal(resumoMemoria('gradil_tenda', { id: 7 }), 'Linha 7');
});

test('tarefa da atividade: a aberta; sem ela, a última concluída', () => {
  const t = (id, status, cronograma_linha_id = 1) => ({ id, status, cronograma_linha_id });
  assert.equal(tarefaDaAtividade([t(1, 'concluida'), t(2, 'aberta'), t(3, 'aberta', 2)], 1).id, 2);
  assert.equal(tarefaDaAtividade([t(1, 'concluida'), t(2, 'concluida')], 1).id, 2);
  assert.equal(tarefaDaAtividade([t(3, 'aberta', 2)], 1), undefined);
});
