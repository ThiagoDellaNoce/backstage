// Registrar movimento: saldo do item, campos de cada tipo e leitura do que foi preenchido (dados inventados).
import test from 'node:test';
import assert from 'node:assert/strict';
import { camposDoMovimento, lerMovimento, saldoDoItem, textoDoSaldo } from '../../app/js/estoque-movimento-campos.js';
import { TIPO_MOV } from '../../app/js/estoque-regras.js';

const BASE = {
  depositos: [{ id: 1, nome: 'Galpão', ativo: true }, { id: 2, nome: 'Loja', ativo: true }, { id: 3, nome: 'Antigo', ativo: false }],
  eventos: [{ id: 10, nome: 'Festa & Cia', status: 'planejamento' }, { id: 11, nome: 'Show velho', status: 'encerrado' }],
  porDeposito: [{ item_id: 7, deposito_id: 1, qtd: 10, disponivel: 1 }, { item_id: 7, deposito_id: 2, qtd: 4, disponivel: 4 }],
  lugares: [{ item_id: 7, lugar: 'evento', evento_id: 11, qtd: 3 }, { item_id: 7, lugar: 'evento', evento_id: null, qtd: 2 }, { item_id: 7, lugar: 'manutencao', qtd: 1 }],
};
const saldo = saldoDoItem(BASE, 7);
/** Os campos da janela como um objeto: { 'm-qtd': '2' }. */
const ler = (tipo, campos, item = 7) => lerMovimento(tipo, item, (s) => campos[s.slice(1)] || '');
const ids = (html) => [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);

test('o saldo diz o que está livre, reservado, fora e em manutenção', () => {
  assert.equal(textoDoSaldo(BASE, saldo), 'Disponível agora: Galpão 1 (9 reservadas) · Loja 4 · 5 fora · 1 em manutenção');
  assert.equal(textoDoSaldo(BASE, saldoDoItem(BASE, 99)), 'Disponível agora: nada nos depósitos');
});

test('cada tipo mostra só os campos dele', () => {
  const campos = Object.fromEntries(['saida', 'retorno', 'manutencao', 'retorno_manutencao', 'perda', 'entrada', 'transferencia', 'ajuste'].map((t) => {
    assert.ok(TIPO_MOV[t]);
    return [t, ids(camposDoMovimento(t, BASE, saldo)).map((id) => id.slice(2)).join(' ')];
  }));
  assert.deepEqual(campos, {
    saida: 'de qtd ev volta resp data', retorno: 'de para qtd resp data', manutencao: 'de qtd resp data', retorno_manutencao: 'para qtd resp data',
    perda: 'de qtd resp data', entrada: 'para qtd resp data', transferencia: 'de para qtd resp data', ajuste: 'para qtd data',
  });
});

test('saída: depósito mais livre primeiro, evento encerrado fora da lista e o evento da tela já escolhido', () => {
  const html = camposDoMovimento('saida', BASE, saldo, 10);
  assert.ok(html.indexOf('Loja · 4 disponíveis') < html.indexOf('Galpão · 1 disponível (10 no depósito)'));
  assert.match(html, /<option value="e:10" selected>Festa &amp; Cia/);
  assert.doesNotMatch(html, /Show velho|Antigo/);
});

test('perda pode sair do depósito, de evento (até excluído) ou da manutenção', () => {
  const html = camposDoMovimento('perda', BASE, saldo);
  for (const texto of ['value="d:1"', 'Show velho · 3 fora', 'value="e:0">Sem evento (ou evento excluído) · 2 fora', 'value="m">Em manutenção · 1']) assert.ok(html.includes(texto), texto);
});

test('o que falta preencher é dito um por vez', () => {
  assert.equal(ler('saida', {}, null).erro, 'Escolha o item.');
  assert.equal(ler('saida', { 'm-qtd': '0' }).erro, 'Quantidade maior que zero.');
  assert.equal(ler('ajuste', { 'm-qtd': '0' }).erro, 'Quantidade diferente de zero.');
  assert.equal(ler('perda', { 'm-qtd': '1' }).erro, 'Não há de onde tirar: confira o item.');
  assert.equal(ler('entrada', { 'm-qtd': '1' }).erro, 'Escolha o depósito.');
  assert.equal(ler('transferencia', { 'm-qtd': '1', 'm-de': 'd:1', 'm-para': 'd:1' }).erro, 'Escolha depósitos diferentes.');
});

test('o movimento sai pronto para o banco', () => {
  const comum = { estoque_item_id: 7, responsavel: null, data: null, observacao: null };
  assert.deepEqual(ler('saida', { 'm-qtd': '2,5', 'm-de': 'd:1', 'm-ev': 'e:10', 'm-volta': '2026-12-20', 'm-resp': ' Ana ', 'm-obs': 'folha 12' }).movimento,
    { ...comum, tipo: 'saida', quantidade: 2.5, responsavel: 'Ana', observacao: 'folha 12', de_deposito_id: 1, origem: 'deposito', evento_id: 10, volta_prevista: '2026-12-20' });
  assert.deepEqual(ler('retorno', { 'm-qtd': '2', 'm-de': 'e:0', 'm-para': 'd:2' }).movimento, { ...comum, tipo: 'retorno', quantidade: 2, evento_id: null, origem: 'evento', para_deposito_id: 2 });
  assert.deepEqual(ler('perda', { 'm-qtd': '1', 'm-de': 'm' }).movimento, { ...comum, tipo: 'perda', quantidade: 1, origem: 'manutencao' });
  assert.deepEqual(ler('ajuste', { 'm-qtd': '-2', 'm-para': 'd:1' }).movimento, { ...comum, tipo: 'ajuste', quantidade: -2, para_deposito_id: 1 });
});
