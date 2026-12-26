// Tela Estoque: desenho das 5 abas (sem acesso ao banco; tudo passa por `acoes`).
import { pode } from './permissoes.js';
import { esc, numBr, brl, hoje, diasEntre, dataCurta, quandoFoi, quandoCompleto, lerAviso } from './util.js';
import { abrirJanela } from './janela.js';
import { TIPOS_ITEM, TIPO_MOV, SITUACAO_NEC, ETAPAS_FRETE, statusItem, etapaFrete } from './estoque-regras.js';

const ABAS = [['itens', 'Itens'], ['movimentos', 'Saídas e retornos'], ['fretes', 'Listas de frete'], ['depositos', 'Depósitos'], ['necessidades', 'Necessidades']];
const SITUACOES = [['', 'Todas as situações'], ['disp', 'Com disponível'], ['reservado', 'Reservado'], ['fora', 'Fora em evento'], ['manutencao', 'Em manutenção'], ['baixado', 'Baixado']];
const N = (v) => Number(v) || 0;
const tag = (t) => `<span class="tag ${t.tag || ''}">${esc(t.nome)}</span>`;
const kpi = (titulo, valor, sub = '') => `<div class="box kpi"><span class="muted">${titulo}</span><b>${valor}</b>${sub ? `<span class="muted">${sub}</span>` : ''}</div>`;
const plural = (n, um, varios) => `${numBr(n)} ${N(n) === 1 ? um : varios}`;

