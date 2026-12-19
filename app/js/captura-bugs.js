// Captura de bugs: erros de JavaScript e falhas do Supabase vão para a tabela `bugs`
// (Controle geral → Bugs; o agente "Vigia de bugs" avisa o Della no app do Claude).
// Ligado em supabase.js: fetchComCaptura vai no cliente e ligarCaptura(cliente) liga o resto.
// Sem login, o banco recusa o registro em silêncio. Nada aqui pode travar ou quebrar a tela.

const MAX_POR_PAGINA = 15;   // por carregamento de página
const vistos = new Set();    // mesmo erro só uma vez por carregamento
const falhasRecentes = new Set();   // mensagens já registradas pelo fetch (o console.error da tela não repete)
let enviados = 0;
let cliente = null;
let dentro = false;

// Códigos do Postgres que são regra de negócio avisada na tela, não bug:
// P0001 = RAISE EXCEPTION das regras do banco (ex.: saldo negativo), 23505 = duplicado.
const CODIGOS_REGRA = new Set(['P0001', '23505']);

/** Erros que não são do Backstage ou não são bug (rede caiu, extensão do navegador…). */
export function devoIgnorar(mensagem = '', pilha = '') {
  const m = String(mensagem), p = String(pilha);
  if (!m.trim()) return true;
  if (/(chrome|moz|safari(-web)?)-extension:\/\//.test(m + p)) return true;
  return [
    /ResizeObserver loop/i,
    /^Script error\.?$/i,
    /Failed to fetch|NetworkError|Load failed|network connection was lost|The Internet connection appears to be offline/i,
    /AbortError|The (operation|user) aborted/i,
  ].some((r) => r.test(m));
}

/** Resumo de uma resposta com erro do Supabase. Devolve null quando não é bug. */
export function resumoFalha({ status, url, metodo = 'GET', corpo = null }) {
  if (status < 400 || status === 401) return null;              // 401 = sessão vencida, o login resolve
  const u = new URL(url, 'https://x');
  if (/\/auth\/v1\//.test(u.pathname) || /fn_registrar_bug/.test(u.pathname)) return null;
  if (corpo?.code && CODIGOS_REGRA.has(corpo.code)) return null;
  const caminho = u.pathname.replace(/^.*?\/(rest|functions|storage)\/v1\//, '$1/');
  const texto = corpo?.message || corpo?.error || corpo?.msg || `HTTP ${status}`;
  return {
    mensagem: `${metodo.toUpperCase()} ${caminho}: ${texto}`.slice(0, 500),
    detalhe: JSON.stringify({ status, code: corpo?.code, details: corpo?.details, hint: corpo?.hint, consulta: u.search.slice(0, 600) || undefined }),
    texto,
  };
}

/** Texto e pilha a partir dos argumentos de um console.error. */
export function deArgumentos(args) {
  const erro = args.find((a) => a instanceof Error);
  const obj = args.find((a) => a && typeof a === 'object' && !(a instanceof Error) && a.message);
  const textos = args.filter((a) => typeof a === 'string');
  const mensagem = erro?.message || obj?.message || textos.join(' ');
  const pilha = erro?.stack || (obj ? JSON.stringify({ code: obj.code, details: obj.details, hint: obj.hint }) : '');
  const prefixo = (erro || obj) && textos.length ? textos.join(' ') + ': ' : '';
  return { mensagem: (prefixo + (mensagem || '')).slice(0, 500), pilha, bruta: mensagem };
}

function paginaAtual() {
  return (location.pathname.split('/').pop() || 'index.html') + location.search;
}

function registrar(mensagem, detalhe, extra = {}) {
  try {
    if (!cliente || devoIgnorar(mensagem, detalhe)) return;
    const pagina = paginaAtual();
    const chave = mensagem + '|' + pagina;
    if (vistos.has(chave) || enviados >= MAX_POR_PAGINA) return;
    vistos.add(chave);
    enviados += 1;
    const contexto = {
      navegador: navigator.userAgent.slice(0, 200),
      tela: `${window.innerWidth}x${window.innerHeight}`,
      tema: document.documentElement.dataset.tema || undefined,
      ...extra,
    };
    cliente.rpc('fn_registrar_bug', { p_origem: 'app', p_mensagem: mensagem, p_detalhe: detalhe || null, p_pagina: pagina, p_contexto: contexto })
      .then(() => {}, () => {});
  } catch { /* nunca atrapalhar a tela */ }
}

/** fetch do cliente Supabase: devolve a resposta como sempre e, se for falha, registra o bug em paralelo. */
export async function fetchComCaptura(input, init) {
  const resposta = await fetch(input, init);
  if (resposta.status >= 400) {
    const url = typeof input === 'string' ? input : input.url;
    const metodo = init?.method || (typeof input === 'object' && input.method) || 'GET';
    resposta.clone().json().catch(() => null).then((corpo) => {
      const r = resumoFalha({ status: resposta.status, url, metodo, corpo });
      if (!r) return;
      falhasRecentes.add(r.texto);
      registrar(r.mensagem, r.detalhe);
    }).catch(() => {});
  }
  return resposta;
}

/** Liga os avisos globais: erro de JavaScript, promessa rejeitada sem tratamento e console.error das telas. */
export function ligarCaptura(c) {
  if (cliente || typeof window === 'undefined') return;
  cliente = c;

  window.addEventListener('error', (e) => {
    if (!e.message && !e.error) return;   // imagem ou arquivo que não carregou
    registrar(e.error?.message || e.message, e.error?.stack || `${e.filename || ''}:${e.lineno || ''}:${e.colno || ''}`);
  });

  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    registrar(r?.message || String(r ?? 'Promessa rejeitada'), r?.stack || '');
  });

  const original = console.error.bind(console);
  console.error = (...args) => {
    original(...args);
    if (dentro) return;
    dentro = true;
    try {
      const { mensagem, pilha, bruta } = deArgumentos(args);
      if (!falhasRecentes.has(bruta)) registrar(mensagem, pilha, { via: 'console.error' });
    } catch { /* nada */ } finally { dentro = false; }
  };
}
