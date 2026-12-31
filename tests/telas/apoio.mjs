// Abre as telas do app num navegador de verdade, com dados inventados no lugar do Supabase.
// Dados: tests/dados/ (nada vem do banco). Cliente falso: docs/pdf/fotos/falso.js.
import http from 'node:http';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
export const RAIZ = resolve(import.meta.dirname, '../..');
export const APP = join(RAIZ, 'dist');   // o site montado (npm run build): app/ + telas/ em React
const ler = (p) => readFileSync(join(RAIZ, p), 'utf8');

const FALSO = ler('docs/pdf/fotos/falso.js');
const DADOS = JSON.parse(ler('tests/dados/exemplo.json'));
const RPC = ler('tests/dados/rpc.json');

/** Um usuário de cada tipo (docs/permissoes.md). */
export const USUARIOS = {
  planejamento: '10ac05ac-7334-4798-9199-c2c192841b56',
  gestor: '20000000-0000-4000-8000-000000000004',
  produtor: '20000000-0000-4000-8000-000000000002',
  freelancer: '20000000-0000-4000-8000-000000000006',
};
const SEM_CADASTRO = '20000000-0000-4000-8000-000000000099';   // tipo 'semCadastro': tem conta do Google, mas não está em `usuarios`
export const TAMANHOS = { computador: { width: 1440, height: 900 }, celular: { width: 390, height: 844 } };
export const AGORA = '2026-12-01T10:00:00-03:00';

/** Visões r_* (sem valores): mesmas linhas, com as colunas que o banco devolve vazias. */
function comVisoesSemValor(dados) {
  const pasta = 'supabase/migrations';
  const sql = readdirSync(join(RAIZ, pasta)).sort().map((f) => ler(`${pasta}/${f}`)).join('\n');
  const valores = ['valor_unitario', 'valor_estimado', 'valor_total', 'valor_estimado_ref', 'item_valor', 'item_valor_unitario', 'item_valor_estimado'];
  const saida = { ...dados };
  for (const [, visao, corpo] of sql.matchAll(/CREATE (?:OR REPLACE )?VIEW (r_\w+)([\s\S]*?);/gi)) {
    const tabela = visao.slice(2);
    if (!dados[tabela]) continue;
    const vazias = new Set([...corpo.matchAll(/NULL::[\w(),]+ AS (\w+)/gi)].map((m) => m[1]));
    if (tabela.startsWith('v_')) valores.forEach((c) => vazias.add(c));
    saida[visao] = dados[tabela].map((l) => Object.fromEntries(Object.entries(l).map(([c, v]) => [c, vazias.has(c) ? null : v])));
  }
  return JSON.stringify(saida);
}
const TODOS_OS_DADOS = comVisoesSemValor(DADOS);

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
function servidor() {
  return new Promise((ok) => {
    const s = http.createServer(async (req, res) => {
      const arq = join(APP, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!arq.startsWith(APP) || !existsSync(arq) || !extname(arq)) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': TIPOS[extname(arq)] || 'application/octet-stream' }).end(await readFile(arq));
    }).listen(0, '127.0.0.1', () => ok(s));
  });
}

