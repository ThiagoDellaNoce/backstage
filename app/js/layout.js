// Menu lateral comum às telas internas (+ submenu e abas quando se está dentro de um evento).
import { sair } from './auth.js';
import { supabase } from './supabase.js';
import { esc, MEMORIAS } from './util.js';
import { MEMORIAS_PRONTAS } from './memoria-config.js';
import { montarFlutuante } from './flutuante.js';
import { montarMovel, marcarConta } from './movel.js';
import { pode, trocarVerComo, VER_COMO } from './permissoes.js';

// href nulo = tela ainda não construída (aparece como "em breve")
// Grupos pelo uso (item 8, 19/12/2026): o que pede ação minha · os eventos · a empresa · a administração (só planejamento)
const MENU = [
  { sec: 'Meu dia' },
  { id: 'painel', nome: 'Painel', href: 'painel.html' },
  { id: 'tarefas', nome: 'Minhas tarefas', href: 'painel.html#tarefas' },
  { id: 'sugestoes', nome: 'Sugestões dos agentes', href: 'sugestoes.html', pode: 'sugestoes' },
  { sec: 'Eventos' },
  { id: 'eventos', nome: 'Eventos', href: 'eventos.html' },                                     // dentro de um evento, recolhível (abas do evento)
  { id: 'controle', nome: 'Controle de tarefas', href: 'controle-tarefas.html', admin: true },   // gestão e planejamento
  { id: 'relatorios', nome: 'Relatórios (beta)', href: 'relatorios.html', admin: true },        // item 9: comparar eventos e pacotes
  { sec: 'Empresa' },
  { id: 'estoque', nome: 'Estoque', href: 'estoque.html' },
  { id: 'cadastros', nome: 'Cadastros', href: 'cadastros.html' },
  { sec: 'Administração', admin: true },   // era "Controle geral"; o gestor vê só o Histórico
  { id: 'novos-usuarios', nome: 'Novos usuários', href: 'novos-usuarios.html', papel: 'planejamento' },
  { id: 'historico', nome: 'Histórico', href: 'historico.html', pode: 'historico' },
  { id: 'bugs', nome: 'Bugs', href: 'bugs.html', papel: 'planejamento' },
];

// Itens com filhos são recolhíveis (▾/▸). A escolha fica guardada no navegador.
const CHAVE_RECOLHIDO = 'backstage-menu-recolhido';
const lerRecolhidos = () => { try { return JSON.parse(localStorage.getItem(CHAVE_RECOLHIDO) || '{}'); } catch { return {}; } };
function guardarRecolhido(chave, recolhido) {
  try { const r = lerRecolhidos(); r[chave] = recolhido; localStorage.setItem(CHAVE_RECOLHIDO, JSON.stringify(r)); } catch { /* sem armazenamento */ }
}
const seta = (aberto, chave, rotulo, alvo) =>
  `<button type="button" class="recolher" data-recolher="${chave}" aria-expanded="${aberto}" aria-controls="${alvo}" title="${aberto ? 'Recolher' : 'Abrir'} ${esc(rotulo)}">${aberto ? '▾' : '▸'}</button>`;

// Abas do evento, na ordem combinada. Pagamentos fica sempre por último e desabilitada.
export const ABAS_EVENTO = [
  { codigo: 'visao_geral', nome: 'Visão geral', href: 'evento.html' },
  { codigo: 'pontos', nome: 'Pontos de atenção', href: 'pontos.html', fixa: true },   // não depende do checklist
  { codigo: 'tarefas', nome: 'Tarefas', href: 'tarefas.html', fixa: true },
  { codigo: 'planilha', nome: 'Planilha de trabalho', href: 'planilha.html' },
  { codigo: 'cronograma', nome: 'Cronograma', href: 'cronograma.html' },
  { codigo: 'mao_de_obra', nome: 'Mão de obra', href: 'mao-de-obra.html' },
  { codigo: 'artistico', nome: 'Artístico', href: 'artistico.html' },
  { codigo: 'documentacao', nome: 'Documentação', href: 'documentacao.html' },
  { codigo: 'frete', nome: 'Lista de frete', href: 'frete.html' },
  { codigo: 'relatorio', nome: 'Relatório (beta)', href: 'relatorio.html', fixa: true, admin: true },   // item 9: só gestão e planejamento
];

