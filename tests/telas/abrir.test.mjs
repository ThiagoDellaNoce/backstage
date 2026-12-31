// Abre todas as telas, com cada tipo de usuário, no computador e no celular.
// Compara o que a pessoa lê com tests/telas/referencia/. Mudou uma tela de propósito? Rode com ATUALIZAR=1 e confira o diff.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ligar, textoVisivel, RAIZ, TAMANHOS, USUARIOS } from './apoio.mjs';
import { TELAS } from './lista.mjs';

const REF = join(import.meta.dirname, 'referencia');
const ATUALIZAR = process.env.ATUALIZAR === '1';
const TIPOS = Object.keys(USUARIOS);
const BLOQUEIO = /(é|são) só para |Só gestor e planejamento podem /;
let app;
before(async () => { mkdirSync(REF, { recursive: true }); app = await ligar(); });
after(() => app.fechar());

test('toda página de app/ está na lista de telas', () => {
  const testadas = new Set(Object.values(TELAS).map((t) => t.url.split('?')[0]));
  assert.deepEqual(readdirSync(join(RAIZ, 'app')).filter((f) => f.endsWith('.html') && !testadas.has(f)), []);
});

test('telas', { concurrency: 10 }, async (t) => {
  await Promise.all(Object.entries(TELAS).map(([nome, tela]) => t.test(nome, async () => {
    const partes = [], problemas = [];
    for (const tipo of tela.semLogin ? [null] : TIPOS) {
      for (const tamanho of Object.keys(TAMANHOS)) {
        const onde = `${tipo || 'sem login'} · ${tamanho}`;
        const { pagina, erros, fechar } = await app.abrir(tela.url, { tipo, tamanho });
        try {
          const texto = await textoVisivel(pagina, tela.inteira ? 'body' : 'main');
          const largura = await pagina.evaluate(() => document.documentElement.scrollWidth);
          if (/Não foi possível carregar/.test(texto)) erros.push('a tela mostrou erro ao carregar');
          if (largura > TAMANHOS[tamanho].width) erros.push(`o conteúdo vaza da tela (${largura} px)`);
          if (tipo === 'freelancer' && /R\$\s*\d/.test(texto)) erros.push('freelancer viu valor em R$');
          const entra = !tela.quem || tela.quem.includes(tipo);
          if (tipo && entra === BLOQUEIO.test(texto.split('\n').slice(0, 3).join(' '))) erros.push(entra ? 'deveria entrar nesta tela' : 'não deveria entrar nesta tela');
          problemas.push(...new Set(erros.map((e) => `${onde}: ${e}`)));
          partes.push(`===== ${onde}\n${texto}\n`);
        } finally { await fechar(); }
      }
    }
    assert.deepEqual(problemas, []);

    const arq = join(REF, `${nome}.txt`), atual = partes.join('\n');
    if (ATUALIZAR) { writeFileSync(arq, atual); return; }
    assert.ok(existsSync(arq), `falta a referência de "${nome}": rode com ATUALIZAR=1`);
    assert.equal(atual, readFileSync(arq, 'utf8'));
  })));
});
