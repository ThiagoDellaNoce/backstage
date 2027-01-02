// Contas de um evento: formulário (Novo, Editar e Importar) e lista de Eventos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anoDe, anosDe, datasDoEvento, dimensionar, EVENTO_VAZIO, limparDados, paraCriar, validarDados } from '../../telas/comum/evento-regras.js';
import { filtrar, selosDocumentos } from '../../telas/eventos-regras.js';

const ANO = new Date().getFullYear();
const ev = (mais) => ({ ...EVENTO_VAZIO, nome: 'Festa', data_evento: `${ANO}-12-10`, ...mais });

test('dimensionamento arredonda para cima e segue a ordem', () => {
  const parametros = [{ nome: 'Seguranças', unidade: 'un', pessoas_por_unidade: '100', ordem: 2 }, { nome: 'Baias', unidade: 'un', pessoas_por_unidade: 250, ordem: 1 }];
  assert.deepEqual(dimensionar(501, parametros).map((l) => [l.nome, l.valor]), [['Baias', 3], ['Seguranças', 6]]);
  for (const publico of [0, NaN, -1]) assert.deepEqual(dimensionar(publico, parametros), []);
});

test('validação: o mínimo passa e cada erro aponta o campo', () => {
  const erros = (mais) => Object.keys(validarDados(ev(mais)));
  assert.deepEqual(erros(), []);
  assert.deepEqual(validarDados(EVENTO_VAZIO), { nome: 'Dê um nome ao evento.', data_evento: 'Informe a data do evento (dia 0).' });
  assert.deepEqual(erros({ nome: '  ' }), ['nome']);
  assert.deepEqual(erros({ data_evento: `${ANO + 6}-01-01` }), ['data_evento']);
  assert.deepEqual(erros({ data_evento: '2025-09-27' }), []);   // eventos de 2025 em diante continuam editáveis
  assert.deepEqual(erros({ data_evento: '2024-12-31' }), ['data_evento']);
  assert.deepEqual(erros({ hora_fim: '08:00' }), ['hora_inicio']);
  assert.deepEqual(erros({ data_fim: `${ANO}-12-09` }), ['data_fim']);
  assert.deepEqual(erros({ publico_estimado: '8.000' }), []);
  assert.deepEqual(erros({ publico_estimado: '8 mil' }), ['publico_estimado']);
});

test('dados para o banco: vazio vira nulo ao editar e texto vazio ao criar', () => {
  const e = ev({ nome: ' Festa ', local: ' ', publico_estimado: '8.000', hora_inicio: '22:00' });
  assert.deepEqual(limparDados(e), { nome: 'Festa', contratante: null, local: null, cidade: null, data_evento: `${ANO}-12-10`, data_fim: null,
    hora_inicio: '22:00', hora_fim: null, publico_estimado: 8000, exige_contratos: false });
  assert.equal(limparDados(ev()).publico_estimado, null);
  assert.deepEqual(paraCriar(e), { ...e, nome: 'Festa', publico_estimado: '8000' });
});

test('datas do evento, com o horário quando houver', () => {
  assert.equal(datasDoEvento({ data_evento: '2027-03-06' }), '06/03/2027');
  assert.equal(datasDoEvento({ data_evento: '2027-03-06', data_fim: '2027-03-06' }), '06/03/2027');
  assert.equal(datasDoEvento({ data_evento: '2027-03-06', data_fim: '2027-03-07', hora_inicio: '22:00', hora_fim: '08:00' }), '06/03/2027 a 07/03/2027 · 22:00 às 08:00');
});

const HOJE = '2026-12-15';
const LISTA = [
  { id: 1, nome: 'Réveillon', local: 'Orla', status: 'planejamento', data_evento: '2026-12-31' },
  { id: 2, nome: 'Congresso', cidade: 'Uberaba', status: 'operacao', data_evento: '2026-11-28', data_fim: '2026-12-15' },
  { id: 3, nome: 'Corrida', contratante: 'Prefeitura', status: 'encerrado', data_evento: '2026-12-01' },
  { id: 4, nome: 'Antigo', status: 'encerrado', data_evento: '2026-11-30' },
];
const ids = (f) => filtrar([...LISTA, { id: 5, nome: 'Outro ano', status: 'encerrado', data_evento: '2025-12-20' }], { ano: 2026, q: '', status: '', periodo: 'todos', ...f }, HOJE).map((e) => e.id);

test('anos: de 2025 ao ano atual, mais os anos dos eventos', () => {
  assert.equal(anoDe({ data_evento: '2026-12-31', data_fim: '2027-01-01' }), 2026);
  assert.deepEqual(anosDe([], 2027), [2025, 2026, 2027]);
  assert.deepEqual(anosDe([{ data_evento: '2028-01-10' }, { data_evento: '2025-01-10' }], 2027), [2025, 2026, 2027, 2028]);
});

test('Eventos: o ano vem antes de todos os outros filtros', () => {
  assert.deepEqual(ids({ ano: 2025 }), [5]);
  assert.deepEqual(ids({ ano: 2027 }), []);
  assert.deepEqual(ids({ ano: 2026, q: 'outro ano' }), []);
});

test('Eventos: período, status e busca', () => {
  assert.deepEqual(ids({}), [2, 4, 3, 1]);
  assert.deepEqual(ids({ periodo: 'proximos' }), [2, 3, 1]);   // até 14 dias depois do fim
  assert.deepEqual(ids({ periodo: 'passados' }), [3, 4]);      // do mais novo para o mais antigo; o que termina hoje não passou
  assert.deepEqual(ids({ periodo: 'mes' }), [2, 3, 1]);        // o que começou antes e entra no mês conta
  assert.deepEqual(ids({ status: 'encerrado' }), [4, 3]);
  for (const [q, id] of [[' reveillon ', 1], ['ORLA', 1], ['uberaba', 2], ['prefeit', 3]]) assert.deepEqual(ids({ q }), [id]);
});

test('Eventos: selos dos documentos', () => {
  const evento = { status: 'planejamento', data_evento: '2026-12-20' };
  const selos = (docs, e = evento) => selosDocumentos(e, docs.map(([status, prazo_dia_relativo = null]) => ({ status, prazo_dia_relativo })), HOJE).map((s) => s.texto);
  assert.deepEqual(selos([]), []);
  assert.deepEqual(selos([['aprovado']]), ['Docs em dia']);
  assert.deepEqual(selos([['pendente', -6], ['pendente', -5], ['pendente'], ['indeferido', -6]]), ['1 doc indeferido', '1 doc atrasado', '2 docs pendentes']);
  assert.deepEqual(selos([['pendente', -6]], { ...evento, status: 'encerrado' }), []);
});