let usuarioAtual = null;   // guardado pelo montarLayout (as telas o chamam antes de montar as abas)

/** Abas visíveis de um evento, conforme o checklist (evento_modulos ativos) e o papel de quem está logado. */
export function abasDoEvento(ativos) {
  const on = new Set(ativos);
  return ABAS_EVENTO.filter((a) => (a.fixa || on.has(a.codigo)) && (!a.admin || usuarioAtual?.admin));
}

function itemAba(a, eventoId, ativa) {
  if (!a.href) return `<span class="item-off" aria-disabled="true" title="Em breve">${esc(a.nome)}<span class="breve">em breve</span></span>`;
  const on = a.codigo === ativa;
  return `<a href="${a.href}?id=${eventoId}"${on ? ' class="on" aria-current="page"' : ''}>${esc(a.nome)}</a>`;
}
const PAGAMENTOS = '<span class="item-off" aria-disabled="true" title="Os pagamentos seguem no sistema atual da EXP">Pagamentos<span class="breve">em breve</span></span>';

/** Barra de abas do evento (topo do conteúdo). */
export function htmlAbas(evento, abas, ativa) {
  return `<nav class="abas" aria-label="Seções do evento">${abas.map((a) => itemAba(a, evento.id, ativa)).join('')}${PAGAMENTOS}</nav>`;
}

/**
 * Monta o menu dentro de <div class="app"> e devolve o <main> para a tela preencher.
 * @param {object} usuario  vindo de exigirLogin()
 * @param {string} ativo    id do item do menu da tela atual
 * @param {object} [noEvento]  { evento: {id, nome}, abas, aba ('planilha', 'mem:<tipo>'…), memorias?: [código] } para o submenu do evento
 */
