// Aba Relatório (beta) do evento: os mesmos números para todo evento (para comparar), com o botão Fechado | Estimado.
// Sem acesso ao banco: recebe os dados e desenha (contas em relatorio-calc.js).
import { esc, brl, numBr, dx } from './util.js';
import { htmlAbas } from './layout.js';
import { resumoEvento, MEDIDAS } from './relatorio-calc.js';

const ETAPA = { negociar: 'Negociar', aprovar: 'Aprovar', contratar: 'Contratar', pagamento: 'Pagamento', frete: 'Frete', manual: 'Manuais' };
const kpi = (t, v, s = '') => `<div class="box kpi"><span class="muted">${t}</span><b>${v}</b>${s ? `<span class="muted">${s}</span>` : ''}</div>`;
const vazio = (t) => `<div class="vazio">${t}</div>`;

/** Barras horizontais simples (valor por categoria, fornecedores). */
export function htmlBarras(lista, fmt = (v) => brl.format(v)) {
  const max = Math.max(...lista.map((x) => x.valor), 0) || 1;
  return `<div class="rel-barras">${lista.map((x) => `<div class="rel-barra">
    <span class="rb-nome" title="${esc(x.nome)}">${esc(x.nome)}</span>
    <span class="rb-trilho"><i style="width:${Math.max(2, Math.round((x.valor / max) * 100))}%"></i></span>
    <span class="rb-valor">${fmt(x.valor)}</span></div>`).join('')}</div>`;
}

/** Medidas físicas: só as que existem no evento. */
export function htmlMedidas(medidas) {
  const tem = MEDIDAS.filter((m) => medidas[m.k]);
  if (!tem.length) return vazio('Sem medidas: as memórias de cálculo deste evento ainda não têm linhas (ou nenhum item com memória está no modo escolhido).');
  return `<div class="rel-medidas">${tem.map((m) => `<div><span>${m.nome}</span><b>${numBr(medidas[m.k])} <small>${m.un}</small></b></div>`).join('')}</div>`;
}

