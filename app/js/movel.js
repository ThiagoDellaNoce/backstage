// Celular (até 760 px): barra do topo com ☰, menu lateral virando gaveta e barra fixa embaixo.
// No computador essas peças ficam escondidas pelo CSS (layout.css, bloco "Celular").
import { esc } from './util.js';
import { pode } from './permissoes.js';

const IC = {
  painel: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  eventos: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  tarefas: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
  sugestoes: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
const icone = (k) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;

const TITULO = {
  painel: 'Painel', eventos: 'Eventos', tarefas: 'Minhas tarefas', controle: 'Controle de tarefas', sugestoes: 'Sugestões',
  cadastros: 'Cadastros', historico: 'Histórico', 'novos-usuarios': 'Novos usuários', bugs: 'Bugs', estoque: 'Estoque', relatorios: 'Relatórios',
};

let escutando = false;

/** Abre/fecha a gaveta do menu (celular). */
export function menuAberto(sim) {
  document.body.classList.toggle('menu-aberto', sim);
  document.querySelectorAll('[data-abre-menu]').forEach((b) => b.setAttribute('aria-expanded', String(sim)));
  if (sim) document.querySelector('nav.side a, nav.side button')?.focus({ preventScroll: true });
}

/**
 * Monta (ou remonta) a barra do topo e a barra de baixo do celular.
 * @param ativo  id do item do menu da tela atual
 * @param noEvento  { evento: {id, nome} } quando a tela é de um evento
 */
export function montarMovel(app, nav, usuario, ativo, noEvento) {
  app.querySelectorAll(':scope > .topo-movel, :scope > .barra-movel, :scope > .veu').forEach((e) => e.remove());
  nav.id = 'menu-principal';

  const titulo = noEvento ? noEvento.evento.nome : (TITULO[ativo] || 'Backstage');
  const topo = document.createElement('header');
  topo.className = 'topo-movel';
  topo.innerHTML = `
    <button type="button" class="topo-btn" data-abre-menu aria-controls="menu-principal" aria-expanded="false" aria-label="Abrir o menu">${icone('menu')}</button>
    <a class="marca-movel" href="painel.html" aria-label="Backstage: ir para o Painel"></a>
    <span class="topo-titulo">${esc(titulo)}</span>
    <button type="button" class="topo-btn" data-recarregar aria-label="Recarregar os dados desta tela" title="Atualizar">↻</button>`;

  // Barra de baixo: dentro de um evento, "Eventos" leva para a Visão geral dele
  const itens = [
    { id: 'painel', nome: 'Painel', href: 'painel.html', ic: 'painel' },
    noEvento
      ? { id: 'eventos', nome: 'Evento', href: `evento.html?id=${noEvento.evento.id}`, ic: 'eventos' }
      : { id: 'eventos', nome: 'Eventos', href: 'eventos.html', ic: 'eventos' },
    { id: 'tarefas', nome: 'Tarefas', href: 'painel.html#tarefas', ic: 'tarefas' },
    ...(pode('sugestoes') ? [{ id: 'sugestoes', nome: 'Sugestões', href: 'sugestoes.html', ic: 'sugestoes' }] : []),
  ];
  const barra = document.createElement('nav');
  barra.className = 'barra-movel';
  barra.setAttribute('aria-label', 'Atalhos');
  barra.innerHTML = itens.map((i) => `<a href="${i.href}"${i.id === ativo ? ' class="on" aria-current="page"' : ''}>${icone(i.ic)}<span>${i.nome}</span></a>`).join('')
    + `<button type="button" data-abre-menu aria-controls="menu-principal" aria-expanded="false">${icone('menu')}<span>Menu</span></button>`;

  const veu = document.createElement('div');
  veu.className = 'veu';
  veu.addEventListener('click', () => menuAberto(false));

  app.prepend(topo);
  app.append(veu, barra);

  [topo, barra].forEach((el) => el.querySelectorAll('[data-abre-menu]').forEach((b) =>
    b.addEventListener('click', () => menuAberto(!document.body.classList.contains('menu-aberto')))));
  topo.querySelector('[data-recarregar]').addEventListener('click', () => location.reload());
  nav.addEventListener('click', (e) => { if (e.target.closest('a[href]')) menuAberto(false); });

  if (!escutando) {
    escutando = true;
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('menu-aberto')) menuAberto(false); });
    // Abas do evento: no celular elas rolam de lado; a aba atual aparece sem precisar rolar.
    // Tabelas .cartoes-movel: cada célula ganha o título da coluna (o CSS mostra no celular).
    const ajustar = () => {
      const on = document.querySelector('main .abas a.on');
      if (on && !on.dataset.visto && matchMedia('(max-width: 760px)').matches) {
        on.dataset.visto = '1';
        const abas = on.closest('.abas');
        abas.scrollLeft = on.offsetLeft - (abas.clientWidth - on.offsetWidth) / 2;
      }
      document.querySelectorAll('table.cartoes-movel').forEach(rotular);
    };
    new MutationObserver(ajustar).observe(app.querySelector('main') || app, { childList: true, subtree: true });
    ajustar();
  }
}

/** Põe em cada célula (data-rot) o título da sua coluna. */
export function rotular(tabela) {
  const tits = [...tabela.querySelectorAll('thead th')].map((th) => th.textContent.trim());
  if (!tits.length) return;
  tabela.querySelectorAll('tbody tr').forEach((tr) => {
    let col = 0;
    for (const td of tr.children) {
      if (!td.dataset.rot && tits[col]) td.dataset.rot = tits[col];
      col += Number(td.getAttribute('colspan')) || 1;
    }
  });
}

/** Número (bolinha) num link do menu e do mesmo link na barra de baixo. */
export function marcarConta(href, n, titulo) {
  document.querySelectorAll(`nav.side a[href="${href}"], .barra-movel a[href="${href}"]`).forEach((a) => {
    a.querySelector('.conta')?.remove();
    if (n) a.insertAdjacentHTML('beforeend', `<span class="conta" title="${esc(titulo)}">${n}</span>`);
  });
}
