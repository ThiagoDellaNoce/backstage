// Lê o código das telas e devolve arquivos e funções, para tests/js/organizacao.test.mjs.
import { readFileSync, readdirSync } from 'node:fs';
import { parseSync } from 'rolldown/experimental';

const RAIZ = new URL('../../', import.meta.url);
const PASTAS = ['app/js/', 'telas/', 'telas/comum/'];
const FUNCOES = ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'];

export const arquivos = () => PASTAS.flatMap((pasta) => readdirSync(new URL(pasta, RAIZ))
  .filter((nome) => /\.jsx?$/.test(nome))
  .map((nome) => ({ nome: pasta + nome, codigo: readFileSync(new URL(pasta + nome, RAIZ), 'utf8') })));

export const linhas = (codigo) => codigo.trimEnd().split('\n').length;

// Só as funções com nome, declaradas no nível do arquivo; o corpo vem sem espaços, para comparar cópias.
export function funcoes({ nome: arquivo, codigo }) {
  const { program, errors } = parseSync(arquivo, codigo);
  if (errors.length) throw new Error(`${arquivo}: ${errors[0].message}`);
  const achadas = [];
  const guardar = (nome, no) => {
    const texto = codigo.slice(no.start, no.end);
    const semNome = no.type === 'FunctionDeclaration' ? texto.replace(/function\s+[\w$]+/, 'function') : texto;
    achadas.push({ arquivo, nome, linhas: linhas(texto), corpo: semNome.replace(/\s+/g, '') });
  };
  for (const item of program.body) {
    const no = item.declaration ?? item;
    if (no?.type === 'FunctionDeclaration') guardar(no.id?.name ?? 'default', no);
    for (const d of no?.declarations ?? []) if (FUNCOES.includes(d.init?.type)) guardar(d.id.name, d.init);
  }
  return achadas;
}

// Nomes de um padrão: a, { a, b: c = 1, ...d }, [e].
function nomesDo(no) {
  switch (no?.type) {
    case 'Identifier': return [no.name];
    case 'ObjectPattern': return no.properties.flatMap((p) => nomesDo(p.value ?? p.argument));
    case 'ArrayPattern': return no.elements.flatMap(nomesDo);
    case 'AssignmentPattern': return nomesDo(no.left);
    case 'RestElement': return nomesDo(no.argument);
    default: return [];
  }
}

/** O que o arquivo importa, declara (em qualquer nível) e usa. */
export function nomes({ nome, codigo }) {
  const importados = new Set(), declarados = new Set(), usados = new Set();
  const por = (onde, lista) => lista.forEach((n) => onde.add(n));
  (function andar(no, pai, campo) {
    if (Array.isArray(no)) { no.forEach((x) => andar(x, pai, campo)); return; }
    if (typeof no?.type !== 'string') return;
    if (no.type === 'ImportDeclaration') { por(importados, no.specifiers.map((s) => s.local.name)); return; }
    if (no.type === 'VariableDeclarator') por(declarados, nomesDo(no.id));
    if (no.params) por(declarados, [...no.params.flatMap(nomesDo), ...nomesDo(no.id)]);
    if (no.type === 'CatchClause') por(declarados, nomesDo(no.param));
    if (no.type === 'JSXIdentifier' && pai.type === 'JSXOpeningElement' && /^[A-Z]/.test(no.name)) usados.add(no.name);
    if (no.type === 'JSXIdentifier' && campo === 'object') usados.add(no.name);
    const soRotulo = (campo === 'property' || campo === 'key') && !pai.computed;
    const deDeclarar = campo === 'id' || campo === 'params' || campo === 'exported';
    if (no.type === 'Identifier' && !soRotulo && !deDeclarar) usados.add(no.name);
    for (const [k, v] of Object.entries(no)) if (v && typeof v === 'object') andar(v, no, k);
  })(parseSync(nome, codigo).program, {}, '');
  return { importados, declarados, usados };
}
