import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { QUADROS, lerPessoas, diarias, valorFinal, totais, periodo, diaDaGrade } from '../../telas/mao-de-obra-regras.js';

const linha = (dias, mais = {}) => ({ valor_unitario: 180, quantidade: 0, frequencia: 1, situacao: 'estimado', dias: new Map(dias), ...mais });

test('valor final = soma dos dias × unitário', () => {
  const l = linha([[-3, 7], [-2, 5]]);
  assert.equal(diarias(l.dias), 12);
  assert.equal(valorFinal(l), 2160);
  assert.equal(valorFinal(linha([[-3, 7]], { quantidade: 50, frequencia: 3 })), 1260, 'com dias, o digitado não entra');
  assert.equal(valorFinal(linha([], { quantidade: 4, frequencia: 2 })), 1440, 'sem dias, vale o digitado na planilha');
});

test('totais do quadro: por dia, e cancelado não soma', () => {
  const t = totais([linha([[-3, 7]]), linha([[-3, 2], [0, 4]], { valor_unitario: 100 }), linha([[-3, 99]], { situacao: 'cancelado' })]);
  assert.deepEqual([t.diarias, t.valor, t.porDia.get(-3), t.porDia.get(0)], [13, 1860, 9, 4]);
});

test('célula: vazio e 0 apagam; só inteiro', () => {
  assert.deepEqual(['', ' 0 ', '7', '12'].map(lerPessoas), [0, 0, 7, 12]);
  for (const x of ['7,5', '-1', 'sete']) assert.ok(Number.isNaN(lerPessoas(x)), x);
});

test('período: D-7 até fim + 3, esticado pelo que já foi marcado', () => {
  assert.deepEqual(periodo({ data_evento: '2027-01-10' }, []), { de: -7, ate: 3, duracao: 0 });
  assert.deepEqual(periodo({ data_evento: '2027-01-10', data_fim: '2027-01-12' }, [linha([[-9, 1]])]), { de: -9, ate: 5, duracao: 2 });
});

test('os quadros da tela são os do banco', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/20261228000000_mao_de_obra.sql', import.meta.url), 'utf8');
  for (const q of QUADROS) assert.ok(sql.includes(`('${q.id}', '${q.nome}')`), q.id);
});

test('dia da grade: nome, data e realce do evento e de hoje', () => {
  const ev = { data_evento: '2027-01-10' };
  assert.deepEqual(diaDaGrade(ev, -2, 0, '2027-01-08'), { d: -2, nome: 'D-2', data: '08/01', classe: ' hoje' });
  assert.deepEqual(diaDaGrade(ev, 0, 0, '2027-01-01'), { d: 0, nome: 'EV', data: '10/01', classe: ' ev' });
  assert.equal(diaDaGrade(ev, 1, 0, '2027-01-01').nome, 'D+1');
  assert.deepEqual(diaDaGrade(ev, 1, 2, '2027-01-11'), { d: 1, nome: 'EV 2', data: '11/01', classe: ' ev hoje' }, 'evento de vários dias');
});
