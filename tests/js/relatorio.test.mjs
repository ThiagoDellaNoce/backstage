// Relatório (beta): contas do evento, pacotes por período e medidas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerTudo } from '../../app/js/util.js';
import { resumoEvento, pacotes, filtrarPacotes, medidasPorPeriodo, periodoDe, periodosDoAno, entra, tsv } from '../../telas/relatorio-regras.js';

const item = (o) => ({ arquivado: false, frequencia: 1, categoria_nome: 'Estrutura geral', categoria_ordem: 1, tipo_memoria: 'nenhuma', ...o });

test('períodos', () => {
  assert.deepEqual(periodoDe('2026-02-28', 'bimestre'), { k: '2026-B1', nome: '1º bim. 26', ordem: 202601 });
  assert.equal(periodoDe('2026-03-01', 'bimestre').k, '2026-B2');
  assert.equal(periodoDe('2026-12-05', 'trimestre').k, '2026-T4');
  assert.equal(periodoDe('2026-07-01', 'semestre').k, '2026-S2');
  assert.equal(periodoDe('2026-09-10', 'mes').nome, 'set/26');
  assert.equal(periodosDoAno(2026, 'bimestre').length, 6);
  assert.equal(periodosDoAno(2026, 'mes')[11].k, '2026-12');
  assert.equal(entra('contratado', 'fechado'), true);
  assert.equal(entra('orcado', 'fechado'), false);
  assert.equal(entra('orcado', 'estimado'), true);
  assert.equal(entra('cancelado', 'estimado'), false);
});

test('resumo do evento: valores, custo por pessoa, categorias, medidas, cronograma, tarefas, artístico', () => {
  const r = resumoEvento({
    evento: { publico_estimado: 1000 },
    itens: [
      item({ item_nome: 'Piso', situacao: 'contratado', valor_total: 30000, fornecedor_nome: 'Pisos BR' }),
      item({ item_nome: 'Som', situacao: 'orcado', valor_total: 9000, categoria_nome: 'Técnica', categoria_ordem: 4 }),
      item({ item_nome: 'Palco', situacao: 'cancelado', valor_total: 5000 }),
      item({ item_nome: 'Cachê', situacao: 'aprovado', valor_total: 20000, artistico: 'cache', categoria_nome: 'Artístico', fornecedor_nome: 'pisos br ' }),
    ],
    medidas: [{ medida: 'piso_m2', situacao: 'contratado', quantidade: '400' }, { medida: 'piso_m2', situacao: 'orcado', quantidade: '100' }],
    linhasCrono: [
      { setor_id: 1, cronograma_marcacoes: [{ dia_relativo: -3, fase: 'montagem' }, { dia_relativo: -3, fase: 'montagem' }, { dia_relativo: 0, fase: 'operacao' }] },
      { setor_id: 2, cronograma_marcacoes: [{ dia_relativo: -2, fase: 'montagem' }, { dia_relativo: 1, fase: 'desmontagem' }] },
    ],
    tarefas: [
      { tipo: 'negociar', status: 'concluida', prazo: '2026-12-10', criado_em: '2026-12-01T10:00:00Z', concluida_em: '2026-12-03T10:00:00Z' },
      { tipo: 'negociar', status: 'concluida', prazo: '2026-12-01', criado_em: '2026-11-28T10:00:00Z', concluida_em: '2026-12-02T10:00:00Z' },
      { tipo: 'contratar', status: 'aberta', prazo: '2026-12-15' },
      { tipo: 'pagamento', status: 'aberta', prazo: '2026-12-30' },
      { tipo: 'aprovar', status: 'cancelada', prazo: '2026-12-01' },
    ],
    atracoes: 2, quartos: 5,
  }, 'fechado', '2026-12-19');
  assert.deepEqual(r.valores, { estimado: 59000, orcado: 9000, fechado: 50000, pctFechado: 85 });
  assert.equal(r.total, 50000);
  assert.equal(r.custoPessoa, 50);
  assert.equal(r.nItens, 2);
  assert.equal(r.nFornecedores, 1, 'mesmo fornecedor com maiúscula/espaço diferentes');
  assert.deepEqual(r.categorias.map((c) => c.nome), ['Estrutura geral', 'Artístico']);
  assert.equal(r.medidas.piso_m2, 400, 'só o fechado');
  assert.deepEqual(r.crono, { montagem: 2, operacao: 1, desmontagem: 1, inicio: -3, fim: 1, setores: 2, linhas: 2 });
  assert.equal(r.tarefas.total, 4);
  assert.equal(r.tarefas.atrasadas, 1);
  assert.equal(r.tarefas.noPrazoPct, 33); // 1 no prazo ÷ (2 concluídas + 1 atrasada)
  assert.equal(r.tarefas.mediaDias, 3);
  assert.deepEqual(r.artistico, { atracoes: 2, hospedagens: 0, quartos: 5, trechos: 0, custo: 20000, cache: 20000 });
  const est = resumoEvento({ evento: { publico_estimado: 1000 }, itens: [item({ situacao: 'orcado', valor_total: 9000 })] }, 'estimado');
  assert.equal(est.total, 9000);
});

