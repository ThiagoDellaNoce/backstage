// Detalhe do item da planilha: contratação, quantidade e valor, memória, cronograma e anexos (sem acesso ao banco).
import { esc, brl, numBr, dinBr, lerNumero, dx, MEMORIAS, MEMORIA_COM_VALOR, STATUS_ETAPA, SITUACAO, LIMITE_CONTRATO, FASE, FECHADO, quandoFoi, quandoCompleto } from './util.js';
import { editaveis, precisaContrato } from './planilha-view.js';
import { MEMORIAS_PRONTAS } from './memoria-config.js';
import { pode } from './permissoes.js';

const UNIDADES = ['UND', 'M²', 'ML', 'PCT', 'PACOTE', 'Diária'];

/** Resumo do cronograma do item: [{ fase, de, ate }] em dias relativos. */
export function resumoCronograma(linhas) {
  const m = new Map();
  for (const l of linhas) {
    if (!l.fase || l.dia_relativo == null) continue;
    const r = m.get(l.fase) || { fase: l.fase, de: l.dia_relativo, ate: l.dia_relativo };
    r.de = Math.min(r.de, l.dia_relativo); r.ate = Math.max(r.ate, l.dia_relativo);
    m.set(l.fase, r);
  }
  return ['montagem', 'operacao', 'desmontagem'].map((f) => m.get(f)).filter(Boolean);
}

/**
 * @param dados { evento, item (linha da v_planilha + observacao), usuarios, fornecedores, cronograma, memoria: { linhas } | null }
 * @param acoes { salvar(campos) → Promise<item atualizado>, tirar() → Promise, anexos(el, ctx) → Promise<{ escolherArquivo(tipo) }> }
 */
