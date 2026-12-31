// Memórias de cálculo: ler a célula, regras automáticas, linha nova e colagem do Excel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MEMORIAS_CONFIG, semValores } from '../../app/js/memoria-config.js';
import { comRegras, lerCelula, lerColagem, linhaNova, planoDaColagem } from '../../telas/memoria-regras.js';

const listas = (tipo) => ({ cfg: MEMORIAS_CONFIG[tipo], setores: [{ id: 2, nome: 'Praça de Alimentação' }], fornecedores: [{ id: 4, nome: 'Móveis Já' }] });
const ler = (tipo, campo, txt) => { const l = listas(tipo); return lerCelula(l.cfg.colunas.find((c) => c.campo === campo), txt, l); };

test('células: números, textos e listas', () => {
  assert.deepEqual(ler('banheiro', 'valor_unit_normal', '1.234,50'), { v: 1234.5 });
  assert.deepEqual(ler('banheiro', 'valor_unit_normal', ''), { v: null });
  assert.deepEqual(ler('banheiro', 'quantidade', ''), { v: 0 });
  assert.match(ler('banheiro', 'quantidade', '2,5').erro, /número inteiro/);
  assert.match(ler('banheiro', 'quantidade', '-2').erro, /negativo/);
  assert.deepEqual(ler('cenografia', 'quantidade', ''), { v: 0 });
  assert.deepEqual(ler('cenografia', 'cor', '  '), { v: null });
  assert.match(ler('cenografia', 'item', '  ').erro, /vazio/);
  assert.deepEqual(ler('mobilia', 'setor_id', 'praca de alimentacao'), { v: 2 });
  assert.deepEqual(ler('mobilia', 'fornecedor_id', 'MOVEIS JA'), { v: 4 });
  assert.match(ler('mobilia', 'fornecedor_id', 'Outro').erro, /não está no cadastro/);
  assert.deepEqual(ler('gradil_tenda', 'item', 'fechamento em lona'), { v: 'fechamento_lona' });
  assert.match(ler('gradil_tenda', 'item', '').erro, /Escolha o item/);
  assert.match(ler('gradil_tenda', 'estilo', 'redonda').erro, /não é uma opção/);
});

test('regras automáticas acompanham o campo; sem mudança não há o que gravar', () => {
  const { aoMudar } = MEMORIAS_CONFIG.piso_fechamento;
  const l = { item: 'piso', quantidade: 2, largura: 3, comprimento: 5, area_m2: 30 };
  assert.deepEqual(comRegras(l, { largura: 4, comprimento: 6 }, aoMudar), { largura: 4, comprimento: 6, area_m2: 48 });
  assert.equal(comRegras({ ...l, largura: '3' }, { largura: 3 }, aoMudar), null);
  assert.equal(comRegras({ cor: undefined }, { cor: null }), null);
});

test('linha nova: a coluna que cria vem primeiro, em qualquer ordem de colagem', () => {
  assert.deepEqual(linhaNova(MEMORIAS_CONFIG.gradil_tenda, { quantidade: 3, item: 'fechamento_lona' }),
    { quantidade: 3, item: 'fechamento_lona', comprimento: null, altura: 2.7, estilo: 'lona' });
  assert.equal('valor_manual' in linhaNova(semValores(MEMORIAS_CONFIG.gradil_tenda), { item: 'gradil' }), false);
});

test('colagem: um valor só não é tabela; várias linhas viram matriz', () => {
  assert.equal(lerColagem('abc\r\n'), null);
  assert.deepEqual(lerColagem('a\tb\r\nc\n\n'), [['a', 'b'], ['c']]);
});

test('plano da colagem: muda as que existem, inclui as novas e diz o que não entra', () => {
  const linhas = [{ id: 1 }, { id: 2 }];
  const plano = planoDaColagem([['Sofá', 'x'], ['Puff', '']], { ...listas('mobilia'), linhas, campo: 'item', linhaId: 2 });
  assert.deepEqual(plano, [{ id: 2, campos: { item: 'Sofá' }, erros: ['Setor "x" não existe neste evento.'] }, { id: null, campos: { item: 'Puff', setor_id: null }, erros: [] }]);
  assert.deepEqual(planoDaColagem([['7']], { ...listas('mobilia'), linhas, campo: 'quantidade', linhaId: null }),
    [{ id: null, campos: null, erros: ['falta Item (comece a colagem por essa coluna)'] }]);
  assert.deepEqual(planoDaColagem([['VIP']], { ...listas('painel_led'), linhas: [], campo: 'descricao', linhaId: null })[0].campos, { descricao: 'VIP' });   // LED: local não é obrigatório
});
