// Documentação do evento: um cartão por documento, com etapas, prazo em D-x e dependência. Sem acesso ao banco.
import { esc, hoje, diasEntre, somarDias, dx } from './util.js';
import { htmlAbas } from './layout.js';
import { abrirJanela } from './janela.js';

export const ETAPAS = ['pendente', 'protocolado', 'em_analise', 'aprovado'];
export const STATUS_DOC = {
  pendente: { nome: 'Pendente', tag: 'bad' },
  protocolado: { nome: 'Protocolado', tag: 'info' },
  em_analise: { nome: 'Em análise', tag: 'warn' },
  aprovado: { nome: 'Aprovado', tag: 'ok' },
  indeferido: { nome: 'Indeferido', tag: 'bad' },
};
const dataBr = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');
const dataHoraBr = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');

/** Situação do prazo: { data, texto, tag } */
export function prazoInfo(doc, evento, h = hoje()) {
  if (doc.prazo_dia_relativo == null) return null;
  const data = somarDias(evento.data_evento, doc.prazo_dia_relativo);
  if (doc.status === 'aprovado') return { data, texto: `${dataBr(data)} · ${dx(doc.prazo_dia_relativo)}`, tag: '' };
  const n = diasEntre(h, data);
  if (n < 0) return { data, texto: `${dataBr(data)} · atrasado ${-n} ${-n === 1 ? 'dia' : 'dias'}`, tag: 'bad' };
  if (n === 0) return { data, texto: `${dataBr(data)} · vence hoje`, tag: 'warn' };
  if (n <= 5) return { data, texto: `${dataBr(data)} · vence em ${n} ${n === 1 ? 'dia' : 'dias'}`, tag: 'warn' };
  return { data, texto: `${dataBr(data)} · ${dx(doc.prazo_dia_relativo)}`, tag: '' };
}

/**
 * @param dados { evento, abas, documentos (com tipos_documento), tipos, usuarios, ligada }
 * @param acoes { salvar(id, campos), criar(tipo_id), novoTipo(nome), apagar(id) }
 */
