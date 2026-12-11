import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TIPOS_ITEM, TIPO_MOV, statusItem, ordenarFrete, etapaFrete, linhasSaida, movimentosSaida,
  movimentosRetorno, paginasFolha, dadosImagem, mensagemErro,
} from '../../app/js/estoque-regras.js';

// Linha da lista de frete como vem de v_frete_itens
const L = (o) => ({ grupo_id: null, ordem: 0, estoque_item_id: null, item_nome: 'X', quantidade: 1, deposito_id: null,
  separado: false, saiu: 0, voltou: 0, manutencao: 0, perda: 0, fora: 0, reservado: 0, ...o });

test('listas fixas', () => {
  assert.equal(TIPOS_ITEM.length, 12);
  assert.equal(TIPOS_ITEM[0], 'Bebidas');
  assert.equal(TIPO_MOV.retorno_manutencao.nome, 'Volta da manutenção');
  assert.equal(TIPO_MOV.entrada.nome, 'Entrada (compra)');
  assert.equal(TIPO_MOV.reserva.nome, 'Reserva');
});

test('statusItem', () => {
  assert.equal(statusItem({ total: 1, manutencao: 1 }, { situacao: 'ativo' }).nome, 'Em manutenção');
  assert.equal(statusItem({ total: 3, manutencao: 1 }, { situacao: 'ativo' }).nome, 'Ativo');
  assert.equal(statusItem({ total: 0, manutencao: 0 }, { situacao: 'baixado' }).nome, 'Baixado');
});

test('ordenarFrete: sem grupo primeiro, depois grupos pela ordem; grupo vazio aparece', () => {
  const grupos = [{ id: 2, nome: 'Bebidas', ordem: 2 }, { id: 1, nome: 'Estrutura', ordem: 1 }, { id: 3, nome: 'Vazio', ordem: 3 }];
  const linhas = [L({ id: 10, grupo_id: 2, ordem: 2 }), L({ id: 11, grupo_id: 2, ordem: 1 }), L({ id: 12 }), L({ id: 13, grupo_id: 1 })];
  const b = ordenarFrete(grupos, linhas);
  assert.deepEqual(b.map((x) => x.grupo?.nome ?? null), [null, 'Estrutura', 'Bebidas', 'Vazio']);
  assert.deepEqual(b[2].linhas.map((l) => l.id), [11, 10]);
  assert.equal(b[3].linhas.length, 0);
  assert.deepEqual(ordenarFrete(grupos, []).map((x) => x.grupo.nome), ['Estrutura', 'Bebidas', 'Vazio']);
});

test('etapaFrete: montando → separando → saiu → voltou (só linhas do estoque contam)', () => {
  const av = L({ id: 9, item_nome: 'Água', separado: true });
  const a = L({ id: 1, estoque_item_id: 5, deposito_id: 1, quantidade: 2 });
  const b = L({ id: 2, estoque_item_id: 6, deposito_id: 1 });
  assert.equal(etapaFrete([av, a, b]).codigo, 'montando');
  const sep = etapaFrete([av, { ...a, separado: true }, b]);
  assert.deepEqual([sep.codigo, sep.separados, sep.estoque], ['separando', 1, 2]);
  const saiu = etapaFrete([av, { ...a, saiu: 2, fora: 2 }, b]);
  assert.deepEqual([saiu.codigo, saiu.saiu], ['saiu', 1]);
  const voltou = etapaFrete([av, { ...a, saiu: 2, voltou: 2 }, { ...b, saiu: 1, perda: 1 }]);
  assert.deepEqual([voltou.codigo, voltou.voltou], ['voltou', 2]);
  assert.equal(etapaFrete([av, { ...a, saiu: 2, voltou: 1, fora: 1 }, { ...b, saiu: 1, voltou: 1 }]).codigo, 'saiu');
  assert.equal(etapaFrete([]).codigo, 'montando');
});