export function desenharEstoque(main, usuario, inicial, acoes) {
  let dados = inicial;
  const url = new URLSearchParams(location.search);
  const st = { aba: ABAS.some(([a]) => a === url.get('aba')) ? url.get('aba') : 'itens', dep: Number(url.get('dep')) || null,
    tipo: '', sit: '', busca: '', mTipo: '', mDep: '', mEv: '', mPer: '30', nSit: 'a_comprar' };

  // ---------- contas ----------
  const depNome = (id) => dados.depositos.find((d) => d.id === id)?.nome || '—';
  const evento = (id) => dados.eventos.find((e) => e.id === id);
  const itemNome = (id) => dados.itens.find((i) => i.id === id)?.nome || 'Item';
  const saldo = (id) => dados.saldo.get(id) || {};
  const posicoes = (itemId) => dados.porDeposito.filter((p) => p.item_id === itemId);
  const ultimaVolta = (evId) => dados.movimentos.filter((m) => m.tipo === 'saida' && m.evento_id === evId && m.volta_prevista)
    .map((m) => m.volta_prevista).sort().pop() || null;

  /** Eventos com material fora ou reservado: [{ id, nome, data, fora, itensFora, reservado, itensRes, volta }] */
  function porEvento() {
    const m = new Map();
    const de = (id, nome) => {
      const k = id ?? 0;
      if (!m.has(k)) {
        const ev = evento(id);
        m.set(k, { id, nome: ev?.nome || nome || 'Sem evento', data: ev?.data_evento || null, acessa: !!ev,
          fora: 0, itensFora: new Set(), reservado: 0, itensRes: new Set(), volta: id ? ultimaVolta(id) : null });
      }
      return m.get(k);
    };
    for (const l of dados.lugares) {
      if (l.lugar !== 'evento' || N(l.qtd) <= 0) continue;
      const nome = dados.movimentos.find((x) => x.evento_id === l.evento_id && x.evento_nome)?.evento_nome;
      const e = de(l.evento_id, nome); e.fora += N(l.qtd); e.itensFora.add(l.item_id);
    }
    for (const r of dados.reservas) { const e = de(r.evento_id, r.evento_nome); e.data ||= r.data_evento; e.reservado += N(r.reservado); e.itensRes.add(r.estoque_item_id); }
    return [...m.values()].sort((a, b) => (a.data || '9999').localeCompare(b.data || '9999'));
  }
  const atrasado = (e) => e.fora > 0 && e.volta && e.volta < hoje();

  // ---------- moldura ----------
  function render() {
    const botoes = [
      `<a class="btn btn-ghost" href="frete-folha.html" target="_blank" rel="noopener">${st.aba === 'movimentos' ? 'Imprimir folha em branco' : 'Imprimir folha'}</a>`,
      '<button type="button" class="btn btn-ghost" data-mov>Registrar movimento</button>',
      usuario.admin && st.aba === 'itens' ? '<a class="btn btn-primary" href="estoque-item.html?novo">+ Item</a>' : '',
      usuario.admin && st.aba === 'depositos' ? '<button type="button" class="btn btn-primary" data-novo-dep>+ Depósito</button>' : '',
      st.aba === 'necessidades' ? '<button type="button" class="btn btn-primary" data-nova-nec>+ Necessidade</button>' : '',
    ].join('');
    const sub = { itens: 'Material próprio da EXP guardado nos depósitos', movimentos: 'Tudo o que saiu, voltou, foi para manutenção ou se perdeu',
      fretes: 'Listas de frete dos eventos (cada uma fica na aba Lista de frete do evento)', depositos: 'Depósitos: os lugares físicos onde o material fica',
      necessidades: 'O que falta comprar para o depósito' }[st.aba];
    main.innerHTML = `
      <div class="cabecalho"><div><h1>Estoque</h1><div class="muted">${sub}</div></div><div class="lado">${botoes}</div></div>
      <nav class="abas" aria-label="Seções do estoque">${ABAS.map(([a, nome]) =>
        `<a href="?aba=${a}"${a === st.aba ? ' class="on" aria-current="page"' : ''} data-aba="${a}">${nome}</a>`).join('')}</nav>
      <div class="msg msg-info" id="aviso" hidden></div>
      <div id="conteudo" class="estq-conteudo"></div>`;
    main.querySelectorAll('[data-aba]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); st.aba = a.dataset.aba; render(); }));
    main.querySelector('[data-mov]').addEventListener('click', () => movimento({}));
    main.querySelector('[data-novo-dep]')?.addEventListener('click', () => editarDeposito(null));
    main.querySelector('[data-nova-nec]')?.addEventListener('click', () => novaNecessidade());
    ({ itens: abaItens, movimentos: abaMovimentos, fretes: abaFretes, depositos: abaDepositos, necessidades: abaNecessidades })[st.aba]();
    history.replaceState(null, '', `?aba=${st.aba}${st.aba === 'itens' && st.dep ? `&dep=${st.dep}` : ''}`);
  }
  const conteudo = () => main.querySelector('#conteudo');
  function aviso(txt, erro = false) {
    const a = main.querySelector('#aviso');
    a.className = `msg ${erro ? 'msg-erro' : 'msg-info'}`; a.textContent = txt; a.hidden = !txt;
  }
  async function recarregar(msg) {
    try { dados = await acoes.carregar(); render(); if (msg) aviso(msg); } catch (e) { aviso(e.message, true); }
  }
  async function movimento(opcoes) {
    if (await acoes.movimento(dados, opcoes)) recarregar('Movimento registrado.');
  }

  // ---------- Itens ----------
  function abaItens() {
    const ativos = dados.itens.filter((i) => i.situacao !== 'baixado');
    const soma = (k) => ativos.reduce((s, i) => s + N(saldo(i.id)[k]), 0);
    const fora = porEvento().filter((e) => e.fora > 0);
    const custo = ativos.reduce((s, i) => s + N(i.custo_unitario) * N(saldo(i.id).total), 0);
    const contaDep = (depId) => dados.itens.filter((i) => posicoes(i.id).some((p) => p.deposito_id === depId && (N(p.qtd) !== 0 || p.guardado))).length;
    conteudo().innerHTML = `
      <div class="kpis">
        ${kpi('Itens cadastrados', numBr(ativos.length), plural(soma('total'), 'peça', 'peças'))}
        ${kpi('Fora em eventos agora', numBr(soma('fora')), plural(fora.length, 'evento', 'eventos'))}
        ${kpi('Reservadas', numBr(soma('reservado')), 'para listas de frete')}
        ${kpi('Em manutenção', numBr(soma('manutencao')), 'peças')}
        ${pode('valores') ? kpi('Custo do estoque', custo ? brl.format(custo) : '—', 'custo und. × total') : ''}
      </div>
      <div class="chips" role="group" aria-label="Depósito">
        <button type="button" class="chip" data-dep="" aria-pressed="${!st.dep}">Todos os depósitos · ${dados.itens.length}</button>
        ${dados.depositos.filter((d) => d.ativo).map((d) => `<button type="button" class="chip" data-dep="${d.id}" aria-pressed="${st.dep === d.id}">${esc(d.nome)} · ${contaDep(d.id)}</button>`).join('')}
        <a class="btn-link" href="?aba=depositos" data-ir="depositos">✎ Depósitos</a>
      </div>
      <div class="filtros">
        <input type="search" id="f-busca" placeholder="Buscar item, grupo ou subgrupo" value="${esc(st.busca)}" aria-label="Buscar">
        <select id="f-tipo" aria-label="Tipo"><option value="">Todos os tipos</option>${TIPOS_ITEM.map((t) => `<option${t === st.tipo ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <select id="f-sit" aria-label="Situação">${SITUACOES.map(([v, t]) => `<option value="${v}"${v === st.sit ? ' selected' : ''}>${t}</option>`).join('')}</select>
      </div>
      <section class="box"><div class="tw" id="tabela"></div></section>
      <div class="linha2">
        <section class="box"><div class="cab-box"><h2>Necessidades (lista de compras)</h2><a class="btn-link" href="?aba=necessidades" data-ir="necessidades">Ver todas</a></div>
          ${listaNecessidades(dados.necessidades.filter((n) => n.situacao === 'a_comprar').slice(0, 5), true)}</section>
        <section class="box"><div class="cab-box"><h2>Fora agora</h2><a class="btn-link" href="?aba=movimentos" data-ir="movimentos">Ver saídas e retornos</a></div>
          ${tabelaPorEvento(porEvento(), true)}</section>
      </div>`;
    const c = conteudo();
    c.querySelectorAll('[data-dep]').forEach((b) => b.addEventListener('click', () => { st.dep = Number(b.dataset.dep) || null; render(); }));
    c.querySelectorAll('[data-ir]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); st.aba = a.dataset.ir; render(); }));
    c.querySelector('#f-busca').addEventListener('input', (e) => { st.busca = e.target.value; tabelaItens(); });
    c.querySelector('#f-tipo').addEventListener('change', (e) => { st.tipo = e.target.value; tabelaItens(); });
    c.querySelector('#f-sit').addEventListener('change', (e) => { st.sit = e.target.value; tabelaItens(); });
    ligarPorEvento(c);
    tabelaItens();
  }

  function ondeEsta(i) {
    const ps = posicoes(i.id).filter((p) => N(p.qtd) !== 0 || p.guardado);
    const det = (p) => [depNome(p.deposito_id), p.prateleira ? `prat. ${p.prateleira}` : p.local, p.caixa].filter(Boolean).join(' · ');
    if (!ps.length) return '<span class="muted">—</span>';
    if (ps.length === 1) return esc(det(ps[0]));
    return `${ps.length} depósitos<div class="muted">${esc(ps.map((p) => depNome(p.deposito_id)).join(' · '))}</div>`;
  }

  function tabelaItens() {
    const b = st.busca.trim().toLowerCase();
    const lista = dados.itens.filter((i) => {
      const s = saldo(i.id);
      if (b && ![i.nome, i.grupo, i.subgrupo, i.tipo_produto, String(i.id)].some((x) => (x || '').toLowerCase().includes(b))) return false;
      if (st.tipo && i.tipo !== st.tipo) return false;
      if (st.dep && !posicoes(i.id).some((p) => p.deposito_id === st.dep && (N(p.qtd) !== 0 || p.guardado))) return false;
      if (st.sit === 'baixado') return i.situacao === 'baixado';
      if (st.sit === 'disp') return N(s.disponivel) > 0;
      if (st.sit === 'reservado') return N(s.reservado) > 0;
      if (st.sit === 'fora') return N(s.fora) > 0;
      if (st.sit === 'manutencao') return N(s.manutencao) > 0;
      return true;
    }).sort((x, y) => (x.situacao === 'baixado') - (y.situacao === 'baixado') || x.nome.localeCompare(y.nome, 'pt-BR'));
    const num = (v, cls = '') => `<td class="dir${cls}">${N(v) ? numBr(v) : '<span class="muted">0</span>'}</td>`;
    main.querySelector('#tabela').innerHTML = lista.length ? `<table class="cartoes-movel estq-itens"><thead><tr>
        <th>ID</th><th>Item</th><th>Tipo</th><th>Grupo / subgrupo</th><th>Onde está</th>
        <th class="dir">Total</th><th class="dir">Disponível</th><th class="dir">Reservado</th><th class="dir">Fora</th><th class="dir">Manutenção</th><th>Status</th></tr></thead>
      <tbody>${lista.map((i) => {
        const s = saldo(i.id);
        return `<tr${i.situacao === 'baixado' ? ' class="apagado"' : ''}><td class="muted">${i.id}</td>
          <td class="estq-nome"><a href="estoque-item.html?id=${i.id}">${esc(i.nome)}</a></td>
          <td>${esc(i.tipo || '—')}</td><td>${esc([i.grupo, i.subgrupo].filter(Boolean).join(' / ') || '—')}</td>
          <td class="estq-onde">${ondeEsta(i)}</td>
          ${num(s.total)}${num(s.disponivel, N(s.disponivel) < 0 ? ' txt-bad' : ' estq-disp')}${num(s.reservado)}${num(s.fora)}${num(s.manutencao)}
          <td>${tag(statusItem(s, i))}</td></tr>`;
      }).join('')}</tbody></table>`
      : `<div class="vazio">${dados.itens.length ? 'Nenhum item com esses filtros.' : 'Nenhum item cadastrado ainda.'}</div>`;
  }

  // ---------- Saídas e retornos ----------
  function tabelaPorEvento(lista, curta = false) {
    const linhas = curta ? lista.filter((e) => e.fora > 0 || e.reservado > 0) : lista;
    if (!linhas.length) return '<div class="vazio">Nada fora nem reservado agora.</div>';
    return `<div class="tw"><table class="cartoes-movel"><thead><tr><th>Evento</th>${curta ? '' : '<th>Data</th>'}<th>Situação</th>
        ${curta ? '' : '<th class="dir">Itens</th>'}<th class="dir">Peças</th><th>Volta prevista</th>${curta ? '' : '<th></th>'}</tr></thead><tbody>${linhas.map((e) => {
      const at = atrasado(e) ? diasEntre(e.volta, hoje()) : 0;
      const sit = e.fora > 0
        ? `<span class="tag warn">Fora</span>${at ? ` <span class="tag bad">Atrasado ${plural(at, 'dia', 'dias')}</span>` : ''}${e.reservado ? ` <span class="muted">+ ${numBr(e.reservado)} reservada${e.reservado === 1 ? '' : 's'}</span>` : ''}`
        : '<span class="tag">Reservado</span> <span class="muted">ainda não saiu</span>';
      const acao = e.fora > 0
        ? (e.acessa ? `<a class="btn btn-ghost btn-sm" href="frete.html?id=${e.id}#retorno">Registrar retorno</a>` : `<button type="button" class="btn btn-ghost btn-sm" data-retorno="${e.id ?? ''}">Registrar retorno</button>`)
        : (e.acessa ? `<a class="btn btn-ghost btn-sm" href="frete.html?id=${e.id}">Lista de frete</a>` : '');
      return `<tr><td>${e.acessa ? `<a href="frete.html?id=${e.id}">${esc(e.nome)}</a>` : esc(e.nome)}</td>${curta ? '' : `<td>${e.data ? dataCurta(e.data) : '—'}</td>`}
        <td>${sit}</td>${curta ? '' : `<td class="dir">${numBr(new Set([...e.itensFora, ...e.itensRes]).size)}</td>`}
        <td class="dir">${numBr(e.fora || e.reservado)}</td><td>${e.volta ? dataCurta(e.volta) : '—'}</td>${curta ? '' : `<td class="dir">${acao}</td>`}</tr>`;
    }).join('')}</tbody></table></div>`;
  }
  function ligarPorEvento(c) {
    c.querySelectorAll('[data-retorno]').forEach((b) => b.addEventListener('click', () =>
      movimento({ tipo: 'retorno', eventoId: Number(b.dataset.retorno) || null })));
  }

  function abaMovimentos() {
    const ev = porEvento();
    const soma = (k) => [...dados.saldo.values()].reduce((s, x) => s + N(x[k]), 0);
    const atrasadas = ev.filter(atrasado);
    const listas = new Set(dados.reservas.map((r) => r.evento_id)).size;
    const eventosMov = [...new Map(dados.movimentos.filter((m) => m.evento_nome).map((m) => [m.evento_id ?? `n:${m.evento_nome}`, m])).values()];
    conteudo().innerHTML = `
      <div class="kpis">
        ${kpi('Peças fora agora', numBr(soma('fora')), plural(ev.filter((e) => e.fora > 0).length, 'evento', 'eventos'))}
        ${kpi('Peças reservadas', numBr(soma('reservado')), plural(listas, 'lista de frete', 'listas de frete'))}
        ${kpi('Atrasadas para voltar', numBr(atrasadas.reduce((s, e) => s + e.fora, 0)), plural(atrasadas.length, 'evento', 'eventos'))}
        ${kpi('Em manutenção', numBr(soma('manutencao')), 'peças')}
      </div>
      <section class="box"><h2>Por evento</h2>${tabelaPorEvento(ev)}</section>
      <div class="filtros">
        <select id="f-mtipo" aria-label="Tipo"><option value="">Todos os tipos</option>${Object.entries(TIPO_MOV).map(([k, t]) => `<option value="${k}"${k === st.mTipo ? ' selected' : ''}>${t.nome}</option>`).join('')}</select>
        <select id="f-mdep" aria-label="Depósito"><option value="">Todos os depósitos</option>${dados.depositos.map((d) => `<option value="${d.id}"${String(d.id) === st.mDep ? ' selected' : ''}>${esc(d.nome)}</option>`).join('')}</select>
        <select id="f-mev" aria-label="Evento"><option value="">Todos os eventos</option>${eventosMov.map((m) => {
          const v = m.evento_id ? String(m.evento_id) : `n:${m.evento_nome}`;
          return `<option value="${esc(v)}"${v === st.mEv ? ' selected' : ''}>${esc(m.evento_nome)}</option>`;
        }).join('')}</select>
        <select id="f-mper" aria-label="Período">${[['30', 'Últimos 30 dias'], ['mes', 'Este mês'], ['tudo', 'Tudo']].map(([v, t]) => `<option value="${v}"${v === st.mPer ? ' selected' : ''}>${t}</option>`).join('')}</select>
      </div>
      <section class="box"><div class="tw" id="tabela"></div>
        <p class="muted" style="margin:12px 0 0">Responsável é quem pegou ou devolveu o material (pode não ter login); “lançado por” é quem registrou no sistema.</p></section>`;
    const c = conteudo();
    for (const [id, k] of [['#f-mtipo', 'mTipo'], ['#f-mdep', 'mDep'], ['#f-mev', 'mEv'], ['#f-mper', 'mPer']]) {
      c.querySelector(id).addEventListener('change', (e) => { st[k] = e.target.value; tabelaMovimentos(); });
    }
    ligarPorEvento(c);
    tabelaMovimentos();
  }

  function tabelaMovimentos() {
    const desde = st.mPer === '30' ? new Date(Date.now() - 30 * 864e5) : st.mPer === 'mes' ? new Date(hoje().slice(0, 8) + '01T00:00') : null;
    const reservas = dados.reservas.map((r) => ({ reserva: true, tipo: 'reserva', data: r.criado_em, estoque_item_id: r.estoque_item_id,
      quantidade: r.reservado, de_deposito_id: r.deposito_id, evento_id: r.evento_id, evento_nome: r.evento_nome, usuario_id: r.criado_por, observacao: 'Lista de frete' }));
    const lista = [...dados.movimentos, ...reservas].filter((m) => {
      if (st.mTipo && m.tipo !== st.mTipo) return false;
      if (st.mDep && ![m.de_deposito_id, m.para_deposito_id].map(String).includes(st.mDep)) return false;
      if (st.mEv && (m.evento_id ? String(m.evento_id) : `n:${m.evento_nome}`) !== st.mEv) return false;
      if (desde && new Date(m.data) < desde) return false;
      return true;
    }).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const lugarTxt = (m) => (m.tipo === 'transferencia' ? `${depNome(m.de_deposito_id)} → ${depNome(m.para_deposito_id)}`
      : m.de_deposito_id ? depNome(m.de_deposito_id) : m.para_deposito_id ? depNome(m.para_deposito_id) : m.origem === 'manutencao' ? 'manutenção' : '—');
    main.querySelector('#tabela').innerHTML = lista.length ? `<table class="cartoes-movel"><thead><tr><th>Data</th><th>Tipo</th><th>Item</th><th class="dir">Qtd</th>
        <th>Depósito</th><th>Evento</th><th>Responsável</th><th>Lançado por</th><th>Obs.</th>${usuario.admin ? '<th></th>' : ''}</tr></thead><tbody>${lista.map((m) =>
      `<tr><td title="${esc(quandoCompleto(m.data))}">${esc(quandoFoi(m.data))}</td><td>${tag(TIPO_MOV[m.tipo])}</td>
        <td><a href="estoque-item.html?id=${m.estoque_item_id}">${esc(itemNome(m.estoque_item_id))}</a></td>
        <td class="dir">${numBr(m.quantidade)}</td><td>${esc(lugarTxt(m))}</td><td>${esc(m.evento_nome || '—')}</td>
        <td>${esc(m.responsavel || '—')}</td><td>${esc(dados.usuarios.get(m.usuario_id) || '—')}</td>
        <td class="estq-obs">${esc(m.observacao || '')}</td>
        ${usuario.admin ? `<td class="dir">${m.reserva ? '' : `<button type="button" class="btn-x" data-desfazer="${m.id}" title="Desfazer (apagar) este movimento" aria-label="Desfazer">×</button>`}</td>` : ''}</tr>`).join('')}</tbody></table>`
      : '<div class="vazio">Nenhum movimento com esses filtros.</div>';
    main.querySelectorAll('[data-desfazer]').forEach((b) => b.addEventListener('click', async () => {
      const m = dados.movimentos.find((x) => x.id === Number(b.dataset.desfazer));
      const ok = await abrirJanela({ titulo: 'Desfazer movimento', rodape: '<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-perigo" data-sim>Desfazer</button>' },
        (corpo, fechar, d) => {
          corpo.innerHTML = `<p style="margin:0">Apagar <b>${esc(TIPO_MOV[m.tipo].nome)}</b> de ${numBr(m.quantidade)} × <b>${esc(itemNome(m.estoque_item_id))}</b> (${esc(quandoCompleto(m.data))})? O saldo volta a ser o de antes.</p>`;
          d.querySelector('[data-nao]').onclick = () => fechar(false);
          d.querySelector('[data-sim]').onclick = () => fechar(true);
        });
      if (!ok) return;
      try { await acoes.desfazer(m.id); recarregar('Movimento desfeito.'); } catch (e) { aviso(e.message, true); }
    }));
  }

  // ---------- Listas de frete ----------
  function abaFretes() {
    const grupos = new Map();
    for (const l of dados.frete) { if (!grupos.has(l.evento_id)) grupos.set(l.evento_id, []); grupos.get(l.evento_id).push(l); }
    const lista = [...grupos.entries()].map(([id, ls]) => ({ ev: evento(id), ls, etapa: etapaFrete(ls) }))
      .filter((x) => x.ev).sort((a, b) => a.ev.data_evento.localeCompare(b.ev.data_evento));
    const nomeEtapa = (c) => ETAPAS_FRETE.find((e) => e.codigo === c).nome;
    const tagEtapa = { montando: '', separando: 'info', saiu: 'warn', voltou: 'ok' };
    conteudo().innerHTML = `<section class="box">${lista.length ? `<div class="tw"><table class="cartoes-movel"><thead><tr><th>Evento</th><th>Data</th><th>Etapa</th>
        <th class="dir">Itens</th><th class="dir">Do estoque</th><th class="dir">Reservadas</th><th class="dir">Saíram</th><th>Última alteração</th><th></th></tr></thead><tbody>${lista.map(({ ev, ls, etapa }) =>
      `<tr><td><a href="frete.html?id=${ev.id}">${esc(ev.nome)}</a></td><td>${dataCurta(ev.data_evento)}</td>
        <td><span class="tag ${tagEtapa[etapa.codigo]}">${nomeEtapa(etapa.codigo)}</span></td><td class="dir">${ls.length}</td><td class="dir">${etapa.estoque}</td>
        <td class="dir">${numBr(ls.reduce((s, l) => s + N(l.reservado), 0))}</td><td class="dir">${etapa.saiu} / ${etapa.estoque}</td>
        <td>${esc(quandoFoi(ls.map((l) => l.alterado_em).sort().pop()))}</td><td class="dir"><a class="btn btn-ghost btn-sm" href="frete.html?id=${ev.id}">Abrir lista</a></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="vazio">Nenhum evento tem lista de frete ainda.</div>'}
      <p class="muted" style="margin:12px 0 0">Para montar uma lista, entre no evento → aba <b>Lista de frete</b>. Item do estoque entra reservado; item avulso (bebida, copo…) só aparece na imagem e na folha.</p></section>`;
  }

  // ---------- Depósitos ----------
  function abaDepositos() {
    const conta = (depId) => {
      const ps = dados.porDeposito.filter((p) => p.deposito_id === depId && N(p.qtd) > 0);
      return { itens: new Set(ps.map((p) => p.item_id)).size, pecas: ps.reduce((s, p) => s + N(p.qtd), 0) };
    };
    conteudo().innerHTML = `<div class="cards">${dados.depositos.map((d) => {
      const c = conta(d.id);
      return `<section class="box card estq-dep${d.ativo ? '' : ' apagado'}"><div class="topo"><h2 style="margin:0">${esc(d.nome)}</h2>
          <span class="tag ${d.ativo ? 'ok' : ''}">${d.ativo ? 'Ativo' : 'Inativo'}</span></div>
        ${d.endereco ? `<div class="muted">${esc(d.endereco)}</div>` : ''}
        <div class="muted">Responsável: ${esc(d.responsavel || '—')}${d.contato ? ` · ${esc(d.contato)}` : ''}</div>
        ${d.como_chegar ? `<div class="muted">${esc(d.como_chegar)}</div>` : ''}
        <div class="estq-dep-n"><span><b>${numBr(c.itens)}</b> ${c.itens === 1 ? 'item' : 'itens'}</span><span><b>${numBr(c.pecas)}</b> ${c.pecas === 1 ? 'peça' : 'peças'}</span></div>
        <div class="acoes"><button type="button" class="btn btn-ghost btn-sm" data-ver="${d.id}">Ver itens</button>
          ${usuario.admin ? `<button type="button" class="btn btn-ghost btn-sm" data-editar="${d.id}">Editar</button>` : ''}</div></section>`;
    }).join('') || '<div class="vazio">Nenhum depósito cadastrado.</div>'}</div>`;
    const c = conteudo();
    c.querySelectorAll('[data-ver]').forEach((b) => b.addEventListener('click', () => { st.aba = 'itens'; st.dep = Number(b.dataset.ver); render(); }));
    c.querySelectorAll('[data-editar]').forEach((b) => b.addEventListener('click', () => editarDeposito(dados.depositos.find((d) => d.id === Number(b.dataset.editar)))));
  }

  async function editarDeposito(d) {
    const salvo = await abrirJanela({ titulo: d ? 'Editar depósito' : 'Novo depósito',
      rodape: '<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>Salvar</button>' },
    (corpo, fechar, dlg) => {
      const v = (k) => esc(d?.[k] || '');
      corpo.innerHTML = `<div class="form-grid">
        <div class="campo"><label for="d-nome">Nome</label><input id="d-nome" value="${v('nome')}" maxlength="60"></div>
        <div class="campo"><label for="d-resp">Responsável</label><input id="d-resp" value="${v('responsavel')}"></div>
        <div class="campo largo"><label for="d-end">Endereço</label><input id="d-end" value="${v('endereco')}"></div>
        <div class="campo"><label for="d-cont">Contato</label><input id="d-cont" value="${v('contato')}" placeholder="Telefone, WhatsApp…"></div>
        <div class="campo"><label for="d-ordem">Ordem nas listas</label><input id="d-ordem" type="number" value="${d?.ordem ?? dados.depositos.length + 1}"></div>
        <div class="campo largo"><label for="d-chega">Como chegar / chave</label><textarea id="d-chega" rows="2">${v('como_chegar')}</textarea></div>
        <label class="campo largo" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="d-ativo"${d?.ativo === false ? '' : ' checked'}> Ativo (aparece nas listas)</label>
      </div>
      <p class="muted" style="margin:0">Renomear muda o nome em todos os itens. Só dá para desativar um depósito vazio: antes, transfira o que estiver nele.</p>
      <div class="msg msg-erro" id="d-erro" hidden></div>`;
      const $ = (s) => corpo.querySelector(s);
      dlg.querySelector('[data-nao]').onclick = () => fechar(false);
      dlg.querySelector('[data-sim]').onclick = async () => {
        const campos = { nome: $('#d-nome').value.trim(), responsavel: $('#d-resp').value.trim() || null, endereco: $('#d-end').value.trim() || null,
          contato: $('#d-cont').value.trim() || null, como_chegar: $('#d-chega').value.trim() || null, ativo: $('#d-ativo').checked,
          ordem: Number($('#d-ordem').value) || 0 };
        if (!campos.nome) { $('#d-erro').textContent = 'Dê um nome ao depósito.'; $('#d-erro').hidden = false; return; }
        try { await acoes.salvarDeposito(d?.id, campos); fechar(true); } catch (e) { $('#d-erro').textContent = e.message; $('#d-erro').hidden = false; }
      };
    });
    if (salvo) recarregar(d ? 'Depósito salvo.' : 'Depósito criado.');
  }

  // ---------- Necessidades ----------
  function listaNecessidades(lista, curta) {
    if (!lista.length) return '<div class="vazio">Nada para comprar agora.</div>';
    return `<div class="tw"><table class="cartoes-movel"><thead><tr><th>O que falta</th><th>Para quê</th>${curta ? '' : '<th>Pedido por</th><th>Quando</th>'}<th>Situação</th>${curta ? '' : '<th></th>'}</tr></thead>
      <tbody>${lista.map((n) => `<tr><td><b>${esc(n.nome)}</b></td><td>${esc(n.para_que || '—')}</td>
        ${curta ? '' : `<td>${esc(dados.usuarios.get(n.criado_por) || '—')}</td><td>${esc(quandoFoi(n.criado_em))}</td>`}
        <td>${curta ? tag(SITUACAO_NEC[n.situacao]) : `<select data-nec="${n.id}" aria-label="Situação">${Object.entries(SITUACAO_NEC).map(([k, s]) =>
          `<option value="${k}"${k === n.situacao ? ' selected' : ''}>${s.nome}</option>`).join('')}</select>`}</td>
        ${curta ? '' : `<td class="dir"><button type="button" class="btn-x" data-pode="apagar" data-apagar-nec="${n.id}" aria-label="Apagar" title="Apagar">×</button></td>`}</tr>`).join('')}</tbody></table></div>`;
  }

  function abaNecessidades() {
    const lista = dados.necessidades.filter((n) => !st.nSit || n.situacao === st.nSit);
    conteudo().innerHTML = `
      <div class="chips" role="group" aria-label="Situação">${[['a_comprar', 'A comprar'], ['comprado', 'Comprado'], ['cancelado', 'Cancelado'], ['', 'Todas']].map(([v, t]) =>
        `<button type="button" class="chip" data-nsit="${v}" aria-pressed="${st.nSit === v}">${t} · ${v ? dados.necessidades.filter((n) => n.situacao === v).length : dados.necessidades.length}</button>`).join('')}</div>
      <section class="box">${listaNecessidades(lista, false)}</section>`;
    const c = conteudo();
    c.querySelectorAll('[data-nsit]').forEach((b) => b.addEventListener('click', () => { st.nSit = b.dataset.nsit; abaNecessidades(); }));
    c.querySelectorAll('[data-nec]').forEach((s) => s.addEventListener('change', async () => {
      try { await acoes.situacaoNecessidade(Number(s.dataset.nec), s.value); recarregar(); } catch (e) { aviso(e.message, true); }
    }));
    c.querySelectorAll('[data-apagar-nec]').forEach((b) => b.addEventListener('click', async () => {
      try { await acoes.apagarNecessidade(Number(b.dataset.apagarNec)); recarregar('Necessidade apagada.'); } catch (e) { aviso(e.message, true); }
    }));
  }

  async function novaNecessidade() {
    const ok = await abrirJanela({ titulo: 'Nova necessidade',
      rodape: '<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>Adicionar</button>' },
    (corpo, fechar, dlg) => {
      corpo.innerHTML = `<div class="campo"><label for="n-nome">O que falta</label><input id="n-nome" placeholder="Ex.: Caixa para copos"></div>
        <div class="campo"><label for="n-para">Para quê</label><input id="n-para" placeholder="Ex.: guardar copos no depósito"></div>
        <div class="msg msg-erro" id="n-erro" hidden></div>`;
      const $ = (s) => corpo.querySelector(s);
      dlg.querySelector('[data-nao]').onclick = () => fechar(false);
      dlg.querySelector('[data-sim]').onclick = async () => {
        const nome = $('#n-nome').value.trim();
        if (!nome) { $('#n-erro').textContent = 'Diga o que falta.'; $('#n-erro').hidden = false; return; }
        try { await acoes.salvarNecessidade({ nome, para_que: $('#n-para').value.trim() || null }); fechar(true); }
        catch (e) { $('#n-erro').textContent = e.message; $('#n-erro').hidden = false; }
      };
    });
    if (ok) { st.aba = 'necessidades'; st.nSit = 'a_comprar'; recarregar('Necessidade adicionada.'); }
  }

  render();
  const recado = lerAviso();
  if (recado) aviso(recado);
}
