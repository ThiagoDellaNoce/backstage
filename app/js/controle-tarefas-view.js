// Controle de tarefas (gestão e planejamento): todas as tarefas, em gavetas por evento (ou por produtor), com filtros.
import { esc, hoje, somarDias, dataCurta, faltam } from './util.js';
import {
  TIPO, linhaTarefa, abrirTarefa, janelaTarefa, prazoInfo, podeResponder, tarefasBanco, textoErro, tituloCurto,
  desempenhoDe, produtorDe, nomeProdutor, diaLocal, htmlAbasControle, NINGUEM,
} from './tarefas-comum.js';

const STATUS = [
  { id: 'abertas', nome: 'Abertas', f: (t) => t.status === 'aberta' },
  { id: 'atrasadas', nome: 'Atrasadas', f: (t, h) => t.status === 'aberta' && t.prazo < h },
  { id: 'concluidas', nome: 'Concluídas', f: (t) => t.status === 'concluida' },
  { id: 'canceladas', nome: 'Canceladas', f: (t) => t.status === 'cancelada' },
  { id: 'todas', nome: 'Todas', f: () => true },
];
const CHAVE = 'backstage-controle-recolhidos';

/**
 * @param dados { tarefas (v_tarefas), eventos [{id,nome,data_evento,data_fim,status}], usuarios [{id,nome,papel}] }
 * @param acoes { recarregar(): Promise<tarefas> }
 */
