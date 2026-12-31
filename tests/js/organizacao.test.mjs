// Barra o código que volta a virar bagunça: arquivo ou função grande demais e função copiada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { arquivos, funcoes, linhas, nomes } from './medir.mjs';

const todos = arquivos();
const todas = todos.flatMap(funcoes);
const copias = (lista) => [...Map.groupBy(lista, (f) => f.corpo).values()].filter((g) => g.length > 1)
  .map((g) => g.map((f) => `${f.arquivo} ${f.nome}`).join(' = '));

test('nenhuma função é cópia de outra', () => assert.deepEqual(copias(todas), []));

test('a busca de cópias acha a mesma função com outro nome e outros espaços', () => {
  const lidas = [['a.js', 'export const soma = (a, b) => a + b;'], ['b.jsx', 'const mais = (a,b)=>a+b;']]
    .flatMap(([nome, codigo]) => funcoes({ nome, codigo }));
  assert.deepEqual(copias(lidas), ['a.js soma = b.jsx mais']);
});

// ---------- tamanho ----------
const LINHAS_ARQUIVO = 300, LINHAS_FUNCAO = 80;
// Só para baixar: dividiu, apague a linha. memoria-config.js é uma tabela (as colunas das 10 memórias), não lógica.
const ARQUIVOS_MAIORES = { 'app/js/memoria-config.js': 374 };
const FUNCOES_MAIORES = {
  'app/js/estoque-movimento.js abrirMovimento': 116, 'app/js/frete-imagem.js desenharImagem': 89, 'app/js/importar-memorias.js converterMemoria': 81,
  'app/js/tarefa-painel.js abrirTarefa': 134, 'telas/artistico.jsx Artistico': 211, 'telas/cadastros.jsx Catalogo': 81, 'telas/cronograma.jsx Cronograma': 206,
  'telas/documentacao.jsx Documentacao': 83, 'telas/frete.jsx Frete': 99, 'telas/importar.jsx Importar': 109, 'telas/item.jsx Item': 113,
  'telas/mao-de-obra.jsx MaoDeObra': 125, 'telas/memoria.jsx Memoria': 139, 'telas/planilha.jsx Planilha': 97, 'telas/pontos.jsx Pontos': 81,
};
const maiores = (lista, limite) => Object.fromEntries(lista.filter(([, n]) => n > limite));

test(`arquivo com até ${LINHAS_ARQUIVO} linhas`, () =>
  assert.deepEqual(maiores(todos.map((a) => [a.nome, linhas(a.codigo)]), LINHAS_ARQUIVO), ARQUIVOS_MAIORES));
test(`função com até ${LINHAS_FUNCAO} linhas`, () =>
  assert.deepEqual(maiores(todas.map((f) => [`${f.arquivo} ${f.nome}`, f.linhas]), LINHAS_FUNCAO), FUNCOES_MAIORES));

// ---------- nomes ----------
const DO_NAVEGADOR = new Set(['window', 'document', 'location', 'history', 'localStorage', 'sessionStorage', 'confirm', 'prompt', 'alert', 'matchMedia',
  'MutationObserver', 'innerWidth', 'innerHeight', 'addEventListener', 'getSelection', 'FontFace', 'Image', 'ClipboardItem']);
const semDono = (a) => { const { importados, declarados, usados } = nomes(a); return [...usados].filter((n) => !importados.has(n) && !declarados.has(n) && !DO_NAVEGADOR.has(n) && !(n in globalThis)); };
const semUso = (a) => { const { importados, usados } = nomes(a); return [...importados].filter((n) => !usados.has(n)); };
const porArquivo = (olhar) => todos.flatMap((a) => olhar(a).map((n) => `${a.nome} ${n}`));

test('todo nome usado foi declarado ou importado', () => assert.deepEqual(porArquivo(semDono), []));
test('nada é importado sem uso', () => assert.deepEqual(porArquivo(semUso), []));
test('a conferência de nomes enxerga peças, espalhamento e campos', () => {
  const a = { nome: 'x.jsx', codigo: "import { A, b, sobra } from './y.js';\nexport const C = ({ d, ...e }) => <A {...b(d)} {...falta(e.sobra)}><Peca x={{ sobra: 1 }} /></A>;" };
  assert.deepEqual([semDono(a), semUso(a)], [['falta', 'Peca'], ['sobra']]);
});
