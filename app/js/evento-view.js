// Visão geral do evento (sem acesso ao banco: recebe dados e ações).
import { esc, hoje, diasEntre, somarDias, dx, faltamHtml, horarioEvento, STATUS_EVENTO, FASE, PERIODO, PAPEL, FECHADO, LIMITE_CONTRATO } from './util.js';
import { ICONE, ABERTOS, faixa, seloPrioridade, seloStatus } from './pontos-comum.js';
import { htmlAbas } from './layout.js';
import { pode } from './permissoes.js';
import { contagemContratacao, svgRosca } from './contratacao.js';

const num = new Intl.NumberFormat('pt-BR');
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBr = (iso) => iso.split('-').reverse().join('/');
const TIPO_MARCO = { documento: 'Prazo', passagem_som: 'Passagem de som', show: 'Show' };

/**
 * Somas por situação (cancelado não soma em lugar nenhum).
 * estimado = valor de TODOS os itens não cancelados (estimados + orçados + fechados);
 * orcado = só os orçados; aprovado (fechado) = só os aprovados.
 */
export function somasPorSituacao(itens) {
  const s = { estimado: 0, orcado: 0, aprovado: 0, total: 0, itens: 0, nEstimado: 0, nOrcado: 0, nAprovado: 0, estimadoDosAprovados: 0, aprovadosComEstimativa: 0 };
  for (const i of itens) {
    if (i.situacao === 'cancelado') continue;
    const v = Number(i.valor_total) || 0;
    s.itens++; s.total += v; s.estimado += v;
    if (i.situacao === 'estimado') s.nEstimado++;
    if (i.situacao === 'orcado') { s.orcado += v; s.nOrcado++; }
    if (FECHADO.has(i.situacao)) {
      s.aprovado += v; s.nAprovado++;
      if (i.valor_estimado != null) { s.estimadoDosAprovados += Number(i.valor_estimado); s.aprovadosComEstimativa += v; }
    }
  }
  return s;
}

/** Valores por categoria e situação, a partir das linhas da v_planilha. */
export function orcamentoPorCategoria(planilha) {
  const m = new Map();
  for (const i of planilha) {
    if (!m.has(i.categoria_nome)) m.set(i.categoria_nome, { nome: i.categoria_nome, ordem: i.categoria_ordem, linhas: [] });
    m.get(i.categoria_nome).linhas.push(i);
  }
  return [...m.values()].sort((a, b) => a.ordem - b.ordem).map((c) => ({ nome: c.nome, ...somasPorSituacao(c.linhas) }));
}