export function desenharControle(main, u, dados, acoes) {
  const h = hoje();
  const f = { status: 'abertas', produtor: '', tipo: '', evento: '', q: '', encerrados: false, agrupar: 'evento' };
  const recolhidos = new Set((() => { try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch { return []; } })());
  const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify([...recolhidos])); } catch { /* sem localStorage */ } };
  const evento = (id) => dados.eventos.find((e) => e.id === id);
  const encerrado = (t) => t.evento_id && ['encerrado', 'cancelado'].includes(evento(t.evento_id)?.status);

  main.innerHTML = `
    <div class="cabecalho">
      <div><h1>Controle de tarefas</h1><div class="muted">Todas as tarefas de todos os eventos. Visível só para gestão e planejamento.</div></div>
      <button type="button" class="btn btn-primary" data-nova>+ Nova tarefa</button>
    </div>
    ${htmlAbasControle('lista')}
    <div class="kpis" id="c-kpis"></div>
    <div class="filtros hist-filtros" id="c-filtros"></div>
    <div class="chips" id="c-status"></div>
    <section class="box" id="c-lista"></section>
    <div class="muted" style="font-size:13px">Clique na tarefa para abrir. Aprovações abertas aparecem como "Gestão (aprovações)"; depois de respondidas, contam para quem aprovou.</div>`;
  const $ = (s) => main.querySelector(s);

  function desenharFiltros() {
    const produtores = [...new Set(dados.tarefas.map(produtorDe))]
      .map((id) => [id || NINGUEM, nomeProdutor(id, dados.usuarios)]).sort((a, b) => a[1].localeCompare(b[1]));
    const evs = [...new Set(dados.tarefas.map((t) => t.evento_id).filter(Boolean))].map(evento).filter(Boolean)
      .sort((a, b) => (a.data_evento || '').localeCompare(b.data_evento || ''));
    $('#c-filtros').innerHTML = `
      <select id="c-produtor" aria-label="Produtor"><option value="">Todos os produtores</option>${produtores.map(([id, n]) => `<option value="${esc(id)}"${f.produtor === id ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <select id="c-tipo" aria-label="Etapa"><option value="">Todas as etapas</option>${Object.entries(TIPO).map(([k, v]) => `<option value="${k}"${f.tipo === k ? ' selected' : ''}>${esc(v.nome)}</option>`).join('')}</select>
      <select id="c-evento" aria-label="Evento"><option value="">Todos os eventos</option><option value="0"${f.evento === '0' ? ' selected' : ''}>Tarefas gerais (sem evento)</option>${evs.map((e) => `<option value="${e.id}"${f.evento === String(e.id) ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select>
      <input id="c-q" type="search" placeholder="Buscar tarefa ou item…" aria-label="Buscar" value="${esc(f.q)}">
      <select id="c-agrupar" aria-label="Agrupar"><option value="evento">Agrupar por evento</option><option value="produtor"${f.agrupar === 'produtor' ? ' selected' : ''}>Agrupar por produtor</option></select>
      <label class="marcar"><input type="checkbox" id="c-enc"${f.encerrados ? ' checked' : ''}> Eventos encerrados e cancelados</label>`;
  }

  // filtros que não são o de status (os chips de status mostram a contagem dentro deles)
  function base() {
    const termo = f.q.trim().toLowerCase();
    return dados.tarefas.filter((t) => (f.encerrados || !encerrado(t))
      && (!f.produtor || (produtorDe(t) || NINGUEM) === f.produtor) && (!f.tipo || t.tipo === f.tipo)
      && (!f.evento || String(t.evento_id || 0) === f.evento)
      && (!termo || `${t.titulo_final} ${t.item_nome || ''} ${t.evento_nome || ''} ${t.responsavel_nome || ''}`.toLowerCase().includes(termo)));
  }

  function desenhar() {
    const ts = base();
    const st = STATUS.find((s) => s.id === f.status);
    const lista = ts.filter((t) => st.f(t, h)).sort((a, b) => (a.status !== 'aberta') - (b.status !== 'aberta')
      || (a.status === 'aberta' ? a.prazo.localeCompare(b.prazo) : (b.concluida_em || '').localeCompare(a.concluida_em || '')) || a.id - b.id);

    // números do topo: abertas e atrasadas agora; concluídas e % no prazo nos últimos 30 dias
    const desde = somarDias(h, -29);
    const recentes = ts.filter((t) => t.status === 'concluida' && diaLocal(t.concluida_em) >= desde);
    const noPrazo = recentes.filter((t) => desempenhoDe(t, h) === 'no_prazo').length;
    const atrasadas = ts.filter((t) => desempenhoDe(t, h) === 'atrasada').length;
    const pct = recentes.length + atrasadas ? Math.round((noPrazo / (recentes.length + atrasadas)) * 100) : null;
    $('#c-kpis').innerHTML = `
      <div class="box kpi"><span class="muted">Abertas</span><b>${ts.filter((t) => t.status === 'aberta').length}</b></div>
      <div class="box kpi"><span class="muted">Atrasadas</span><b${atrasadas ? ' class="txt-bad"' : ''}>${atrasadas}</b></div>
      <div class="box kpi"><span class="muted">Concluídas · últimos 30 dias</span><b>${recentes.length}</b></div>
      <div class="box kpi"><span class="muted">No prazo · últimos 30 dias</span><b>${pct == null ? '—' : `${pct}%`}</b></div>`;
    $('#c-status').innerHTML = STATUS.map((s) => `<button type="button" class="chip" data-st="${s.id}" aria-pressed="${s.id === f.status}">${s.nome} (${ts.filter((t) => s.f(t, h)).length})</button>`).join('');

    // gavetas
    const porGrupo = new Map();
    for (const t of lista) {
      const k = f.agrupar === 'evento' ? `e:${t.evento_id || 0}` : `p:${produtorDe(t)}`;
      if (!porGrupo.has(k)) {
        const ev = f.agrupar === 'evento' && t.evento_id ? evento(t.evento_id) : null;
        porGrupo.set(k, {
          k, itens: [], ev,
          nome: f.agrupar === 'evento' ? (t.evento_nome || 'Tarefas gerais (sem evento)') : nomeProdutor(produtorDe(t), dados.usuarios),
          ordem: f.agrupar === 'evento' ? `${t.evento_id ? 0 : 1}${t.data_evento || ''}` : nomeProdutor(produtorDe(t), dados.usuarios),
        });
      }
      porGrupo.get(k).itens.push(t);
    }
    const grupos = [...porGrupo.values()].sort((a, b) => a.ordem.localeCompare(b.ordem));
    const todosFechados = grupos.length && grupos.every((g) => recolhidos.has(g.k));

    $('#c-lista').innerHTML = `<div class="cab-box"><h2>${esc(st.nome)}</h2>
      ${grupos.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" data-todos>${todosFechados ? '▾ Abrir todos' : '▸ Recolher todos'}</button>` : ''}</div>
      ${grupos.length ? `<div class="tarefas-lista">${grupos.map((g) => {
        const fechado = recolhidos.has(g.k);
        const atras = g.itens.filter((t) => prazoInfo(t, h).atrasada).length;
        const pessoas = f.agrupar === 'evento' ? new Set(g.itens.map(produtorDe)).size : new Set(g.itens.map((t) => t.evento_id || 0)).size;
        const extra = f.agrupar === 'evento'
          ? `${g.ev?.data_evento ? `· ${dataCurta(g.ev.data_evento)} · ${faltam(g.ev, h).texto} ` : ''}· ${pessoas} ${pessoas === 1 ? 'produtor' : 'produtores'} `
          : `· ${pessoas} ${pessoas === 1 ? 'evento' : 'eventos'} `;
        return `<div class="tarefas-grupo${fechado ? ' recolhido' : ''}">
          <button type="button" class="grupo-gaveta" data-gaveta="${esc(g.k)}" aria-expanded="${!fechado}" title="${fechado ? 'Mostrar' : 'Recolher'} estas tarefas">
            <span class="seta" aria-hidden="true">${fechado ? '▸' : '▾'}</span><b>${esc(g.nome)}</b>
            <span class="muted">${extra}· ${g.itens.length} ${g.itens.length === 1 ? 'tarefa' : 'tarefas'}${atras ? ` · <span class="txt-bad">${atras} atrasada${atras > 1 ? 's' : ''}</span>` : ''}</span></button>
          ${g.ev ? `<a href="tarefas.html?id=${g.ev.id}" style="font-size:13px">Tarefas do evento →</a>` : ''}</div>
          ${fechado ? '' : g.itens.map((t) => linhaTarefa(t, u, { mostrarEvento: f.agrupar === 'produtor' })).join('')}`;
      }).join('')}</div>` : '<div class="vazio">Nenhuma tarefa com esses filtros.</div>'}`;
  }

  async function recarregar() {
    try { dados.tarefas = await acoes.recarregar(); } catch (e) { console.error(e); }
    desenharFiltros(); desenhar();
  }
  const abrir = (id) => abrirTarefa(id, u, { usuarios: dados.usuarios, aoMudar: recarregar });

  main.addEventListener('change', (e) => {
    const campo = { 'c-produtor': 'produtor', 'c-tipo': 'tipo', 'c-evento': 'evento', 'c-agrupar': 'agrupar' }[e.target.id];
    if (campo) { f[campo] = e.target.value; desenhar(); }
    if (e.target.id === 'c-enc') { f.encerrados = e.target.checked; desenharFiltros(); desenhar(); }
  });
  main.addEventListener('input', (e) => { if (e.target.id === 'c-q') { f.q = e.target.value; desenhar(); } });
  main.addEventListener('click', async (e) => {
    const s = e.target.closest('[data-st]');
    if (s) { f.status = s.dataset.st; desenhar(); return; }
    const gv = e.target.closest('[data-gaveta]');
    if (gv) { const k = gv.dataset.gaveta; recolhidos.has(k) ? recolhidos.delete(k) : recolhidos.add(k); guardar(); desenhar(); return; }
    if (e.target.closest('[data-todos]')) {
      const ks = [...main.querySelectorAll('[data-gaveta]')].map((b) => b.dataset.gaveta);
      const todos = ks.every((k) => recolhidos.has(k));
      ks.forEach((k) => (todos ? recolhidos.delete(k) : recolhidos.add(k))); guardar(); desenhar(); return;
    }
    if (e.target.closest('[data-nova]')) {
      const ativos = dados.eventos.filter((x) => !['encerrado', 'cancelado'].includes(x.status));
      const r = await janelaTarefa({ eventos: ativos, usuarios: dados.usuarios, eu: u });
      if (!r) return;
      try { const id = await tarefasBanco.criar(r); await recarregar(); abrir(id); }
      catch (err) { console.error(err); alert(`Não foi possível criar a tarefa. ${textoErro(err)}`); }
      return;
    }
    const linha = e.target.closest('[data-tarefa]');
    if (!linha) return;
    const id = Number(linha.dataset.tarefa);
    if (e.target.closest('[data-concluir]')) {
      const t = dados.tarefas.find((x) => x.id === id);
      if (!t || !podeResponder(t, u)) return;
      e.target.disabled = true;
      try { await tarefasBanco.responder(id, 'concluir'); await recarregar(); }
      catch (err) { console.error(err); alert(`Não foi possível concluir "${tituloCurto(t)}". ${textoErro(err)}`); e.target.disabled = false; }
      return;
    }
    abrir(id);
  });
  main.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-tarefa]')) { e.preventDefault(); e.target.click(); }
  });

  desenharFiltros(); desenhar();
}
