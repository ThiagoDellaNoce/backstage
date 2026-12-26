// Tela do item do estoque (ver/editar/cadastrar). Sem acesso ao banco: tudo passa por `acoes`.
import { esc, numBr, brl, dinBr, lerNumero, quandoFoi, quandoCompleto, lerAviso } from './util.js';
import { abrirJanela } from './janela.js';
import { TIPOS_ITEM, TIPO_MOV, statusItem } from './estoque-regras.js';

const N = (v) => Number(v) || 0;
const kpi = (titulo, valor, sub = '') => `<div class="box kpi"><span class="muted">${titulo}</span><b>${valor}</b>${sub ? `<span class="muted">${sub}</span>` : ''}</div>`;

export function desenharItem(main, usuario, inicial, acoes) {
  let dados = inicial;
  const pode = usuario.admin;
  const novo = !dados.item;
  const dis = pode ? '' : ' disabled';
  let lugares = [];   // posições na tela (editáveis): { deposito_id, local, prateleira, caixa, novo }

  const depNome = (id) => dados.base.depositos.find((d) => d.id === id)?.nome || '—';
  const evNome = (id, nome) => dados.base.eventos.find((e) => e.id === id)?.nome || nome || 'Sem evento';

  function montarLugares() {
    if (novo) { lugares = [{ deposito_id: dados.base.depositos.find((d) => d.ativo)?.id, local: '', prateleira: '', caixa: '', novo: true }]; return; }
    lugares = dados.base.porDeposito.filter((p) => p.item_id === dados.item.id && (N(p.qtd) !== 0 || p.guardado))
      .map((p) => ({ deposito_id: p.deposito_id, local: p.local || '', prateleira: p.prateleira || '', caixa: p.caixa || '', qtd: N(p.qtd), disponivel: N(p.disponivel), reservado: N(p.reservado) }));
  }

  function render() {
    const i = dados.item || { situacao: 'ativo' };
    const s = novo ? {} : dados.base.saldo.get(i.id) || {};
    const v = (k) => esc(i[k] ?? '');
    const status = statusItem(s, i);
    const reservaEv = [...new Set(dados.reservas.map((r) => r.evento_nome))];
    main.innerHTML = `
      <div class="cabecalho"><div><div class="muted"><a href="estoque.html">Estoque</a> / ${novo ? 'Novo item' : `Item ${i.id}`}</div>
          <h1>${novo ? 'Novo item' : esc(i.nome)}</h1>${novo ? '' : `<span class="tag ${status.tag}">${esc(status.nome)}</span>`}</div>
        <div class="lado">${novo ? '' : `<button type="button" class="btn btn-ghost" data-mov="manutencao">Mandar p/ manutenção</button>
          <button type="button" class="btn btn-ghost" data-mov="">Registrar movimento</button>`}
          ${pode ? `<button type="button" class="btn btn-primary" data-salvar>${novo ? 'Cadastrar item' : 'Salvar'}</button>` : ''}</div></div>
      <div class="msg msg-info" id="aviso" hidden></div>
      ${novo ? '' : `<div class="kpis">
        ${kpi('Total', numBr(s.total || 0), 'soma dos depósitos')}
        ${kpi('Disponível', numBr(s.disponivel || 0), 'para novas listas')}
        ${kpi('Reservado', numBr(s.reservado || 0), esc(reservaEv.slice(0, 2).join(' · ')) || 'em listas de frete')}
        ${kpi('Fora em evento', numBr(s.fora || 0), '')}
        ${kpi('Em manutenção', numBr(s.manutencao || 0), N(s.perdido) ? `${numBr(s.perdido)} perdida${N(s.perdido) === 1 ? '' : 's'}` : '')}</div>`}
      <section class="box"><h2>Dados do item</h2>
        <div class="form-grid">
          <div class="campo largo"><label for="i-nome">Nome do item</label><input id="i-nome" value="${v('nome')}"${dis}></div>
          <div class="campo"><label for="i-tipo">Tipo</label><select id="i-tipo"${dis}><option value="">—</option>${TIPOS_ITEM.map((t) => `<option${t === i.tipo ? ' selected' : ''}>${esc(t)}</option>`).join('')}${i.tipo && !TIPOS_ITEM.includes(i.tipo) ? `<option selected>${esc(i.tipo)}</option>` : ''}</select></div>
          <div class="campo"><label for="i-tprod">Tipo de produto</label><input id="i-tprod" value="${v('tipo_produto')}"${dis}></div>
          <div class="campo"><label for="i-grupo">Grupo</label><input id="i-grupo" value="${v('grupo')}"${dis}></div>
          <div class="campo"><label for="i-sub">Subgrupo</label><input id="i-sub" value="${v('subgrupo')}"${dis}></div>
          <div class="campo" data-pode="valores"><label for="i-valor">Valor (R$)</label><input id="i-valor" inputmode="decimal" value="${i.valor != null ? dinBr(i.valor) : ''}"${dis}></div>
          <div class="campo" data-pode="valores"><label for="i-custo">Custo und. (R$)</label><input id="i-custo" inputmode="decimal" value="${i.custo_unitario != null ? dinBr(i.custo_unitario) : ''}"${dis}>
            <span class="dica">Custo total: <b id="i-total">${i.custo_unitario != null && !novo ? brl.format(N(i.custo_unitario) * N(s.total)) : '—'}</b></span></div>
          <div class="campo"><label for="i-sit">Status</label><select id="i-sit"${dis}><option value="ativo">Ativo</option><option value="baixado"${i.situacao === 'baixado' ? ' selected' : ''}>Baixado (não usa mais)</option></select>
            <span class="dica">Em manutenção aparece sozinho quando há peças em manutenção.</span></div>
          <div class="campo"><label for="i-unid">Unidade</label><input id="i-unid" value="${esc(i.unidade || 'UND')}"${dis}></div>
          <div class="campo"><label for="i-lote">Lote</label><input id="i-lote" value="${v('lote')}"${dis}></div>
          <div class="campo"><label for="i-val">Validade</label><input id="i-val" type="date" value="${v('validade')}"${dis}></div>
          <div class="campo largo"><label for="i-obs">Observação</label><textarea id="i-obs" rows="2"${dis}>${v('observacao')}</textarea></div>
          ${novo ? '' : `<div class="campo largo"><label>Foto</label><div class="estq-foto">${dados.foto ? `<img src="${esc(dados.foto)}" alt="Foto de ${v('nome')}">` : '<span class="muted">Sem foto.</span>'}
            ${pode ? `<label class="btn btn-ghost btn-sm">${dados.foto ? 'Trocar foto' : 'Enviar foto'}<input type="file" accept="image/*" id="i-foto" hidden></label>` : ''}</div></div>`}
        </div></section>
      <section class="box"><div class="cab-box"><h2>Onde está guardado</h2>${novo ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-mov="transferencia">Transferir</button>'}</div>
        <div class="tw" id="lugares"></div>
        ${pode && !novo ? '<button type="button" class="btn-link" data-mais-lugar>+ Guardar em outro depósito</button>' : ''}
        <p class="muted" style="margin:8px 0 0">${novo ? 'A quantidade entra como "Entrada" no depósito escolhido.' : 'O total do item é a soma dos depósitos. Mudar de lugar = Transferir (fica no histórico).'}</p></section>
      ${novo ? '' : `<div class="linha2">
        <section class="box"><h2>Reservas e saídas</h2>${reservasHtml()}</section>
        <section class="box"><h2>Histórico</h2>${historicoHtml()}</section></div>
        ${pode ? '<div><button type="button" class="btn btn-ghost btn-sm" data-excluir>Excluir item</button> <span class="muted">Só para item nunca movimentado; senão, marque como Baixado.</span></div>' : ''}`}`;
    desenharLugares();
    ligar();
    const a = lerAviso(); if (a) aviso(a);
  }

  function desenharLugares() {
    const el = main.querySelector('#lugares');
    const usados = new Set(lugares.map((l) => l.deposito_id));
    const ativos = dados.base.depositos.filter((d) => d.ativo);
    el.innerHTML = `<table class="cartoes-movel"><thead><tr><th>Depósito</th><th>Local</th><th>Prateleira / gaveta</th><th>Caixa</th><th class="dir">Qtd</th>${novo ? '' : '<th class="dir">Disponível</th>'}<th></th></tr></thead>
      <tbody>${lugares.map((l, k) => `<tr>
        <td>${l.novo ? `<select data-k="${k}" data-c="deposito_id" aria-label="Depósito">${ativos.filter((d) => d.id === l.deposito_id || !usados.has(d.id)).map((d) =>
          `<option value="${d.id}"${d.id === l.deposito_id ? ' selected' : ''}>${esc(d.nome)}</option>`).join('')}</select>` : `<b>${esc(depNome(l.deposito_id))}</b>`}</td>
        ${['local', 'prateleira', 'caixa'].map((c) => `<td><input data-k="${k}" data-c="${c}" value="${esc(l[c])}" aria-label="${c}"${dis}></td>`).join('')}
        <td class="dir">${l.novo ? `<input data-k="${k}" data-c="qtd" inputmode="decimal" value="${esc(l.qtd ?? '')}" placeholder="0" aria-label="Quantidade" style="max-width:90px">` : numBr(l.qtd)}</td>
        ${novo ? '' : `<td class="dir">${l.novo ? '' : `${numBr(l.disponivel)}${l.reservado ? ` <span class="muted">(${numBr(l.reservado)} res.)</span>` : ''}`}</td>`}
        <td class="dir">${pode && (l.novo ? !novo : l.qtd === 0 && l.reservado === 0) ? `<button type="button" class="btn-x" data-tirar="${k}" aria-label="Tirar este depósito" title="Tirar este depósito">×</button>` : ''}</td></tr>`).join('')
        || `<tr><td colspan="7" class="vazio">Ainda não está em nenhum depósito.</td></tr>`}</tbody></table>`;
    el.querySelectorAll('[data-c]').forEach((x) => x.addEventListener('input', () => {
      const l = lugares[Number(x.dataset.k)];
      l[x.dataset.c] = x.dataset.c === 'deposito_id' ? Number(x.value) : x.value;
    }));
    el.querySelectorAll('select[data-c]').forEach((x) => x.addEventListener('change', () => { lugares[Number(x.dataset.k)].deposito_id = Number(x.value); desenharLugares(); }));
    el.querySelectorAll('[data-tirar]').forEach((b) => b.addEventListener('click', async () => {
      const l = lugares[Number(b.dataset.tirar)];
      if (l.novo) { lugares.splice(Number(b.dataset.tirar), 1); desenharLugares(); return; }
      try { await acoes.tirarLugar(l.deposito_id); await recarregar('Depósito tirado do item.'); } catch (e) { aviso(e.message, true); }
    }));
  }

  function reservasHtml() {
    const fora = dados.base.lugares.filter((l) => l.item_id === dados.item.id && l.lugar === 'evento' && N(l.qtd) > 0);
    const linhas = [
      ...dados.reservas.map((r) => `<tr><td>${esc(r.evento_nome)} <span class="muted">· lista de frete</span></td><td class="dir">${numBr(r.reservado)}</td><td><span class="tag">Reservado</span></td><td>${esc(depNome(r.deposito_id))}</td></tr>`),
      ...fora.map((l) => `<tr><td>${esc(evNome(l.evento_id, dados.movimentos.find((m) => m.evento_id === l.evento_id && m.evento_nome)?.evento_nome))}</td><td class="dir">${numBr(l.qtd)}</td><td><span class="tag warn">Fora</span></td><td>—</td></tr>`),
    ];
    return linhas.length ? `<div class="tw"><table class="cartoes-movel"><thead><tr><th>Evento</th><th class="dir">Qtd</th><th>Situação</th><th>De onde</th></tr></thead><tbody>${linhas.join('')}</tbody></table></div>`
      : '<div class="vazio">Nada reservado nem fora.</div>';
  }

  function historicoHtml() {
    if (!dados.movimentos.length) return '<div class="vazio">Nenhum movimento ainda.</div>';
    const lugar = (m) => (m.tipo === 'transferencia' ? `${depNome(m.de_deposito_id)} → ${depNome(m.para_deposito_id)}` : depNome(m.de_deposito_id || m.para_deposito_id));
    return `<div class="tw"><table class="cartoes-movel"><thead><tr><th>Data</th><th>Tipo</th><th class="dir">Qtd</th><th>Depósito</th><th>Evento</th><th>Responsável</th></tr></thead><tbody>${dados.movimentos.map((m) =>
      `<tr title="${esc(`Lançado por ${dados.usuarios.get(m.usuario_id) || '—'}${m.observacao ? ' · ' + m.observacao : ''}`)}"><td title="${esc(quandoCompleto(m.data))}">${esc(quandoFoi(m.data))}</td>
        <td><span class="tag ${TIPO_MOV[m.tipo].tag}">${TIPO_MOV[m.tipo].nome}</span></td><td class="dir">${numBr(m.quantidade)}</td>
        <td>${esc(lugar(m))}</td><td>${esc(m.evento_nome || '—')}</td><td>${esc(m.responsavel || '—')}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function aviso(txt, erro = false) {
    const a = main.querySelector('#aviso');
    a.className = `msg ${erro ? 'msg-erro' : 'msg-info'}`; a.textContent = txt; a.hidden = !txt;
    a.scrollIntoView({ block: 'nearest' });
  }
  async function recarregar(msg) {
    dados = await acoes.carregar(); montarLugares(); render(); if (msg) aviso(msg);
  }

  function ligar() {
    main.querySelectorAll('[data-mov]').forEach((b) => b.addEventListener('click', async () => {
      if (await acoes.movimento(dados.base, b.dataset.mov ? { tipo: b.dataset.mov } : {})) recarregar('Movimento registrado.');
    }));
    const $ = (s) => main.querySelector(s);
    $('#i-custo')?.addEventListener('input', (e) => {
      const c = lerNumero(e.target.value);
      $('#i-total').textContent = c && !novo ? brl.format(c * N(dados.base.saldo.get(dados.item.id)?.total)) : '—';
    });
    main.querySelector('[data-mais-lugar]')?.addEventListener('click', () => {
      const livre = dados.base.depositos.find((d) => d.ativo && !lugares.some((l) => l.deposito_id === d.id));
      if (!livre) { aviso('O item já está em todos os depósitos ativos.'); return; }
      lugares.push({ deposito_id: livre.id, local: '', prateleira: '', caixa: '', novo: true });
      desenharLugares();
    });
    $('#i-foto')?.addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { aviso('Enviando foto…'); await acoes.foto(f, dados.item.foto_caminho); await recarregar('Foto salva.'); } catch (err) { aviso(err.message, true); }
    });
    main.querySelector('[data-excluir]')?.addEventListener('click', async () => {
      const ok = await abrirJanela({ titulo: 'Excluir item', rodape: '<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-perigo" data-sim>Excluir</button>' },
        (corpo, fechar, d) => {
          corpo.innerHTML = `<p style="margin:0">Excluir <b>${esc(dados.item.nome)}</b> do estoque? Só funciona se o item nunca foi movimentado nem entrou numa lista de frete; senão, marque como <b>Baixado</b>.</p>`;
          d.querySelector('[data-nao]').onclick = () => fechar(false); d.querySelector('[data-sim]').onclick = () => fechar(true);
        });
      if (ok) try { await acoes.excluir(); } catch (e) { aviso(e.message, true); }
    });
    main.querySelector('[data-salvar]')?.addEventListener('click', salvar);
  }

  async function salvar() {
    const $ = (s) => main.querySelector(s);
    const num = (s) => { const n = lerNumero($(s).value); return n == null || Number.isNaN(n) ? null : n; };
    const campos = { nome: $('#i-nome').value.trim(), tipo: $('#i-tipo').value || null, tipo_produto: $('#i-tprod').value.trim() || null,
      grupo: $('#i-grupo').value.trim() || null, subgrupo: $('#i-sub').value.trim() || null, valor: num('#i-valor'), custo_unitario: num('#i-custo'),
      situacao: $('#i-sit').value, unidade: $('#i-unid').value.trim() || 'UND', lote: $('#i-lote').value.trim() || null,
      validade: $('#i-val').value || null, observacao: $('#i-obs').value.trim() || null };
    if (!campos.nome) { aviso('Dê um nome ao item.', true); return; }
    // quantidade digitada nos lugares novos entra como "Entrada" em cada depósito
    const entradas = [];
    for (const l of lugares.filter((x) => x.novo)) {
      const q = lerNumero(String(l.qtd ?? ''));
      if (q != null && (Number.isNaN(q) || q < 0)) { aviso('Quantidade inválida.', true); return; }
      if (q > 0) entradas.push({ deposito_id: l.deposito_id, quantidade: q, observacao: novo ? 'Cadastro do item' : 'Guardado em outro depósito' });
    }
    const btn = $('[data-salvar]'); btn.disabled = true;
    try {
      const itemId = await acoes.salvar(campos, lugares, entradas);
      if (novo) { sessionStorage.setItem('backstage-aviso', 'Item cadastrado.'); location.href = `estoque-item.html?id=${itemId}`; return; }
      await recarregar('Item salvo.');
    } catch (e) { aviso(e.message, true); btn.disabled = false; }
  }

  montarLugares();
  render();
}