/** Liga o site e o navegador. Feche com `fechar()`. */
export async function ligar() {
  const [srv, navegador] = await Promise.all([servidor(), chromium.launch({ args: ['--lang=pt-BR'] })]);
  const base = `http://127.0.0.1:${srv.address().port}/`;

  /** Abre uma tela já carregada. `mais` = linhas a mais, por tabela; `vazias` = tabelas sem nenhuma linha; `quebrar` = tabela ou função que responde erro; `email` e `pedido` = conta do Google e situação do pedido de acesso (login). `erros` junta o que quebrou (JavaScript, console.error, arquivo que falta). */
  async function abrir(url, { tipo = 'planejamento', tamanho = 'computador', quebrar = null, mais = null, vazias = [], email = null, pedido = null } = {}) {
    const celular = tamanho === 'celular';
    const contexto = await navegador.newContext({
      viewport: TAMANHOS[tamanho], isMobile: celular, hasTouch: celular, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo',
    });
    const js = (body, contentType) => (r) => r.fulfill({ status: 200, contentType, body });
    // O último route registrado vale primeiro: nada sai para a internet, só o que está listado aqui.
    await contexto.route((u) => !u.href.startsWith(base), (r) => r.abort());
    await contexto.route('https://fonts.googleapis.com/**', js('', 'text/css'));
    await contexto.route('https://esm.sh/**', js(FALSO, 'text/javascript'));
    const dados = mais || vazias.length ? comVisoesSemValor({ ...DADOS, ...Object.fromEntries(vazias.map((t) => [t, []])),
      ...Object.fromEntries(Object.entries(mais || {}).map(([t, l]) => [t, [...DADOS[t], ...l]])) }) : TODOS_OS_DADOS;
    await contexto.route('**/__dados.json', js(dados, 'application/json'));
    await contexto.route('**/__rpc.json', js(RPC, 'application/json'));

    const pagina = await contexto.newPage();
    const erros = [];
    pagina.on('pageerror', (e) => erros.push(`JavaScript: ${e.message}`));
    pagina.on('console', (c) => { if (c.type() === 'error') erros.push(`console: ${c.text()}`); });
    pagina.on('response', (r) => { if (r.status() >= 400) erros.push(`arquivo que falta: ${r.url().replace(base, '')}`); });
    await pagina.clock.setFixedTime(new Date(AGORA));
    await pagina.addInitScript(([id, quebrar, email, pedido]) => {
      if (quebrar) localStorage.setItem('__quebrar', quebrar);   // esta tabela responde erro
      if (email) localStorage.setItem('__email', email);
      if (pedido) localStorage.setItem('__pedido', pedido);
      if (id) localStorage.setItem('__usuario', id); else localStorage.setItem('__semsessao', '1');
      Math.random = () => 0;   // frase do dia sempre igual
    }, [tipo ? USUARIOS[tipo] ?? SEM_CADASTRO : null, quebrar, email, pedido]);
    await pagina.goto(base + url, { waitUntil: 'load' });
    await pagina.waitForFunction(() => ![...document.querySelectorAll('[aria-busy="true"]')].some((e) => e.getClientRects().length), null, { timeout: 10000 })
      .catch(() => erros.push('a tela não terminou de carregar'));
    await pagina.waitForLoadState('networkidle');
    return { pagina, erros, gravacoes: () => pagina.evaluate(() => JSON.parse(sessionStorage.getItem('__gravacoes') || '[]')), fechar: () => contexto.close() };
  }
  return { abrir, base, fechar: async () => { await navegador.close(); srv.close(); } };
}

/** O que a pessoa lê na tela: textos visíveis e o conteúdo dos campos. */
export function textoVisivel(pagina, dentroDe = 'body') {
  return pagina.evaluate((dentroDe) => {
    const raiz = document.querySelector(dentroDe);
    const visivel = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const limpa = (t) => t.replace(/[ \t\u00a0]+/g, ' ').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
    const campos = [...raiz.querySelectorAll('input,select,textarea')].filter(visivel).map((c) => {
      const nome = c.getAttribute('aria-label') || c.dataset.campo || c.name || c.id || c.placeholder || c.type;
      const valor = c.type === 'checkbox' || c.type === 'radio' ? (c.checked ? 'marcado' : 'desmarcado')
        : c.tagName === 'SELECT' ? c.selectedOptions[0]?.textContent.trim() ?? '' : c.value;
      return `[${nome}] ${valor}${c.disabled ? ' (travado)' : ''}`;
    });
    return `${limpa(raiz.innerText)}\n--- campos\n${campos.join('\n')}`;
  }, dentroDe);
}
