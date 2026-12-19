// Menu lateral comum às telas internas (+ submenu e abas quando se está dentro de um evento).
import { sair } from './auth.js';
import { supabase } from './supabase.js';
import { esc, MEMORIAS } from './util.js';
import { MEMORIAS_PRONTAS } from './memoria-config.js';
import { montarFlutuante } from './flutuante.js';
import { montarMovel, marcarConta } from './movel.js';

// href nulo = tela ainda não construída (aparece como "em breve")
const MENU = [
  { id: 'painel', nome: 'Painel', href: 'painel.html' },
  { id: 'eventos', nome: 'Eventos', href: 'eventos.html' },
  { id: 'tarefas', nome: 'Minhas tarefas', href: 'painel.html#tarefas' },
  { id: 'controle', nome: 'Controle de tarefas', href: 'controle-tarefas.html', admin: true },   // gestão e planejamento
  { id: 'sugestoes', nome: 'Sugestões dos agentes', href: 'sugestoes.html' },                   // agentes (branch agentes)
  { sec: 'Empresa' },
  { id: 'estoque', nome: 'Estoque', href: 'estoque.html' },
  { id: 'cadastros', nome: 'Cadastros', href: 'cadastros.html' },
  { sec: 'Controle geral', papel: 'planejamento' },   // seção só do planejamento
  { id: 'historico', nome: 'Histórico', href: 'historico.html', papel: 'planejamento' },
  { id: 'novos-usuarios', nome: 'Novos usuários', href: 'novos-usuarios.html', papel: 'planejamento' },
  { id: 'bugs', nome: 'Bugs', href: 'bugs.html', papel: 'planejamento' },
];

// Abas do evento, na ordem combinada. Pagamentos fica sempre por último e desabilitada.
export const ABAS_EVENTO = [
  { codigo: 'visao_geral', nome: 'Visão geral', href: 'evento.html' },
  { codigo: 'pontos', nome: 'Pontos de atenção', href: 'pontos.html', fixa: true },   // não depende do checklist
  { codigo: 'tarefas', nome: 'Tarefas', href: 'tarefas.html', fixa: true },
  { codigo: 'planilha', nome: 'Planilha de trabalho', href: 'planilha.html' },
  { codigo: 'cronograma', nome: 'Cronograma', href: 'cronograma.html' },
  { codigo: 'artistico', nome: 'Artístico', href: 'artistico.html' },
  { codigo: 'documentacao', nome: 'Documentação', href: 'documentacao.html' },
  { codigo: 'frete', nome: 'Lista de frete', href: 'frete.html' },
];

/** Abas visíveis de um evento, conforme o checklist (evento_modulos ativos). */
export function abasDoEvento(ativos) {
  const on = new Set(ativos);
  return ABAS_EVENTO.filter((a) => a.fixa || on.has(a.codigo));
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

  const sub = noEvento
    ? `<div class="sub"><div class="ev" title="${esc(noEvento.evento.nome)}">${esc(noEvento.evento.nome)}</div>${noEvento.abas.map((a) => itemAba(a, noEvento.evento.id, noEvento.aba)
      + (a.codigo === 'planilha' && noEvento.memorias?.length
        ? `<div class="sub2">${noEvento.memorias.map((m) => (MEMORIAS_PRONTAS.has(m)
          ? `<a href="memoria.html?id=${noEvento.evento.id}&tipo=${m}"${noEvento.aba === `mem:${m}` ? ' class="on" aria-current="page"' : ''}>${esc(MEMORIAS[m])}</a>`
          : `<span class="item-off" aria-disabled="true" title="Memória de cálculo: em breve">${esc(MEMORIAS[m])}</span>`)).join('')}</div>` : '')).join('')}${PAGAMENTOS}</div>`
    : '';

  nav.innerHTML = '<div class="marca">backstage</div><button type="button" class="atualizar" data-atualizar title="Recarregar os dados desta tela">↻ Atualizar</button>' + MENU.filter((m) => (!m.papel || m.papel === usuario.papel) && (!m.admin || usuario.admin)).map((m) => {
    if (m.sec) return `<div class="sec">${esc(m.sec)}</div>`;
    if (!m.href) return `<span class="item-off" aria-disabled="true">${esc(m.nome)}<span class="breve">em breve</span></span>`;
    const on = m.id === ativo && !noEvento;
    const link = `<a href="${m.href}"${on ? ' class="on" aria-current="page"' : m.id === ativo ? ' class="par"' : ''}>${esc(m.nome)}</a>`;
    return m.id === ativo ? link + sub : link;
  }).join('') +
    '<div class="espaco"></div>';

  if (window.BackstageTema) nav.appendChild(window.BackstageTema.box());

  const s = document.createElement('a');
  s.href = '#';
  s.dataset.sair = '';
  s.textContent = `Sair · ${usuario.nome}`;
  s.addEventListener('click', (e) => { e.preventDefault(); sair(); });
  nav.appendChild(s);

  nav.querySelector('[data-atualizar]').addEventListener('click', (e) => { e.currentTarget.disabled = true; e.currentTarget.textContent = '↻ Atualizando…'; location.reload(); });
  if (novo) app.prepend(nav);
  montarMovel(app, nav, usuario, ativo, noEvento);   // celular: barra do topo, gaveta e barra de baixo
  contarTarefas(nav, usuario);
  contarSugestoes(nav);
  if (usuario.papel === 'planejamento') { contarPedidos(nav); contarBugs(nav); }
  montarFlutuante(usuario, noEvento?.evento);   // botão + flutuante (Criar tarefa)
  return app.querySelector('main');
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
    const rs = await Promise.all(qs);
    if (rs.some((r) => r.error)) return;
    const n = rs.reduce((s, r) => s + (r.count || 0), 0);
    marcarConta('painel.html#tarefas', n, `${n} tarefa(s) aberta(s)`);
  } catch { /* sem tarefas ainda */ }
}