export function desenharItem(main, usuario, dados, acoes) {
  const { evento } = dados;
  let item = { ...dados.item };
  const admin = !!usuario.admin;
  let sujo = false, salvando = false;
  // Anexos: montados uma vez e reaproveitados a cada redesenho (não perdem o estado)
  const anexosEl = document.createElement('div');
  let temContrato = false, blocoAnexos = null;
  const htmlContrato = () => (!precisaContrato(item, evento) || !pode('contratos') ? ''
    : temContrato ? '<div class="alerta-contrato contrato-ok" style="margin-top:8px">📄 Contrato anexado ✓</div>'
    : `<div class="alerta-contrato" style="margin-top:8px">📄 Acima de ${brl.format(LIMITE_CONTRATO)}: precisa de contrato formalizado ·
        <button type="button" class="link-btn" data-subir-contrato>Subir contrato assinado</button></div>`);

  const memNome = MEMORIAS[item.tipo_memoria];

  function seloSituacao(i) {
    const cls = { estimado: 'sit-estimado', orcado: 'sit-orcado', aprovado: 'sit-aprovado', contratado: 'sit-contratado', pagamento_solicitado: 'sit-pagamento_solicitado', concluido: 'sit-concluido', cancelado: 'sit-cancelado' }[i.situacao];
    const txt = { estimado: 'Liberado para negociar', orcado: 'Esperando aprovação', aprovado: 'Aprovado', contratado: 'Contratado', pagamento_solicitado: 'Pagamento solicitado', concluido: 'Concluído', cancelado: 'Cancelado' }[i.situacao];
    return cls ? `<span class="selo-sit ${cls}">${txt}</span>` : '';
  }

  function desenhar() {
    const ed = editaveis(item, admin);
    const opcoesUsu = dados.usuarios.map((u) => `<option value="${u.id}"${u.id === item.responsavel_id ? ' selected' : ''}>${esc(u.nome)}</option>`).join('');
    const memValor = MEMORIA_COM_VALOR.has(item.tipo_memoria);
    const cron = resumoCronograma(dados.cronograma);
    const opcoesSit = Object.entries(SITUACAO).map(([k, v]) =>
      `<option value="${k}"${k === item.situacao ? ' selected' : ''}${FECHADO.has(k) && !admin && !FECHADO.has(item.situacao) ? ' disabled' : ''}>${v.nome}${k === 'aprovado' && !admin ? ' (gestor)' : ''}</option>`).join('');
    const unidades = [...new Set([...UNIDADES, item.unidade].filter(Boolean))];
    const motivoTrava = (campo) => (!ed[campo]
      ? (item.tem_dias && campo !== 'valor_unitario' ? 'vem da aba Mão de obra (soma dos dias)'
      : memNome && (campo === 'quantidade' || memValor) ? `vem da memória ${memNome}`
      : FECHADO.has(item.situacao) ? 'item aprovado: só gestor e planejamento alteram' : 'só produtores e gestão alteram') : '');

    main.innerHTML = `
      <div class="cabecalho">
        <div>
          <div class="muted"><a href="planilha.html?id=${evento.id}">← Planilha</a> · ${esc(evento.nome)} · ${esc(item.categoria_nome)}</div>
          <h1>${esc(item.item_nome)} ${seloSituacao(item)}</h1>
          ${dados.alteracao && pode('alteracoes') ? `<div class="muted ultima-geral">Última alteração: <b title="${esc(quandoCompleto(dados.alteracao.em))}">${esc(quandoFoi(dados.alteracao.em))}</b>${dados.alteracao.por ? ` por ${esc(dados.alteracao.por)}` : ''}</div>` : ''}
        </div>
        <div class="lado">${ed.remover ? '<button type="button" class="btn btn-ghost" data-pode="item.tirar-detalhe" id="tirar">Tirar da planilha</button>' : ''}</div>
      </div>
      <div id="aviso" class="msg" role="status" hidden></div>

      <div class="st-linha box">
        <div class="campo"><label for="i-sit">Situação</label>
          <select id="i-sit" name="situacao" class="sel-sit sit-${item.situacao}"${ed.situacao ? '' : ' disabled title="Item aprovado: só gestor e planejamento alteram"'}>${opcoesSit}</select></div>
        ${item.situacao === 'orcado' && admin ? '<button type="button" class="btn btn-primary" id="aprovar">✓ Aprovar valor</button>' : ''}
        <div class="campo"><label for="i-prod">Produção</label>
          <select id="i-prod" name="status_producao">${Object.entries(STATUS_ETAPA).map(([k, v]) => `<option value="${k}"${k === item.status_producao ? ' selected' : ''}>${v.nome}</option>`).join('')}</select></div>
      </div>

      <div class="linha2">
        <div style="display:flex;flex-direction:column;gap:16px">
          <section class="box">
            <h2>Contratação</h2>
            <div class="form-grid">
              <div class="campo largo"><label for="i-desc">Descritivo da contratação</label>
                <input id="i-desc" name="descritivo" value="${esc(item.descritivo ?? '')}" placeholder="Ex.: Tenda piramidal com calha"></div>
              <div class="campo"><label for="i-forn">Fornecedor</label>
                <div class="forn">${item.fornecedor_sem_cadastro ? '<span class="sem-cad" title="Fornecedor sem cadastro: pode seguir assim e cadastrar depois">⚠</span>' : ''}
                  <input id="i-forn" name="fornecedor_nome" list="i-lista-forn" value="${esc(item.fornecedor_nome ?? '')}" placeholder="Nome do fornecedor" style="flex:1"></div>
                <datalist id="i-lista-forn">${dados.fornecedores.map((f) => `<option value="${esc(f.nome)}"></option>`).join('')}</datalist>
                <span class="dica">${item.fornecedor_sem_cadastro ? 'Sem cadastro: pode seguir assim. ' : ''}${admin && acoes.cadastrarFornecedor ? '<button type="button" class="link-btn" data-cad-forn>+ Cadastrar fornecedor</button>' : ''}</span></div>
              <div class="campo"><label for="i-resp">Responsável</label>
                <select id="i-resp" name="responsavel_id"><option value="">—</option>${opcoesUsu}</select></div>
              <div class="campo largo"><label for="i-obs">Observação</label>
                <textarea id="i-obs" name="observacao" rows="3" placeholder="Ex.: Montagem até D-7, entrada pelo portão 2">${esc(item.observacao ?? '')}</textarea></div>
            </div>
          </section>

          <section class="box">
            <h2>Quantidade${pode('valores') ? ' e valor' : ''}</h2>
            <div class="form-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
              <div class="campo"><label for="i-qtd">Quantidade</label>
                <input id="i-qtd" name="quantidade" inputmode="decimal" value="${esc(numBr(item.quantidade_final))}"${ed.quantidade ? '' : ' readonly class="travado"'}>
                ${motivoTrava('quantidade') ? `<span class="dica">${esc(motivoTrava('quantidade'))}</span>` : ''}</div>
              <div class="campo"><label for="i-und">Unidade</label>
                <select id="i-und" name="unidade"${FECHADO.has(item.situacao) && !admin ? ' disabled' : ''}>${unidades.map((u) => `<option${u === item.unidade ? ' selected' : ''}>${esc(u)}</option>`).join('')}</select></div>
              <div class="campo"><label for="i-freq">Frequência (diárias)</label>
                <input id="i-freq" name="frequencia" inputmode="decimal" value="${esc(numBr(item.frequencia))}"${ed.frequencia ? '' : ' readonly class="travado"'}>
                ${motivoTrava('frequencia') ? `<span class="dica">${esc(motivoTrava('frequencia'))}</span>` : ''}</div>
              <div class="campo largo" data-pode="valores"><label for="i-unit">Valor unitário (R$)</label>
                <input id="i-unit" name="valor_unitario" inputmode="decimal" value="${memValor ? '' : esc(dinBr(item.valor_unitario))}"${ed.valor_unitario ? '' : ' readonly class="travado"'}${memValor ? ' placeholder="vem da memória"' : ''}>
                ${motivoTrava('valor_unitario') ? `<span class="dica">${esc(motivoTrava('valor_unitario'))}</span>` : ''}</div>
            </div>
            <div class="conta" data-pode="valores">
              <span class="muted">${memValor ? `Valor calculado pela memória ${esc(memNome)}` : `${numBr(item.quantidade_final)} × ${numBr(item.frequencia)} × ${brl.format(Number(item.valor_unitario) || 0)}`}</span>
              <b>${brl.format(Number(item.valor_total) || 0)}</b>
            </div>
            ${pode('valores') && item.situacao !== 'estimado' && item.valor_estimado != null ? `<div class="muted" style="margin-top:6px">Estimado: ${brl.format(Number(item.valor_estimado))}
              ${Number(item.valor_estimado) !== Number(item.valor_total) ? ` · diferença ${Number(item.valor_total) - Number(item.valor_estimado) <= 0 ? '−' : '+'}${brl.format(Math.abs(Number(item.valor_total) - Number(item.valor_estimado)))}` : ''}</div>` : ''}
            ${!Number(item.quantidade_final) && Number(item.valor_unitario) > 0 && !memValor ? '<div class="falta-qtd" style="margin-top:8px">⚠ Falta a quantidade: o total fica zero.</div>' : ''}
            <div id="alerta-contrato">${htmlContrato()}</div>
          </section>
        </div>

        <div style="display:flex;flex-direction:column;gap:16px">
          <section class="box">
            <div class="cab-box"><h2>Memória de cálculo</h2>${memNome ? (MEMORIAS_PRONTAS.has(item.tipo_memoria)
              ? `<a class="btn btn-ghost btn-sm" href="memoria.html?id=${evento.id}&tipo=${item.tipo_memoria}&item=${item.id}">Abrir memória →</a>`
              : '<span class="breve" title="Tela da memória: em breve">em breve</span>') : ''}</div>
            ${memNome ? `<div class="linha-info"><span>${esc(memNome)}</span><b>${dados.memoria?.linhas ?? 0} ${dados.memoria?.linhas === 1 ? 'linha' : 'linhas'}</b></div>
              <div class="linha-info"><span class="muted">Resultado que sobe para a planilha</span><b>${numBr(item.quantidade_final)} ${esc(item.unidade || '')}${memValor && pode('valores') ? ` · ${brl.format(Number(item.valor_total) || 0)}` : ''}</b></div>`
              : item.mao_obra ? `<div class="linha-info"><span>Mão de obra</span><b>${item.tem_dias ? `${item.tem_dias} ${item.tem_dias === 1 ? 'dia marcado' : 'dias marcados'}` : 'nenhum dia marcado'}</b></div>
                <a href="mao-de-obra.html?id=${evento.id}">Abrir a aba Mão de obra →</a>`
              : '<div class="vazio">Este item não usa memória de cálculo: quantidade e valor são digitados.</div>'}
          </section>
          <section class="box">
            <div class="cab-box"><h2>No cronograma</h2><span class="breve" title="Tela do cronograma: em breve">em breve</span></div>
            ${cron.length ? cron.map((c) => `<div class="linha-info"><span>${FASE[c.fase]}</span><b>${c.de === c.ate ? dx(c.de) : `${dx(c.de)} a ${dx(c.ate)}`}</b></div>`).join('')
              : '<div class="vazio">Ainda não está no cronograma.</div>'}
          </section>
          <section class="box" id="anexos">
            <div class="cab-box"><h2>Anexos</h2></div>
            <div id="anexos-lugar"></div>
          </section>
        </div>
      </div>

      <div class="rodape-fixo" data-pode="item.editar">
        <span class="muted" id="estado">${sujo ? 'Alterações não salvas' : ''}</span>
        <div style="display:flex;gap:8px">
          <a class="btn btn-ghost" href="planilha.html?id=${evento.id}">Voltar</a>
          <button type="button" class="btn btn-primary" id="salvar"${sujo ? '' : ' disabled'}>Salvar</button>
        </div>
      </div>`;

    if (!pode('item.editar')) {   // freelancer só consulta (e põe fotos)
      main.querySelectorAll('.st-linha select, .form-grid input, .form-grid select, .form-grid textarea').forEach((el) => {
        if (el.tagName === 'SELECT') el.disabled = true; else { el.readOnly = true; el.classList.add('travado'); }
      });
    }
    ligar();
  }

  const aviso = () => main.querySelector('#aviso');
  function mostrar(texto, tipo = 'info') { const a = aviso(); a.className = `msg msg-${tipo}`; a.textContent = texto; a.hidden = false; }

  /** Lê o formulário e devolve só o que mudou (ou { erro }). */
  function mudancas() {
    const f = (n) => main.querySelector(`[name="${n}"]`);
    const c = {};
    const texto = (n) => { const v = f(n).value.trim() || null; if (v !== (item[n] ?? null)) c[n] = v; };
    texto('descritivo'); texto('fornecedor_nome'); texto('observacao');
    const resp = f('responsavel_id').value || null; if (resp !== (item.responsavel_id ?? null)) c.responsavel_id = resp;
    if (f('situacao').value !== item.situacao) c.situacao = f('situacao').value;
    if (f('status_producao').value !== item.status_producao) c.status_producao = f('status_producao').value;
    if (!f('unidade').disabled && f('unidade').value !== item.unidade) c.unidade = f('unidade').value;
    for (const n of ['quantidade', 'frequencia', 'valor_unitario']) {
      const el = f(n);
      if (el.readOnly) continue;
      let v = lerNumero(el.value);
      if (v == null) v = n === 'frequencia' ? 1 : 0;
      if (Number.isNaN(v) || v < 0 || (n === 'frequencia' && v === 0)) {
        return { erro: Number.isNaN(v) ? `${el.labels[0].textContent}: use só números (ex.: 1.234,50).` : n === 'frequencia' ? 'A frequência precisa ser maior que zero.' : 'Valores não podem ser negativos.' };
      }
      if (v !== Number(n === 'quantidade' ? item.quantidade : item[n])) c[n] = v;
    }
    return c;
  }

  function ligar() {
    const marcar = () => {
      const c = mudancas();
      sujo = !!c.erro || Object.keys(c).length > 0;
      main.querySelector('#salvar').disabled = !sujo;
      main.querySelector('#estado').textContent = sujo ? 'Alterações não salvas' : '';
    };
    main.querySelectorAll('input, select, textarea').forEach((el) => { if (!el.closest('.anexos')) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', marcar); });
    main.querySelector('#anexos-lugar')?.replaceWith(anexosEl);
    main.querySelector('#alerta-contrato').addEventListener('click', (e) => { if (e.target.closest('[data-subir-contrato]')) blocoAnexos?.escolherArquivo('contrato'); });

    main.querySelector('[data-cad-forn]')?.addEventListener('click', async () => {
      const campoF = main.querySelector('#i-forn');
      try {
        const forn = await acoes.cadastrarFornecedor(campoF.value.trim(), item.categoria_id);
        if (!forn) return;
        if (!dados.fornecedores.some((x) => x.id === forn.id)) dados.fornecedores.push({ id: forn.id, nome: forn.nome });
        main.querySelector('#i-lista-forn').insertAdjacentHTML('beforeend', `<option value="${esc(forn.nome)}"></option>`);
        // nome já salvo no item: o banco ligou sozinho; com alterações não salvas, liga quando salvar
        if (!sujo && forn.nome.trim().toLowerCase() === String(item.fornecedor_nome || '').trim().toLowerCase()) {
          item = { ...item, ...(await acoes.recarregar()) }; desenhar();
          mostrar(`"${forn.nome}" cadastrado e ligado a este item.`);
        } else {
          campoF.value = forn.nome; campoF.dispatchEvent(new Event('input'));
          mostrar(`"${forn.nome}" cadastrado. Salve o item para ligar.`);
        }
      } catch (e) { console.error(e); mostrar(`Não foi possível cadastrar o fornecedor. ${e?.message || ''}`.trim(), 'erro'); }
    });
    main.querySelector('#salvar').addEventListener('click', () => salvar());
    main.querySelector('#aprovar')?.addEventListener('click', () => salvar({ situacao: 'aprovado' }));
    main.querySelector('#tirar')?.addEventListener('click', async () => {
      if (!confirm(`Tirar "${item.item_nome}" da planilha?\n\nO item é arquivado (não é apagado): se for adicionado de novo pelo catálogo, volta com os dados que tinha.`)) return;
      try { salvando = true; await acoes.tirar(); } catch (e) { salvando = false; console.error(e); mostrar(`Não foi possível tirar o item. ${e?.message || ''}`.trim(), 'erro'); }
    });
  }

  async function salvar(extra) {
    const c = mudancas();
    if (c.erro) { mostrar(c.erro, 'erro'); return; }
    Object.assign(c, extra || {});
    if (!Object.keys(c).length) return;
    const btn = main.querySelector('#salvar');
    btn.disabled = true; btn.textContent = 'Salvando…'; salvando = true;
    try {
      // Ordem importa:
      //  • saindo de "Estimado": grava a situação ANTES, para a estimativa guardada ser o valor estimado (não o novo);
      //  • nos outros casos (ex.: aprovar): grava os valores antes, e a situação depois (aprovado trava os valores).
      const { situacao, ...resto } = c;
      const situacaoAntes = situacao && item.situacao === 'estimado';
      if (situacaoAntes) item = { ...item, ...(await acoes.salvar({ situacao })) };
      if (Object.keys(resto).length) item = { ...item, ...(await acoes.salvar(resto)) };
      if (situacao && !situacaoAntes) item = { ...item, ...(await acoes.salvar({ situacao })) };
      if (!situacao && item.situacao === 'sem_valor' && Number(item.valor_total) > 0) item = { ...item, ...(await acoes.salvar({ situacao: 'estimado' })) };
      sujo = false; salvando = false;
      dados.alteracao = { em: new Date().toISOString(), por: dados.usuarios.find((u) => u.id === usuario.id)?.nome || usuario.nome || '' };
      desenhar();
      mostrar(extra?.situacao === 'aprovado' ? `Aprovado: ${brl.format(Number(item.valor_total) || 0)}.` : 'Alterações salvas.');
    } catch (e) {
      console.error(e);
      salvando = false; btn.disabled = false; btn.textContent = 'Salvar';
      mostrar(`Não foi possível salvar. ${e?.message || ''}`.trim(), 'erro');
    }
  }

  window.addEventListener('beforeunload', (e) => { if (sujo && !salvando) { e.preventDefault(); e.returnValue = ''; } });
  desenhar();
  if (acoes.anexos) {
    acoes.anexos(anexosEl, {
      tipos: pode('contratos') ? null : ['foto'], podeApagar: (a) => a.tipo === 'foto' || pode('contratos.apagar'),
      tipoPadrao: !pode('contratos') ? 'foto' : precisaContrato(item, evento) ? 'contrato' : 'orcamento', usuarios: dados.usuarios,
      aoMudar: (lista) => {
        temContrato = lista.some((a) => a.tipo === 'contrato');
        const el = main.querySelector('#alerta-contrato'); if (el) el.innerHTML = htmlContrato();
      },
    }).then((b) => { blocoAnexos = b; if (location.hash === '#anexos') main.querySelector('#anexos')?.scrollIntoView({ block: 'start' }); })
      .catch((e) => console.error(e));
  }
  return { mostrar };
}
