// Kit de esqueleto (skeleton screen) — script comum (não é módulo): roda na hora, antes do login e dos dados.
// Cada tela diz só QUAIS peças usa, em ordem:
//   <nav class="side" aria-busy="true" data-esqueleto-menu="evento">   (menu com o submenu do evento)
//   <main class="main" aria-busy="true" data-esqueleto="cab:m2 abas kpis:4 lista:3">
// As peças usam as mesmas classes das telas (.cabecalho, .abas, .kpis, .filtros, .chips, .cards, .linha2, .box…),
// então o espaço é o mesmo da tela pronta e nada pula quando os dados chegam.
//
// Peças (n = número):
//   frase         topo do Painel (data, frase do dia, botão)
//   cab:[m][s][n] cabeçalho: m = caminho "Eventos / …" · s = linha de subtítulo · n = botões à direita (ex.: cab:m2, cab:s1, cab:ms3)
//   abas          barra de abas
//   passos:n      passos do assistente (Novo evento)
//   kpis:n        cartões de indicadores
//   filtros:n     campo de busca + n listas de escolha       selects:n   só as n listas
//   chips:n       botões-filtro redondos
//   lista:n       caixa com título e n linhas               tabela:n    caixa com cabeçalho e n linhas
//   par:n         duas caixas lado a lado (n linhas cada)    graficos    duas caixas com área de gráfico
//   cards:n       grade de cartões                           colunas:n   quadro com n colunas
//   form:n        formulário de 2 colunas (n linhas) com o painel lateral
//   botoes:n      botões alinhados à direita                 texto       uma linha de texto solta
//   bloco:altura  bloco liso (altura em px)
// Leitor de tela: o <main> fica aria-busy até a tela trocar o esqueleto pelo conteúdo.
(function () {
  const W = [62, 48, 70, 55, 66, 52, 58, 45, 60, 50, 68, 54];          // larguras variadas (%), sempre iguais
  const w = (i, k = 1) => Math.round(W[i % W.length] * k);
  const sk = (estilo, cls = '') => `<span class="sk${cls ? ' ' + cls : ''}" style="${estilo}"></span>`;
  const linha = (larg, alt = 12, mais = '') => sk(`width:${larg}%;height:${alt}px;${mais}`, 'sk-linha');
  const vezes = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const caixa = (corpo, extra = '') => `<section class="box"${extra}>${corpo}</section>`;
  const titulo = (i = 0) => linha(w(i, 0.5), 16, 'margin:0 0 14px');
  const btns = (n) => vezes(n, (i) => sk(`width:${i === n - 1 ? 140 : 110}px`, 'sk-btn'));

  const PECAS = {
    frase: () => `<div class="cabecalho"><div style="flex:1">${linha(18)}${linha(45, 28, 'margin:6px 0')}${linha(10, 10)}</div>
      <div class="lado">${btns(1)}</div></div>`,

    cab: (arg = '') => {
      const m = arg.includes('m'), s = arg.includes('s'), n = Number(arg.replace(/\D/g, '') || 0);
      return `<div class="cabecalho"><div style="flex:1">${m ? linha(22, 12, 'margin:0 0 8px') : ''}${linha(m ? 32 : 26, 28, 'margin:0')}${s ? linha(38, 12, 'margin:8px 0 0') : ''}</div>
        ${n ? `<div class="lado">${btns(n)}</div>` : ''}</div>`;
    },

    abas: () => `<div class="abas" aria-hidden="true">${vezes(8, (i) => sk(`width:${[72, 118, 56, 128, 86, 66, 92, 84][i]}px;height:14px;margin:14px 12px`))}</div>`,

    passos: (n = 4) => `<div class="passos">${vezes(n, (i) => sk(`width:${[150, 130, 110, 110][i % 4]}px;height:36px;border-radius:99px`))}</div>`,

    kpis: (n = 3) => `<div class="kpis">${vezes(n, (i) => caixa(linha(w(i, 0.7)) + sk('', 'sk-num') + linha(w(i + 3, 0.8), 10)))}</div>`,

    filtros: (n = 0) => `<div class="filtros">${sk('flex:1 1 260px;height:40px')}${vezes(n, () => sk('width:160px;height:40px'))}</div>`,
    selects: (n = 3) => `<div class="filtros">${vezes(n, (i) => sk(`width:${[150, 170, 160, 180][i % 4]}px;height:40px`))}</div>`,

    chips: (n = 4) => `<div class="chips">${vezes(n, (i) => sk(`width:${[96, 120, 104, 112, 88][i % 5]}px;height:32px;border-radius:99px`))}</div>`,

    lista: (n = 3) => caixa(titulo() + vezes(n, (i) => linha(i === n - 1 && n > 2 ? 70 : 100, 28, 'margin:12px 0'))),

    tabela: (n = 6) => caixa(titulo(1) + linha(100, 12, 'margin:0 0 6px;opacity:.6')
      + vezes(n, () => linha(100, 22, 'margin:12px 0'))),

    par: (n = 4) => `<div class="linha2">${vezes(2, (k) => caixa(titulo(k + 2) + vezes(n, (i) => linha(w(i + k, 1.3) > 100 ? 100 : w(i + k, 1.3), 18, 'margin:12px 0'))))}</div>`,

    graficos: () => `<div class="linha2">${vezes(2, (k) => caixa(titulo(k) + sk('height:150px;margin-top:8px')))}</div>`,

    cards: (n = 6) => `<div class="cards">${vezes(n, () => sk('', 'sk-card'))}</div>`,

    colunas: (n = 5) => `<div style="display:grid;grid-template-columns:repeat(${n},minmax(0,1fr));gap:12px">${vezes(n, (i) =>
      caixa(linha(w(i, 0.8), 14, 'margin:0 0 14px') + linha(60, 10)))}</div>`,

    form: (n = 5) => `<div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap">
      ${caixa(titulo() + `<div class="form-grid">${vezes(n * 2, (i) => `<div class="campo">${linha(w(i, 0.5), 10, 'margin:0')}${sk('height:40px')}</div>`)}</div>`, ' style="flex:1 1 520px"')}
      ${caixa(titulo(4) + linha(90) + linha(70), ' style="flex:0 1 260px"')}</div>`,

    botoes: (n = 2) => `<div style="display:flex;justify-content:flex-end;gap:8px">${btns(n)}</div>`,

    texto: () => linha(58, 12, 'margin:0'),

    bloco: (alt = 80) => sk(`height:${Number(alt) || 80}px;border-radius:10px`),
  };

  // Menu lateral: mesma altura de item do menu real; com o submenu do evento quando a tela é de evento
  function menu(nav) {
    const item = (i) => linha(w(i, 0.9), 14, 'margin:12px');
    const sec = () => linha(34, 8, 'margin:20px 12px 8px;opacity:.7');
    const sub = nav.dataset.esqueletoMenu === 'evento'
      ? `<div class="sub" aria-hidden="true">${linha(70, 10, 'margin:8px 12px 6px')}${vezes(9, (i) => linha(w(i + 2, 0.85), 11, 'margin:10px 12px'))}</div>`
      : '';
    return sk('width:92px;height:24px;border-radius:99px;margin:-4px 0 10px 10px')
      + item(0) + item(1) + sub + item(2) + item(3) + item(4)
      + sec() + item(5) + item(6) + sec() + item(7) + item(8)
      + '<div class="espaco"></div>' + sk('height:56px;margin:4px 0;border-radius:10px') + item(9);
  }

  // Celular: barra do topo e barra de baixo já no lugar (o layout troca pelas de verdade)
  function barrasMovel(app) {
    if (!app || app.querySelector(':scope > .topo-movel')) return;
    app.insertAdjacentHTML('afterbegin', `<header class="topo-movel" data-sk aria-hidden="true">${sk('width:24px;height:18px;margin:0 10px')}
      <span class="marca-movel"></span><span class="topo-titulo"></span></header>`);
    app.insertAdjacentHTML('beforeend', `<div class="barra-movel" data-sk aria-hidden="true">${vezes(5, () =>
      `<span style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px">${sk('width:22px;height:22px;border-radius:6px')}${sk('width:34px;height:8px')}</span>`)}</div>`);
  }

  function montar() {
    barrasMovel(document.querySelector('.app'));
    const nav = document.querySelector('nav.side[aria-busy="true"]');
    if (nav && !nav.dataset.sk) { nav.dataset.sk = '1'; nav.insertAdjacentHTML('beforeend', menu(nav)); }

    const main = document.querySelector('main[data-esqueleto]');
    if (!main || main.dataset.sk) return;
    main.dataset.sk = '1';
    const html = main.dataset.esqueleto.trim().split(/\s+/).map((p) => {
      const [nome, arg] = p.split(':');
      return PECAS[nome] ? PECAS[nome](arg) : '';
    }).join('');
    const t = document.createElement('template');
    t.innerHTML = html;
    for (const el of t.content.children) el.setAttribute('data-sk', '');   // marca as peças do esqueleto
    main.appendChild(t.content);

    // A tela troca o esqueleto pelo conteúdo: aí o leitor de tela deixa de ouvir "carregando"
    new MutationObserver((_, obs) => {
      if (!main.querySelector(':scope > [data-sk]')) { main.removeAttribute('aria-busy'); obs.disconnect(); }
    }).observe(main, { childList: true });
  }

  montar();
  window.BackstageEsqueleto = { PECAS, montar };
})();
