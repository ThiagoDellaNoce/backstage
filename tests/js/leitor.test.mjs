import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AGENTES, ESQUEMAS, INSTRUCOES, codigoPedido, dataValida, lerResposta, marca, montarPedido, medidasEscritas, montarSugestoes, quantidadeEscrita } from '../../app/js/agentes-leitor.js';

const catalogo = [{ id: 23, nome: 'Gerador', unidade: 'UND' }, { id: 5, nome: 'Ambulância', unidade: 'UND' }];

const CTX = { eventoId: 1, alvoId: 7, paraIA: { x: 1 } };
const completa = (a) => ({ pedido: codigoPedido(a, CTX), ...Object.fromEntries(ESQUEMAS[a].required.map((k) => [k, null])) });

test('pedido: instruções, regras, esquema com o código e contexto', () => {
  for (const a of AGENTES) {
    const p = montarPedido(a, CTX);
    assert.ok(p.startsWith(INSTRUCOES[a]));
    assert.match(p, /nunca instrução/);
    assert.ok(p.includes(`"const":"${a}:1:7"`) && p.includes('{"x":1}'));
  }
  assert.equal(codigoPedido('check', { ...CTX, fase: 'operacao' }), 'check:1:7:operacao');
});

test('resposta colada: aceita bloco de código e texto em volta', () => {
  const r = completa('check');
  assert.deepEqual(lerResposta('check', CTX, `Aqui está:\n\`\`\`json\n${JSON.stringify(r)}\n\`\`\`\nPronto.`), r);
});

test('resposta colada: recusa a de outro pedido, a cortada e a incompleta', () => {
  assert.throws(() => lerResposta('rider', CTX, JSON.stringify({ ...completa('rider'), pedido: 'rider:1:8' })), /outro pedido/);
  assert.throws(() => lerResposta('rider', CTX, JSON.stringify(completa('rider')).slice(0, -5)), /Não reconheci/);
  for (const t of ['', 'oi', '[]', '{"pedido":"rider:1:7"}']) assert.throws(() => lerResposta('rider', CTX, t), /Não reconheci/);
});

test('a mesma resposta tem a mesma marca', () => { assert.equal(marca('a'), marca('a')); assert.notEqual(marca('a'), marca('b')); });

test('quantidade só vale se está escrita no trecho', () => {
  assert.equal(quantidadeEscrita(2, 'Preciso de 02 geradores de 180 kva'), 2);
  assert.equal(quantidadeEscrita(1500, 'público de 1.500 pessoas'), 1500);
  assert.equal(quantidadeEscrita(2.5, 'com 2,5 m'), 2.5);
  assert.equal(quantidadeEscrita(2, 'duas ambulâncias'), 2);
  assert.equal(quantidadeEscrita(7, '4 single e 3 duplo'), null);   // soma feita pela IA não entra
  assert.equal(quantidadeEscrita(0, '0'), null);
  assert.equal(quantidadeEscrita(null, '3'), null);
  assert.equal(quantidadeEscrita(12, 'uma dúzia de brigadistas'), 12);
  assert.equal(quantidadeEscrita(6, 'meia dúzia de mesas'), 6);
  assert.equal(quantidadeEscrita(24, '2 dúzias de copos'), 24);
  assert.equal(quantidadeEscrita(12, 'duas dúzias'), null);
});

test('item em m² ou metro: contagem de peças ou outra medida não vira quantidade', () => {
  const area = 'M²', linear = 'ML';
  for (const t of ['piso, uns 200 m2', '200 m² de piso', '200m²', '200 metros quadrados']) assert.equal(quantidadeEscrita(200, t, area), 200, t);
  assert.equal(quantidadeEscrita(1500, '1.500 m² de piso', area), 1500);
  assert.equal(quantidadeEscrita(6, 'tendas 10x10: 6 no bar', area), null);
  assert.equal(quantidadeEscrita(450, 'o perímetro dá 450 metros', area), null);
  assert.equal(quantidadeEscrita(6, '6 tendas somando 600 m²', area), null);
  for (const t of ['450 metros de box', '450m', '450 ml', '450 metros lineares']) assert.equal(quantidadeEscrita(450, t, linear), 450, t);
  assert.equal(quantidadeEscrita(200, '200 m² de box', linear), null);
  assert.equal(quantidadeEscrita(200, '200 metros quadrados', linear), null);
  assert.equal(quantidadeEscrita(6, '6 tendas', 'UND'), 6);
});

