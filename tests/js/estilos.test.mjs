// Estilos das telas (telas/estilos/): um arquivo por assunto, todos ligados e sem sobras.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RAIZ = resolve(import.meta.dirname, '../..');
const PASTA = join(RAIZ, 'telas/estilos');
const ler = (f) => readFileSync(join(PASTA, f), 'utf8');
const arquivos = readdirSync(PASTA).filter((f) => f.endsWith('.css') && f !== 'telas.css');

test('todo arquivo de estilo está em telas.css', () => {
  const ligados = [...ler('telas.css').matchAll(/@import '\.\/(.+?)'/g)].map((m) => m[1]);
  assert.deepEqual([...ligados].sort(), [...arquivos].sort());
});

test('nenhum arquivo de estilo passa de 300 linhas', () => {
  assert.deepEqual(arquivos.filter((f) => ler(f).split('\n').length > 300), []);
});

test('toda classe com estilo é usada em alguma tela', () => {
  const codigo = ['telas', 'app/js'].flatMap((p) => readdirSync(join(RAIZ, p), { recursive: true }).filter((f) => /\.(jsx?|html)$/.test(f)).map((f) => readFileSync(join(RAIZ, p, f), 'utf8'))).join('\n');
  const palavras = new Set(codigo.match(/[\w-]+/g));
  const prefixos = [...new Set([...codigo.matchAll(/([\w-]+-)\$\{/g)].map((m) => m[1]))];   // classes montadas: `sit-${situacao}`
  const usada = (c) => palavras.has(c) || prefixos.some((p) => c.startsWith(p));
  const sobras = arquivos.flatMap((f) => [...new Set(ler(f).replace(/\/\*[\s\S]*?\*\//g, '').match(/\.[a-zA-Z][\w-]*(?=[^{}]*\{)/g))].map((c) => c.slice(1)).filter((c) => !usada(c)).map((c) => `${f}: .${c}`));
  assert.deepEqual(sobras, []);
});
