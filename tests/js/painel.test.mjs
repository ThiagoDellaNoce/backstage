// Contas do Painel: frase do dia, semana, pontos de atenção, filtros das tarefas e o que o Vigia destaca.
import test from 'node:test';
import assert from 'node:assert/strict';
import { eventosDaSemana, fraseDoDia, pontosDeAtencao, prioridadesDosFatos, semana } from '../../telas/painel-regras.js';

test('frase do dia: a mesma o dia todo, muda no seguinte e dá a volta', () => {
  const frases = [{ id: 2, texto: 'b' }, { id: 1, texto: 'a' }];
  const dias = ['2026-12-01', '2026-12-02', '2026-12-03'].map((d) => fraseDoDia(frases, d));
  assert.notEqual(dias[0], dias[1]);
  assert.equal(dias[0], dias[2]);
  assert.equal(fraseDoDia([], '2026-12-01'), null);
});

test('semana vai de segunda a domingo', () => {
  for (const d of ['2026-11-30', '2026-12-03', '2026-12-06']) assert.deepEqual(semana(d), { inicio: '2026-11-30', fim: '2026-12-06' });
});

test('eventos da semana: conta o que tem ao menos um dia nela e está ativo', () => {
  const e = (id, data_evento, data_fim, status = 'montagem') => ({ id, data_evento, data_fim, status });
  const lista = [e(1, '2026-11-20', '2026-11-30'), e(2, '2026-12-06', null), e(3, '2026-12-07', null), e(4, '2026-12-01', null, 'encerrado')];
  assert.deepEqual(eventosDaSemana(lista, '2026-12-01').map((x) => x.id), [1, 2]);
});

test('documentos: indeferido e atrasado primeiro; longe do prazo ou sem prazo não entra', () => {
  const eventos = [{ id: 1, nome: 'Festa', data_evento: '2026-12-10' }];
  const d = (status, prazo_dia_relativo, descricao) => ({ evento_id: 1, status, prazo_dia_relativo, descricao });
  const pontos = pontosDeAtencao({ eventos, cronogramaHoje: [], documentos: [
    d('pendente', -4, 'em 5'), d('pendente', -3, 'em 6'), d('pendente', null, 'sem prazo'), d('pendente', -10, 'venceu'), d('indeferido', null, 'negado'), { ...d('indeferido'), evento_id: 9 },
  ] }, '2026-12-01');
  assert.deepEqual(pontos.map((p) => [p.selo, p.texto]), [
    ['Indeferido', 'negado · Festa'], ['Atrasado', 'venceu · Festa · prazo D-10 (30/11)'], ['Vence em 5d', 'em 5 · Festa · 06/12'],
  ]);
});

test('Vigia sem IA: urgentes primeiro, depois o evento mais próximo, no máximo seis', () => {
  const f = (gravidade, texto) => ({ gravidade, texto });
  const fatos = { eventos: [
    { id: 1, nome: 'Longe', dias_para_evento: 20, fatos: [f('alta', 'a'), f('info', 'i')] },
    { id: 2, nome: 'Perto', dias_para_evento: 2, fatos: [f('media', 'm'), f('alta', 'b')] },
  ] };
  assert.deepEqual(prioridadesDosFatos(fatos).map((p) => p.texto), ['Perto: b', 'Longe: a', 'Perto: m', 'Longe: i']);
  assert.equal(prioridadesDosFatos(fatos, 2).length, 2);
  assert.deepEqual(prioridadesDosFatos(null), []);
});
