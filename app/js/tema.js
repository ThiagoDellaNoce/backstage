/* Tema: lê a escolha salva e monta o seletor em #tema-slot (login) ou no menu lateral (nav.side).
   Carregar no <head> sem defer, para não piscar o tema errado.
   O seletor é um botão com a prévia do tema atual que abre um menu com uma mini-tela de cada tema. */
(function () {
  var K = 'backstage-tema', d = document.documentElement, t = 'roxo';
  // código (data-tema) · nome · descrição · claro? · prévia [fundo, menu, cartão, destaque, detalhe]
  var TEMAS = [
    { t: 'roxo-claro', nome: 'Roxo (Light mode)', sub: 'padrão · claro', claro: true, c: ['#f6f3fa', '#fbf9fd', '#ffffff', '#6b3e92', '#e8552d'] },
    { t: 'roxo', nome: 'Roxo (Dark mode)', sub: 'padrão · escuro', c: ['#121016', '#0d0b10', '#1c1922', '#6b3e92', '#f1613a'] },
    { t: 'verde', nome: 'Palmeiras', sub: 'verde · escuro', c: ['#212121', '#171717', '#2a2a2a', '#1db954', '#ffffff'] },
    { t: 'vermelho', nome: 'Flamengo', sub: 'preto e vermelho · escuro', c: ['#0b0b0c', '#070708', '#161618', '#d1192e', '#ff4d4d'] },
    { t: 'pb', nome: 'Corinthians', sub: 'preto e branco · escuro', c: ['#000000', '#000000', '#121212', '#f2f2f2', '#8a8a8a'] },
    { t: 'rosa', nome: 'Timeline', sub: 'rosa · claro', claro: true, c: ['#fdf3f6', '#fef9fb', '#ffffff', '#ffc5d3', '#d4466f'] },
    { t: 'azul', nome: 'Cruzeiro', sub: 'azul · escuro', c: ['#0e1118', '#090b10', '#161b26', '#2f529e', '#6f9cff'] },
  ];
  var achar = function (v) { for (var i = 0; i < TEMAS.length; i++) if (TEMAS[i].t === v) return TEMAS[i]; return TEMAS[1]; };

  try { t = localStorage.getItem(K) || 'roxo'; } catch (e) {}
  t = achar(t).t;
  d.setAttribute('data-tema', t);
  if (achar(t).claro) d.setAttribute('data-modo', 'claro');

  // Mini-tela: fundo, faixa do menu, cartão com uma linha e o botão de destaque
  function previa(x) {
    var c = x.c;
    return '<span class="tema-prev" aria-hidden="true" style="background:' + c[0] + '">' +
      '<i class="p-side" style="background:' + c[1] + '"></i>' +
      '<i class="p-card" style="background:' + c[2] + '"><i class="p-linha" style="background:' + c[4] + '"></i></i>' +
      '<i class="p-btn" style="background:' + c[3] + '"></i></span>';
  }

  function set(v) {
    var x = achar(v);
    t = x.t;
    d.setAttribute('data-tema', t);
    if (x.claro) d.setAttribute('data-modo', 'claro'); else d.removeAttribute('data-modo');
    try { localStorage.setItem(K, t); } catch (e) {}
    document.querySelectorAll('.tema').forEach(function (w) {
      var a = w.querySelector('.tema-atual');
      a.querySelector('.tema-prev').outerHTML = previa(x);
      a.querySelector('b').textContent = x.nome;
      w.querySelectorAll('[data-t]').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.t === t)); });
    });
  }

  function box() {
    var x = achar(t);
    var w = document.createElement('div');
    w.className = 'tema';
    w.innerHTML =
      '<button type="button" class="tema-atual" aria-haspopup="true" aria-expanded="false" title="Escolher o tema">' +
        previa(x) + '<span class="tema-txt"><small>Tema</small><b>' + x.nome + '</b></span><span class="tema-seta" aria-hidden="true">▾</span></button>' +
      '<div class="tema-menu" role="menu" aria-label="Tema" hidden>' +
        TEMAS.map(function (o) {
          return '<button type="button" role="menuitemradio" data-t="' + o.t + '" aria-checked="' + (o.t === t) + '">' + previa(o) +
            '<span class="tema-txt"><b>' + o.nome + '</b><small>' + o.sub + '</small></span><span class="tema-ok" aria-hidden="true">✓</span></button>';
        }).join('') +
      '</div>';
    var atual = w.querySelector('.tema-atual'), menu = w.querySelector('.tema-menu');
    function abrir(sim) {
      menu.hidden = !sim;
      if (sim) {   // flutua acima do botão (o menu lateral é estreito e tem rolagem própria)
        var r = atual.getBoundingClientRect();
        menu.style.left = Math.max(8, Math.min(r.left, innerWidth - 278)) + 'px';
        menu.style.bottom = Math.max(8, innerHeight - r.top + 6) + 'px';
      }
      atual.setAttribute('aria-expanded', String(sim));
      w.classList.toggle('aberto', sim);
      if (sim) (menu.querySelector('[aria-checked="true"]') || menu.querySelector('[data-t]')).focus();
    }
    atual.addEventListener('click', function (e) { e.preventDefault(); abrir(menu.hidden); });
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]');
      if (b) { e.preventDefault(); set(b.dataset.t); abrir(false); atual.focus(); }
    });
    w.addEventListener('keydown', function (e) {
      if (menu.hidden) return;
      var itens = [].slice.call(menu.querySelectorAll('[data-t]')), i = itens.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); abrir(false); atual.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); itens[(i + 1) % itens.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); itens[(i - 1 + itens.length) % itens.length].focus(); }
    });
    document.addEventListener('click', function (e) { if (!menu.hidden && !w.contains(e.target)) abrir(false); });
    addEventListener('resize', function () { if (!menu.hidden) abrir(false); });
    document.addEventListener('scroll', function () { if (!menu.hidden) abrir(false); }, true);
    return w;
  }

  // Para telas que montam o menu depois do login (layout.js)
  window.BackstageTema = { box: function () { return box(); } };

  document.addEventListener('DOMContentLoaded', function () {
    var side = document.querySelector('nav.side'), slot = document.getElementById('tema-slot');
    if (side) { if (!side.querySelector('.tema') && !side.hasAttribute('aria-busy')) side.insertBefore(box(), side.querySelector('[data-sair]') || null); }
    else if (slot) slot.appendChild(box());
  });
})();
