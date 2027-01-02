// Aba Agentes: textos e regras do desenho (sem banco).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACOES, AGENTES, camposDaCorrecao, oQueFaz, textoCorrigido, textoMedidas, textoPerguntas } from '../../app/js/agentes-comum.js';

const sql = readFileSync(new URL('../../supabase/migrations/20261228100000_agentes_blocos.sql', import.meta.url), 'utf8');

test('toda ação que o banco aceita tem texto e destino na tela', () => {
  const lista = sql.match(/acao IN \(([^)]*)\)/)[1].match(/'(\w+)'/g).map((x) => x.slice(1, -1));
  assert.ok(lista.length >= 10);
  for (const a of lista) {
    const s = { acao: a, evento_id: 7, dados: { planilha_item_id: 9 } };
    assert.ok(ACOES[a], a);
    assert.notEqual(oQueFaz(s), a);
    assert.match(ACOES[a].href(s), /^[\w-]+\.html/);
  }
});
test('conferência abre a tela do evento na fase certa', () => assert.equal(ACOES.conferencia.href({ evento_id: 7, dados: { planilha_item_id: 9, fase: 'montagem' } }), 'conferencia.html?id=7&fase=montagem'));
test('ação desconhecida não quebra a tela', () => assert.equal(oQueFaz({ acao: 'nova' }), 'nova'));
test('os 9 agentes têm nome', () => assert.equal(Object.keys(AGENTES).length, 9));

test('medidas em texto: quantas, de quanto', () => {
  assert.equal(textoMedidas({ peca: 'tenda', quantidade: 1, largura: 5, comprimento: 7.5 }), '1 tenda de 5 × 7,5 m');
  assert.equal(textoMedidas({ peca: 'painel', quantidade: 2, largura: 4, altura: 3 }), '2 painéis de 4 × 3 m');
  assert.equal(textoMedidas({ peca: 'fechamento', quantidade: 1, comprimento: 450 }), 'fechamento de 450 m');
  assert.equal(textoMedidas({ peca: 'gradil', quantidade: 80 }), '80 gradis');
});

test('ao aprovar: conta a medida, diz a memória e a tarefa', () => {
  const faz = (dados, acao = 'item_criar') => oQueFaz({ acao, dados });
  assert.equal(faz({}), 'entra na planilha, sem valor, e cria a tarefa Negociar');
  assert.equal(faz({ medidas: { peca: 'tenda', quantidade: 6, largura: 10, comprimento: 10 } }), 'entra na planilha, sem valor, com 600 m² na memória Gradil e tendas, e cria a tarefa Negociar');
  assert.match(faz({ medidas: { peca: 'painel', quantidade: 2, largura: 4, altura: 3 } }), /com 24 m² na memória Painel de LED/);
  assert.match(faz({ medidas: { peca: 'fechamento', quantidade: 1, comprimento: 450 } }), /com 450 m lineares na memória Piso e fechamentos/);
  assert.match(faz({ medidas: { peca: 'fechamento_lona', quantidade: 2, largura: 10 } }), /com 54 m² na memória/);
  assert.match(faz({ modulo: 'frete' }, 'ligar_modulo'), /tarefa da lista de frete/);
  assert.doesNotMatch(faz({ modulo: 'artistico' }, 'ligar_modulo'), /tarefa/);
});

test('corrigir: cada sugestão mostra só os campos que ela grava', () => {
  const campos = (acao, dados) => camposDaCorrecao({ acao, dados }).map((c) => [c.campo, c.valor]);
  assert.deepEqual(campos('item_criar', { descritivo: 'VIP' }), [['quantidade', ''], ['descritivo', 'VIP']]);
  assert.deepEqual(campos('item_criar', { medidas: { peca: 'painel', quantidade: 2, largura: 4, altura: 3 } }), [['quantidade', 2], ['largura', 4], ['altura', 3], ['descritivo', '']]);
  assert.deepEqual(campos('item_atualizar', { antes: { quantidade: 0 }, depois: { quantidade: 10, observacao: 'x' } }), [['quantidade', 10], ['observacao', 'x']]);
  assert.deepEqual(campos('banheiro_linha', { quantidade: 63 }), [['quantidade', 63]]);
  for (const a of ['ponto_atencao', 'ligar_modulo', 'documento_dados', 'conferencia', 'preco_catalogo']) assert.deepEqual(campos(a, {}), []);
  assert.equal(camposDaCorrecao({ acao: 'item_criar', dados: { unidade: 'M²' } })[0].rotulo, 'Quantidade (M²)');
});

test('corrigida: diz o que vai entrar no lugar do que o agente leu', () => {
  assert.equal(textoCorrigido({ acao: 'item_criar', dados: { quantidade: 45 } }), '');
  assert.equal(textoCorrigido({ acao: 'item_criar', dados: { corrigido: true, quantidade: 48, descritivo: 'Entrada' } }), '48 · Entrada');
  assert.equal(textoCorrigido({ acao: 'item_criar', dados: { corrigido: true, medidas: { peca: 'tenda', quantidade: 4, largura: 10, comprimento: 10 } } }), '4 tendas de 10 × 10 m');
  assert.equal(textoCorrigido({ acao: 'item_atualizar', dados: { corrigido: true, depois: { quantidade: 10 } } }), '10');
});

test('perguntas prontas para mandar ao cliente', () => {
  assert.equal(textoPerguntas('Festa', ['45 ou 50 seguranças?', 'Tem camarim?']),
    'Oi! Para seguir com o planejamento do evento Festa, preciso confirmar:\n\n1. 45 ou 50 seguranças?\n2. Tem camarim?');
  assert.equal(textoPerguntas('Festa', ['Tem camarim?']), 'Oi! Para seguir com o planejamento do evento Festa, preciso confirmar:\n\nTem camarim?');
});