export function montarLayout(usuario, ativo, noEvento) {
  usuarioAtual = usuario;
  const app = document.querySelector('.app');
  let nav = app.querySelector('nav.side');
  const novo = !nav;
  if (novo) {
    nav = document.createElement('nav');
    nav.className = 'side';
    nav.setAttribute('aria-label', 'Menu principal');
  }
  nav.removeAttribute('aria-busy');
  // O <main> continua "carregando" enquanto tiver o esqueleto (js/esqueleto.js tira o aviso quando a tela o substituir)
  const principal = app.querySelector('main');
  if (principal && !principal.querySelector(':scope > [data-sk]')) principal.removeAttribute('aria-busy');

  // Submenu do evento (recolhível) e, dentro dele, as memórias de cálculo (recolhíveis; abertas na Planilha e nas memórias)
  const recolhidos = lerRecolhidos();
  const subAberto = noEvento ? recolhidos.evento !== true : false;
  const naPlanilha = noEvento && (noEvento.aba === 'planilha' || String(noEvento.aba || '').startsWith('mem:'));
  const memAberto = naPlanilha;
  const memorias = noEvento?.memorias || [];
  const htmlMemorias = () => `<div class="mem-grupo">${seta(memAberto, 'memorias', 'as memórias de cálculo', 'menu-mem')}
      <button type="button" class="mem-titulo" data-recolher="memorias">Memórias de cálculo <span class="muted">(${memorias.length})</span></button></div>
    <div class="sub2" id="menu-mem"${memAberto ? '' : ' hidden'}>${memorias.map((m) => (MEMORIAS_PRONTAS.has(m)
      ? `<a href="memoria.html?id=${noEvento.evento.id}&tipo=${m}"${noEvento.aba === `mem:${m}` ? ' class="on" aria-current="page"' : ''}>${esc(MEMORIAS[m])}</a>`
      : `<span class="item-off" aria-disabled="true" title="Memória de cálculo: em breve">${esc(MEMORIAS[m])}</span>`)).join('')}</div>`;
  const sub = noEvento
    ? `<div class="sub" id="menu-evento"${subAberto ? '' : ' hidden'}><div class="ev" title="${esc(noEvento.evento.nome)}">${esc(noEvento.evento.nome)}</div>${noEvento.abas.map((a) => itemAba(a, noEvento.evento.id, noEvento.aba)
      + (a.codigo === 'planilha' && memorias.length ? htmlMemorias() : '')).join('')}${PAGAMENTOS}</div>`
    : '';

  nav.innerHTML = '<div class="topo-marca"><div class="marca">backstage</div><button type="button" class="atualizar" data-atualizar title="Atualizar: recarregar os dados desta tela" aria-label="Atualizar">↻</button></div>'
    + MENU.filter((m) => (!m.papel || m.papel === usuario.papel) && (!m.admin || usuario.admin) && (!m.pode || pode(m.pode))).map((m) => {
      if (m.sec) return `<div class="sec">${esc(m.sec)}</div>`;
      if (!m.href) return `<span class="item-off" aria-disabled="true">${esc(m.nome)}<span class="breve">em breve</span></span>`;
      const on = m.id === ativo && !noEvento;
      const link = `<a href="${m.href}"${on ? ' class="on" aria-current="page"' : m.id === ativo ? ' class="par"' : ''}>${esc(m.nome)}</a>`;
      if (m.id === ativo && noEvento) return `<div class="com-filhos">${link}${seta(subAberto, 'evento', 'as abas do evento', 'menu-evento')}</div>${sub}`;
      return link;
    }).join('') +
    '<div class="espaco"></div>';

  if (usuario.podeVerComo) nav.appendChild(caixaVerComo(usuario));
  if (window.BackstageTema) nav.appendChild(window.BackstageTema.box());

  const s = document.createElement('a');
  s.href = '#';
  s.dataset.sair = '';
  s.textContent = `Sair · ${usuario.nome}`;
  s.addEventListener('click', (e) => { e.preventDefault(); sair(); });
  nav.appendChild(s);

  nav.querySelector('[data-atualizar]').addEventListener('click', (e) => { e.currentTarget.disabled = true; e.currentTarget.classList.add('girando'); location.reload(); });
  // ▾/▸ dos itens com filhos (evento: guarda a escolha; memórias: só nesta tela)
  nav.querySelectorAll('[data-recolher]').forEach((b) => b.addEventListener('click', () => {
    const chave = b.dataset.recolher;
    const alvo = nav.querySelector(chave === 'evento' ? '#menu-evento' : '#menu-mem');
    if (!alvo) return;
    const abrir = alvo.hidden;
    alvo.hidden = !abrir;
    nav.querySelectorAll(`button.recolher[data-recolher="${chave}"]`).forEach((s) => {
      s.textContent = abrir ? '▾' : '▸';
      s.setAttribute('aria-expanded', String(abrir));
      s.title = `${abrir ? 'Recolher' : 'Abrir'} ${chave === 'evento' ? 'as abas do evento' : 'as memórias de cálculo'}`;
    });
    if (chave === 'evento') guardarRecolhido('evento', !abrir);
  }));
  if (novo) app.prepend(nav);
  montarMovel(app, nav, usuario, ativo, noEvento);   // celular: barra do topo, gaveta e barra de baixo
  contarTarefas(nav, usuario);
  if (pode('sugestoes')) contarSugestoes(nav);
  if (usuario.papel === 'planejamento') { contarPedidos(nav); contarBugs(nav); }
  if (pode('tarefa.criar')) montarFlutuante(usuario, noEvento?.evento);   // botão + flutuante (Criar tarefa)
  avisarVerComo(app, usuario);
  return app.querySelector('main');
}

// ---------- Visualizar como (acima do tema, só para o planejamento) ----------
const VER_OPCOES = [['', 'Voltar ao normal'], ...Object.entries(VER_COMO).map(([v, o]) => [v, `Visualizar como ${o.nome}`])];