test('linhasSaida: divide o que há no depósito entre linhas iguais e nunca passa dele', () => {
  const linhas = [
    L({ id: 1, estoque_item_id: 8, deposito_id: 3, item_nome: 'TVs', quantidade: 2 }),
    L({ id: 2, estoque_item_id: 8, deposito_id: 3, item_nome: 'TVs', quantidade: 2 }),
    L({ id: 3, estoque_item_id: 9, deposito_id: 1, item_nome: 'Bacias', quantidade: 2, saiu: 2 }),
    L({ id: 4, item_nome: 'Água' }),
  ];
  const s = linhasSaida(linhas, { '8:3': 3, '9:1': 4 });
  assert.deepEqual(s.map((x) => x.id), [1, 2]);          // já saiu e avulso não entram
  assert.deepEqual(s.map((x) => [x.pendente, x.max, x.qtd, x.marcado]), [[2, 2, 2, true], [2, 1, 1, true]]);
  assert.equal(s[1].aviso, 'só 1 no depósito');
  const vazio = linhasSaida([linhas[0]], {});
  assert.deepEqual([vazio[0].max, vazio[0].marcado, vazio[0].aviso], [0, false, 'nada no depósito']);
  const parcial = linhasSaida([{ ...linhas[0], saiu: 1 }], { '8:3': 5 });
  assert.equal(parcial[0].pendente, 1);
});

test('movimentosSaida: só as marcadas, com cabeçalho', () => {
  const escolhas = [
    { id: 1, estoque_item_id: 8, deposito_id: 3, qtd: 2, marcado: true },
    { id: 2, estoque_item_id: 8, deposito_id: 3, qtd: 1, marcado: false },
    { id: 3, estoque_item_id: 9, deposito_id: 1, qtd: 0, marcado: true },
  ];
  const m = movimentosSaida(escolhas, { evento_id: 7, responsavel: ' Jean ', data: '2026-12-11T14:05', transporte: '' });
  assert.equal(m.length, 1);
  assert.deepEqual(m[0], { tipo: 'saida', estoque_item_id: 8, de_deposito_id: 3, evento_id: 7, frete_item_id: 1,
    quantidade: 2, responsavel: 'Jean', data: '2026-12-11T14:05', transporte: null, volta_prevista: null });
});

test('movimentosRetorno: ok volta ao depósito, avaria vai para manutenção, não voltou vira perda', () => {
  const tv = L({ id: 1, estoque_item_id: 8, deposito_id: 3, item_nome: 'TVs', saiu: 2, fora: 2 });
  const bacia = L({ id: 2, estoque_item_id: 9, deposito_id: 1, item_nome: 'Bacias', saiu: 2, fora: 2 });
  const r = movimentosRetorno([
    { linha: tv, ok: 1, avaria: 1, perda: 0, para_deposito_id: 3, obs: 'Tela trincada' },
    { linha: bacia, ok: 1, avaria: 0, perda: 0, para_deposito_id: 4 },
  ], { evento_id: 7, responsavel: 'Yasmini', data: '2026-12-13T10:00' });
  assert.equal(r.erro, undefined);
  assert.deepEqual(r.movs.map((x) => [x.tipo, x.frete_item_id, x.quantidade, x.para_deposito_id ?? null, x.origem ?? null]), [
    ['retorno', 1, 1, 3, null], ['manutencao', 1, 1, null, 'evento'], ['retorno', 2, 1, 4, null]]);
  assert.equal(r.movs[1].observacao, 'Tela trincada');
  assert.deepEqual(r.resumo, { ok: 2, avaria: 1, perda: 0, fica: 1 });
});

test('movimentosRetorno: recusa soma maior do que está fora e retorno vazio', () => {
  const tv = L({ id: 1, estoque_item_id: 8, deposito_id: 3, item_nome: 'TVs', saiu: 2, fora: 2 });
  assert.match(movimentosRetorno([{ linha: tv, ok: 2, avaria: 1, perda: 0, para_deposito_id: 3 }], { evento_id: 7 }).erro,
    /"TVs": .*\(3\).*\(2\)/);
  assert.match(movimentosRetorno([{ linha: tv, ok: 0, avaria: 0, perda: 0 }], { evento_id: 7 }).erro, /Nada para registrar/);
  assert.match(movimentosRetorno([{ linha: tv, ok: 1, avaria: 0, perda: 0, para_deposito_id: null }], { evento_id: 7 }).erro,
    /para qual depósito/);
  assert.match(movimentosRetorno([{ linha: tv, ok: -1, avaria: 0, perda: 0, para_deposito_id: 3 }], { evento_id: 7 }).erro,
    /número/);
});