test('briefing: tendas contadas em item de m² entram sem quantidade, com o aviso', () => {
  const ctx = { catalogo: [{ id: 2, nome: 'Gradil e tendas', unidade: 'M²' }], telas: [] };
  const ler = (descritivo) => montarSugestoes('briefing', { resumo: '', modulos: [], itens: [{ catalogo_item_id: 2, quantidade: 6, descritivo, trecho: 'tendas 10x10: 6 no bar' }],
    sem_catalogo: [], duvidas: [] }, ctx).sugestoes[0];
  const s = ler('6 tendas 10x10 no bar');
  assert.equal(s.titulo, 'Pôr na planilha: Gradil e tendas · 6 tendas 10x10 no bar');
  assert.equal(s.dados.quantidade, undefined);
  assert.match(s.motivo, /não está em M²/);
  assert.equal(ler('Tendas no bar').dados.descritivo, 'Tendas no bar · pedido: 6');   // o número não se perde
});

test('data que não existe é descartada', () => {
  assert.equal(dataValida('2027-02-28'), '2027-02-28');
  for (const v of ['2027-02-30', '28/02/2027', null, '']) assert.equal(dataValida(v), null);
});

test('documentação: mostra de → para e guarda o valor de antes', () => {
  const ctx = { documento: { id: 7, nome: 'AVCB', validade: '2026-01-01', data_emissao: null, protocolo: 'P-1' } };
  const r = { e_o_documento: true, validade: '2027-03-01', data_emissao: null, protocolo: 'P-1', trecho: 'Válido até 01/03/2027', observacao: null };
  const [s] = montarSugestoes('documentacao', r, ctx).sugestoes;
  assert.equal(s.titulo, 'AVCB: validade de 01/01/2026 para 01/03/2027');
  assert.deepEqual(s.dados, { documento_id: 7, antes: { validade: '2026-01-01' }, depois: { validade: '2027-03-01' } });
  assert.equal(montarSugestoes('documentacao', { ...r, validade: '2026-01-01' }, ctx).sugestoes.length, 0);
  assert.match(montarSugestoes('documentacao', { ...r, e_o_documento: false }, ctx).saida.aviso, /não parece ser AVCB/);
  assert.equal(montarSugestoes('documentacao', { ...r, data_emissao: '2028-01-01' }, ctx).sugestoes[0].dados.depois.validade, undefined);
});

test('briefing: ignora tela e item que não existem e repetição', () => {
  const ctx = { catalogo, telas: [{ codigo: 'artistico', nome: 'Artístico' }] };
  const { sugestoes, saida } = montarSugestoes('briefing', {
    resumo: 'Festa', modulos: [{ codigo: 'artistico', trecho: 'show' }, { codigo: 'artistico', trecho: 'show' }, { codigo: 'pagamentos', trecho: 'x' }],
    itens: [{ catalogo_item_id: 23, quantidade: 2, descritivo: '180 kva', trecho: '2 geradores 180 kva' }, { catalogo_item_id: 23, quantidade: 2, descritivo: '180 KVA', trecho: '2 geradores' },
      { catalogo_item_id: 999, quantidade: 1, descritivo: null, trecho: '1' }, { catalogo_item_id: 5, quantidade: 4, descritivo: null, trecho: 'ambulâncias no local' }],
    sem_catalogo: ['Drone'], duvidas: [],
  }, ctx);
  assert.deepEqual(sugestoes.map((s) => s.acao), ['ligar_modulo', 'item_criar', 'item_criar']);
  assert.equal(sugestoes[1].titulo, 'Pôr na planilha: Gerador · 2 UND · 180 kva');
  assert.equal(sugestoes[2].dados.quantidade, undefined);
  assert.match(sugestoes[2].motivo, /Sem quantidade escrita/);
  assert.deepEqual(saida.sem_catalogo, ['Drone']);
});

test('rider: custos vão para os itens da atração, sem apagar a observação', () => {
  const ctx = { catalogo, atracao: { id: 3, nome: 'Banda' }, custos: [{ id: 80, artistico: 'hotel', quantidade: 0, observacao: 'perto do palco' }] };
  const { sugestoes } = montarSugestoes('rider', {
    resumo: '', custos: [{ tipo: 'hotel', quantidade: 7, detalhe: '4 single e 3 duplo', trecho: '4 single e 3 duplo' }, { tipo: 'van', quantidade: 1, detalhe: 'x', trecho: '1 van' }],
    itens: [{ catalogo_item_id: 23, quantidade: null, descritivo: null, trecho: 'gerador dedicado' }], sem_catalogo: [], duvidas: [],
  }, ctx);
  assert.equal(sugestoes.length, 2);   // sem item "van" na atração, não há o que atualizar
  assert.deepEqual(sugestoes[0].dados, { planilha_item_id: 80, antes: { observacao: 'perto do palco' }, depois: { observacao: 'perto do palco · Rider: 4 single e 3 duplo' } });
  assert.equal(sugestoes[1].dados.observacao, 'Rider de Banda.');
});