function caixaVerComo(usuario) {
  const atual = usuario.verComo || '';
  const w = document.createElement('div');
  w.className = 'ver-como';
  w.setAttribute('role', 'group');
  w.setAttribute('aria-label', 'Visualizar como');
  w.innerHTML = [...VER_OPCOES.slice(1), VER_OPCOES[0]].map(([v, nome]) =>
    `<button type="button" data-ver="${v}"${v === atual ? ' class="on"' : ''} aria-pressed="${v === atual}"${!v && !atual ? ' disabled' : ''}>${nome}</button>`).join('');
  w.addEventListener('click', (e) => { const b = e.target.closest('[data-ver]'); if (b && b.dataset.ver !== atual) trocarVerComo(b.dataset.ver || null); });
  return w;
}

/** Faixa no topo da tela enquanto se visualiza como outro tipo: ninguém esquece que está nesse modo. */
function avisarVerComo(app, usuario) {
  app.querySelector('.faixa-ver-como')?.remove();
  if (!usuario.verComo) return;
  const f = document.createElement('div');
  f.className = 'faixa-ver-como';
  f.setAttribute('role', 'status');
  f.innerHTML = `<span>Visualizando como <b>${VER_COMO[usuario.verComo].nome}</b>. O que você salvar vale de verdade.</span>
    <button type="button">Voltar ao normal</button>`;
  f.querySelector('button').addEventListener('click', () => trocarVerComo(null));
  const topo = app.querySelector(':scope > .topo-movel');
  if (topo) topo.after(f); else app.append(f);   // no celular fica grudada embaixo da barra do topo
}

/** Pedidos de acesso esperando o planejamento, no item "Novos usuários" (sem a migration 24, não mostra nada). */
async function contarPedidos(nav) {
  try {
    const { count, error } = await supabase.from('acesso_pedidos').select('id', { count: 'exact', head: true }).eq('status', 'pendente');
    if (!error) marcarConta('novos-usuarios.html', count, `${count} pedido(s) de acesso`);
  } catch { /* sem pedidos ainda */ }
}

/** Bugs abertos, no item "Bugs" (sem a migration 33, não mostra nada). */
async function contarBugs(nav) {
  try {
    const { count, error } = await supabase.from('bugs').select('id', { count: 'exact', head: true }).eq('status', 'aberto');
    if (!error) marcarConta('bugs.html', count, `${count} bug(s) aberto(s)`);
  } catch { /* sem bugs ainda */ }
}

/** Sugestões dos agentes esperando aprovação (sem a migration 28, não mostra nada). */
async function contarSugestoes(nav) {
  try {
    const { count, error } = await supabase.from('agente_sugestoes').select('id', { count: 'exact', head: true }).eq('status', 'pendente');
    if (!error) marcarConta('sugestoes.html', count, `${count} sugestão(ões) para aprovar`);
  } catch { /* sem agentes ainda */ }
}

/** Número de tarefas abertas da pessoa no item "Minhas tarefas" (sem travar a tela; sem a migration, não mostra nada). */
async function contarTarefas(nav, usuario) {
  try {
    const qs = [supabase.from('tarefas').select('id', { count: 'exact', head: true }).eq('status', 'aberta').eq('responsavel_id', usuario.id)];
    if (usuario.admin) qs.push(supabase.from('tarefas').select('id', { count: 'exact', head: true }).eq('status', 'aberta').eq('tipo', 'aprovar'));
    if (usuario.papel === 'planejamento') qs.push(supabase.from('tarefas').select('id', { count: 'exact', head: true }).eq('status', 'aberta').is('responsavel_id', null).not('mao_obra_data', 'is', null));
    const rs = await Promise.all(qs);
    if (rs.some((r) => r.error)) return;
    const n = rs.reduce((s, r) => s + (r.count || 0), 0);
    marcarConta('painel.html#tarefas', n, `${n} tarefa(s) aberta(s)`);
  } catch { /* sem tarefas ainda */ }
}
