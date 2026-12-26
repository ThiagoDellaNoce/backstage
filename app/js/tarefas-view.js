// Aba Tarefas do evento: quadro com uma coluna por etapa (Negociar → Pagamento + Geral) e lista completa.
import { esc, brl } from './util.js';
import { htmlAbas } from './layout.js';
import { pode } from './permissoes.js';
import { TIPO, ehDoPlanejamento, resumoFrete, linhaTarefa, abrirTarefa, janelaTarefa, prazoInfo, nomeResponsavel, tarefasBanco, podeResponder, textoErro, tituloCurto } from './tarefas-comum.js';

const COLUNAS = ['negociar', 'aprovar', 'contratar', 'pagamento', 'frete', 'manual'];

/**
 * @param dados { evento, abas, tarefas (v_tarefas), usuarios: [{id,nome}], equipe: [{id,nome}] }
 * @param acoes { recarregar(): Promise<tarefas> }
 */
export function desenharTarefasEvento(main, u, dados, acoes) {
  const { evento } = dados;
  const filtro = { resp: '', modo: 'quadro', status: 'aberta' };

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
        <h1>Tarefas</h1>
      </div>
      <button type="button" class="btn btn-primary" data-nova data-pode="tarefa.criar">+ Nova tarefa</button>
    </div>
    ${htmlAbas(evento, dados.abas, 'tarefas')}
    <div class="chips" id="filtros"></div>
    <div id="conteudo"></div>
    <div class="box" style="font-size:14px;color:var(--muted-2);line-height:1.6">
      <b style="color:var(--text)">Como funciona:</b> as tarefas Negociar, Aprovar, Contratar e Pagamento nascem da Planilha de trabalho e andam junto com a
      situação do item. Mudou a situação na planilha, a tarefa fecha e abre a próxima; responder a tarefa muda a planilha.
      Item sem Resp. gera a tarefa para quem criou o item. Aprovações ficam com a Gestão (todos os gestores e planejamento). Custos do artista vão para o produtor de logística do evento; sem ele, para o Planejamento.
      A tarefa <b style="color:var(--text)">Frete</b> nasce com a tela Lista de frete ligada, vira “fazer o frete” quando a lista ganha itens do estoque
      e fecha sozinha quando todos eles saírem; ela fica com o produtor geral do evento.</div>`;

  const $ = (s) => main.querySelector(s);

  const passa = (t) => !filtro.resp || (filtro.resp === 'gestao' ? t.tipo === 'aprovar' : filtro.resp === 'planejamento' ? ehDoPlanejamento(t) : t.responsavel_id === filtro.resp);

  function desenharFiltros() {
    const abertas = dados.tarefas.filter((t) => t.status === 'aberta');
    const pessoas = new Map();
    for (const t of abertas) if (t.tipo !== 'aprovar' && t.responsavel_id) pessoas.set(t.responsavel_id, t.responsavel_nome);
    const atrasadas = abertas.filter((t) => prazoInfo(t).atrasada).length;
    const feitas = dados.tarefas.filter((t) => t.status === 'concluida').length;
    const chip = (id, nome) => `<button type="button" class="chip" data-resp="${id}" aria-pressed="${filtro.resp === id}">${esc(nome)}</button>`;
    $('#filtros').innerHTML = `<span class="muted">Responsável:</span>${chip('', 'Todos')}${[...pessoas].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => chip(id, n.split(' ')[0] + (id === u.id ? ' (eu)' : ''))).join('')}
      ${abertas.some((t) => t.tipo === 'aprovar') ? chip('gestao', 'Gestão') : ''}${abertas.some(ehDoPlanejamento) ? chip('planejamento', 'Planejamento') : ''}
      <span class="espaco"></span>
      <span class="muted">${abertas.length} abertas · <span class="${atrasadas ? 'txt-bad' : ''}">${atrasadas} atrasadas</span> · ${feitas} concluídas</span>
      <button type="button" class="chip" data-modo aria-pressed="${filtro.modo === 'lista'}">${filtro.modo === 'lista' ? 'Ver quadro' : 'Ver lista'}</button>`;
  }

  function cartao(t) {
    const p = prazoInfo(t);
    const v = Number(t.item_valor) || 0;
    const semResp = t.tipo !== 'manual' && t.tipo !== 'aprovar' && t.tipo !== 'frete' && !t.item_responsavel_id && !t.atracao_id;
    const detalhe = t.tipo === 'frete'
      ? `${esc(nomeResponsavel(t).split(' ')[0])} · ${esc(resumoFrete(t))}`
      : t.tipo === 'manual'
      ? `${esc(nomeResponsavel(t))}${t.criado_por !== t.responsavel_id && t.criado_por_nome ? ` · por ${esc(t.criado_por_nome.split(' ')[0])}` : ''}`
      : `${esc(nomeResponsavel(t).split(' ')[0])}${semResp ? ' (criou o item)' : ''} ${pode('valores') ? ` · ${v ? brl.format(v) : 'sem valor'}` : ''}${['contratar', 'aprovar'].includes(t.tipo) && v > 2000 ? ' · <span class="txt-warn">contrato</span>' : ''}`;
    return `<button type="button" class="cartao-t${p.atrasada ? ' atrasada' : ''}${semResp ? ' sem-resp' : ''}" data-tarefa="${t.id}">
      <b>${esc(t.tipo === 'manual' || t.tipo === 'frete' ? tituloCurto(t) : t.item_nome)}${t.atracao_nome ? ` <span class="muted">· ${esc(t.atracao_nome)}</span>` : ''}</b>
      <span class="muted">${detalhe}</span>
      ${semResp ? '<span class="txt-warn" style="font-size:12px">sem Resp. na planilha</span>' : ''}
      <span class="${p.cls || 'muted'}" style="font-size:12px">${esc(p.texto)}</span>
    </button>`;
  }

  function desenharConteudo() {
    const ts = dados.tarefas.filter(passa);
    if (filtro.modo === 'lista') {
      const lista = ts.filter((t) => filtro.status === 'todas' || (filtro.status === 'aberta') === (t.status === 'aberta'))
        .sort((a, b) => (a.status !== 'aberta') - (b.status !== 'aberta') || a.prazo.localeCompare(b.prazo));
      $('#conteudo').innerHTML = `<section class="box">
        <div class="chips" style="margin-bottom:6px">${[['aberta', 'Abertas'], ['fechada', 'Concluídas e canceladas'], ['todas', 'Todas']].map(([k, n]) =>
          `<button type="button" class="chip" data-st="${k}" aria-pressed="${filtro.status === k}">${n}</button>`).join('')}</div>
        ${lista.length ? `<div class="tarefas-lista">${lista.map((t) => linhaTarefa(t, u)).join('')}</div>` : '<div class="vazio">Nenhuma tarefa aqui.</div>'}</section>`;
      return;
    }
    const abertas = ts.filter((t) => t.status === 'aberta').sort((a, b) => a.prazo.localeCompare(b.prazo));
    $('#conteudo').innerHTML = `<div class="kanban">${COLUNAS.map((c) => {
      const col = abertas.filter((t) => t.tipo === c);
      return `<div class="col"><div class="col-cab"><span class="tt-${c}">${TIPO[c].nome}</span><span class="muted">${col.length}${(() => { const k = ts.filter((t) => t.tipo === c && t.status === 'concluida').length; return k ? ` <span class="feitas txt-ok" title="${k} concluída(s)">· ✓ ${k}</span>` : ''; })()}</span></div>
        ${col.map(cartao).join('') || '<div class="vazio">Nada aqui.</div>'}</div>`;
    }).join('')}</div>`;
  }

  async function recarregar() {
    try { dados.tarefas = await acoes.recarregar(); } catch (e) { console.error(e); }
    desenharFiltros(); desenharConteudo();
  }
  document.addEventListener('backstage:tarefa-criada', (e) => { if (e.detail.evento_id === evento.id) recarregar(); });   // botão flutuante
  const abrir = (id) => abrirTarefa(id, u, { usuarios: dados.usuarios, aoMudar: recarregar });

  main.addEventListener('click', async (e) => {
    const r = e.target.closest('[data-resp]');
    if (r) { filtro.resp = r.dataset.resp; desenharFiltros(); desenharConteudo(); return; }
    if (e.target.closest('[data-modo]')) { filtro.modo = filtro.modo === 'lista' ? 'quadro' : 'lista'; desenharFiltros(); desenharConteudo(); return; }
    const st = e.target.closest('[data-st]');
    if (st) { filtro.status = st.dataset.st; desenharConteudo(); return; }
    if (e.target.closest('[data-nova]')) {
      const n = await janelaTarefa({ evento, usuarios: dados.equipe, eu: u });
      if (!n) return;
      try { const id = await tarefasBanco.criar(n); await recarregar(); abrir(id); }
      catch (err) { console.error(err); alert(`Não foi possível criar a tarefa. ${textoErro(err)}`); }
      return;
    }
    const t = e.target.closest('[data-tarefa]');
    if (!t) return;
    const id = Number(t.dataset.tarefa);
    if (e.target.closest('[data-concluir]')) {
      const tf = dados.tarefas.find((x) => x.id === id);
      if (!tf || !podeResponder(tf, u)) return;
      try { await tarefasBanco.responder(id, 'concluir'); await recarregar(); }
      catch (err) { console.error(err); alert(`Não foi possível concluir "${tituloCurto(tf)}". ${textoErro(err)}`); }
      return;
    }
    abrir(id);
  });
  main.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('div[data-tarefa]')) { e.preventDefault(); e.target.click(); }
  });

  desenharFiltros(); desenharConteudo();
}
