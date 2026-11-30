// Aba Pontos de atenção do evento: indicadores, gráficos, filtros, lista e conversa de cada ponto (sem acesso direto ao banco).
import { esc, numBr } from './util.js';
import { htmlAbas } from './layout.js';
import { ICONE, STATUS_PONTO, ABERTOS, FAIXAS, faixa, seloPrioridade, seloStatus, janelaPonto } from './pontos-comum.js';

const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
function haQuanto(iso) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 60) return min <= 1 ? 'agora' : `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
}
const duracao = (ms) => { const h = ms / 36e5; return h < 1 ? 'menos de 1 h' : h < 24 ? `${numBr(Math.round(h))} h` : `${numBr(Math.round((h / 24) * 10) / 10)} dias`; };
const ORDEM_STATUS = { aberto: 0, em_andamento: 1, resolvido: 2, descartado: 3 };

/**
 * @param dados { evento, abas, pontos, comentarios, itens: [{id, item_nome, categoria_nome}], usuarios: [{id, nome}], itemFiltro }
 * @param acoes { criar(campos), editar(id, campos), apagar(id), comentar(pontoId, texto), apagarComentario(id) } — Promises
 */
export function desenharPontos(main, usuario, dados, acoes) {
  const { evento } = dados;
  const admin = usuario.admin;
  const nomeUsuario = (id) => dados.usuarios.find((u) => u.id === id)?.nome || '—';
  const itemDe = (id) => dados.itens.find((i) => i.id === id);
  const filtro = { status: new Set(['aberto', 'em_andamento']), faixas: new Set(), item: dados.itemFiltro || null, q: '' };
  const abertos = new Set();

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
        <h1>${ICONE} Pontos de atenção</h1>
      </div>
      <button type="button" class="btn btn-primary" id="novo">+ Ponto de atenção</button>
    </div>
    ${htmlAbas(evento, dados.abas, 'pontos')}
    <div id="aviso" class="msg" role="status" hidden></div>
    <div class="kpis" id="kpis"></div>
    <div class="graf-grade" id="graficos"></div>
    <div class="filtros">
      <input id="busca" type="search" placeholder="Buscar na mensagem, item ou comentário…" aria-label="Buscar">
    </div>
    <div class="chips" id="f-status"></div>
    <div class="chips" id="f-faixa"></div>
    <section id="lista" class="pontos-lista"></section>`;

  const $ = (s) => main.querySelector(s);
  const aviso = $('#aviso');
  const mostrar = (t, tipo = 'info') => { aviso.className = `msg msg-${tipo}`; aviso.textContent = t; aviso.hidden = false; };

  // ---------- Indicadores e gráficos (sempre do evento inteiro) ----------
  function barras(linhas, total) {
    const max = Math.max(1, ...linhas.map((l) => l.n));
    return `<div class="barras">${linhas.map((l) => `<div class="barra-linha" title="${esc(l.nome)}: ${l.n}">
      <span class="b-nome">${esc(l.nome)}</span><span class="b-trilho"><span style="width:${(l.n / max) * 100}%;background:${l.cor}"></span></span>
      <b>${l.n}</b>${total ? `<span class="muted">${Math.round((l.n / total) * 100)}%</span>` : ''}</div>`).join('')}</div>`;
  }

  function desenharIndicadores() {
    const ps = dados.pontos;
    const ab = ps.filter((p) => ABERTOS.has(p.status));
    const altas = ab.filter((p) => faixa(p.prioridade).id === 'alta').length;
    const res = ps.filter((p) => p.status === 'resolvido' && p.resolvido_em);
    const media = res.length ? res.reduce((s, p) => s + (Date.parse(p.resolvido_em) - Date.parse(p.criado_em)), 0) / res.length : null;
    $('#kpis').innerHTML = `
      <div class="box kpi"><span class="muted">Abertos</span><b style="color:var(--warn)">${ab.length}</b><span class="muted" style="font-size:12px">${ab.filter((p) => p.status === 'em_andamento').length} em andamento</span></div>
      <div class="box kpi"><span class="muted">Prioridade alta abertos</span><b style="color:${altas ? 'var(--danger)' : 'var(--text)'}">${altas}</b><span class="muted" style="font-size:12px">prioridade 70 ou mais</span></div>
      <div class="box kpi"><span class="muted">Resolvidos</span><b style="color:var(--ok)">${res.length}</b><span class="muted" style="font-size:12px">de ${ps.length} levantados</span></div>
      <div class="box kpi"><span class="muted">Tempo médio até resolver</span><b>${media == null ? '—' : duracao(media)}</b></div>`;

    if (!ps.length) { $('#graficos').innerHTML = ''; return; }
    const porStatus = Object.keys(STATUS_PONTO).map((k) => ({ nome: STATUS_PONTO[k].nome, cor: STATUS_PONTO[k].cor, n: ps.filter((p) => p.status === k).length }));
    const porFaixa = FAIXAS.map((f) => ({ nome: f.nome, cor: faixa(f.id === 'alta' ? 80 : f.id === 'media' ? 50 : 10).cor, n: ab.filter((p) => faixa(p.prioridade).id === f.id).length }));
    const cats = new Map();
    for (const p of ab) { const c = itemDe(p.planilha_item_id)?.categoria_nome || 'Geral do evento'; cats.set(c, (cats.get(c) || 0) + 1); }
    const porCat = [...cats].map(([nome, n]) => ({ nome, n, cor: 'var(--link)' })).sort((a, b) => b.n - a.n).slice(0, 8);
    // Levantados × resolvidos nos últimos 30 dias
    const dias = Array.from({ length: 30 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 29 + i); return d; });
    const chave = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
    const lev = new Map(), resv = new Map();
    for (const p of ps) { lev.set(chave(p.criado_em), (lev.get(chave(p.criado_em)) || 0) + 1); if (p.resolvido_em) resv.set(chave(p.resolvido_em), (resv.get(chave(p.resolvido_em)) || 0) + 1); }
    const maxDia = Math.max(1, ...dias.map((d) => Math.max(lev.get(chave(d)) || 0, resv.get(chave(d)) || 0)));
    $('#graficos').innerHTML = `
      <section class="box"><h2>Por status</h2>${barras(porStatus, ps.length)}</section>
      <section class="box"><h2>Abertos por prioridade</h2>${ab.length ? barras(porFaixa, ab.length) : '<div class="vazio">Nenhum ponto aberto.</div>'}</section>
      <section class="box"><h2>Abertos por categoria</h2>${ab.length ? barras(porCat) : '<div class="vazio">Nenhum ponto aberto.</div>'}</section>
      <section class="box"><div class="cab-box"><h2>Levantados × resolvidos (30 dias)</h2>
        <div class="legenda-graf"><span><i style="background:var(--warn)"></i>Levantados</span><span><i style="background:var(--ok)"></i>Resolvidos</span></div></div>
        <div class="colunas duplas" style="--n:30">${dias.map((d, i) => {
          const a = lev.get(chave(d)) || 0, b = resv.get(chave(d)) || 0;
          const dt = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
          return `<div class="col" title="${dt}: ${a} levantados, ${b} resolvidos"><div class="par"><span style="height:${(a / maxDia) * 100}%;background:var(--warn)"></span><span style="height:${(b / maxDia) * 100}%;background:var(--ok)"></span></div>
            <small>${i % 5 === 0 || i === 29 ? dt : ''}</small></div>`;
        }).join('')}</div></section>`;
  }

  // ---------- Filtros ----------
  function desenharFiltros() {
    const conta = (fn) => dados.pontos.filter(fn).length;
    $('#f-status').innerHTML = `<span class="muted" style="align-self:center;font-size:12px">Status:</span>` + Object.keys(STATUS_PONTO).map((k) =>
      `<button type="button" class="chip" data-st="${k}" aria-pressed="${filtro.status.has(k)}">${STATUS_PONTO[k].nome} (${conta((p) => p.status === k)})</button>`).join('')
      + `<button type="button" class="btn-link" data-st="*">${filtro.status.size === 4 ? 'Só abertos' : 'Todos'}</button>`;
    $('#f-faixa').innerHTML = `<span class="muted" style="align-self:center;font-size:12px">Prioridade:</span>` + FAIXAS.map((f) =>
      `<button type="button" class="chip" data-fx="${f.id}" aria-pressed="${filtro.faixas.has(f.id)}">${f.nome}</button>`).join('')
      + (filtro.item ? `<button type="button" class="chip" data-limpa-item aria-pressed="true" title="Tirar o filtro do item">Item: ${esc(itemDe(filtro.item)?.item_nome || '—')} ×</button>` : '');
  }
  $('#f-status').addEventListener('click', (e) => {
    const b = e.target.closest('[data-st]'); if (!b) return;
    const k = b.dataset.st;
    if (k === '*') filtro.status = filtro.status.size === 4 ? new Set(['aberto', 'em_andamento']) : new Set(Object.keys(STATUS_PONTO));
    else if (filtro.status.has(k)) filtro.status.delete(k); else filtro.status.add(k);
    desenharFiltros(); desenharLista();
  });
  $('#f-faixa').addEventListener('click', (e) => {
    if (e.target.closest('[data-limpa-item]')) { filtro.item = null; history.replaceState(null, '', `pontos.html?id=${evento.id}`); desenharFiltros(); desenharLista(); return; }
    const b = e.target.closest('[data-fx]'); if (!b) return;
    if (filtro.faixas.has(b.dataset.fx)) filtro.faixas.delete(b.dataset.fx); else filtro.faixas.add(b.dataset.fx);
    desenharFiltros(); desenharLista();
  });
  $('#busca').addEventListener('input', (e) => { filtro.q = e.target.value; desenharLista(); });

  // ---------- Lista ----------
  const comentariosDe = (id) => dados.comentarios.filter((c) => c.ponto_id === id);
  function visiveis() {
    const q = filtro.q.trim().toLowerCase();
    return dados.pontos.filter((p) => (!filtro.status.size || filtro.status.has(p.status))
      && (!filtro.faixas.size || filtro.faixas.has(faixa(p.prioridade).id))
      && (!filtro.item || p.planilha_item_id === filtro.item)
      && (!q || `${p.mensagem} ${itemDe(p.planilha_item_id)?.item_nome || ''} ${comentariosDe(p.id).map((c) => c.texto).join(' ')}`.toLowerCase().includes(q)))
      .sort((a, b) => ORDEM_STATUS[a.status] - ORDEM_STATUS[b.status] || b.prioridade - a.prioridade || Date.parse(b.criado_em) - Date.parse(a.criado_em));
  }

  function cartao(p) {
    const it = itemDe(p.planilha_item_id);
    const cs = comentariosDe(p.id);
    const aberto = abertos.has(p.id);
    const podeEditar = admin || p.criado_por === usuario.id;
    return `<article class="pt-card box st-borda-${p.status}" data-id="${p.id}">
      <div class="ponto-cab" data-abrir role="button" tabindex="0" aria-expanded="${aberto}">
        ${seloPrioridade(p.prioridade)}
        <div class="ponto-txt">
          <div class="ponto-msg">${esc(p.mensagem)}${p.edicoes?.length ? ` <span class="editada" title="Mensagem editada ${p.edicoes.length}×">(editada)</span>` : ''}</div>
          <div class="muted ponto-meta">${it ? `<a href="item.html?id=${evento.id}&item=${it.id}">${esc(it.item_nome)}</a> · ${esc(it.categoria_nome)}` : 'Geral do evento'}
            · levantado por ${esc(nomeUsuario(p.criado_por))} ${haQuanto(p.criado_em)}
            ${p.resolvido_em ? ` · ${STATUS_PONTO[p.status].nome.toLowerCase()} por ${esc(nomeUsuario(p.resolvido_por))} ${haQuanto(p.resolvido_em)}` : ''}</div>
        </div>
        ${seloStatus(p.status)}
        <span class="muted ponto-n" title="Comentários">💬 ${cs.length}</span>
        <span class="muted">${aberto ? '▾' : '▸'}</span>
      </div>
      ${aberto ? `<div class="ponto-corpo">
        ${p.edicoes?.length ? `<details class="versoes"><summary>Ver texto anterior (${p.edicoes.length} ${p.edicoes.length === 1 ? 'edição' : 'edições'})</summary>
          ${[...p.edicoes].reverse().map((v) => `<div><span class="muted">${dataHora(v.em)} · ${esc(nomeUsuario(v.por))} mudou de:</span> “${esc(v.texto)}”</div>`).join('')}</details>` : ''}
        <div class="ponto-acoes">
          ${admin ? `<label class="muted">Status <select data-status>${Object.keys(STATUS_PONTO).map((k) => `<option value="${k}"${k === p.status ? ' selected' : ''}>${STATUS_PONTO[k].nome}</option>`).join('')}</select></label>` : `<span class="muted" title="Só gestor e planejamento mudam o status">Status: ${STATUS_PONTO[p.status].nome}</span>`}
          ${podeEditar ? '<button type="button" class="btn btn-ghost btn-sm" data-editar>✎ Editar mensagem / prioridade</button>' : ''}
          ${admin ? '<button type="button" class="btn btn-ghost btn-sm" data-apagar style="color:var(--danger)">Apagar</button>' : ''}
        </div>
        <div class="comentarios">
          ${cs.length ? cs.map((c) => `<div class="coment"><div><b>${esc(nomeUsuario(c.usuario_id))}</b> <span class="muted">${dataHora(c.criado_em)}</span>
              ${c.usuario_id === usuario.id || admin ? `<button type="button" class="btn-x" data-apagar-com="${c.id}" title="Apagar comentário" aria-label="Apagar comentário">×</button>` : ''}</div>
              <div class="coment-txt">${esc(c.texto)}</div></div>`).join('') : '<div class="muted" style="font-size:13px">Nenhum comentário ainda.</div>'}
          <form class="coment-novo" data-comentar>
            <textarea rows="2" placeholder="Comentar: resposta, observação, andamento…" aria-label="Comentário"></textarea>
            <button type="submit" class="btn btn-primary btn-sm">Comentar</button>
          </form>
        </div>
      </div>` : ''}
    </article>`;
  }

  function desenharLista() {
    const ps = visiveis();
    $('#lista').innerHTML = ps.length ? ps.map(cartao).join('')
      : `<div class="box vazio" style="padding:16px">${dados.pontos.length ? 'Nenhum ponto com esses filtros.' : `Nenhum ponto de atenção levantado ainda. Use o ${ICONE} na planilha de trabalho ou “+ Ponto de atenção”.`}</div>`;
  }
  const redesenhar = () => { desenharIndicadores(); desenharFiltros(); desenharLista(); };
  const ponto = (el) => dados.pontos.find((p) => p.id === Number(el.closest('[data-id]').dataset.id));

  $('#lista').addEventListener('click', async (e) => {
    if (e.target.closest('a')) return;
    const cab = e.target.closest('[data-abrir]');
    if (cab) { const id = ponto(cab).id; if (abertos.has(id)) abertos.delete(id); else abertos.add(id); desenharLista(); return; }
    if (e.target.closest('[data-editar]')) {
      const p = ponto(e.target);
      const it = itemDe(p.planilha_item_id);
      const r = await janelaPonto(p, { itemNome: it?.item_nome });
      if (!r) return;
      try { Object.assign(p, await acoes.editar(p.id, r)); mostrar('Ponto de atenção atualizado.'); redesenhar(); }
      catch (err) { console.error(err); mostrar(err.message || 'Não foi possível salvar.', 'erro'); }
      return;
    }
    if (e.target.closest('[data-apagar]')) {
      const p = ponto(e.target);
      if (!confirm('Apagar este ponto de atenção e os comentários dele? Não dá para desfazer.')) return;
      try { await acoes.apagar(p.id); dados.pontos = dados.pontos.filter((x) => x.id !== p.id); mostrar('Ponto de atenção apagado.'); redesenhar(); }
      catch (err) { console.error(err); mostrar(err.message || 'Não foi possível apagar.', 'erro'); }
      return;
    }
    const ac = e.target.closest('[data-apagar-com]');
    if (ac) {
      if (!confirm('Apagar este comentário?')) return;
      try { await acoes.apagarComentario(Number(ac.dataset.apagarCom)); dados.comentarios = dados.comentarios.filter((c) => c.id !== Number(ac.dataset.apagarCom)); desenharLista(); }
      catch (err) { console.error(err); mostrar(err.message || 'Não foi possível apagar.', 'erro'); }
    }
  });
  $('#lista').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-abrir]')) { e.preventDefault(); e.target.click(); } });
  $('#lista').addEventListener('change', async (e) => {
    if (!e.target.matches('[data-status]')) return;
    const p = ponto(e.target);
    try { Object.assign(p, await acoes.editar(p.id, { status: e.target.value })); mostrar(`Status: ${STATUS_PONTO[p.status].nome}.`); redesenhar(); }
    catch (err) { console.error(err); mostrar(err.message || 'Não foi possível mudar o status.', 'erro'); e.target.value = p.status; }
  });
  $('#lista').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target.closest('[data-comentar]'); if (!f) return;
    const txt = f.querySelector('textarea').value.trim(); if (!txt) return;
    const p = ponto(f);
    f.querySelector('button').disabled = true;
    try { dados.comentarios.push(await acoes.comentar(p.id, txt)); desenharLista(); main.querySelector(`[data-id="${p.id}"] textarea`)?.focus(); }
    catch (err) { console.error(err); mostrar(err.message || 'Não foi possível comentar.', 'erro'); f.querySelector('button').disabled = false; }
  });

  $('#novo').addEventListener('click', async () => {
    const r = await janelaPonto(null, {});
    if (!r) return;
    try { const p = await acoes.criar({ evento_id: evento.id, ...r }); dados.pontos.push(p); abertos.add(p.id); mostrar(`${ICONE} Ponto de atenção levantado.`); redesenhar(); }
    catch (err) { console.error(err); mostrar(err.message || 'Não foi possível levantar o ponto.', 'erro'); }
  });

  redesenhar();
  if (filtro.item) { filtro.status = new Set(Object.keys(STATUS_PONTO)); desenharFiltros(); desenharLista(); }
}
