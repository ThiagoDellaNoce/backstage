// Desempenho das tarefas (gestão e planejamento): por evento, por produtor dentro do evento e por produtor no geral.
import { esc, hoje, somarDias, dataCurta, numBr } from './util.js';
import { DESEMPENHO, DESEMPENHOS, desempenhoDe, produtorDe, nomeProdutor, diaLocal, htmlAbasControle } from './tarefas-comum.js';

const PERIODOS = [[30, 'Últimos 30 dias'], [90, 'Últimos 90 dias'], [180, 'Últimos 6 meses'], [365, 'Último ano'], [0, 'Tudo']];

/** Junta as tarefas numa linha de desempenho. */
function somar(ts, h) {
  const x = { no_prazo: 0, com_atraso: 0, em_dia: 0, atrasada: 0, total: 0, dias: 0, feitas: 0 };
  for (const t of ts) {
    const d = desempenhoDe(t, h);
    if (!d) continue;
    x[d]++; x.total++;
    if (t.status === 'concluida' && t.concluida_em) { x.feitas++; x.dias += Math.max(0, (Date.parse(t.concluida_em) - Date.parse(t.criado_em)) / 864e5); }
  }
  const base = x.no_prazo + x.com_atraso + x.atrasada;   // aberta no prazo ainda não conta nem a favor nem contra
  x.pct = base ? Math.round((x.no_prazo / base) * 100) : null;
  x.media = x.feitas ? x.dias / x.feitas : null;
  return x;
}
const txtPct = (x) => (x.pct == null ? '—' : `${x.pct}%`);
const txtMedia = (m) => (m == null ? 'sem conclusões' : m < 1 ? 'menos de 1 dia' : `${numBr(Math.round(m * 10) / 10)} ${m < 1.95 ? 'dia' : 'dias'}`);

/**
 * @param dados { tarefas (v_tarefas), eventos [{id,nome,data_evento,status}], usuarios [{id,nome,papel}] }
 */