test('paginasFolha: 30 linhas por página, numeração contínua, em branco completa', () => {
  const ev = { nome: 'Lançamento CIA 2027' };
  assert.equal(paginasFolha([], [], null).length, 1);
  assert.equal(paginasFolha([], [], null)[0].length, 30);
  const p14 = paginasFolha([], Array.from({ length: 14 }, (_, i) => L({ id: i + 1, item_nome: 'I' + (i + 1), quantidade: 2 })), ev);
  assert.equal(p14.length, 1);
  assert.deepEqual(p14[0][0], { n: 1, produto: 'I1', evento: 'Lançamento CIA 2027', qtd: 2 });
  assert.deepEqual(p14[0][14], { n: 15, produto: '', evento: '', qtd: '' });
  const p31 = paginasFolha([], Array.from({ length: 31 }, (_, i) => L({ id: i + 1 })), ev);
  assert.equal(p31.length, 2);
  assert.equal(p31[1][0].n, 31);
  assert.equal(p31[1][1].produto, '');
});

test('dadosImagem: grupos, quantidades e padrões do papel de parede', () => {
  const grupos = [{ id: 1, nome: 'Estrutura e equipamentos', ordem: 1 }, { id: 2, nome: 'Bebidas', ordem: 2 }];
  const linhas = [
    L({ id: 1, grupo_id: 1, estoque_item_id: 6, deposito_id: 1, item_nome: 'Cabine de glitter' }),
    L({ id: 2, grupo_id: 1, estoque_item_id: 7, deposito_id: 1, item_nome: 'Mesas de beer pong', quantidade: 2, saiu: 2, fora: 2 }),
    L({ id: 3, grupo_id: 2, item_nome: 'Água' }),
  ];
  const d = dadosImagem({ nome: 'CIA' }, grupos, linhas, {});
  assert.deepEqual([d.fita, d.cabLbl, d.cabVal, d.secao, d.rodape], ['LISTA DE FRETE', 'CHECKLIST', '3 ITENS', 'CARGA', 'CHECKLIST DE FRETE']);
  assert.deepEqual(d.itens, [
    { tipo: 'grupo', nome: 'ESTRUTURA E EQUIPAMENTOS', n: 2 }, { tipo: 'item', nome: 'Cabine de glitter', qtd: '' },
    { tipo: 'item', nome: 'Mesas de beer pong', qtd: '2' }, { tipo: 'grupo', nome: 'BEBIDAS', n: 1 }, { tipo: 'item', nome: 'Água', qtd: '' }]);
  const so = dadosImagem({}, grupos, linhas, { soPendentes: true, avulsos: false, grupos: false, quantidades: false, fita: 'SÁB 12.12' });
  assert.deepEqual(so.itens, [{ tipo: 'item', nome: 'Cabine de glitter', qtd: '' }]);
  assert.equal(so.cabVal, '1 ITEM');
  assert.equal(so.fita, 'SÁB 12.12');
});

test('mensagemErro: traduz as regras do banco', () => {
  assert.match(mensagemErro({ message: 'new row for relation "estoque_movimentos" violates check constraint "estoque_movimentos_quantidade_check"' }), /maior que zero/);
  assert.match(mensagemErro({ message: 'new row violates row-level security policy for table "estoque_itens"' }), /permissão/);
  assert.match(mensagemErro({ message: 'duplicate key value violates unique constraint "estoque_depositos_empresa_id_nome_key"' }), /Já existe um depósito/);
  assert.match(mensagemErro({ message: 'update or delete on table "estoque_itens" violates foreign key constraint "estoque_movimentos_estoque_item_id_fkey"' }), /Baixado/);
  assert.equal(mensagemErro({ message: '"TVs": o depósito CDL ficaria com -1.' }), '"TVs": o depósito CDL ficaria com -1.');
});
