// Desenho do Painel a partir dos dados já carregados (sem acesso ao banco).
import { esc, hoje, diasEntre, somarDias, dx, dataCurta, dataPorExtenso, faltamHtml, horarioEvento, STATUS_EVENTO, FASE, PERIODO } from './util.js';

const ATIVOS = ['planejamento', 'montagem', 'operacao', 'desmontagem'];

/** Frase do dia: a mesma o dia todo, muda no dia seguinte. */
export function fraseDoDia(frases, data = hoje()) {
  if (!frases.length) return null;
  const n = Math.floor(Date.UTC(+data.slice(0, 4), +data.slice(5, 7) - 1, +data.slice(8, 10)) / 86400000);
  const lista = [...frases].sort((a, b) => a.id - b.id);
  return lista[n % lista.length].texto;
}

/** Monta a lista de pontos de atenção (levantados de prioridade alta, documentos e cronograma de hoje). */
export function pontosDeAtencao({ eventos, documentos, cronogramaHoje, pontosLevantados = [] }, h = hoje()) {
  const ev = Object.fromEntries(eventos.map((e) => [e.id, e]));
  const pontos = [];

  // Levantados pela equipe (abertos, prioridade 70+): entram no topo, da maior prioridade para a menor
  for (const p of pontosLevantados) {
    const e = ev[p.evento_id];
    if (!e) continue;
    pontos.push({ ordem: -2000 - p.prioridade, tag: 'bad', selo: `☠ ${p.prioridade}`, texto: `${p.mensagem} · ${e.nome}`,
      href: `pontos.html?id=${e.id}${p.planilha_item_id ? `&item=${p.planilha_item_id}` : ''}` });
  }

  for (const d of documentos) {
    const e = ev[d.evento_id];
    if (!e) continue;
    const nome = d.tipos_documento?.nome || d.descricao || 'Documento';
    if (d.status === 'indeferido') {
      pontos.push({ ordem: -1000, tag: 'bad', selo: 'Indeferido', texto: `${nome} · ${e.nome}` });
      continue;
    }
    if (d.prazo_dia_relativo == null) continue;
    const prazo = somarDias(e.data_evento, d.prazo_dia_relativo);
    const n = diasEntre(h, prazo);
    if (n < 0) pontos.push({ ordem: n, tag: 'bad', selo: 'Atrasado', texto: `${nome} · ${e.nome} · prazo ${dx(d.prazo_dia_relativo)} (${dataCurta(prazo)})` });
    else if (n === 0) pontos.push({ ordem: 0, tag: 'warn', selo: 'Vence hoje', texto: `${nome} · ${e.nome}` });
    else if (n <= 5) pontos.push({ ordem: n, tag: 'warn', selo: `Vence em ${n}d`, texto: `${nome} · ${e.nome} · ${dataCurta(prazo)}` });
  }

  // Cronograma de hoje: uma linha por evento + fase, juntando os setores
  const grupos = new Map();
  for (const c of cronogramaHoje) {
    if (!ev[c.evento_id] || !c.fase) continue;
    const k = `${c.evento_id}|${c.fase}`;
    if (!grupos.has(k)) grupos.set(k, { e: ev[c.evento_id], fase: c.fase, itens: new Set(), periodos: new Set() });
    const g = grupos.get(k);
    g.itens.add(c.titulo);
    if (c.periodo) g.periodos.add(c.periodo);
  }
  for (const g of grupos.values()) {
    const itens = [...g.itens];
    const resumo = itens.length > 3 ? `${itens.slice(0, 3).join(', ')} +${itens.length - 3}` : itens.join(', ');
    const per = ['manha', 'tarde', 'noite'].filter((p) => g.periodos.has(p)).map((p) => PERIODO[p]).join(', ');
    pontos.push({ ordem: 1, tag: 'info', selo: 'Hoje', texto: `${FASE[g.fase]}: ${resumo} · ${g.e.nome}${per ? ` · ${per}` : ''}` });
  }

  return pontos.sort((a, b) => a.ordem - b.ordem);
}

/** Segunda e domingo da semana de `h`. */
export function semana(h = hoje()) {
  const dow = new Date(h + 'T12:00').getDay(); // 0 = domingo
  const seg = somarDias(h, dow === 0 ? -6 : 1 - dow);
  return { inicio: seg, fim: somarDias(seg, 6) };
}

/** Eventos ativos que acontecem (ao menos um dia) nesta semana. */
export function eventosDaSemana(eventos, h = hoje()) {
  const { inicio, fim } = semana(h);
  return eventos.filter((e) => ATIVOS.includes(e.status) && e.data_evento <= fim && (e.data_fim || e.data_evento) >= inicio);
}

/**
 * @param acoes { editarFrases(): Promise<frasesAtivas> } — só usado por gestor/planejamento
 */