export function desenharDocumentacao(main, usuario, dados, acoes, h = hoje()) {
  const { evento } = dados;
  let docs = dados.documentos.map((d) => ({ ...d }));
  const nomeDoc = (d) => d.tipos_documento?.nome || d.descricao || 'Documento';
  const usuarioNome = (id) => dados.usuarios.find((u) => u.id === id)?.nome || '—';
  const nAnexos = dados.anexos || new Map();
  const botaoAnexos = (docId) => (nAnexos.get(docId) ? `📎 ${nAnexos.get(docId)}` : 'Anexar');

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
        <h1>${esc(evento.nome)}</h1>
      </div>
      <div class="lado"><button type="button" class="btn btn-primary" id="novo">+ Documento</button></div>
    </div>
    <div id="aviso" class="msg" role="status" hidden></div>
    ${dados.ligada ? '' : '<div class="msg msg-info">A tela Documentação está desligada neste evento: os documentos ficam guardados, mas não aparecem nos alertas. Para ligar, use “Editar evento”.</div>'}
    ${htmlAbas(evento, dados.abas, 'documentacao')}
    <div class="kpis" id="kpis"></div>
    <div class="muted">Etapas: Pendente → Protocolado → Em análise → Aprovado (ou Indeferido)</div>
    <div class="docs" id="docs"></div>`;

  const aviso = main.querySelector('#aviso'), boxDocs = main.querySelector('#docs'), boxKpis = main.querySelector('#kpis');
  const mostrar = (t, tipo = 'info') => { aviso.className = `msg msg-${tipo}`; aviso.textContent = t; aviso.hidden = false; };
  const erro = (e, t) => { console.error(e); mostrar(`${t} ${e?.message || ''}`.trim(), 'erro'); };

  function ordenados() {
    return [...docs].sort((a, b) => (a.prazo_dia_relativo ?? 999) - (b.prazo_dia_relativo ?? 999) || nomeDoc(a).localeCompare(nomeDoc(b)));
  }

  function desenharKpis() {
    const aprov = docs.filter((d) => d.status === 'aprovado').length;
    const atras = docs.filter((d) => prazoInfo(d, evento, h)?.tag === 'bad').length;
    const vence = docs.filter((d) => prazoInfo(d, evento, h)?.tag === 'warn').length;
    const indef = docs.filter((d) => d.status === 'indeferido').length;
    boxKpis.innerHTML = `
      <div class="box kpi"><span class="muted">Aprovados</span><b>${aprov} / ${docs.length}</b></div>
      <div class="box kpi"><span class="muted">Atrasados</span><b${atras ? ' style="color:var(--danger)"' : ''}>${atras}</b></div>
      <div class="box kpi"><span class="muted">Vencendo em até 5 dias</span><b${vence ? ' style="color:var(--warn)"' : ''}>${vence}</b></div>
      <div class="box kpi"><span class="muted">Indeferidos</span><b${indef ? ' style="color:var(--danger)"' : ''}>${indef}</b></div>`;
  }

  function cartao(d) {
    const st = STATUS_DOC[d.status];
    const etapa = ETAPAS.indexOf(d.status);
    const pz = prazoInfo(d, evento, h);
    const dep = d.depende_de_id ? docs.find((x) => x.id === d.depende_de_id) : null;
    const aguardando = dep && dep.status !== 'aprovado' && d.status !== 'aprovado';
    const linha = (rot, val, cls = '') => `<dt>${rot}</dt><dd${cls ? ` class="${cls}"` : ''}>${val}</dd>`;
    const proxima = { protocolado: 'em_analise', em_analise: 'aprovado' }[d.status];
    return `<section class="box doc st-doc-${d.status}" data-id="${d.id}">
      <div class="cab-box"><h2>${esc(nomeDoc(d))}</h2><span class="tag ${st.tag}">${st.nome}</span></div>
      ${d.tipos_documento && d.descricao ? `<div class="muted" style="margin-top:-4px">${esc(d.descricao)}</div>` : ''}
      <div class="etapas${d.status === 'indeferido' ? ' indeferido' : ''}" title="${st.nome}">${ETAPAS.map((_, i) => `<i class="${d.status === 'indeferido' || i <= etapa ? 'f' : ''}"></i>`).join('')}</div>
      <dl class="ficha">
        ${linha('Protocolo', esc(d.protocolo || '—'))}
        ${linha('Prazo', pz ? `<span class="${pz.tag ? `txt-${pz.tag}` : ''}">${esc(pz.texto)}</span>` : '—')}
        ${d.data_solicitacao ? linha('Solicitado em', dataBr(d.data_solicitacao)) : ''}
        ${linha('Emitido', dataBr(d.data_emissao))}
        ${d.validade ? linha('Validade', dataBr(d.validade)) : ''}
        ${d.vistoria_em ? linha('Vistoria', `${dataHoraBr(d.vistoria_em)} · ${dx(diasEntre(evento.data_evento, d.vistoria_em.slice(0, 10)))}`) : ''}
        ${dep ? linha('Depende de', `${esc(nomeDoc(dep))} ${dep.status === 'aprovado' ? '<span class="txt-ok">✓ aprovado</span>' : `<span class="txt-warn">(${STATUS_DOC[dep.status].nome.toLowerCase()})</span>`}`) : ''}
        ${linha('Responsável', esc(usuarioNome(d.responsavel_id)))}
      </dl>
      ${aguardando ? `<div class="aguardando">⏳ Aguardando ${esc(nomeDoc(dep))} aprovado</div>` : ''}
      <div class="acoes-doc">
        ${d.status === 'pendente' ? `<button type="button" class="btn btn-primary btn-sm" data-protocolar="${d.id}">Protocolar</button>` : ''}
        ${proxima ? `<button type="button" class="btn btn-ghost btn-sm" data-avancar="${d.id}" data-para="${proxima}">→ ${STATUS_DOC[proxima].nome}</button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" data-editar="${d.id}">✎ Editar</button>
        <button type="button" class="btn btn-ghost btn-sm" data-anexar="${d.id}" title="Arquivos do documento (protocolo, laudo, alvará…)">${botaoAnexos(d.id)}</button>
      </div>
    </section>`;
  }

  function desenhar() {
    desenharKpis();
    boxDocs.innerHTML = docs.length ? ordenados().map(cartao).join('')
      : '<div class="vazio">Nenhum documento neste evento. Use “+ Documento” (CEMIG, AVCB, CODAU, Alvará…).</div>';
  }

  async function salvar(d, campos, ok) {
    try {
      Object.assign(d, await acoes.salvar(d.id, campos));
      desenhar();
      mostrar(ok);
    } catch (e) { erro(e, `Não foi possível salvar ${nomeDoc(d)}.`); }
  }

  // ---------- Janela de edição ----------
  async function editar(d) {
    const opcStatus = Object.entries(STATUS_DOC).map(([k, v]) => `<option value="${k}"${k === d.status ? ' selected' : ''}>${v.nome}</option>`).join('');
    const prazoData = d.prazo_dia_relativo != null ? somarDias(evento.data_evento, d.prazo_dia_relativo) : '';
    const vist = d.vistoria_em ? new Date(d.vistoria_em) : null;
    const vistLocal = vist ? new Date(vist.getTime() - vist.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
    const r = await abrirJanela({
      titulo: `Editar ${nomeDoc(d)}`,
      rodape: '<button type="button" class="btn btn-ghost" data-pode="apagar" data-apagar style="margin-right:auto;color:var(--danger)">Apagar</button><button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>Salvar</button>',
    }, (corpo, fechar, dlg) => {
      corpo.innerHTML = `<div class="form-grid">
        <div class="campo"><label for="e-st">Status</label><select id="e-st" name="status">${opcStatus}</select></div>
        <div class="campo"><label for="e-prot">Protocolo</label><input id="e-prot" name="protocolo" value="${esc(d.protocolo ?? '')}"></div>
        <div class="campo"><label for="e-prazo">Prazo</label><input id="e-prazo" name="prazo" type="date" value="${prazoData}">
          <span class="dica" id="e-prazo-dx">${prazoData ? dx(d.prazo_dia_relativo) : 'Guardado como D-x: acompanha a data do evento.'}</span></div>
        <div class="campo"><label for="e-sol">Solicitado em</label><input id="e-sol" name="data_solicitacao" type="date" value="${d.data_solicitacao ?? ''}"></div>
        <div class="campo"><label for="e-emi">Emitido em</label><input id="e-emi" name="data_emissao" type="date" value="${d.data_emissao ?? ''}"></div>
        <div class="campo"><label for="e-val">Validade</label><input id="e-val" name="validade" type="date" value="${d.validade ?? ''}"></div>
        <div class="campo"><label for="e-vis">Vistoria</label><input id="e-vis" name="vistoria_em" type="datetime-local" value="${vistLocal}"></div>
        <div class="campo"><label for="e-resp">Responsável</label><select id="e-resp" name="responsavel_id"><option value="">—</option>${dados.usuarios.map((u) =>
          `<option value="${u.id}"${u.id === d.responsavel_id ? ' selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></div>
        <div class="campo largo"><label for="e-dep">Depende de</label><select id="e-dep" name="depende_de_id"><option value="">— (nenhum)</option>${docs.filter((x) => x.id !== d.id).map((x) =>
          `<option value="${x.id}"${x.id === d.depende_de_id ? ' selected' : ''}>${esc(nomeDoc(x))}</option>`).join('')}</select></div>
        <div class="campo largo"><label for="e-desc">Descrição</label><input id="e-desc" name="descricao" value="${esc(d.descricao ?? '')}" placeholder="Ex.: AVCB do palco principal"></div>
      </div><div class="msg msg-erro" id="e-erro" hidden></div>`;
      const pz = corpo.querySelector('#e-prazo');
      pz.addEventListener('input', () => { corpo.querySelector('#e-prazo-dx').textContent = pz.value ? dx(diasEntre(evento.data_evento, pz.value)) : 'Sem prazo'; });
      dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
      dlg.querySelector('[data-apagar]').addEventListener('click', () => {
        if (confirm(`Apagar ${nomeDoc(d)} deste evento? Os dados dele são perdidos.`)) fechar('apagar');
      });
      dlg.querySelector('[data-sim]').addEventListener('click', () => {
        const v = (n) => corpo.querySelector(`[name="${n}"]`).value.trim();
        if (v('depende_de_id') && Number(v('depende_de_id')) === d.id) return;
        // não deixa criar ciclo de dependência (A depende de B que depende de A)
        let p = v('depende_de_id') ? docs.find((x) => x.id === Number(v('depende_de_id'))) : null, guarda = 0;
        while (p && guarda++ < 50) {
          if (p.depende_de_id === d.id) { const e = corpo.querySelector('#e-erro'); e.textContent = 'Essa dependência faria um documento depender dele mesmo.'; e.hidden = false; return; }
          p = docs.find((x) => x.id === p.depende_de_id);
        }
        fechar({
          status: v('status'), protocolo: v('protocolo') || null,
          prazo_dia_relativo: v('prazo') ? diasEntre(evento.data_evento, v('prazo')) : null,
          data_solicitacao: v('data_solicitacao') || null, data_emissao: v('data_emissao') || null, validade: v('validade') || null,
          vistoria_em: v('vistoria_em') ? new Date(v('vistoria_em')).toISOString() : null,
          responsavel_id: v('responsavel_id') || null, depende_de_id: v('depende_de_id') ? Number(v('depende_de_id')) : null,
          descricao: v('descricao') || null,
        });
      });
    });
    if (!r) return;
    if (r === 'apagar') {
      try {
        await acoes.apagar(d.id);
        docs = docs.filter((x) => x.id !== d.id);
        docs.forEach((x) => { if (x.depende_de_id === d.id) x.depende_de_id = null; });
        desenhar(); mostrar(`${nomeDoc(d)} apagado.`);
      } catch (e) { erro(e, 'Não foi possível apagar.'); }
      return;
    }
    if (r.status === 'aprovado' && !r.data_emissao && d.status !== 'aprovado') r.data_emissao = h;
    await salvar(d, r, `${nomeDoc(d)} salvo.`);
  }

  // ---------- Ações ----------
  boxDocs.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = docs.find((x) => x.id === Number(b.dataset.protocolar || b.dataset.avancar || b.dataset.editar || b.dataset.anexar));
    if (!d) return;
    if (b.dataset.protocolar) {
      const dep = d.depende_de_id ? docs.find((x) => x.id === d.depende_de_id) : null;
      if (dep && dep.status !== 'aprovado' && !confirm(`${nomeDoc(dep)} ainda não foi aprovado. Protocolar ${nomeDoc(d)} mesmo assim?`)) return;
      const prot = prompt(`Número do protocolo de ${nomeDoc(d)}:`)?.trim();
      if (prot == null) return;
      await salvar(d, { status: 'protocolado', protocolo: prot || null, data_solicitacao: d.data_solicitacao || h }, `${nomeDoc(d)} protocolado.`);
    } else if (b.dataset.avancar) {
      const para = b.dataset.para;
      await salvar(d, { status: para, ...(para === 'aprovado' && !d.data_emissao ? { data_emissao: h } : {}) }, `${nomeDoc(d)}: ${STATUS_DOC[para].nome}.`);
    } else if (b.dataset.editar) editar(d);
    else if (b.dataset.anexar && acoes.anexos) {
      abrirJanela({ titulo: `Anexos · ${nomeDoc(d)}` }, (corpo) => {
        acoes.anexos(corpo, {
          entidadeId: d.id, tipoPadrao: 'outro', usuarios: dados.usuarios,
          aoMudar: (lista) => {
            nAnexos.set(d.id, lista.length);
            const btn = boxDocs.querySelector(`[data-anexar="${d.id}"]`); if (btn) btn.textContent = botaoAnexos(d.id);
          },
        }).catch((err) => console.error(err));
      });
    }
  });

  main.querySelector('#novo').addEventListener('click', async () => {
    const usados = new Set(docs.map((d) => d.tipo_id));
    const livres = dados.tipos.filter((t) => !usados.has(t.id));
    const r = await abrirJanela({ titulo: 'Novo documento', rodape: '<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>Adicionar</button>' },
      (corpo, fechar, dlg) => {
        corpo.innerHTML = `${livres.length ? `<div class="campo"><label for="n-tipo">Tipo de documento</label><select id="n-tipo">${livres.map((t) => `<option value="${t.id}">${esc(t.nome)}</option>`).join('')}${usuario.admin ? '<option value="__novo">+ Novo tipo…</option>' : ''}</select></div>`
          : `<div class="muted">Todos os tipos cadastrados já estão neste evento.${usuario.admin ? '' : ' Peça ao gestor ou ao planejamento para cadastrar um tipo novo.'}</div>`}
          ${usuario.admin ? `<div class="campo" id="n-novo-box"${livres.length ? ' hidden' : ''}><label for="n-novo">Nome do novo tipo</label><input id="n-novo" placeholder="Ex.: Vigilância Sanitária"><span class="dica">Fica disponível para todos os eventos.</span></div>` : ''}`;
        const sel = corpo.querySelector('#n-tipo');
        sel?.addEventListener('change', () => { corpo.querySelector('#n-novo-box').hidden = sel.value !== '__novo'; });
        dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
        dlg.querySelector('[data-sim]').addEventListener('click', () => {
          if (sel && sel.value !== '__novo') return fechar({ tipo: Number(sel.value) });
          const nome = corpo.querySelector('#n-novo')?.value.trim();
          if (nome) fechar({ novo: nome });
        });
      });
    if (!r) return;
    try {
      let tipoId = r.tipo;
      if (r.novo) { const t = await acoes.novoTipo(r.novo); dados.tipos.push(t); tipoId = t.id; }
      const d = await acoes.criar(tipoId);
      docs.push(d); desenhar(); mostrar(`${nomeDoc(d)} adicionado.`);
    } catch (e) { erro(e, 'Não foi possível adicionar o documento.'); }
  });

  desenhar();
  return { mostrar };
}
