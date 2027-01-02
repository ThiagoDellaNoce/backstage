import test from 'node:test';
import assert from 'node:assert/strict';
import { arquivoRoomlist, atracoesEmOrdem, camposDoCusto, chegada, daAtracao, erroNaAtracao, lerRoomlist, proximoTrecho, quartosPorTipo, situacoesPara, soma, sugestaoDoTrecho, trocarNecessario, vaiJunto } from '../../telas/artistico-regras.js';
import { paraIso } from '../../app/js/util.js';
import { arrastado, blocosDe, faixas, hora, lineupParaExcel, linhasLineup, MIN, trocasDe } from '../../telas/lineup-regras.js';

const as = (h, dia = 13) => paraIso(`2026-12-${dia}T${h}`);

test('atrações pela hora do show; sem horário por último, na ordem de cadastro', () => {
  const lista = [{ nome: 'C', ordem: 2 }, { nome: 'B', ordem: 1 }, { nome: 'A', ordem: 1 }, { nome: 'Z', ordem: 9, show_em: as('20:00') }];
  assert.deepEqual(atracoesEmOrdem(lista).map((a) => a.nome), ['Z', 'A', 'B', 'C']);
});

test('o que é da atração vem em ordem, e o aviso de apagar conta tudo', () => {
  const dados = { custos: [{ id: 2, atracao_id: 1, ordem: 1 }, { id: 1, atracao_id: 1 }, { id: 3, atracao_id: 9 }], hospedagens: [],
    transportes: [{ id: 1, atracao_id: 1, trecho: 'saida_cidade' }, { id: 2, atracao_id: 1, trecho: 'ida_show' }, { id: 3, atracao_id: 1, trecho: 'volta_show', saida_em: as('10:00') }] };
  const dela = daAtracao(dados, 1);
  assert.deepEqual([dela.custos.map((c) => c.id), dela.transportes.map((t) => t.id)], [[1, 2], [3, 2, 1]]);
  assert.equal(vaiJunto(dela), '2 itens de custo da planilha (e as tarefas deles), 3 trecho(s)');
  assert.equal(vaiJunto(daAtracao(dados, 5)), '');
});

test('duração: vazia pode, zero não', () => {
  assert.equal(erroNaAtracao({ duracao_min: null, passagem_som_min: 30 }), null);
  assert.match(erroNaAtracao({ duracao_min: 60, passagem_som_min: 0 }), /maior que zero/);
});

test('custos: total sem cancelados, Estimado ao lançar valor, voltar a ser necessário', () => {
  assert.equal(soma([{ valor_total: '100.5', situacao: 'estimado' }, { valor_total: 900, situacao: 'cancelado' }, { valor_total: null, situacao: 'sem_valor' }]), 100.5);
  const r = { fornecedor_nome: null, quantidade: 2, frequencia: null, valor_unitario: 50, situacao: 'sem_valor' };
  assert.deepEqual(camposDoCusto({ situacao: 'sem_valor' }, r), { fornecedor_nome: null, quantidade: 2, frequencia: 1, valor_unitario: 50, situacao: 'estimado' });
  assert.equal('situacao' in camposDoCusto({ situacao: 'sem_valor' }, { ...r, valor_unitario: null }), false);
  assert.equal(camposDoCusto({ situacao: 'orcado' }, r).situacao, 'sem_valor');   // voltar para Sem valor de propósito vale
  assert.equal(trocarNecessario({ situacao: 'orcado' }, true), 'cancelado');
  const item = { situacao: 'cancelado', quantidade: 1, frequencia: 1, valor_unitario: 0 };
  assert.deepEqual([trocarNecessario(item, true), trocarNecessario(item, false)], ['sem_valor', 'estimado']);
  const codigos = (c, admin) => situacoesPara(c, admin).map(([k]) => k);
  assert.ok(codigos({ situacao: 'orcado' }, true).includes('aprovado'));
  assert.deepEqual(codigos({ situacao: 'orcado' }, false), ['sem_valor', 'estimado', 'orcado']);
});

test('transporte: próximo trecho, sugestões e chegada no mesmo dia só com a hora', () => {
  assert.equal(proximoTrecho([{ trecho: 'chegada_cidade' }]), 'ida_passagem_som');
  assert.deepEqual(sugestaoDoTrecho('volta_show'), { veiculo: 'van', origem: 'Evento', destino: '' });
  assert.equal(sugestaoDoTrecho('saida_cidade').veiculo, 'aviao');
  assert.deepEqual([chegada({ saida_em: as('09:00'), chegada_em: as('10:30') }), chegada({ saida_em: as('23:00'), chegada_em: as('01:00', 14) }), chegada({})], ['10:30', '14/12 01:00', '—']);
});