export function desenharPainel(main, usuario, dados, h = hoje(), acoes = {}) {
  const { eventos, frases } = dados;
  const ativos = eventos.filter((e) => ATIVOS.includes(e.status));
  const proximos = ativos
    .filter((e) => (e.data_fim || e.data_evento) >= h)
    .sort((a, b) => a.data_evento.localeCompare(b.data_evento));
  const pontos = pontosDeAtencao(dados, h);
  const levantados = pontos.filter((p) => p.href).length;                 // ☠ prioridade alta levantados pela equipe
  const urgentes = pontos.filter((p) => p.tag === 'bad' && !p.href).length;  // documentos atrasados ou indeferidos
  const daSemana = eventosDaSemana(eventos, h);
  const sem = semana(h);
  const frase = fraseDoDia(frases, h);
  const primeiroNome = usuario.nome.split(' ')[0];

  const novoEvento = usuario.admin
    ? '<a class="btn btn-primary" href="novo-evento.html">+ Novo evento</a>'
    : '';

  const linhas = proximos.map((e) => {
    const s = STATUS_EVENTO[e.status];
    const onde = [e.local, e.cidade].filter(Boolean).join(', ');
    return `<tr>
      <td><b>${esc(e.nome)}</b>${onde ? `<div class="muted">${esc(onde)}</div>` : ''}</td>
      <td>${dataCurta(e.data_evento)}${e.data_fim && e.data_fim !== e.data_evento ? ` a ${dataCurta(e.data_fim)}` : ''}${horarioEvento(e) ? `<div class="muted">${horarioEvento(e)}</div>` : ''}</td>
      <td>${faltamHtml(e, h)}</td>
      <td><span class="tag ${s.tag}">${s.nome}</span></td>
      <td class="dir"><a data-pode="evento.editar" class="btn btn-ghost btn-sm" href="editar-evento.html?id=${e.id}" title="Editar evento">✎ Editar</a>
        <a class="btn btn-primary btn-sm" href="evento.html?id=${e.id}">Entrar no evento →</a></td>
    </tr>`;
  }).join('');

  const vazioEventos = usuario.admin
    ? 'Nenhum evento por vir. Crie um em “+ Novo evento”.'
    : 'Você ainda não está na equipe de nenhum evento por vir.';

  main.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center">
      <div>
        <div class="muted">${esc(primeiroNome)} · ${esc(dataPorExtenso())}</div>
        <h1 id="frase">${esc(frase || `Olá, ${primeiroNome}!`)}</h1>
        ${usuario.admin && acoes.editarFrases ? '<button type="button" class="btn-link" id="editar-frases">✎ Frases do dia</button>' : ''}
      </div>
      ${novoEvento}
    </div>

    <div class="kpis" data-pode="painel.indicadores">
      <div class="box kpi"><span class="muted">Eventos ativos</span><b>${ativos.length}</b></div>
      <div class="box kpi"><span class="muted">Eventos esta semana</span><b>${daSemana.length}</b>
        <span class="muted">${dataCurta(sem.inicio)} a ${dataCurta(sem.fim)}${daSemana.length ? ` · ${esc(daSemana.slice(0, 2).map((e) => e.nome).join(', '))}${daSemana.length > 2 ? '…' : ''}` : ''}</span></div>
      <a class="box kpi" href="#pontos" style="text-decoration:none;color:var(--text)"><span class="muted">Pontos de atenção</span>
        <b${urgentes ? ' style="color:var(--danger)"' : ''}>${pontos.length}</b>
        <span class="muted">${[levantados ? `${levantados} ☠ prioridade alta` : '', urgentes ? `${urgentes} atrasado(s) ou indeferido(s)` : ''].filter(Boolean).join(' · ') || (pontos.length ? 'nenhum atrasado' : 'tudo em dia')}</span></a>
    </div>

    <section class="box vigia" id="vigia" data-pode="sugestoes" aria-busy="true"><h2>Vigia</h2>
      <span class="sk sk-linha" style="width:70%"></span><span class="sk sk-linha" style="width:55%"></span><span class="sk sk-linha" style="width:62%"></span></section>

    <section class="box" id="tarefas"></section>

    <section class="box">
      <h2>Próximos eventos</h2>
      ${proximos.length
        ? `<div class="tw"><table class="cartoes-movel">
            <thead><tr><th>Evento</th><th>Data</th><th>Faltam</th><th>Status</th><th></th></tr></thead>
            <tbody>${linhas}</tbody></table></div>`
        : `<div class="vazio">${vazioEventos}</div>`}
    </section>

    <section class="box" id="pontos">
      <h2>Pontos de atenção</h2>
      ${pontos.length
        ? `<div class="atencao">${pontos.map((p) => (p.href
          ? `<a href="${p.href}" class="atencao-link"><span class="tag ${p.tag}">${esc(p.selo)}</span><span>${esc(p.texto)}</span></a>`
          : `<div><span class="tag ${p.tag}">${esc(p.selo)}</span><span>${esc(p.texto)}</span></div>`)).join('')}</div>`
        : '<div class="vazio">Nada pedindo atenção agora.</div>'}
    </section>`;

  main.querySelector('#editar-frases')?.addEventListener('click', async () => {
    try {
      const ativas = await acoes.editarFrases();
      main.querySelector('#frase').textContent = fraseDoDia(ativas, h) || `Olá, ${primeiroNome}!`;
    } catch (e) { console.error(e); alert('Não foi possível abrir as frases do dia.'); }
  });
}
