// Aba Agentes: textos e regras do desenho (sem banco).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.location ??= { search: '', href: 'http://localhost/agentes.html' };
const { ACOES, AGENTES, oQueFaz } = await import('../../app/js/agentes-comum.js');
const { tipoLeitura } = await import('../../app/js/agentes-arquivo.js');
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
test('conferência abre o item do evento', () => assert.equal(ACOES.conferencia.href({ evento_id: 7, dados: { planilha_item_id: 9 } }), 'item.html?id=7&item=9'));
test('ação desconhecida não quebra a tela', () => assert.equal(oQueFaz({ acao: 'nova' }), 'nova'));
test('os 9 agentes têm nome', () => assert.equal(Object.keys(AGENTES).length, 9));
test('arquivos que dá para ler', () => {
  assert.equal(tipoLeitura('Alvará.PDF'), 'pdf');
  assert.equal(tipoLeitura('foto', 'image/jpeg'), 'imagem');
  assert.equal(tipoLeitura('IMG_1.HEIC'), 'imagem');
  assert.equal(tipoLeitura('briefing.txt'), 'texto');
  assert.equal(tipoLeitura('rider.docx'), null);
});
