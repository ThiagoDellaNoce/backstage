// Contas das telas do Estoque: o que está fora por evento, filtros e listas de frete.
import test from 'node:test';
import assert from 'node:assert/strict';
import { diasDeAtraso, filtrarItens, filtrarMovimentos, guardadoEm, listasDeFrete, materialPorEvento, ondeEsta } from '../../telas/estoque-regras.js';

const eventos = [{ id: 1, nome: 'Festa', data_evento: '2026-12-10' }];
const lugar = (item_id, evento_id, qtd) => ({ item_id, lugar: 'evento', evento_id, qtd });

test('material por evento: junta fora e reservado, por data; sem data vai para o fim', () => {
  const [festa, antigo] = materialPorEvento({ eventos,
    lugares: [lugar(5, 1, 3), lugar(6, 1, '2'), lugar(7, null, 1), lugar(8, 1, 0), { ...lugar(9, 1, 4), lugar: 'manutencao' }],
    reservas: [{ evento_id: 1, estoque_item_id: 5, reservado: 4 }],
    movimentos: [{ tipo: 'saida', evento_id: 1, volta_prevista: '2026-12-11' }, { tipo: 'saida', evento_id: 1, volta_prevista: '2026-12-12' }, { tipo: 'saida', evento_id: null, evento_nome: 'Baile' }],
  });
  assert.deepEqual([festa.nome, festa.fora, festa.reservado, festa.itens, festa.volta, festa.acessa], ['Festa', 5, 4, 2, '2026-12-12', true]);
  assert.deepEqual([antigo.nome, antigo.fora, antigo.volta, antigo.acessa], ['Baile', 1, null, false]);
  assert.equal(diasDeAtraso(festa, '2026-12-12'), 0);
  assert.equal(diasDeAtraso(festa, '2026-12-14'), 2);
  assert.equal(diasDeAtraso({ ...festa, fora: 0 }, '2026-12-14'), 0);
});

test('evento que a pessoa não acessa usa o nome guardado no movimento ou na reserva', () => {
  const [e] = materialPorEvento({ eventos: [], lugares: [], movimentos: [], reservas: [{ evento_id: 7, evento_nome: 'Outro', data_evento: '2026-12-20', estoque_item_id: 1, reservado: 1 }] });
  assert.deepEqual([e.nome, e.data, e.acessa], ['Outro', '2026-12-20', false]);
});

const posicoes = [{ item_id: 1, deposito_id: 1, qtd: 0, guardado: true, prateleira: '3', local: 'Sala' }, { item_id: 2, deposito_id: 2, qtd: 0 }, { item_id: 3, deposito_id: 1, qtd: 5, local: 'Sala', caixa: 'C1' }, { item_id: 3, deposito_id: 2, qtd: 1 }];
test('onde está: vazio só conta se o lugar foi guardado', () => {
  assert.deepEqual([1, 2, 3].map((id) => guardadoEm(posicoes, id).length), [1, 0, 2]);
  const nome = (id) => ({ 1: 'Galpão', 2: 'Sede' })[id];
  assert.equal(ondeEsta(posicoes[0], nome), 'Galpão · prat. 3');
  assert.equal(ondeEsta(posicoes[2], nome), 'Galpão · Sala · C1');
});

test('filtro de itens: baixado por último', () => {
  const itens = [{ id: 1, nome: 'Água', situacao: 'baixado' }, { id: 2, nome: 'Corda', grupo: 'Cabos', tipo: 'Ferragem' }, { id: 3, nome: 'Balde', tipo: 'Bebidas' }];
  const saldo = new Map([[2, { disponivel: 2 }], [3, { disponivel: -1, fora: 1 }]]);
  const f = (filtro) => filtrarItens({ itens, saldo, porDeposito: posicoes }, { busca: '', tipo: '', situacao: '', deposito: null, ...filtro }).map((i) => i.id);
  assert.deepEqual(f({}), [3, 2, 1]);
  assert.deepEqual(f({ busca: ' cabo' }), [2]);
  assert.deepEqual(f({ situacao: 'disponivel' }), [2]);
  assert.deepEqual(f({ situacao: 'fora' }), [3]);
  assert.deepEqual(f({ situacao: 'baixado' }), [1]);
  assert.deepEqual(f({ deposito: 2 }), [3]);
});

test('movimentos: junta as reservas e vem do mais novo para o mais antigo', () => {
  const dados = { movimentos: [{ id: 1, tipo: 'saida', data: '2026-11-01T10:00:00Z', de_deposito_id: 1, evento_id: null, evento_nome: 'Baile' }, { id: 2, tipo: 'entrada', data: '2026-12-01T10:00:00Z', para_deposito_id: 2 }],
    reservas: [{ estoque_item_id: 1, criado_em: '2026-11-30T10:00:00Z', reservado: 2, deposito_id: 1, evento_id: 1, evento_nome: 'Festa' }] };
  const f = (filtro) => filtrarMovimentos(dados, { tipo: '', deposito: '', evento: '', periodo: 'tudo', ...filtro }, new Date('2026-12-02T12:00:00Z')).map((m) => m.id ?? 'reserva');
  assert.deepEqual(f({}), [2, 'reserva', 1]);
  assert.deepEqual(f({ periodo: '30' }), [2, 'reserva']);
  assert.deepEqual(f({ periodo: 'mes' }), [2]);
  assert.deepEqual(f({ deposito: '1' }), ['reserva', 1]);
  assert.deepEqual(f({ evento: 'n:Baile' }), [1]);
  assert.deepEqual(f({ tipo: 'reserva', evento: '1' }), ['reserva']);
});

test('listas de frete: uma por evento que a pessoa acessa', () => {
  const l = (evento_id, reservado, alterado_em) => ({ evento_id, estoque_item_id: 1, quantidade: 5, saiu: 0, reservado, alterado_em });
  const listas = listasDeFrete({ eventos, frete: [l(1, 2, '2026-11-02'), l(1, 3, '2026-11-01'), l(9, 1, '2026-11-01')] });
  assert.deepEqual(listas.map((x) => [x.evento.id, x.linhas, x.reservadas, x.alterado, x.etapa.codigo]), [[1, 2, 5, '2026-11-02', 'montando']]);
});
