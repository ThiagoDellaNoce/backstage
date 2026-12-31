// Importação de planilha: leitor de .xlsx, leitura das abas e plano (o que vai para o banco).
// tests/fixtures/importar-exemplo.xlsx = MOLDE v3 com algumas linhas preenchidas (itens, memórias, cronograma com 1 e com cor).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lerXlsx, refParaLC, serialParaData } from '../../app/js/xlsx-ler.js';
import { lerImportacao, numero, chave, referencias, tipoDaAba } from '../../app/js/importar-ler.js';
import { converterMemoria, dimensao } from '../../app/js/importar-memorias.js';
import { montarPlano } from '../../app/js/importar-montar.js';
import { acharUsuario, faseDoDia, linhaVazia, producaoDe, situacaoDe, valoresDe } from '../../app/js/importar-plano.js';

const raiz = new URL('../../', import.meta.url);
const ler = async (rel) => lerImportacao(await lerXlsx(readFileSync(new URL(rel, raiz))));

const CAT = [
  { id: 1, nome: 'Estrutura geral', ordem: 1, entra_no_cronograma: true }, { id: 2, nome: 'Estrutura eventual', ordem: 2, entra_no_cronograma: true },
  { id: 3, nome: 'Estrutura bar', ordem: 3, entra_no_cronograma: true }, { id: 4, nome: 'Técnica', ordem: 4, entra_no_cronograma: true },
  { id: 7, nome: 'Staff', ordem: 7, entra_no_cronograma: false }, { id: 8, nome: 'Extras', ordem: 8, entra_no_cronograma: true },
];
const it = (id, nome, categoria_id, tipo_memoria = 'nenhuma') => ({ id, nome, categoria_id, tipo_memoria, ativo: true, artistico: null, unidade: 'UND', ordem: id });
const CTX = {
  categorias: CAT,
  catalogo: [it(6, 'Banheiros químicos', 1, 'banheiro'), it(9, 'Gradil e tendas', 1, 'gradil_tenda'), it(10, 'Piso e fechamentos', 1, 'piso_fechamento'),
    it(62, 'Pisos', 1), it(8, 'Box Diversos', 1), it(26, 'Som e Luz Palco', 4), it(52, 'Seguranças', 7)],
  usuarios: [{ id: 'u-della', nome: 'Della', papel: 'planejamento' }, { id: 'u-oli', nome: 'Olliver', papel: 'gestor' },
    { id: 'u-ita', nome: 'Itamar', papel: 'produtor_geral' }, { id: 'u-jr', nome: 'Junior Pereira', papel: 'produtor_geral' }],
  fornecedores: [], eu: 'u-della',
};

test('xlsx-ler: referência de célula e datas do Excel', () => {
  assert.deepEqual(refParaLC('A1'), [0, 0]);
  assert.deepEqual(refParaLC('AB12'), [11, 27]);
  assert.equal(serialParaData(46108), '2026-03-27');
});

test('leitura do MOLDE v3 vazio: acha as abas e não inventa linhas', async () => {
  const l = await ler('referencia/MOLDE_-_PLANEJAMENTO_-_v3.xlsx');
  assert.equal(l.planilha.aba, 'PLANILHA DE TRABALHO - itens');
  assert.ok(l.planilha.linhas.length > 50);
  assert.equal(l.cronograma.linhas.length, 0);
  assert.equal(l.cronograma.dias.length, 22); // -18..-1, EVENTO, 1..3
  assert.equal(l.sugestao.data_evento, '2026-03-27');
  assert.equal(l.sugestao.publico, 3000);
  const plano = montarPlano(l, CTX, { data_evento: '2026-03-27' });
  assert.equal(plano.payload.itens.length, 0, 'molde sem nada preenchido não vira item');
  assert.equal(plano.payload.memorias.length, 0);
});

