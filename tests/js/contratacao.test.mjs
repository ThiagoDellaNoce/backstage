// Visão geral: itens contratados × a contratar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contagemContratacao, svgRosca } from '../../app/js/contratacao.js';

const s = (...sits) => sits.map((situacao) => ({ situacao }));

test('conta contratados e ignora cancelados', () => {
  const c = contagemContratacao(s('sem_valor', 'estimado', 'orcado', 'aprovado', 'contratado', 'pagamento_solicitado', 'concluido', 'cancelado'));
  assert.deepEqual(c, { contratados: 3, aContratar: 4, total: 7, pct: 43 });
});

test('evento sem itens', () => {
  assert.deepEqual(contagemContratacao([]), { contratados: 0, aContratar: 0, total: 0, pct: 0 });
  assert.match(svgRosca(contagemContratacao([])), /de 0/);
});

test('rosca: um arco por parte que existe', () => {
  const tudo = svgRosca(contagemContratacao(s('contratado', 'concluido')));
  assert.equal((tudo.match(/<title>/g) || []).length, 1);
  const meio = svgRosca(contagemContratacao(s('contratado', 'estimado')));
  assert.equal((meio.match(/<title>/g) || []).length, 2);
  assert.match(meio, /1 de 2 itens contratados/);
});