export function desenharRelatorio(main, d) {
  const { evento } = d;
  let modo = 'fechado';

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
        <h1>Relatório <span class="tag info">beta</span></h1>
      </div>
      <div class="lado sem-print">
        <a class="btn btn-ghost" href="relatorios.html?ev=${evento.id}">Comparar com outros eventos</a>
        <button type="button" class="btn btn-ghost" id="imprimir">Imprimir</button>
      </div>
    </div>
    <div class="sem-print">${htmlAbas(evento, d.abas, 'relatorio')}</div>
    <div class="chips sem-print" role="group" aria-label="Valor considerado">
      <button type="button" class="chip" data-modo="fechado">Fechado</button>
      <button type="button" class="chip" data-modo="estimado">Estimado</button>
    </div>
    <div class="muted sem-print" id="modo-txt" style="margin-top:-10px"></div>
    <div id="corpo" class="rel-corpo"></div>`;

  const corpo = main.querySelector('#corpo');

  function desenhar() {
    main.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === modo)));
    main.querySelector('#modo-txt').textContent = modo === 'fechado'
      ? 'Conta só o que está fechado: aprovado, contratado, pagamento solicitado e concluído.'
      : 'Conta tudo, menos os cancelados (inclui o que ainda está estimado e orçado).';
    const r = resumoEvento(d, modo);
    const v = r.valores, c = r.crono, t = r.tarefas, a = r.artistico;
    const rotModo = modo === 'fechado' ? 'fechado' : 'estimado';
    corpo.innerHTML = `
      <div class="kpis">
        ${kpi('Valor estimado', brl.format(v.estimado), 'todos os itens, sem cancelados')}
        ${kpi('Valor orçado', brl.format(v.orcado), 'esperando aprovação')}
        ${kpi('Valor fechado', brl.format(v.fechado), `${v.pctFechado}% do estimado`)}
        ${kpi('Custo por pessoa', r.custoPessoa != null ? brl.format(r.custoPessoa) : '—', r.publico ? `${rotModo} ÷ ${numBr(r.publico)} pessoas` : 'informe o público no evento')}
      </div>
      <div class="linha2">
        <section class="box"><h2>Valor por categoria <span class="muted">(${rotModo})</span></h2>
          ${r.categorias.length ? htmlBarras(r.categorias) : vazio('Nenhum item neste modo.')}</section>
        <section class="box"><h2>Itens mais caros</h2>
          ${r.topItens.length ? `<ol class="rel-top">${r.topItens.map((i) => `<li><span><b>${esc(i.nome)}</b>${i.descritivo ? ` <span class="muted">· ${esc(i.descritivo)}</span>` : ''}<br>
            <small class="muted">${esc(i.categoria)}${i.fornecedor ? ` · ${esc(i.fornecedor)}` : ''}</small></span><b>${brl.format(i.valor)}</b></li>`).join('')}</ol>` : vazio('Nenhum item neste modo.')}</section>
      </div>
      <section class="box"><h2>Medidas físicas <span class="muted">(das memórias de cálculo, ${rotModo})</span></h2>${htmlMedidas(r.medidas)}</section>
      <div class="linha2">
        <section class="box"><h2>Fornecedores <span class="muted">(${r.nFornecedores} · ${r.nItens} itens)</span></h2>
          ${r.fornecedores.length ? htmlBarras(r.fornecedores.slice(0, 8)) : vazio('Nenhum fornecedor informado nos itens.')}</section>
        <section class="box"><h2>Cronograma</h2>
          ${c.linhas ? `<div class="rel-medidas">
            <div><span>Montagem</span><b>${c.montagem} <small>dia(s)</small></b></div>
            <div><span>Operação</span><b>${c.operacao} <small>dia(s)</small></b></div>
            <div><span>Desmontagem</span><b>${c.desmontagem} <small>dia(s)</small></b></div>
            <div><span>Começa em</span><b>${c.inicio != null ? dx(c.inicio) : '—'}</b></div>
            <div><span>Termina em</span><b>${c.fim != null ? dx(c.fim) : '—'}</b></div>
            <div><span>Setores · linhas</span><b>${c.setores} · ${c.linhas}</b></div></div>` : vazio('Sem cronograma.')}</section>
      </div>
      <div class="linha2">
        <section class="box"><h2>Tarefas</h2>
          ${t.total ? `<div class="rel-medidas">
            <div><span>Concluídas</span><b>${t.concluidas} <small>de ${t.total}</small></b></div>
            <div><span>Abertas</span><b>${t.abertas}</b></div>
            <div><span>Atrasadas</span><b class="${t.atrasadas ? 'txt-perigo' : ''}">${t.atrasadas}</b></div>
            <div><span>No prazo</span><b>${t.noPrazoPct != null ? `${t.noPrazoPct}%` : '—'}</b></div>
            <div><span>Tempo médio p/ concluir</span><b>${t.mediaDias != null ? `${numBr(t.mediaDias)} <small>dia(s)</small>` : '—'}</b></div></div>
            <table class="rel-tab mini"><thead><tr><th>Etapa</th><th class="num">Concluídas</th><th class="num">Abertas</th><th class="num">Atrasadas</th></tr></thead>
            <tbody>${Object.entries(t.porTipo).map(([k, x]) => `<tr><td>${ETAPA[k] || k}</td><td class="num">${x.concluidas}</td><td class="num">${x.abertas}</td><td class="num">${x.atrasadas}</td></tr>`).join('')}</tbody></table>`
            : vazio('Sem tarefas (o evento pode ter sido importado sem tarefas).')}</section>
        <section class="box"><h2>Artístico</h2>
          <div class="rel-medidas">
            <div><span>Atrações</span><b>${a.atracoes}</b></div>
            <div><span>Custo artístico</span><b>${brl.format(a.custo)}</b></div>
            <div><span>Cachês</span><b>${brl.format(a.cache)}</b></div>
            <div><span>Hospedagens · hóspedes</span><b>${a.hospedagens} · ${a.quartos}</b></div>
            <div><span>Trechos de transporte</span><b>${a.trechos}</b></div></div></section>
      </div>
      <p class="muted">Beta: números calculados na hora a partir da Planilha, das memórias de cálculo, do Cronograma, das Tarefas e do Artístico.</p>`;
  }

  main.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => { modo = b.dataset.modo; desenhar(); }));
  main.querySelector('#imprimir').addEventListener('click', () => window.print());
  desenhar();
}