/** Agenda de hoje até hoje+2: cronograma (por fase) + marcos (prazos de documento, passagem de som, show). */
export function proximosDias(evento, cronograma, marcos, h = hoje()) {
  const dias = [0, 1, 2].map((n) => somarDias(h, n));
  return dias.map((data) => {
    const itens = [];
    const porFase = new Map();
    for (const c of cronograma) {
      if (c.data !== data || !c.fase) continue;
      if (!porFase.has(c.fase)) porFase.set(c.fase, { titulos: new Set(), periodos: new Set() });
      porFase.get(c.fase).titulos.add(c.titulo);
      if (c.periodo) porFase.get(c.fase).periodos.add(c.periodo);
    }
    for (const [fase, g] of porFase) {
      const per = ['manha', 'tarde', 'noite'].filter((p) => g.periodos.has(p)).map((p) => PERIODO[p]).join(', ');
      itens.push(`${FASE[fase]}: ${[...g.titulos].join(', ')}${per ? ` · ${per}` : ''}`);
    }
    for (const m of marcos) {
      if (m.dia_relativo == null || somarDias(evento.data_evento, m.dia_relativo) !== data) continue;
      const hora = m.horario ? ` · ${new Date(m.horario).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '';
      itens.push(`${TIPO_MARCO[m.tipo] || m.tipo}: ${m.titulo}${hora}`);
    }
    return { data, dia: diasEntre(evento.data_evento, data), itens };
  });
}

/** Fornecedores sem cadastro: [{ nome, itens: [item_nome] }], agrupando nomes iguais (sem diferenciar maiúsculas). */
export function fornecedoresSemCadastro(planilha) {
  const m = new Map();
  for (const i of planilha) {
    if (!i.fornecedor_sem_cadastro) continue;
    const k = i.fornecedor_nome.trim().toLowerCase();
    if (!m.has(k)) m.set(k, { nome: i.fornecedor_nome, itens: [] });
    m.get(k).itens.push(i.item_nome);
  }
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}

/**
 * Valores por responsável (cancelados fora). Ordem: maior valor primeiro; "Sem responsável" por último.
 * @returns [{ id, nome, papel, aprovado, orcado, estimado, total, itens, nEstimado, nOrcado, nAprovado }]
 */
export function porResponsavel(planilha, usuarios) {
  const m = new Map();
  for (const i of planilha) {
    if (i.situacao === 'cancelado') continue;
    const k = i.responsavel_id || '';
    if (!m.has(k)) {
      const u = usuarios.find((x) => x.id === k);
      m.set(k, { id: k, nome: u?.nome || (k ? 'Usuário' : 'Sem responsável'), papel: u?.papel, aprovado: 0, orcado: 0, estimado: 0, total: 0, itens: 0, nEstimado: 0, nOrcado: 0, nAprovado: 0 });
    }
    const r = m.get(k), v = Number(i.valor_total) || 0;
    r.itens++; r.total += v;
    if (FECHADO.has(i.situacao)) { r.aprovado += v; r.nAprovado++; }
    else if (i.situacao === 'orcado') { r.orcado += v; r.nOrcado++; }
    else { r.estimado += v; if (i.situacao === 'estimado') r.nEstimado++; }
  }
  return [...m.values()].sort((a, b) => (a.id === '') - (b.id === '') || b.total - a.total || a.nome.localeCompare(b.nome));
}

// Cores do gráfico (validadas para daltonismo no fundo escuro dos dois temas)
const COR_SIT = { aprovado: '#2fa86a', orcado: '#9a66e0', estimado: '#c4862a' };
const SEGMENTOS = [['aprovado', 'Fechado'], ['orcado', 'Orçado'], ['estimado', 'Estimado']];

function htmlResponsaveis(planilha, usuarios, titulo = 'Por responsável') {
  const rs = porResponsavel(planilha, usuarios);
  if (!rs.length) return '';
  const max = Math.max(...rs.map((r) => r.total), 1);
  return `<section class="box resp-graf">
    <div class="cab-box"><h2>${titulo}</h2>
      <div class="legenda-graf">${SEGMENTOS.map(([k, n]) => `<span><i style="background:${COR_SIT[k]}"></i>${n}</span>`).join('')}</div></div>
    <div class="resp-linhas">${rs.map((r) => `
      <div class="resp-linha${r.id ? '' : ' sem-resp'}">
        <div class="resp-nome"><b>${esc(r.nome)}</b>${r.papel ? `<span class="muted">${PAPEL[r.papel] || ''}</span>` : ''}</div>
        <div class="resp-barra" role="img" aria-label="${esc(r.nome)}: ${SEGMENTOS.map(([k, n]) => `${n} ${brl.format(r[k])}`).join(', ')}">
          ${r.total > 0 ? SEGMENTOS.filter(([k]) => r[k] > 0).map(([k, n]) => `<span class="seg" style="width:${(r[k] / max) * 100}%;background:${COR_SIT[k]}"
            data-tip="${esc(r.nome)} · ${n}: ${brl.format(r[k])} (${k === 'aprovado' ? r.nAprovado : k === 'orcado' ? r.nOrcado : r.itens - r.nAprovado - r.nOrcado} ${k === 'aprovado' ? 'aprovado(s)' : 'item(ns)'})"></span>`).join('')
            : '<span class="muted" style="font-size:12px">sem valor ainda</span>'}
        </div>
        <div class="resp-num"><b>${brl.format(r.total)}</b>
          <span class="muted">${r.itens} ${r.itens === 1 ? 'item' : 'itens'}${r.nEstimado ? ` · ${r.nEstimado} p/ negociar` : ''}${r.nOrcado ? ` · ${r.nOrcado} p/ aprovar` : ''}</span></div>
      </div>`).join('')}
    </div>
    <details class="resp-tabela"><summary class="muted">Ver em tabela</summary>
      <div class="tw"><table><thead><tr><th>Responsável</th><th>Itens</th><th class="num">Fechado</th><th class="num">Orçado</th><th class="num">Estimado</th><th class="num">Total</th></tr></thead>
      <tbody>${rs.map((r) => `<tr><td>${esc(r.nome)}</td><td>${r.itens}</td><td class="dir">${brl.format(r.aprovado)}</td><td class="dir">${brl.format(r.orcado)}</td><td class="dir">${brl.format(r.estimado)}</td><td class="dir"><b>${brl.format(r.total)}</b></td></tr>`).join('')}</tbody></table></div>
    </details>
    <div class="tip-graf" hidden></div>
  </section>`;
}

/**
 * @param dados  { evento, abas, dimensionamento, equipe:[{usuario_id,papel,nome}], usuarios, planilha, documentos, cronograma, marcos, docsLigada }
 * @param acoes  { status(novo), adicionar(usuario_id, papel), remover(usuario_id), excluir() } — devolvem Promise
 */
/** Cartão "Pontos de atenção": os 5 abertos de maior prioridade (a mesma lista da aba) e um aviso forte quando há mais. */
export function htmlPontos(evento, dados) {
  const MAX = 5;
  const ab = (dados.pontos || []).filter((p) => ABERTOS.has(p.status))
    .sort((a, b) => b.prioridade - a.prioridade || Date.parse(b.criado_em) - Date.parse(a.criado_em));
  const link = `pontos.html?id=${evento.id}`;
  if (!ab.length) {
    return `<section class="box cartao-pontos vazio-pontos"><div class="cab-box"><h2>${ICONE} Pontos de atenção</h2><a href="${link}">Abrir a aba →</a></div>
      <div class="muted">Nenhum ponto aberto. Levante pelo ${ICONE} na planilha de trabalho ou na aba Pontos de atenção.</div></section>`;
  }
  const itens = new Map((dados.planilha || []).map((i) => [i.id, i.item_nome]));
  const nCom = (id) => (dados.comentarios || []).filter((c) => c.ponto_id === id).length;
  const resto = ab.slice(MAX);
  const altasResto = resto.filter((p) => faixa(p.prioridade).id === 'alta').length;
  const altas = ab.filter((p) => faixa(p.prioridade).id === 'alta').length;
  return `<section class="box cartao-pontos${altas ? ' tem-alta' : ''}">
    <div class="cab-box"><h2>${ICONE} Pontos de atenção <span class="muted" style="font-weight:400">· ${ab.length} ${ab.length === 1 ? 'aberto' : 'abertos'}${altas ? ` · <b style="color:var(--danger)">${altas} de prioridade alta</b>` : ''}</span></h2>
      <a href="${link}">Abrir a aba →</a></div>
    <div class="pontos-mini">${ab.slice(0, MAX).map((p) => `<a class="ponto-mini" href="${link}${p.planilha_item_id ? `&item=${p.planilha_item_id}` : ''}">
      ${seloPrioridade(p.prioridade)}<span class="pm-msg">${esc(p.mensagem)}</span>
      <span class="muted pm-item">${p.planilha_item_id ? esc(itens.get(p.planilha_item_id) || 'Item') : 'Geral'}</span>
      ${seloStatus(p.status)}<span class="muted pm-n">💬 ${nCom(p.id)}</span></a>`).join('')}</div>
    ${resto.length ? `<a class="pontos-mais${altasResto ? ' alta' : ''}" href="${link}">
      <b>⚠ Mais ${resto.length} ${resto.length === 1 ? 'ponto aberto' : 'pontos abertos'} fora desta lista${altasResto ? ` · ${altasResto} de prioridade alta` : ''}</b>
      <span>Ver todos os ${ab.length} →</span></a>` : ''}
  </section>`;
}

export function desenharEvento(main, usuario, dados, acoes, h = hoje()) {
  const { evento } = dados;
  const onde = [evento.local, evento.cidade].filter(Boolean).join(', ');
  const datas = evento.data_fim && evento.data_fim !== evento.data_evento
    ? `${dataBr(evento.data_evento)} a ${dataBr(evento.data_fim)}` : dataBr(evento.data_evento);
  const horario = horarioEvento(evento);

  const sv = somasPorSituacao(dados.planilha);
  const dif = sv.aprovadosComEstimativa - sv.estimadoDosAprovados;
  const comparativo = sv.estimadoDosAprovados
    ? `estimado era ${brl.format(sv.estimadoDosAprovados)} · <b style="display:inline;font-size:inherit;color:${dif <= 0 ? 'var(--ok)' : 'var(--danger)'}">${dif <= 0 ? '−' : '+'}${brl.format(Math.abs(dif))}</b>`
    : `${sv.nAprovado} ${sv.nAprovado === 1 ? 'item aprovado' : 'itens aprovados'}`;
  const aprovados = dados.documentos.filter((d) => d.status === 'aprovado').length;
  // Produtor vê só os próprios valores: os itens em que ele é o responsável
  const meusItens = dados.planilha.filter((i) => i.responsavel_id === usuario.id);
  const meus = !pode('evento.valores') && pode('evento.meus-valores') ? somasPorSituacao(meusItens) : null;
  const ct = contagemContratacao(dados.planilha);
  const categorias = orcamentoPorCategoria(dados.planilha);
  const agenda = proximosDias(evento, dados.cronograma, dados.marcos, h);
  const semCadastro = fornecedoresSemCadastro(dados.planilha);

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / ${esc(evento.nome)}</div>
        <h1>${esc(evento.nome)}</h1>
        <div class="muted">${datas}${horario ? ` · ${horario}` : ""}${onde ? ` · ${esc(onde)}` : ''} · ${faltamHtml(evento, h)}</div>
      </div>
      <div class="lado">
        <label for="status" class="muted">Status</label>
        <select id="status" class="status"${pode('evento.editar') ? '' : ' disabled title="Só gestor e planejamento mudam o status"'}>
          ${Object.entries(STATUS_EVENTO).map(([k, v]) => `<option value="${k}"${k === evento.status ? ' selected' : ''}>${v.nome}</option>`).join('')}
        </select>
        <a data-pode="evento.editar" class="btn btn-ghost" href="editar-evento.html?id=${evento.id}">✎ Editar evento</a>
        ${usuario.admin && acoes.excluir ? '<button type="button" class="btn btn-ghost" id="excluir" title="Excluir evento e tudo dele" style="color:var(--danger)">Excluir</button>' : ''}
      </div>
    </div>
    <div id="aviso" class="msg" role="status" hidden></div>
    ${htmlAbas(evento, dados.abas, 'visao_geral')}

    <div class="kpis kpis-evento">
      <a data-pode="evento.valores" class="box kpi kpi-sit sit-estimado" href="planilha.html?id=${evento.id}"><span class="muted">Valor estimado</span><b>${brl.format(sv.estimado)}</b>
        <span class="muted">${sv.itens} ${sv.itens === 1 ? 'item' : 'itens'} (sem cancelados) · ${sv.nEstimado} para negociar</span></a>
      <a data-pode="evento.valores" class="box kpi kpi-sit sit-orcado" href="planilha.html?id=${evento.id}"><span class="muted">Valor orçado</span><b>${brl.format(sv.orcado)}</b>
        <span class="muted">${sv.nOrcado} ${sv.nOrcado === 1 ? 'item esperando' : 'itens esperando'} aprovação</span></a>
      <a data-pode="evento.valores" class="box kpi kpi-sit sit-aprovado" href="planilha.html?id=${evento.id}"><span class="muted">Valor fechado</span><b>${brl.format(sv.aprovado)}</b>
        <span class="muted">${comparativo}</span></a>
      ${meus ? `<a class="box kpi kpi-sit sit-aprovado" href="planilha.html?id=${evento.id}" title="Itens seus aprovados, contratados, com pagamento solicitado ou concluídos"><span class="muted">Fechado por você</span><b>${brl.format(meus.aprovado)}</b>
        <span class="muted">${meus.nAprovado} ${meus.nAprovado === 1 ? 'item seu fechado' : 'itens seus fechados'}</span></a>` : ''}
      <a class="box kpi kpi-rosca" href="planilha.html?id=${evento.id}" title="Itens da planilha sem os cancelados">
        ${svgRosca(ct)}
        <span class="rosca-leg"><span class="muted">Contratação dos itens</span>
          <span><i class="pt" style="background:var(--ok)"></i>Contratados <b>${ct.contratados}</b> <span class="muted">(${ct.pct}%)</span></span>
          <span><i class="pt" style="background:var(--border-strong)"></i>A contratar <b>${ct.aContratar}</b></span></span></a>
      ${dados.docsLigada ? `<a class="box kpi kpi-mini" href="documentacao.html?id=${evento.id}"><span class="muted">Documentos aprovados</span><b>${aprovados} / ${dados.documentos.length}</b></a>` : ''}
    </div>

    ${pode('evento.pontos') ? htmlPontos(evento, dados) : ''}

    ${pode('evento.valores') ? htmlResponsaveis(dados.planilha, dados.usuarios) : meus ? htmlResponsaveis(meusItens, dados.usuarios, 'Os seus itens') : ''}

    ${semCadastro.length ? `<section class="box" style="border-color:rgba(245,194,107,.45)">
      <h2 style="color:var(--warn)">⚠ Fornecedores sem cadastro (${semCadastro.length})</h2>
      <div class="muted" style="margin:-6px 0 12px">Estão na planilha mas ainda não foram cadastrados. Não trava nada; ao cadastrar com o mesmo nome, os itens se ligam sozinhos.</div>
      <ul class="lista-forn">${semCadastro.map((f) => `<li><b>${esc(f.nome)}</b> <span class="muted">· ${f.itens.map(esc).join(', ')}</span></li>`).join('')}</ul>
    </section>` : ''}

    <div class="linha2">
      <section class="box">
        <h2>Dados do evento</h2>
        <dl class="ficha">
          <dt>Local</dt><dd>${esc(evento.local || '—')}</dd>
          <dt>Cidade</dt><dd>${esc(evento.cidade || '—')}</dd>
          <dt>Data</dt><dd>${datas}${horario ? `<br><span class="muted">${horario}</span>` : ""}</dd>
          <dt>Público estimado</dt><dd>${evento.publico_estimado != null ? num.format(evento.publico_estimado) : '—'}</dd>
          <dt>Contratante</dt><dd>${esc(evento.contratante || '—')}</dd>
          <dt>Contratos</dt><dd>${evento.exige_contratos ? `Exigidos${pode('valores') ? ` acima de ${brl.format(LIMITE_CONTRATO)}` : ''}` : 'Não exigidos'}</dd>
        </dl>
        <hr class="div">
        ${dados.dimensionamento.length ? `
          <div class="muted" style="margin-bottom:8px">Dimensionamento pelo público (${num.format(evento.publico_estimado)})</div>
          <dl class="ficha">${[...dados.dimensionamento].sort((a, b) => a.ordem - b.ordem).map((d) => `
            <dt>${esc(d.nome)}</dt><dd><b>${num.format(d.necessario)}${d.unidade === 'm' ? ' m' : ''}</b>
            <span class="muted">· 1${d.unidade === 'm' ? ' m' : ''} para cada ${num.format(d.pessoas_por_unidade)} pessoas</span></dd>`).join('')}
          </dl>`
        : '<div class="vazio">Informe o público estimado para ver o dimensionamento.</div>'}
      </section>

      <section class="box" id="equipe"></section>
    </div>

    <div class="linha2">
      <section class="box" style="flex-grow:2" data-pode="evento.valores">
        <h2>Orçamento por categoria</h2>
        ${categorias.length ? `<div class="tw"><table>
          <thead><tr><th>Categoria</th><th>Itens</th><th style="text-align:right">Estimado</th><th style="text-align:right">Orçado</th><th style="text-align:right">Fechado</th></tr></thead>
          <tbody>${categorias.map((c) => `<tr><td>${esc(c.nome)}</td><td>${c.itens}</td><td class="dir">${brl.format(c.estimado)}</td><td class="dir">${brl.format(c.orcado)}</td><td class="dir">${brl.format(c.aprovado)}</td></tr>`).join('')}
          <tr><td><b>Total</b></td><td><b>${sv.itens}</b></td><td class="dir"><b>${brl.format(sv.estimado)}</b></td><td class="dir"><b>${brl.format(sv.orcado)}</b></td><td class="dir"><b>${brl.format(sv.aprovado)}</b></td></tr></tbody>
        </table></div>` : '<div class="vazio">A planilha ainda não tem itens.</div>'}
      </section>
      <section class="box">
        <h2>Próximos 3 dias</h2>
        ${(evento.data_fim || evento.data_evento) < h ? '<div class="vazio">O evento já aconteceu.</div>' : `<div class="tempo">${agenda.map((d) => `
          <div class="dia"><span class="tag${d.data === h ? ' info' : ''}">${dx(d.dia)}</span>
            <div><div class="muted">${d.data === h ? 'Hoje' : new Date(d.data + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</div>
            ${d.itens.length ? `<ul>${d.itens.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '<span class="vazio" style="padding:0">Nada marcado.</span>'}</div>
          </div>`).join('')}
        </div>`}
      </section>
    </div>`;

  main.querySelector('#excluir')?.addEventListener('click', () => acoes.excluir());

  // Dica ao passar o mouse nas barras do gráfico por responsável
  const graf = main.querySelector('.resp-graf');
  if (graf) {
    const tip = graf.querySelector('.tip-graf');
    graf.addEventListener('mousemove', (e) => {
      const s = e.target.closest('.seg');
      if (!s) { tip.hidden = true; return; }
      const b = graf.getBoundingClientRect();
      tip.textContent = s.dataset.tip; tip.hidden = false;
      tip.style.left = `${e.clientX - b.left + 12}px`; tip.style.top = `${e.clientY - b.top + 12}px`;
    });
    graf.addEventListener('mouseleave', () => { tip.hidden = true; });
  }

  // ---------- Status ----------
  const aviso = main.querySelector('#aviso');
  const mostrar = (texto, tipo) => { aviso.className = `msg msg-${tipo}`; aviso.textContent = texto; aviso.hidden = false; };
  const sel = main.querySelector('#status');
  sel.addEventListener('change', async () => {
    const antes = evento.status, novo = sel.value;
    sel.disabled = true;
    try {
      const r = await acoes.status(novo);
      evento.status = novo;
      const n = r?.abertas || 0;
      mostrar(`Status alterado para ${STATUS_EVENTO[novo].nome}.${n ? ` ${n} ${n === 1 ? 'tarefa em aberto foi concluída' : 'tarefas em aberto foram concluídas'}.` : ''}`, 'info');
    } catch (e) {
      console.error(e);
      sel.value = antes;
      mostrar('Não foi possível alterar o status.', 'erro');
    }
    sel.disabled = false;
  });

  // ---------- Equipe ----------
  const caixa = main.querySelector('#equipe');
  function desenharEquipe() {
    const naEquipe = new Set(dados.equipe.map((e) => e.usuario_id));
    const livres = dados.usuarios.filter((u) => !naEquipe.has(u.id)).sort((a, b) => a.nome.localeCompare(b.nome));
    const lista = [...dados.equipe].sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    caixa.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2>Equipe</h2>
        ${usuario.admin && livres.length ? '<button type="button" class="btn btn-ghost btn-sm" id="eq-abrir">+ Adicionar</button>' : ''}</div>
      ${usuario.admin && livres.length ? `<div id="eq-form" class="linha-add" hidden style="margin-bottom:12px">
        <select id="eq-pessoa" aria-label="Pessoa"><option value="">Escolha a pessoa…</option>${livres.map((u) => `<option value="${u.id}">${esc(u.nome)}</option>`).join('')}</select>
        <select id="eq-papel" aria-label="Função">${Object.entries(PAPEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <button type="button" class="btn btn-primary btn-sm" id="eq-salvar">Adicionar</button>
      </div>` : ''}
      ${lista.length ? `<div class="tw"><table>
        <thead><tr><th>Nome</th><th>Função no evento</th>${usuario.admin ? '<th></th>' : ''}</tr></thead>
        <tbody>${lista.map((e) => `<tr><td>${esc(e.nome || '—')}${e.usuario_id === usuario.id ? ' <span class="muted">(você)</span>' : ''}</td><td>${PAPEL[e.papel] || e.papel}</td>
          ${usuario.admin ? `<td class="dir"><button type="button" class="btn-x" data-tirar="${e.usuario_id}" aria-label="Tirar ${esc(e.nome)} da equipe" title="Tirar da equipe">×</button></td>` : ''}</tr>`).join('')}</tbody>
      </table></div>` : '<div class="vazio">Ninguém na equipe ainda.</div>'}`;

    const form = caixa.querySelector('#eq-form');
    const pessoa = caixa.querySelector('#eq-pessoa'), papel = caixa.querySelector('#eq-papel');
    caixa.querySelector('#eq-abrir')?.addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) pessoa.focus(); });
    if (form) pessoa.addEventListener('change', () => {
      const u = dados.usuarios.find((x) => x.id === pessoa.value);
      if (u) papel.value = u.papel;
    });
    caixa.querySelector('#eq-salvar')?.addEventListener('click', async () => {
      if (!pessoa.value) { pessoa.focus(); return; }
      try {
        await acoes.adicionar(pessoa.value, papel.value);
        const u = dados.usuarios.find((x) => x.id === pessoa.value);
        dados.equipe.push({ usuario_id: pessoa.value, papel: papel.value, nome: u?.nome });
        desenharEquipe();
      } catch (e) { console.error(e); mostrar('Não foi possível adicionar a pessoa.', 'erro'); }
    });
    caixa.querySelectorAll('[data-tirar]').forEach((b) => b.addEventListener('click', async () => {
      const e = dados.equipe.find((x) => x.usuario_id === b.dataset.tirar);
      if (!confirm(`Tirar ${e?.nome || 'esta pessoa'} da equipe? Ela deixa de ver o evento (se não for gestor ou planejamento).`)) return;
      try {
        await acoes.remover(b.dataset.tirar);
        dados.equipe = dados.equipe.filter((x) => x.usuario_id !== b.dataset.tirar);
        desenharEquipe();
      } catch (err) { console.error(err); mostrar('Não foi possível tirar a pessoa da equipe.', 'erro'); }
    }));
  }
  desenharEquipe();
}
