// Tela Relatórios (beta): filtros (ano, período, Fechado | Estimado, eventos), indicadores, medidas por período,
// pacotes por item (para negociar o ano seguinte) e eventos lado a lado. Sem acesso ao banco: recebe `acoes.dados(ids)`.
import { esc, brl, numBr, dx, dataCurta } from './util.js';
import { resumoEvento, pacotes, medidasPorPeriodo, periodosDoAno, periodoDe, PERIODOS, MEDIDAS, tsv } from './relatorio-calc.js';

const cache = new Map();   // id do evento → dados (não busca de novo ao trocar filtro)

export function desenharRelatorios(main, d, acoes) {
  const anos = [...new Set(d.eventos.map((e) => Number(e.data_evento.slice(0, 4))))].sort((a, b) => b - a);
  const anoDestaque = d.destaque ? Number(d.eventos.find((e) => e.id === d.destaque)?.data_evento.slice(0, 4)) : null;
  const st = {
    ano: anoDestaque || (anos.includes(new Date().getFullYear()) ? new Date().getFullYear() : anos[0]),
    periodo: 'bimestre', modo: 'fechado', fora: new Set(), busca: '', carregando: false, erro: '',
  };

  main.innerHTML = `
    <div class="cabecalho">
      <div><h1>Relatórios <span class="tag info">beta</span></h1>
        <div class="muted">Compare eventos e some o que foi contratado por período, para fechar pacotes de serviço do ano seguinte.</div></div>
      <div class="lado sem-print"><button type="button" class="btn btn-ghost" id="imprimir">Imprimir</button></div>
    </div>
    <div class="filtros sem-print">
      <select id="f-ano" aria-label="Ano">${anos.map((a) => `<option value="${a}"${a === st.ano ? ' selected' : ''}>${a}</option>`).join('')}</select>
      <select id="f-periodo" aria-label="Período">${Object.entries(PERIODOS).map(([k, n]) => `<option value="${k}"${k === st.periodo ? ' selected' : ''}>Por ${n.toLowerCase()}</option>`).join('')}</select>
      <div class="chips" role="group" aria-label="Valor considerado">
        <button type="button" class="chip" data-modo="fechado">Fechado</button>
        <button type="button" class="chip" data-modo="estimado">Estimado</button>
      </div>
    </div>
    <details class="box rel-eventos sem-print" open><summary><b>Eventos do ano</b> <span class="muted" id="ev-cont"></span></summary><div id="ev-lista"></div></details>
    <div id="corpo" class="rel-corpo"></div>`;
  const corpo = main.querySelector('#corpo');

  const doAno = () => d.eventos.filter((e) => Number(e.data_evento.slice(0, 4)) === st.ano);
  const escolhidos = () => doAno().filter((e) => !st.fora.has(e.id));

  function desenharEventos() {
    const lista = doAno();
    main.querySelector('#ev-cont').textContent = `· ${escolhidos().length} de ${lista.length} no relatório`;
    main.querySelector('#ev-lista').innerHTML = lista.length ? `<div class="rel-ev-grade">${lista.map((e) => `<label class="${e.id === d.destaque ? 'destaque' : ''}">
        <input type="checkbox" value="${e.id}"${st.fora.has(e.id) ? '' : ' checked'}> <span><b>${esc(e.nome)}</b><small class="muted">${dataCurta(e.data_evento)}${e.publico_estimado ? ` · ${numBr(e.publico_estimado)} pessoas` : ''}</small></span></label>`).join('')}</div>
      <div class="rel-ev-acoes"><button type="button" class="btn-link" data-todos>Marcar todos</button> · <button type="button" class="btn-link" data-nenhum>Desmarcar todos</button></div>`
      : '<div class="vazio">Nenhum evento neste ano.</div>';
    main.querySelectorAll('#ev-lista input').forEach((c) => c.addEventListener('change', () => {
      if (c.checked) st.fora.delete(Number(c.value)); else st.fora.add(Number(c.value));
      desenharEventos(); atualizar();
    }));
    main.querySelector('[data-todos]')?.addEventListener('click', () => { st.fora.clear(); desenharEventos(); atualizar(); });
    main.querySelector('[data-nenhum]')?.addEventListener('click', () => { doAno().forEach((e) => st.fora.add(e.id)); desenharEventos(); atualizar(); });
  }

  async function atualizar() {
    main.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === st.modo)));
    const evs = escolhidos();
    if (!evs.length) { corpo.innerHTML = '<div class="vazio">Escolha pelo menos um evento.</div>'; return; }
    const faltam = evs.map((e) => e.id).filter((id) => !cache.has(id));
    if (faltam.length) {
      corpo.innerHTML = '<div class="box"><span class="sk" style="display:block;height:160px"></span></div>';
      try { Object.entries(await acoes.dados(faltam)).forEach(([id, x]) => cache.set(Number(id), x)); }
      catch (e) { console.error(e); corpo.innerHTML = `<div class="msg msg-erro">Não foi possível carregar os dados. ${esc(e.message || '')}</div>`; return; }
    }
    desenhar(evs);
  }

  function desenhar(evs) {
    const porId = Object.fromEntries(evs.map((e) => [e.id, e]));
    const resumos = evs.map((e) => ({ ev: e, r: resumoEvento({ evento: e, ...cache.get(e.id) }, st.modo) }));
    const total = resumos.reduce((s, x) => s + x.r.total, 0);
    const publico = evs.reduce((s, e) => s + (Number(e.publico_estimado) || 0), 0);
    const periodos = periodosDoAno(st.ano, st.periodo);
    const itens = evs.flatMap((e) => cache.get(e.id).itens.map((i) => ({ ...i, evento_id: e.id })));
    const medidas = evs.flatMap((e) => cache.get(e.id).medidas);
    const pac = pacotes(itens, porId, st.periodo, st.modo, periodos);
    const med = medidasPorPeriodo(medidas, porId, st.periodo, st.modo);
    const rotModo = st.modo === 'fechado' ? 'fechado' : 'estimado';
    const nEv = {};
    for (const e of evs) { const k = periodoDe(e.data_evento, st.periodo).k; nEv[k] = (nEv[k] || 0) + 1; }
    const qtdEv = (k) => nEv[k] || 0;

    // ---- medidas por período
    const medTem = MEDIDAS.filter((m) => med[m.k]?.total);
    const tabMed = medTem.length ? `<div class="tw"><table class="rel-tab" id="t-med"><thead><tr><th>Medida</th>${periodos.map((p) => `<th class="num">${p.nome}<small>${qtdEv(p.k)} ev.</small></th>`).join('')}<th class="num">Total</th></tr></thead>
      <tbody>${medTem.map((m) => `<tr><td><b>${m.nome}</b> <small class="muted">${m.un}</small></td>${periodos.map((p) => `<td class="num">${med[m.k][p.k] ? numBr(med[m.k][p.k]) : '<span class="muted">—</span>'}</td>`).join('')}<td class="num"><b>${numBr(med[m.k].total)}</b></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="vazio">As memórias de cálculo destes eventos ainda não têm linhas neste modo.</div>';

    // ---- pacotes por item
    const q = st.busca.trim().toLowerCase();
    const linhasPac = pac.linhas.filter((l) => !q || l.nome.toLowerCase().includes(q) || (l.categoria || '').toLowerCase().includes(q) || (l.principal || '').toLowerCase().includes(q));
    let catAtual = null;
    const tabPac = linhasPac.length ? `<div class="tw"><table class="rel-tab rel-pac" id="t-pac"><thead><tr><th>Item <small>unidade</small></th>${periodos.map((p) => `<th class="num">${p.nome}</th>`).join('')}
      <th class="num">Qtd</th><th class="num">Qtd × diárias</th><th class="num">Valor</th><th class="num">Preço médio<small>por unid. × diária</small></th><th class="num">Mín – máx</th><th class="num">Eventos</th><th>Fornecedores</th></tr></thead>
      <tbody>${linhasPac.map((l) => {
        const cab = l.categoria !== catAtual ? `<tr class="rel-cat"><td colspan="${periodos.length + 8}">${esc(l.categoria || '')}</td></tr>` : '';
        catAtual = l.categoria;
        return `${cab}<tr><td><b>${esc(l.nome)}</b> <small class="muted">${esc(l.unidade)}</small></td>
          ${periodos.map((p) => { const c = l.por[p.k]; return `<td class="num">${c ? `${numBr(c.qtd)}${c.qtdDia !== c.qtd ? `<small>${numBr(c.qtdDia)} ×d</small>` : ''}<small>${brl.format(c.valor)}</small>` : '<span class="muted">—</span>'}</td>`; }).join('')}
          <td class="num"><b>${numBr(l.total.qtd)}</b></td><td class="num">${numBr(l.total.qtdDia)}</td><td class="num"><b>${brl.format(l.total.valor)}</b></td>
          <td class="num">${l.precoMedio != null ? brl.format(l.precoMedio) : '—'}</td>
          <td class="num">${l.precoMin != null ? (l.precoMin === l.precoMax ? brl.format(l.precoMin) : `${brl.format(l.precoMin)} – ${brl.format(l.precoMax)}`) : '—'}</td>
          <td class="num">${l.eventos}</td><td>${l.nFornecedores ? `${l.nFornecedores} · <span title="Fornecedor com maior valor">${esc(l.principal)}</span>` : '<span class="muted">—</span>'}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="vazio">Nenhum item neste modo.</div>';

    // ---- eventos lado a lado
    const linhaComp = (rot, f) => `<tr><td>${rot}</td>${resumos.map((x) => `<td class="num">${f(x.r, x.ev)}</td>`).join('')}</tr>`;
    const medComp = MEDIDAS.filter((m) => resumos.some((x) => x.r.medidas[m.k]));
    const tabComp = `<div class="tw"><table class="rel-tab rel-comp" id="t-comp"><thead><tr><th>Indicador</th>${resumos.map((x) => `<th class="num"><a href="relatorio.html?id=${x.ev.id}">${esc(x.ev.nome)}</a><small>${dataCurta(x.ev.data_evento)}</small></th>`).join('')}</tr></thead><tbody>
      ${linhaComp('Público', (r) => (r.publico ? numBr(r.publico) : '—'))}
      ${linhaComp('Valor estimado', (r) => brl.format(r.valores.estimado))}
      ${linhaComp('Valor orçado', (r) => brl.format(r.valores.orcado))}
      ${linhaComp('Valor fechado', (r) => `${brl.format(r.valores.fechado)} <small>${r.valores.pctFechado}%</small>`)}
      ${linhaComp(`Custo por pessoa (${rotModo})`, (r) => (r.custoPessoa != null ? brl.format(r.custoPessoa) : '—'))}
      ${linhaComp('Itens · fornecedores', (r) => `${r.nItens} · ${r.nFornecedores}`)}
      ${medComp.map((m) => linhaComp(`${m.nome} <small class="muted">${m.un}</small>`, (r) => (r.medidas[m.k] ? numBr(r.medidas[m.k]) : '—'))).join('')}
      ${linhaComp('Montagem · operação · desmontagem (dias)', (r) => (r.crono.linhas ? `${r.crono.montagem} · ${r.crono.operacao} · ${r.crono.desmontagem}` : '—'))}
      ${linhaComp('Começa a montar', (r) => (r.crono.inicio != null ? dx(r.crono.inicio) : '—'))}
      ${linhaComp('Tarefas concluídas · atrasadas', (r) => (r.tarefas.total ? `${r.tarefas.concluidas} · ${r.tarefas.atrasadas}` : '—'))}
      ${linhaComp('Tarefas no prazo', (r) => (r.tarefas.noPrazoPct != null ? `${r.tarefas.noPrazoPct}%` : '—'))}
      ${linhaComp('Atrações · custo artístico', (r) => `${r.artistico.atracoes} · ${brl.format(r.artistico.custo)}`)}
      </tbody></table></div>`;

    corpo.innerHTML = `
      <div class="kpis">
        <div class="box kpi"><span class="muted">Eventos</span><b>${evs.length}</b><span class="muted">em ${st.ano}</span></div>
        <div class="box kpi"><span class="muted">Público somado</span><b>${numBr(publico)}</b><span class="muted">pessoas</span></div>
        <div class="box kpi"><span class="muted">Total ${rotModo}</span><b>${brl.format(total)}</b><span class="muted">soma dos eventos</span></div>
        <div class="box kpi"><span class="muted">Custo médio por pessoa</span><b>${publico ? brl.format(total / publico) : '—'}</b><span class="muted">total ÷ público</span></div>
      </div>
      <section class="box"><div class="rel-tit"><h2>Medidas físicas por ${PERIODOS[st.periodo].toLowerCase()}</h2><button type="button" class="btn btn-ghost btn-sm sem-print" data-copiar="t-med">Copiar p/ Excel</button></div>
        <p class="muted">Das memórias de cálculo (ex.: m² de piso somados em cada período).</p>${tabMed}</section>
      <section class="box"><div class="rel-tit"><h2>Pacotes por item</h2>
          <input type="search" id="f-busca" class="sem-print" placeholder="Filtrar item, categoria ou fornecedor" value="${esc(st.busca)}" aria-label="Filtrar itens">
          <button type="button" class="btn btn-ghost btn-sm sem-print" data-copiar="t-pac">Copiar p/ Excel</button></div>
        <p class="muted">Soma de cada item do catálogo por período: quantidade, quantidade × diárias e valor. Preço médio = valor ÷ (quantidade × diárias).</p>${tabPac}</section>
      <section class="box"><div class="rel-tit"><h2>Eventos lado a lado</h2><button type="button" class="btn btn-ghost btn-sm sem-print" data-copiar="t-comp">Copiar p/ Excel</button></div>${tabComp}</section>
      <div id="copiado" class="msg msg-ok sem-print" role="status" hidden></div>`;

    corpo.querySelector('#f-busca')?.addEventListener('input', (e) => {
      st.busca = e.target.value;
      const pos = e.target.selectionStart;
      desenhar(evs);
      const b = corpo.querySelector('#f-busca'); b.focus(); b.setSelectionRange(pos, pos);
    });
    corpo.querySelectorAll('[data-copiar]').forEach((b) => b.addEventListener('click', async () => {
      const t = corpo.querySelector(`#${b.dataset.copiar}`);
      if (!t) return;
      const linhas = [...t.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => {
        const txt = c.innerText.replace(/\s+/g, ' ').trim();
        const n = /^-?[\d.]+(,\d+)?$/.test(txt) ? Number(txt.replace(/\./g, '').replace(',', '.')) : null;
        return n != null && Number.isFinite(n) ? n : txt;
      }));
      try { await navigator.clipboard.writeText(tsv(linhas)); mostrarCopiado('Tabela copiada. Cole no Excel ou no Google Planilhas.'); }
      catch { mostrarCopiado('Não consegui copiar (o navegador bloqueou). Selecione a tabela e use Ctrl+C.'); }
    }));
  }
  function mostrarCopiado(t) { const m = corpo.querySelector('#copiado'); if (m) { m.textContent = t; m.hidden = false; setTimeout(() => { m.hidden = true; }, 4000); } }

  main.querySelector('#f-ano').addEventListener('change', (e) => { st.ano = Number(e.target.value); st.fora.clear(); desenharEventos(); atualizar(); });
  main.querySelector('#f-periodo').addEventListener('change', (e) => { st.periodo = e.target.value; atualizar(); });
  main.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => { st.modo = b.dataset.modo; atualizar(); }));
  main.querySelector('#imprimir').addEventListener('click', () => window.print());
  desenharEventos();
  atualizar();
}