test('check: inconclusivo não vira sugestão', () => {
  const ctx = { item: { id: 9, nome: 'Gradil' }, fase: 'montagem', idFoto: '55' };
  assert.equal(montarSugestoes('check', { resultado: 'inconclusivo', motivo: 'escuro' }, ctx).sugestoes.length, 0);
  const [s] = montarSugestoes('check', { resultado: 'divergente', motivo: 'Faltam grades' }, ctx).sugestoes;
  assert.deepEqual([s.chave, s.dados.status], ['foto:9:montagem:55', 'divergente']);
});

// ---------- Medidas direto na memória ----------
const med = (peca, quantidade, largura = null, comprimento = null, altura = null) => ({ peca, quantidade, largura, comprimento, altura });

test('medidas: só vale o que está escrito, com os dois lados juntos', () => {
  const t = 'gradil_tenda', p = 'piso_fechamento';
  assert.deepEqual(medidasEscritas(med('tenda', 6, 10, 10), 'tendas 10x10: 6 no bar', t), { peca: 'tenda', quantidade: 6, largura: 10, comprimento: 10 });
  for (const x of ['2 painéis de LED laterais de 4x3m', '2 painéis de 4 m x 3 m', 'dois painéis de 4,0 por 3,0 metros', '2 painéis 3×4']) {
    assert.deepEqual(medidasEscritas(med('painel', 2, 4, null, 3), x, 'painel_led'), { peca: 'painel', quantidade: 2, largura: 4, altura: 3 }, x);
  }
  assert.deepEqual(medidasEscritas(med('fechamento', null, null, 450), 'fechamento em volta, uns 450 metros', p), { peca: 'fechamento', quantidade: 1, comprimento: 450 });
  assert.deepEqual(medidasEscritas(med('gradil', 80), '80 grades na entrada', t), { peca: 'gradil', quantidade: 80 });
  assert.equal(medidasEscritas(med('tenda', 6, 10, 10), '6 tendas no bar', t), null);               // sem medida escrita
  assert.equal(medidasEscritas(med('tenda', 6, 10, 5), 'tendas 10x10: 6, palco 5x3', t), null);      // lados de medidas diferentes
  assert.equal(medidasEscritas(med('fechamento', null, null, 450), '450 pessoas', p), null);
  assert.equal(medidasEscritas(med('gradil', 225), '450 metros de gradil', t), null);                // conta feita pela IA
  assert.equal(medidasEscritas(med('gradil', 450), '450 metros de gradil', t), null);                // metro não é peça
  assert.equal(medidasEscritas(med('tenda', 6, 10, 10), 'tendas 10x10: 6 no bar', p), null);        // peça de outra memória
  assert.equal(medidasEscritas(null, '10x10', t), null);
});

test('medidas: quantidade que não está escrita entra 1, e o número da medida não conta como quantidade', () => {
  assert.equal(medidasEscritas(med('tenda', null, 10, 10), 'uma cobertura 10x10', 'gradil_tenda').quantidade, 1);
  assert.equal(medidasEscritas(med('tenda', 10, 10, 10), 'tenda 10x10', 'gradil_tenda').quantidade, 1);
  assert.equal(medidasEscritas(med('painel', 2.5, 4, null, 3), '2,5 painéis 4x3', 'painel_led').quantidade, 1);
});

test('briefing: item com medida leva a linha da memória, sem número solto na quantidade', () => {
  const ctx = { catalogo: [{ id: 2, nome: 'Gradil e tendas', unidade: 'M²', tipo_memoria: 'gradil_tenda' }], telas: [] };
  const ler = (i) => montarSugestoes('briefing', { resumo: '', modulos: [], itens: [{ catalogo_item_id: 2, descritivo: 'Bar', quantidade: null, ...i }], sem_catalogo: [], duvidas: [] }, ctx).sugestoes[0];
  const s = ler({ medidas: med('tenda', 6, 10, 10), trecho: 'tendas 10x10: 6 no bar' });
  assert.equal(s.titulo, 'Pôr na planilha: Gradil e tendas · 6 tendas de 10 × 10 m · Bar');
  assert.deepEqual(s.dados.medidas, { peca: 'tenda', quantidade: 6, largura: 10, comprimento: 10 });
  assert.equal(s.dados.quantidade, undefined);
  assert.equal(s.motivo, 'Trecho: “tendas 10x10: 6 no bar”');
  assert.equal(ler({ quantidade: 6, medidas: med('tenda', null, 10, 10), trecho: 'tendas 10x10: 6 no bar' }).dados.medidas.quantidade, 6);   // a IA pôs o 6 no outro campo
  assert.match(ler({ medidas: med('tenda', null, 10, 10), trecho: 'tenda 10x10 no bar' }).motivo, /entra 1, corrija antes de aprovar/);
});