export function desenharDesempenho(main, u, dados) {
  const h = hoje();
  const f = { periodo: 90, evento: '', produtor: '' };
  let eventoSel = null;   // evento do gráfico "por produtor no evento"
  const evento = (id) => dados.eventos.find((e) => e.id === id);
  const nomeP = (id) => nomeProdutor(id, dados.usuarios);

  main.innerHTML = `
    <div class="cabecalho">
      <div><h1>Desempenho das tarefas</h1><div class="muted">Prazos cumpridos por evento e por produtor. Visível só para gestão e planejamento.</div></div>
    </div>
    ${htmlAbasControle('desempenho')}
    <div class="filtros hist-filtros" id="d-filtros"></div>
    <div class="kpis" id="d-kpis"></div>
    <div class="legenda-graf" style="margin:4px 0 12px">${DESEMPENHOS.map((k) => `<span><i style="background:${DESEMPENHO[k].cor}"></i>${DESEMPENHO[k].nome}</span>`).join('')}</div>
    <section class="box hist-graf" id="g-eventos"></section>
    <section class="box hist-graf" id="g-evento-prod"></section>
    <section class="box hist-graf" id="g-prod"></section>
    <div class="muted" style="font-size:13px;line-height:1.6"><b>Como ler:</b> <b>No prazo</b> = concluídas até o prazo ÷ (concluídas + abertas atrasadas);
      abertas ainda dentro do prazo não contam nem a favor nem contra. Canceladas ficam de fora. O período conta pela data de criação da tarefa.
      Tempo médio = da criação até a conclusão. Aprovações contam para quem aprovou; as abertas ficam em "Gestão (aprovações)".</div>
    <div class="tip-graf" id="d-tip" hidden></div>`;
  const $ = (s) => main.querySelector(s);
  const tip = $('#d-tip');

  const doPeriodo = () => {
    const desde = f.periodo ? somarDias(h, -f.periodo + 1) : '';
    return dados.tarefas.filter((t) => t.status !== 'cancelada' && (!desde || diaLocal(t.criado_em) >= desde));
  };

  function desenharFiltros() {
    const ts = doPeriodo();
    const evs = [...new Set(ts.map((t) => t.evento_id).filter(Boolean))].map(evento).filter(Boolean)
      .sort((a, b) => (b.data_evento || '').localeCompare(a.data_evento || ''));
    const prods = [...new Set(ts.map(produtorDe))].map((id) => [id, nomeP(id)]).sort((a, b) => a[1].localeCompare(b[1]));
    $('#d-filtros').innerHTML = `
      <select id="d-periodo" aria-label="Período">${PERIODOS.map(([v, n]) => `<option value="${v}"${f.periodo === v ? ' selected' : ''}>${n}</option>`).join('')}</select>
      <select id="d-evento" aria-label="Evento"><option value="">Todos os eventos</option>${evs.map((e) => `<option value="${e.id}"${f.evento === String(e.id) ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select>
      <select id="d-produtor" aria-label="Produtor"><option value="">Todos os produtores</option>${prods.map(([id, n]) => `<option value="${esc(id)}"${f.produtor === id ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  }

  /** Uma linha de barra empilhada (mesmo desenho do Histórico). */
  function linha(nome, sub, x, max, attrs = '') {
    const rotulo = DESEMPENHOS.map((k) => `${DESEMPENHO[k].nome.toLowerCase()} ${x[k]}`).join(', ');
    return `<div class="resp-linha hist-linha"${attrs}>
      <div class="resp-nome"><b>${esc(nome)}</b>${sub ? `<span class="muted">${sub}</span>` : ''}</div>
      <div class="resp-barra" role="img" aria-label="${esc(nome)}: ${rotulo}">
        ${DESEMPENHOS.filter((k) => x[k]).map((k) => `<span class="seg" style="width:${(x[k] / max) * 100}%;background:${DESEMPENHO[k].cor}" data-tip="${esc(nome)} · ${DESEMPENHO[k].nome}: ${x[k]}"></span>`).join('')}</div>
      <div class="resp-num"><b>${x.pct == null ? 'nada vencido ainda' : `${x.pct}% no prazo`}</b><span class="muted">${x.total} ${x.total === 1 ? 'tarefa' : 'tarefas'} · ${x.no_prazo} no prazo · ${x.com_atraso} com atraso${x.atrasada ? ` · <span class="txt-bad">${x.atrasada} atrasada${x.atrasada > 1 ? 's' : ''}</span>` : ''}</span></div></div>`;
  }
  const vazio = '<div class="vazio">Nenhuma tarefa no período.</div>';

  /** Agrupa e desenha uma lista de linhas, ordenada. */
  function grafico(ts, chave, nome, sub, ordenar) {
    const m = new Map();
    for (const t of ts) { const k = chave(t); if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
    const linhas = [...m].map(([k, lista]) => ({ k, x: somar(lista, h) })).filter((l) => l.x.total).sort(ordenar);
    const max = Math.max(1, ...linhas.map((l) => l.x.total));
    return linhas.length ? `<div class="resp-linhas">${linhas.map((l) => linha(nome(l.k), sub(l), l.x, max, ` data-k="${esc(String(l.k))}"`)).join('')}</div>` : vazio;
  }
  const porPct = (a, b) => (b.x.pct ?? -1) - (a.x.pct ?? -1) || b.x.total - a.x.total;

  function desenhar() {
    const ts = doPeriodo().filter((t) => (!f.evento || String(t.evento_id) === f.evento) && (!f.produtor || produtorDe(t) === f.produtor));
    const x = somar(ts, h);
    $('#d-kpis').innerHTML = `
      <div class="box kpi"><span class="muted">Tarefas</span><b>${numBr(x.total)}</b></div>
      <div class="box kpi"><span class="muted">Concluídas</span><b>${numBr(x.no_prazo + x.com_atraso)}</b></div>
      <div class="box kpi"><span class="muted">No prazo</span><b>${txtPct(x)}</b></div>
      <div class="box kpi"><span class="muted">Abertas atrasadas</span><b${x.atrasada ? ' class="txt-bad"' : ''}>${x.atrasada}</b></div>
      <div class="box kpi"><span class="muted">Tempo médio para concluir</span><b>${txtMedia(x.media)}</b></div>`;

    // 1. por evento (eventos mais recentes primeiro; tarefas gerais no fim)
    $('#g-eventos').innerHTML = `<div class="cab-box"><h2>Por evento</h2><span class="muted" style="font-size:12px">Clique num evento para ver os produtores dele abaixo.</span></div>
      ${grafico(ts, (t) => t.evento_id || 0, (k) => (k ? evento(k)?.nome || 'Evento' : 'Tarefas gerais (sem evento)'),
        (l) => { const e = evento(l.k); return e?.data_evento ? `${dataCurta(e.data_evento)} · tempo médio ${txtMedia(l.x.media)}` : ''; },
        (a, b) => (a.k === 0) - (b.k === 0) || (evento(b.k)?.data_evento || '').localeCompare(evento(a.k)?.data_evento || ''))}`;
    main.querySelectorAll('#g-eventos [data-k]').forEach((el) => { if (el.dataset.k !== '0') { el.classList.add('clicavel'); el.tabIndex = 0; el.setAttribute('role', 'button'); } });

    // 2. por produtor dentro de um evento
    const comEvento = [...new Set(ts.map((t) => t.evento_id).filter(Boolean))].map(evento).filter(Boolean)
      .sort((a, b) => (b.data_evento || '').localeCompare(a.data_evento || ''));
    if (f.evento) eventoSel = Number(f.evento);
    if (!comEvento.some((e) => e.id === eventoSel)) eventoSel = comEvento[0]?.id ?? null;
    $('#g-evento-prod').innerHTML = `<div class="cab-box"><h2>Por produtor no evento</h2>
      ${comEvento.length ? `<select id="d-ev-sel" aria-label="Evento do gráfico">${comEvento.map((e) => `<option value="${e.id}"${e.id === eventoSel ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select>` : ''}</div>
      ${eventoSel ? grafico(ts.filter((t) => t.evento_id === eventoSel), produtorDe, nomeP, (l) => `tempo médio ${txtMedia(l.x.media)}`, porPct) : vazio}`;

    // 3. por produtor no geral
    $('#g-prod').innerHTML = `<div class="cab-box"><h2>Por produtor (geral)</h2><span class="muted" style="font-size:12px">Ordenado por % no prazo</span></div>
      ${grafico(ts, produtorDe, nomeP, (l) => {
        const n = new Set(ts.filter((t) => produtorDe(t) === l.k).map((t) => t.evento_id).filter(Boolean)).size;
        return `${n} ${n === 1 ? 'evento' : 'eventos'} · tempo médio ${txtMedia(l.x.media)}`;
      }, porPct)}`;
  }

  main.addEventListener('change', (e) => {
    if (e.target.id === 'd-periodo') { f.periodo = Number(e.target.value); desenharFiltros(); desenhar(); }
    if (e.target.id === 'd-evento') { f.evento = e.target.value; desenhar(); }
    if (e.target.id === 'd-produtor') { f.produtor = e.target.value; desenhar(); }
    if (e.target.id === 'd-ev-sel') { eventoSel = Number(e.target.value); desenhar(); }
  });
  const escolherEvento = (el) => {
    eventoSel = Number(el.dataset.k); desenhar();
    $('#g-evento-prod').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  main.addEventListener('click', (e) => { const el = e.target.closest('#g-eventos .clicavel'); if (el) escolherEvento(el); });
  main.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('#g-eventos .clicavel')) { e.preventDefault(); escolherEvento(e.target); }
  });
  // dica ao passar o mouse nas barras
  main.addEventListener('mousemove', (e) => {
    const s = e.target.closest('[data-tip]');
    if (!s) { tip.hidden = true; return; }
    tip.textContent = s.dataset.tip; tip.hidden = false;
    tip.style.left = `${e.clientX + 12}px`; tip.style.top = `${e.clientY + 12}px`;
  });

  desenharFiltros(); desenhar();
}
