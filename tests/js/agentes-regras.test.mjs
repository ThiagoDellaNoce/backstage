// Aba Agentes: o que a tela diz depois de rodar e de decidir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resumoDecisao, resumoRodada } from '../../telas/agentes-regras.js';

test('depois de rodar: conta o que é novo e o que já existia', () => {
  assert.equal(resumoRodada({ novas: 3, ja_pendentes: 1, ja_decididas: 2 }), '3 sugestões novas · 1 já esperava aprovação · 2 já tinham sido decididas.');
  assert.equal(resumoRodada({ novas: 1 }), '1 sugestão nova.');
  assert.equal(resumoRodada({}), 'Nada para sugerir agora.');
  assert.equal(resumoRodada({ saida: { aviso: 'x' } }), '');   // o aviso já aparece na caixa
});

test('depois de decidir: quantas entraram, para onde ir e o que o banco recusou', () => {
  const s = (id, acao, dados = {}) => ({ id, evento_id: 7, acao, dados });
  const itens = [s(1, 'item_criar'), s(2, 'item_criar'), s(3, 'banheiro_linha')];
  assert.deepEqual(resumoDecisao(itens, [{ id: 1 }, { id: 2 }, { id: 3 }], true),
    { feitas: '3 aprovadas.', telas: [['Planilha de trabalho', 'planilha.html?id=7'], ['Banheiros químicos', 'memoria.html?id=7&tipo=banheiro']], erros: '' });
  assert.deepEqual(resumoDecisao(itens, [{ id: 1 }], false), { feitas: '1 recusada.', telas: [], erros: '' });
  assert.equal(resumoDecisao(itens, [{ id: 1, erro: 'A.' }, { id: 2, erro: 'A.' }], true).erros, '2 não entraram: A.');
  assert.equal(resumoDecisao(itens, [{ id: 1, erro: 'violates check constraint "x"' }], true).erros, '1 não entrou: o banco não aceitou, confira na tela do evento.');
  assert.equal(resumoDecisao(itens, [{ id: 1, erro: 'A.' }], true).feitas, '');
});
