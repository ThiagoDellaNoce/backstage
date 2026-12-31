import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PERMISSOES, tipoDe, tabelaPara, comVisualizacao, pode, aplicarPermissoes } from '../../app/js/permissoes.js';

const APP = new URL('../../app/', import.meta.url);
const daPasta = (pasta, tipos) => readdirSync(new URL(pasta, APP)).filter((f) => tipos.test(f)).map((f) => pasta + f);
const arquivos = [...daPasta('js/', /\.js$/), ...daPasta('./', /\.html$/), ...daPasta('../telas/', /\.jsx?$/), ...daPasta('../telas/comum/', /\.jsx?$/)].map((f) => [f, readFileSync(new URL(f, APP), 'utf8')]);

test('papel vira tipo: todo produtor e o arquiteto são produtores', () => {
  assert.equal(tipoDe('gestor'), 'G');
  assert.equal(tipoDe('planejamento'), 'P');
  assert.equal(tipoDe('freelance'), 'F');
  for (const p of ['arquiteto', 'produtor_geral', 'produtor_bar', 'produtor_palco', 'produtor_logistica', 'produtor_mao_obra', 'produtor_estrutural']) assert.equal(tipoDe(p), 'R', p);
});

test('toda chave usada nas telas existe no mapa, e toda chave do mapa é usada', () => {
  const usadas = new Map();
  for (const [nome, texto] of arquivos) {
    if (nome === 'js/permissoes.js') continue;
    for (const m of texto.matchAll(/data-pode="([^"$]+)"|\bpode\('([^']+)'\)|barrarTela\(\w+, '([^']+)'/g)) usadas.set(m[1] || m[2] || m[3], nome);
  }
  for (const [chave, nome] of usadas) assert.ok(PERMISSOES[chave], `${chave} em ${nome} não está em PERMISSOES`);
  for (const chave of Object.keys(PERMISSOES)) assert.ok(usadas.has(chave) || arquivos.some(([n, t]) => n !== 'js/permissoes.js' && t.includes(`'${chave}'`)), `${chave} não é usada em nenhuma tela`);
});

test('freelancer lê as visões sem valor; produtor só a de fornecedores; gestão lê as tabelas', () => {
  assert.equal(tabelaPara('F', 'v_planilha'), 'r_v_planilha');
  assert.equal(tabelaPara('F', 'eventos'), 'eventos');
  assert.equal(tabelaPara('R', 'fornecedores'), 'r_fornecedores');
  assert.equal(tabelaPara('R', 'v_planilha'), 'v_planilha');
  for (const t of ['G', 'P']) assert.equal(tabelaPara(t, 'fornecedores'), 'fornecedores');
});

test('visões trocadas na tela existem na migration', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/20261227010000_permissoes_por_tipo.sql', import.meta.url), 'utf8');
  for (const [, texto] of arquivos) for (const m of texto.matchAll(/\.from\('([a-z_]+)'\)/g)) {
    const t = tabelaPara('F', m[1]);
    if (t !== m[1]) assert.match(sql, new RegExp(`CREATE VIEW ${t}\\b`), t);
  }
});

test('visualizar como: só o planejamento, e a pessoa continua sendo ela mesma', () => {
  const della = { id: 1, papel: 'planejamento', admin: true };
  assert.deepEqual(comVisualizacao(della, 'produtor'), { id: 1, papel: 'produtor_geral', admin: false, podeVerComo: true, verComo: 'produtor' });
  assert.equal(comVisualizacao(della, 'gestor').admin, true);
  assert.equal(comVisualizacao(della, 'freelancer').papel, 'freelance');
  assert.equal(comVisualizacao(della, null), della);
  const gestor = { id: 2, papel: 'gestor', admin: true };
  assert.equal(comVisualizacao(gestor, 'produtor'), gestor);
});

test('pode() depois do login: freelancer sem valores, chave desconhecida nunca', () => {
  assert.equal(pode('valores'), true); // sem login (testes) nada é escondido
  globalThis.document = { createElement: () => ({}), getElementById: () => null, head: { append: () => {} } };
  const pedidos = [];
  aplicarPermissoes({ papel: 'freelance' }, { from: (t) => pedidos.push(t) });
  assert.equal(pode('valores'), false);
  assert.equal(pode('item.adicionar'), false);
  const erro = console.error; console.error = () => {};
  assert.equal(pode('nao.existe'), false);
  console.error = erro;
  delete globalThis.document;
});