test('números, nomes e referências', () => {
  assert.equal(numero('1.234,50'), 1234.5);
  assert.equal(numero('R$ 20'), 20);
  assert.equal(numero('-'), null);
  assert.equal(chave(' Maquinário/Serviços '), 'maquinario servicos');
  assert.deepEqual(referencias("='PISO E FECHAMENTOS'!$G$8"), [{ aba: 'PISO E FECHAMENTOS', coluna: 6 }]);
  assert.deepEqual(referencias('=BOX!D17'), [{ aba: 'BOX', coluna: 3 }]);
  assert.equal(tipoDaAba('GRADIL E TENDAS'), 'gradil_tenda');
  assert.equal(tipoDaAba('PLANILHA DE TRABALHO - itens'), null);
  assert.deepEqual(dimensao('5,5 x 3m'), [5.5, 3]);
});

test('situação, produção, responsável e valores (regras combinadas)', () => {
  const s = (status, pagamento = '', unit = 0) => situacaoDe({ status, pagamento, unit, total: null });
  assert.equal(s('CONTRATADO'), 'contratado');
  assert.equal(s('CONTRATADO', 'SOLICITADO '), 'pagamento_solicitado');
  assert.equal(s('CONTRATADO', 'CONCLUIDO'), 'concluido');
  assert.equal(s('CONTRATAR'), 'aprovado');
  assert.equal(s('ORÇADO '), 'orcado');
  assert.equal(s('CONFIRMAR'), 'orcado');
  assert.equal(s('NÃO CONTRATADO'), 'cancelado');
  assert.equal(s('EM NEGOCIAÇÃO', '', 10), 'estimado');
  assert.equal(s('PENDENTE'), 'sem_valor');
  assert.equal(producaoDe('EM ANDAMENTO '), 'em_andamento');
  assert.equal(producaoDe('SOLICITADO'), 'em_andamento');
  assert.equal(acharUsuario('Fernando Olliver ', CTX.usuarios).id, 'u-oli');
  assert.equal(acharUsuario('Junior', CTX.usuarios).id, 'u-jr');
  assert.equal(acharUsuario('Giovanne', CTX.usuarios), null);
  assert.deepEqual(valoresDe({ qtd: 1, freq: 2, unit: null, total: 9000 }), { quantidade: 1, frequencia: 2, valor_unitario: 4500 });
  assert.deepEqual(valoresDe({ qtd: null, freq: null, unit: null, total: 500 }), { quantidade: 1, frequencia: 1, valor_unitario: 500 });
  assert.equal(faseDoDia(-1, 0), 'montagem');
  assert.equal(faseDoDia(1, 1), 'operacao');
  assert.equal(faseDoDia(2, 1), 'desmontagem');
  assert.equal(linhaVazia({ status: 'PENDENTE', item: 'Box', qtd: 0 }), true);
  assert.equal(linhaVazia({ status: 'ORÇADO', item: 'Box' }), false);
});

test('memórias: fechamento sem área, tenda com preço por tenda, linha inválida', () => {
  const f = converterMemoria('piso_fechamento', { item: 'FECHAMENTO', quantidade: 10, metragem_linear: 23 }, { metragem_linear: 35 });
  assert.equal(f.campos.area_m2, null);
  assert.equal(f.campos.metragem_linear, 23);
  assert.equal(f.campos.valor_unitario, 35);
  const p = converterMemoria('piso_fechamento', { item: 'PISO', quantidade: 2, largura: 10, comprimento: 20 }, {});
  assert.equal(p.campos.area_m2, 400);
  const t = converterMemoria('gradil_tenda', { item: 'TENDA', quantidade: 3, largura: 5, comprimento: 5 }, { tendas: 12 });
  assert.equal(t.campos.valor_unitario, 300); // 12/m² × 25 m² = 300 por tenda (sistema: qtd × unitário)
  assert.match(converterMemoria('gradil_tenda', { item: 'PALCO', quantidade: 1 }).erro, /não é Tenda/);
});