test('roomlist: lê do Excel, pula o cabeçalho e reconhece o quarto', () => {
  assert.deepEqual(lerRoomlist('Hóspede\tFunção\r\nLia\tVoz\tDBL\t12\n\nTeo;;Quádruplo\nRui\t\tsuíte').map((r) => [r.hospede, r.funcao, r.tipo_quarto, r.numero_quarto]),
    [['Lia', 'Voz', 'duplo', '12'], ['Teo', null, 'quadruplo', null], ['Rui', null, null, null]]);
  assert.equal(quartosPorTipo([{ tipo_quarto: 'duplo' }, { tipo_quarto: 'single' }, { tipo_quarto: 'single' }, {}]), '2 single · 1 duplo');
});

test('arquivo do hotel: nome sem acento e texto com ; e aspas', () => {
  const { nome, texto } = arquivoRoomlist({ evento: 'Festa', atracao: 'Trio Pé', hotel: 'São João', hospedagem: { quem: null, checkin: '2026-12-13' }, hospedes: [{ hospede: 'A;B', tipo_quarto: 'triplo' }] });
  assert.equal(nome, 'roomlist-sao-joao-trio-pe.csv');
  assert.equal(texto, '\ufeffRoomlist · São João;Festa · Trio Pé;Check-in 13/12/2026 · Check-out —\r\n\r\nHóspede;Função;Tipo de quarto;Nº quarto\r\n"A;B";;Triplo;\r\n');
});

// ---------- Lineup ----------
const EVENTO = { nome: 'Festa', data_evento: '2026-12-13', hora_inicio: '20:00', hora_fim: '23:00' };
const show = (nome, h, duracao_min) => ({ nome, show_em: as(h), duracao_min });

test('lineup: conflito marca os dois, mesmo com um show curto no meio; troca de palco no vazio', () => {
  const b = blocosDe([show('C', '21:30', 30), show('A', '20:00', 120), show('B', '20:10', 10), show('D', '22:30')], 'show');
  assert.deepEqual(b.map((x) => [x.a.nome, !!x.conflito, x.semDuracao]), [['A', true, false], ['B', true, false], ['C', true, false], ['D', false, true]]);
  assert.deepEqual(trocasDe(b).map((t) => [hora(t.ini), hora(t.fim), t.min]), [['22:00', '22:30', 30]]);
  assert.deepEqual(trocasDe([]), []);
});

test('lineup: a grade segue o evento e cresce com quem fica de fora', () => {
  const grade = (evento, atracoes) => { const { show: s, passagem: p } = faixas(evento, atracoes, 30); return [s.ini, s.fim, p.ini, p.fim].map(hora); };
  assert.deepEqual(grade(EVENTO, []), ['20:00', '23:00', '10:00', '20:00']);
  assert.deepEqual(grade(EVENTO, [show('A', '19:45', 30), show('B', '22:50', 30), { nome: 'P', passagem_som_em: as('09:10') }]), ['19:30', '23:30', '09:00', '20:00']);
  assert.deepEqual(grade({ data_evento: '2026-12-13' }, []), ['20:00', '04:00', '10:00', '20:00']);
  assert.equal(faixas({ data_evento: '2026-12-13' }, [], 30).periodo, null);
});

test('lineup: arrastar cria, move e muda a duração', () => {
  assert.deepEqual(arrastado({ modo: 'novo', ini: 0, de: 5, ate: 3 }, 10), { ini: 30 * MIN, dur: 30 });
  assert.deepEqual(arrastado({ modo: 'mover', ini: 60 * MIN, dur: 45, de: 5, ate: 3 }, 10), { ini: 40 * MIN, dur: 45 });
  assert.deepEqual(arrastado({ modo: 'duracao', ini: 0, dur: 45, de: 0, ate: 1 }, 10), { ini: 0, dur: 60 });
  assert.equal(arrastado({ modo: 'duracao', ini: 0, dur: 45, de: 9, ate: 0 }, 10).dur, 10);
});

test('lineup para o Excel: faixas iguais, troca de palco e FIM', () => {
  const atracoes = [show('A', '20:00', 60), show('B', '21:30', 60)];
  assert.deepEqual(linhasLineup(EVENTO, atracoes, 'show', 30).map((l) => `${l.hora} ${l.nome}`), ['20:00 A', '20:30 A', '21:00 Troca de palco', '21:30 B', '22:00 B', '22:30 ', '23:00 FIM']);
  assert.deepEqual(lineupParaExcel(EVENTO, atracoes, 30).split('\n').slice(0, 3), ['Festa\t\t\tPassagens de som', 'Horário\tShow\t\tHorário\tPassagem', '20:00\tA\t\t10:00\t']);
});