test('pacotes: soma por período, qtd × diárias, preço médio e fornecedor principal', () => {
  const eventos = { 1: { data_evento: '2026-01-20' }, 2: { data_evento: '2026-02-10' }, 3: { data_evento: '2026-05-01' } };
  const itens = [
    item({ evento_id: 1, catalogo_item_id: 10, item_nome: 'Piso e fechamentos', tipo_memoria: 'piso_fechamento', quantidade_final: 400, frequencia: 3, valor_total: 36000, situacao: 'contratado', fornecedor_nome: 'A' }),
    item({ evento_id: 2, catalogo_item_id: 10, item_nome: 'Piso e fechamentos', tipo_memoria: 'piso_fechamento', quantidade_final: 200, frequencia: 1, valor_total: 6000, situacao: 'aprovado', fornecedor_nome: 'B' }),
    item({ evento_id: 3, catalogo_item_id: 10, item_nome: 'Piso e fechamentos', tipo_memoria: 'piso_fechamento', quantidade_final: 100, frequencia: 1, valor_total: 5000, situacao: 'orcado' }),
    item({ evento_id: 1, catalogo_item_id: 52, item_nome: 'Seguranças', quantidade_final: 20, valor_total: 3600, situacao: 'concluido', unidade: 'UND', categoria_nome: 'Staff', categoria_ordem: 7 }),
  ];
  const r = pacotes(itens, eventos, 'bimestre', 'fechado', periodosDoAno(2026, 'bimestre'));
  const piso = r.linhas.find((l) => l.catalogo_item_id === 10);
  assert.deepEqual(piso.por['2026-B1'], { qtd: 600, qtdDia: 1400, valor: 42000, eventos: 2 });
  assert.equal(piso.por['2026-B3'], undefined, 'orçado não entra no fechado');
  assert.equal(piso.unidade, 'm² de piso');
  assert.equal(piso.precoMedio, 30);    // 42000 ÷ 1400 m²·dia
  assert.equal(piso.precoMin, 30);
  assert.equal(piso.principal, 'A');
  assert.equal(piso.nFornecedores, 2);
  assert.equal(r.linhas[0].catalogo_item_id, 10, 'ordem: categoria, depois valor');
  const est = pacotes(itens, eventos, 'bimestre', 'estimado', []);
  assert.equal(est.linhas.find((l) => l.catalogo_item_id === 10).por['2026-B3'].qtd, 100);
});

test('medidas por período e texto para o Excel', () => {
  const eventos = { 1: { data_evento: '2026-01-20' }, 2: { data_evento: '2026-02-10' } };
  const m = medidasPorPeriodo([
    { evento_id: 1, medida: 'piso_m2', situacao: 'contratado', quantidade: '400' },
    { evento_id: 2, medida: 'piso_m2', situacao: 'aprovado', quantidade: '840' },
    { evento_id: 2, medida: 'piso_m2', situacao: 'orcado', quantidade: '50' },
  ], eventos, 'bimestre', 'fechado');
  assert.deepEqual(m.piso_m2, { total: 1240, '2026-B1': 1240 });
  assert.equal(tsv([['Item', 'Qtd'], ['Piso', 1240.5]]), 'Item\tQtd\nPiso\t1240,5');
});

test('filtro de pacotes: nome, categoria ou fornecedor, sem diferenciar maiúsculas', () => {
  const linhas = [{ nome: 'Piso', categoria: 'Estrutura', principal: 'Pisos BR' }, { nome: 'Som', categoria: 'Técnica', principal: null }];
  const nomes = (q) => filtrarPacotes(linhas, q).map((l) => l.nome);
  assert.deepEqual([nomes(''), nomes(' pisos br '), nomes('TÉC'), nomes('xyz')], [['Piso', 'Som'], ['Piso'], ['Som'], []]);
});

test('busca em páginas: o banco devolve no máximo 1.000 linhas por vez', async () => {
  const banco = Array.from({ length: 2000 }, (_, i) => i), pedidos = [];
  const pagina = async (de, ate) => { pedidos.push([de, ate]); return { data: banco.slice(de, ate + 1) }; };
  assert.deepEqual(await lerTudo(pagina), banco);
  assert.deepEqual(pedidos, [[0, 999], [1000, 1999], [2000, 2999]]);
  await assert.rejects(lerTudo(async () => ({ error: new Error('falha') })), /falha/);
});