test('plano do exemplo: itens, grupos de memória, catálogo novo, cronograma', async () => {
  const l = await ler('tests/fixtures/importar-exemplo.xlsx');
  const plano = montarPlano(l, CTX, { data_evento: '2026-03-27', data_fim: '' }, { '3|palco movel xyz': { acao: 'ignorar' } });
  const { itens, catalogo, memorias, cronograma, setores } = plano.payload;
  const por = Object.fromEntries(itens.map((i) => [i.chave, i]));

  // Pisos + Fechamentos viram Piso e fechamentos (valor pela memória); situação = a mais atrasada das linhas
  assert.equal(por['M:piso_fechamento'].catalogo_item_id, 10);
  assert.equal(por['M:piso_fechamento'].situacao, 'estimado');
  assert.equal(por['M:piso_fechamento'].responsavel_id, 'u-oli');
  assert.match(por['M:piso_fechamento'].observacao, /Também na planilha: Fechamentos/);
  assert.equal(memorias.filter((m) => m.tipo === 'piso_fechamento').length, 3);
  // banheiros: preço da planilha vai para a memória
  assert.equal(memorias.find((m) => m.tipo === 'banheiro').campos.valor_unit_normal, 100);
  assert.deepEqual(setores, ['2.00 PISTA', '1.00 ENTRADA', '0.01 GERAL', '3.00 ÁREA VIP']);

  // item fora do catálogo: criar (padrão) e ignorar (escolha)
  assert.deepEqual(catalogo.map((c) => [c.nome, c.categoria_id]), [['Palco móvel XYZ', 2]]);
  assert.equal(itens.filter((i) => i.catalogo_chave).length, 1);
  assert.equal(plano.resumo.ignoradas, 1);
  assert.deepEqual(plano.resumo.respSemCadastro, ['Giovanne']);
  // Som e Luz: NÃO CONTRATADO = cancelado; Nota fiscal SIM na observação, Contrato PENDENTE não
  const som = itens.find((i) => i.catalogo_item_id === 26);
  assert.equal(som.situacao, 'cancelado');
  assert.equal(som.observacao, 'Nota fiscal: SIM');

  // cronograma: número 1 e célula pintada contam; fase pelo dia; Staff não liga ao item
  const crono = Object.fromEntries(cronograma.map((c) => [c.titulo, c]));
  assert.deepEqual(crono['Pisos · Piso (Pisos Brasil)'].dias, [{ dia: -3, fase: 'montagem' }, { dia: -2, fase: 'montagem' }]);
  assert.equal(crono['Pisos · Piso (Pisos Brasil)'].item_chave, 'M:piso_fechamento');
  assert.deepEqual(crono['Tendas (Tendas & Cia)'].dias.map((d) => d.fase), ['montagem', 'operacao', 'desmontagem']);
  assert.equal(crono['Seguranças'].item_chave, null);
  assert.deepEqual([...plano.modulos].sort(), ['banheiro', 'cronograma', 'gradil_tenda', 'piso_fechamento']);
  assert.deepEqual(plano.equipe.map((e) => e.usuario_id).sort(), ['u-ita', 'u-jr', 'u-oli']);
});

test('plano: "ligar" a item com memória entra no grupo; sem pular vazias as linhas do molde viram itens', async () => {
  const l = await ler('tests/fixtures/importar-exemplo.xlsx');
  const ligado = montarPlano(l, CTX, { data_evento: '2026-03-27' }, { '2|palco movel xyz': { acao: 'ligar', catalogo_item_id: 62 } });
  assert.equal(ligado.payload.catalogo.length, 1); // só o da Estrutura bar continua "criar"
  assert.equal(ligado.payload.itens.filter((i) => i.catalogo_item_id === 62).length, 1);
  const tudo = montarPlano(l, CTX, { data_evento: '2026-03-27' }, {}, { pularVazias: false });
  assert.ok(tudo.payload.itens.length > 10);
});
