import test from 'node:test';
import assert from 'node:assert/strict';
import { depende, etapaSeguinte, indicadores, porPrazo, prazoInfo } from '../../telas/documentacao-regras.js';

const EVENTO = '2026-12-13', HOJE = '2026-12-01';
const doc = (id, prazo_dia_relativo, resto) => ({ id, status: 'pendente', prazo_dia_relativo, depende_de_id: null, descricao: `Doc ${id}`, ...resto });

test('prazo: atrasado, hoje, até 5 dias, com folga, aprovado e sem prazo', () => {
  const p = (prazo, status = 'pendente') => { const r = prazoInfo({ prazo_dia_relativo: prazo, status }, EVENTO, HOJE); return r && [r.texto, r.tag]; };
  assert.deepEqual(p(-13), ['30/11/2026 · atrasado 1 dia', 'bad']);
  assert.deepEqual(p(-14), ['29/11/2026 · atrasado 2 dias', 'bad']);
  assert.deepEqual(p(-12), ['01/12/2026 · vence hoje', 'warn']);
  assert.deepEqual(p(-11), ['02/12/2026 · vence em 1 dia', 'warn']);
  assert.deepEqual(p(-7), ['06/12/2026 · vence em 5 dias', 'warn']);
  assert.deepEqual(p(-6), ['07/12/2026 · D-6', '']);
  assert.deepEqual(p(-14, 'aprovado'), ['29/11/2026 · D-14', '']);
  assert.equal(p(null), null);
});

test('ordem: prazo, depois nome; sem prazo por último', () => {
  assert.deepEqual(porPrazo([doc(1, null), doc(2, -3), doc(4, -9), doc(3, -9)]).map((d) => d.id), [3, 4, 2, 1]);
});

test('indicadores', () => {
  assert.deepEqual(indicadores([doc(1, -13), doc(2, -10), doc(3, -20, { status: 'aprovado' }), doc(4, null, { status: 'indeferido' })], EVENTO, HOJE), { aprovados: 1, atrasados: 1, vencendo: 1, indeferidos: 1 });
});

test('etapa seguinte: aprovar preenche a emissão que falta', () => {
  assert.equal(etapaSeguinte('pendente'), undefined);
  assert.equal(etapaSeguinte('protocolado'), 'em_analise');
  assert.equal(etapaSeguinte('em_analise'), 'aprovado');
});

test('dependência em círculo é achada em qualquer distância', () => {
  const docs = [doc(1, 0, { depende_de_id: 2 }), doc(2, 0, { depende_de_id: 3 }), doc(3, 0), doc(4, 0)];
  assert.equal(depende(docs, 1, 3), true);
  assert.equal(depende(docs, 4, 3), false);
  assert.equal(depende(docs, null, 3), false);
  assert.equal(depende([doc(1, 0, { depende_de_id: 2 }), doc(2, 0, { depende_de_id: 1 })], 1, 9), false);
});
