// Kit de esqueleto: toda receita das telas só usa peças que existem, e cada peça gera HTML.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const APP = new URL('../../app/', import.meta.url);
const contexto = { window: {}, document: { querySelector: () => null } };
vm.runInNewContext(readFileSync(new URL('js/esqueleto.js', APP), 'utf8'), contexto);
const { PECAS } = contexto.window.BackstageEsqueleto;

// fora do app (sem menu nem esqueleto): login e a folha A4 de impressão
const FORA = ['index.html', 'frete-folha.html'];
const telas = readdirSync(APP).filter((f) => f.endsWith('.html') && !FORA.includes(f));

test('toda tela interna usa o kit e carrega esqueleto.js antes do módulo', () => {
  for (const f of telas) {
    const html = readFileSync(new URL(f, APP), 'utf8');
    assert.match(html, /<main class="main" aria-busy="true" data-esqueleto="[^"]+">/, f);
    assert.ok(html.indexOf('js/esqueleto.js') > 0 && html.indexOf('js/esqueleto.js') < html.indexOf('type="module"'), f);
  }
});

test('receitas só com peças conhecidas, e cada peça gera HTML', () => {
  for (const f of telas) {
    const receita = readFileSync(new URL(f, APP), 'utf8').match(/data-esqueleto="([^"]+)"/)[1];
    for (const p of receita.trim().split(/\s+/)) {
      const [nome, arg] = p.split(':');
      assert.ok(PECAS[nome], `${f}: peça desconhecida "${nome}"`);
      assert.match(PECAS[nome](arg), /class="sk/, `${f}: ${p} não gerou esqueleto`);
    }
  }
});

test('cabeçalho entende caminho, subtítulo e botões', () => {
  const h = PECAS.cab('ms3');
  assert.equal((h.match(/sk-btn/g) || []).length, 3);
  assert.equal((PECAS.cab('').match(/sk-btn/g) || []).length, 0);
  assert.equal((PECAS.kpis('4').match(/class="box"/g) || []).length, 4);
});
