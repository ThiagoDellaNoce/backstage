// Tela de memória de cálculo (genérica): grade estilo Excel configurada por memoria-config.js. Sem acesso ao banco.
import { esc, brl, numBr, dinBr, lerNumero } from './util.js';
import { htmlAbas } from './layout.js';

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const SITUACAO_TXT = { sem_valor: 'Sem valor', estimado: 'Estimado', orcado: 'Orçado', aprovado: 'Aprovado', contratado: 'Contratado', pagamento_solicitado: 'Pagamento solicitado', concluido: 'Concluído', cancelado: 'Cancelado' };

/**
 * @param dados { evento, abas, tipo, cfg, itensPlanilha: [{id, item_nome, situacao}], itemId, linhas, setores, somenteLeitura }
 * @param acoes { atualizar(id, campos), inserir(campos), apagar(id), novoSetor(nome), trocarItem(id), estimar() } — Promises
 */
export function desenharMemoria(main, usuario, dados, acoes) {
  const { evento, cfg } = dados;
  let linhas = [...dados.linhas].sort((a, b) => a.ordem - b.ordem || a.id - b.id);
  const leitura = !!dados.somenteLeitura;
  const colsEd = cfg.colunas.filter((c) => !c.tipo.startsWith('calc'));
  // Coluna que cria a linha nova (lista ou texto). Padrão: "item".
  const chave = cfg.chave || 'item';
  const colChave = cfg.colunas.find((c) => c.campo === chave);
  const aoMudar = cfg.aoMudar || (() => ({}));
  const numerico = (t) => ['num', 'din', 'int'].includes(t);
  const itemAtual = dados.itensPlanilha.find((i) => i.id === dados.itemId);

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a> /
          <a href="planilha.html?id=${evento.id}">Planilha de trabalho</a></div>
        <h1>${esc(cfg.nome)} <span class="muted" style="font-size:14px;font-weight:400">· memória de cálculo</span></h1>
      </div>
      <div class="lado">
        ${dados.itensPlanilha.length > 1 ? `<select id="item-planilha" aria-label="Item da planilha">${dados.itensPlanilha.map((i) =>
          `<option value="${i.id}"${i.id === dados.itemId ? ' selected' : ''}>${esc(i.item_nome)}</option>`).join('')}</select>` : ''}
        <a class="btn btn-ghost" href="item.html?id=${evento.id}&item=${dados.itemId}">Detalhe do item</a>
        ${leitura ? '' : '<button type="button" class="btn btn-primary" id="nova">+ Nova linha</button>'}
      </div>
    </div>
    <div id="aviso" class="msg" role="status" hidden></div>
    ${leitura ? '<div class="msg msg-info">Item aprovado: só gestor e planejamento alteram a memória. Você pode consultar.</div>' : ''}
    ${htmlAbas(evento, dados.abas, 'planilha')}
    <section class="box res" id="resultado"></section>
    <section class="box" style="padding:8px"><div class="tw" id="grade"></div></section>
    <div class="regras">${cfg.regras.map((r) => `<div>${r}</div>`).join('')}</div>
    <div class="legenda"><span><i class="calc"></i>Calculado pelo sistema</span><span><i class="bloq"></i>Em branco para este item</span>
      <span>Enter desce · Tab avança · cole várias linhas do Excel de uma vez · a última linha é para incluir</span></div>`;

  const aviso = main.querySelector('#aviso'), grade = main.querySelector('#grade'), boxRes = main.querySelector('#resultado');
  const mostrar = (t, tipo = 'info') => { aviso.className = `msg msg-${tipo}`; aviso.textContent = t; aviso.hidden = false; };

  // ---------- Desenho ----------
  const opc = (lista, sel, vazio) => (vazio != null ? `<option value="">${vazio}</option>` : '') +
    lista.map((o) => `<option value="${o.v}"${String(o.v) === String(sel ?? '') ? ' selected' : ''}>${esc(o.n)}</option>`).join('');
  const opcSetores = (sel) => opc(dados.setores.map((s) => ({ v: s.id, n: s.nome })), sel, '—') + (leitura ? '' : '<option value="__novo">+ Novo setor…</option>');

  function celula(l, c) {
    const ativo = !c.ativo || c.ativo(l);
    const dis = leitura ? ' disabled' : '';
    const v = l[c.campo];
    const attrs = `data-campo="${c.campo}" aria-label="${esc(c.titulo)}"${dis}`;
    switch (c.tipo) {
      case 'item': return `<td><select class="cel" ${attrs}>${opc(cfg.itens, v)}</select></td>`;
      case 'setor': return `<td class="w-setor"><select class="cel" ${attrs}>${opcSetores(v)}</select></td>`;
      case 'lista': return `<td><select class="cel" ${attrs}>${opc(c.opcoes, v, '—')}</select></td>`;
      case 'texto': return `<td class="w-texto"><input class="cel" ${attrs} value="${esc(v ?? '')}" placeholder="—"></td>`;
      case 'num':
      case 'int':
      case 'din':
        if (!ativo && c.senao) return `<td class="calc num"><b>${brl.format(Number(l[c.senao]) || 0)}</b></td>`;   // não editável: mostra o calculado
        if (!ativo) return '<td class="bloq" title="Em branco para este item"></td>';
        return `<td class="num${c.calculado && v != null ? ' manual' : ''}"><input class="cel num" ${attrs} inputmode="${c.tipo === 'int' ? 'numeric' : 'decimal'}" value="${esc(c.tipo === 'din' ? (c.calculado ? dinBr(v) : (v ? dinBr(v) : '')) : numBr(v))}"${c.calculado && v == null ? ` placeholder="${esc(dinBr(l[c.calculado] || 0))}"` : ''}${c.dica ? ` title="${esc(c.dica)}"` : ''}></td>`;
      case 'fornecedor': return `<td class="w-setor"><select class="cel" ${attrs}>${opc((dados.fornecedores || []).map((f) => ({ v: f.id, n: f.nome })), v, '—')}</select></td>`;
      case 'calc_flag': if (c.ativo && !c.ativo(l)) return '<td></td>'; return `<td class="calc">${v ? `<span class="selo-sit" style="background:rgba(255,154,133,.16);color:var(--danger)">${esc(c.sim || 'Sim')}</span>` : (c.nao ? `<span class="muted">${esc(c.nao)}</span>` : '')}</td>`;
      case 'calc': return ativo ? `<td class="calc num">${v == null ? '' : numBr(v)}</td>` : '<td class="bloq" title="Em branco para este item"></td>';
      case 'calc_din': return `<td class="calc num"><b>${brl.format(Number(v) || 0)}</b></td>`;
      default: return '<td></td>';
    }
  }

  const linhaHtml = (l) => `<tr data-id="${l.id}">${cfg.colunas.map((c) => celula(l, c)).join('')}
    <td>${leitura ? '' : `<button type="button" class="btn-x" data-pode="apagar" data-apagar title="Apagar linha" aria-label="Apagar linha">×</button>`}</td></tr>`;

  function campoNovo(c) {
    if (c.tipo === 'item') return `<select class="cel" id="nova-item" aria-label="Nova linha: escolha o item">${opc(cfg.itens, '', '+ Escolha o item…')}</select>`;
    if (c.tipo === 'lista') return `<select class="cel" id="nova-item" aria-label="Nova linha: ${esc(c.titulo)}">${opc(c.opcoes, '', `+ ${c.titulo}…`)}</select>`;
    return `<input class="cel" id="nova-item" aria-label="Nova linha: ${esc(c.titulo)}" placeholder="+ ${esc(c.novo || `Novo ${c.titulo.toLowerCase()}`)}…">`;
  }
  const linhaNova = () => (leitura ? '' : `<tr class="nova">${cfg.colunas.map((c) => (c.campo === chave
    ? `<td class="${c.tipo === 'texto' ? 'w-texto' : ''}">${campoNovo(c)}</td>` : '<td></td>')).join('')}<td></td></tr>`);

  function totaisHtml() {
    const cel = cfg.colunas.map((c) => {
      const t0 = cfg.totais[c.campo];
      if (!t0) return '<td></td>';
      const u = t0.u || t0, campo = t0.campo || c.campo;   // { campo, u } = soma outra coluna (ex.: valor final)
      const s = linhas.reduce((t, l) => t + (Number(l[campo]) || 0), 0);
      return `<td class="num"><b>${u === 'R$' ? brl.format(s) : `${numBr(s)} ${u}`}</b></td>`;
    });
    cel[0] = '<td><b>Total</b></td>';
    return `<tr class="total">${cel.join('')}<td></td></tr>`;
  }

  function desenharResultado() {
    const r = cfg.resultado(linhas);
    // Item "Sem valor" que passou a ter valor pela memória vira "Estimado" (liberado para negociar), como na planilha
    // (só memórias com R$; nas de quantidade o valor vem do unitário da planilha, que já faz isso)
    if (itemAtual?.situacao === 'sem_valor' && r.comValor && r.valor > 0 && acoes.estimar) {
      itemAtual.situacao = 'estimado';
      acoes.estimar().catch((e) => { console.error(e); itemAtual.situacao = 'sem_valor'; });
    }
    boxRes.innerHTML = `
      <div class="destaque"><span class="muted">Vai para a planilha de trabalho</span>
        <b>${r.comValor ? brl.format(r.valor) : `${numBr(r.quantidade)} ${r.unidade}`}</b>
        <span class="muted">${r.comValor ? `quantidade: ${numBr(r.quantidade)} ${r.unidade}` : ''}${itemAtual ? ` · ${esc(itemAtual.item_nome)} (${SITUACAO_TXT[itemAtual.situacao] || ''})` : ''}</span></div>
      ${cfg.indicadores(linhas, dados.extra || {}).map((i) => `<div><span class="muted">${esc(i.t)}</span><b${i.cor ? ` style="color:${i.cor}"` : ''}>${i.din ? brl.format(Number(i.v) || 0) : typeof i.v === 'number' ? numBr(i.v) : esc(i.v)}${i.u && !i.din ? ` ${i.u}` : ''}</b>${i.sub ? `<span class="muted" style="font-size:12px">${esc(i.sub)}</span>` : ''}</div>`).join('')}`;
  }

  function desenharGrade() {
    grade.innerHTML = `<table class="planilha memoria">
      <thead><tr>${cfg.colunas.map((c) => `<th class="${numerico(c.tipo) || c.tipo === 'calc' || c.tipo === 'calc_din' ? 'num' : ''}">${esc(c.titulo)}</th>`).join('')}<th></th></tr></thead>
      <tbody>${linhas.map(linhaHtml).join('')}${linhaNova()}${totaisHtml()}</tbody></table>
      ${!linhas.length ? `<div class="vazio" style="padding:8px">${leitura ? 'Nenhuma linha.' : `Nenhuma linha ainda: comece pela linha de baixo (${esc(colChave.titulo)}).`}</div>` : ''}`;
  }

  function atualizarTela(id, focoCampo) {
    if (id != null) {
      const tr = grade.querySelector(`tr[data-id="${id}"]`);
      const l = linhas.find((x) => x.id === id);
      if (tr && l) tr.outerHTML = linhaHtml(l);
      const t = grade.querySelector('tr.total');
      if (t) t.outerHTML = totaisHtml();
      if (focoCampo) grade.querySelector(`tr[data-id="${id}"] [data-campo="${focoCampo}"]`)?.focus();
    } else desenharGrade();
    desenharResultado();
  }

  // ---------- Leitura de valores ----------
  function ler(c, txt) {
    if (numerico(c.tipo)) {
      const n = lerNumero(txt);
      if (Number.isNaN(n)) return { erro: `${c.titulo}: use só números (ex.: 1.234,50).` };
      if (n != null && n < 0) return { erro: `${c.titulo}: não pode ser negativo.` };
      if (c.tipo === 'int' && n != null && !Number.isInteger(n)) return { erro: `${c.titulo}: use número inteiro.` };
      if (c.tipo === 'int') return { v: n ?? 0 };
      return { v: c.campo === 'quantidade' && n == null ? 0 : n };
    }
    if (c.tipo === 'texto') {
      const t = String(txt ?? '').trim() || null;
      return !t && c.obrigatorio ? { erro: `${c.titulo}: não pode ficar vazio.` } : { v: t };
    }
    if (c.tipo === 'fornecedor') {
      if (txt === '' || txt == null) return { v: null };
      if (/^\d+$/.test(String(txt))) return { v: Number(txt) };
      const f = (dados.fornecedores || []).find((x) => semAcento(x.nome) === semAcento(txt));
      return f ? { v: f.id } : { erro: `Fornecedor "${txt}" não está no cadastro.` };
    }
    if (c.tipo === 'setor') {
      if (txt === '' || txt == null) return { v: null };
      if (/^\d+$/.test(String(txt))) return { v: Number(txt) };
      const s = dados.setores.find((x) => semAcento(x.nome) === semAcento(txt));
      return s ? { v: s.id } : { erro: `Setor "${txt}" não existe neste evento.` };
    }
    const lista = c.tipo === 'item' ? cfg.itens : c.opcoes;
    if (txt === '' || txt == null) return c.tipo === 'item' ? { erro: 'Escolha o item da linha.' } : { v: null };
    const o = lista.find((x) => x.v === txt || semAcento(x.n) === semAcento(txt) || semAcento(x.v) === semAcento(txt));
    return o ? { v: o.v } : { erro: `${c.titulo}: "${txt}" não é uma opção.` };
  }

  /** Grava campos numa linha, aplicando as regras automáticas da memória. */
  async function gravar(l, campos) {
    let base = { ...l };
    const tudo = {};
    for (const [k, v] of Object.entries(campos)) {
      Object.assign(tudo, { [k]: v }, aoMudar(base, k, v));
      base = { ...base, ...tudo };
    }
    const mudou = Object.entries(tudo).some(([k, v]) => (l[k] ?? null) !== v && !(typeof v === 'number' && Number(l[k]) === v));
    if (!mudou) return l;
    const nova = await acoes.atualizar(l.id, tudo);
    Object.assign(l, nova);
    return l;
  }

  // ---------- Eventos ----------
  async function aoMudarCelula(el) {
    const tr = el.closest('tr[data-id]');
    const l = linhas.find((x) => x.id === Number(tr.dataset.id));
    const c = cfg.colunas.find((x) => x.campo === el.dataset.campo);
    if (c.tipo === 'setor' && el.value === '__novo') {
      const nome = prompt('Nome do novo setor (ex.: Palco, Portaria, VIP):')?.trim();
      if (!nome) { el.value = l.setor_id ?? ''; return; }
      try {
        const s = await acoes.novoSetor(nome);
        dados.setores.push(s); dados.setores.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
        await gravar(l, { setor_id: s.id });
        desenharGrade(); desenharResultado();
        mostrar(`Setor "${s.nome}" criado.`);
      } catch (e) { console.error(e); mostrar(`Não foi possível criar o setor. ${e?.message || ''}`.trim(), 'erro'); el.value = l.setor_id ?? ''; }
      return;
    }
    const r = ler(c, el.value);
    const foco = document.activeElement?.closest?.('tr[data-id]') === tr ? document.activeElement.dataset.campo : null;
    if (r.erro) { mostrar(r.erro, 'erro'); atualizarTela(l.id, foco); return; }
    tr.classList.add('salvando');
    try { await gravar(l, { [c.campo]: r.v }); aviso.hidden = true; }
    catch (e) { console.error(e); mostrar(`Não foi possível salvar. ${e?.message || ''}`.trim(), 'erro'); }
    atualizarTela(l.id, foco);
  }

  async function incluir(campos, focar = true) {
    const ordem = linhas.reduce((m, l) => Math.max(m, l.ordem || 0), 0) + 1;
    // Aplica as regras automáticas campo a campo (item primeiro), como se fosse digitado
    let novo = { ...cfg.novaLinha() };
    const ordemCampos = Object.keys(campos).sort((x, y) => (x === chave ? -1 : y === chave ? 1 : 0));
    for (const k of ordemCampos) novo = { ...novo, [k]: campos[k], ...aoMudar(novo, k, campos[k]) };
    const l = await acoes.inserir({ ...novo, ordem });
    linhas.push(l);
    if (focar) {
      desenharGrade(); desenharResultado();
      const prox = colsEd[colsEd.findIndex((c) => c.campo === chave) + 1] || colsEd[0];
      grade.querySelector(`tr[data-id="${l.id}"] [data-campo="${prox.campo}"]`)?.focus();
    }
    return l;
  }

  grade.addEventListener('change', async (e) => {
    if (e.target.id === 'nova-item') {
      if (!e.target.value.trim()) return;
      const r = ler(colChave, e.target.value);
      if (r.erro) { mostrar(r.erro, 'erro'); return; }
      try { await incluir({ [chave]: r.v }); aviso.hidden = true; }
      catch (err) { console.error(err); mostrar(`Não foi possível incluir a linha. ${err?.message || ''}`.trim(), 'erro'); e.target.value = ''; }
      return;
    }
    if (e.target.dataset.campo) aoMudarCelula(e.target);
  });

  grade.addEventListener('focusin', (e) => { if (e.target.matches('input.cel')) e.target.select(); });

  grade.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'nova-item' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); return; }
    if (e.key !== 'Enter' || !e.target.matches('input.cel')) return;
    e.preventDefault();
    const campo = e.target.dataset.campo;
    let tr = e.target.closest('tr').nextElementSibling;
    while (tr && tr.dataset.id && !tr.querySelector(`input[data-campo="${campo}"]`)) tr = tr.nextElementSibling;
    if (tr?.dataset.id) { const p = tr.querySelector(`input[data-campo="${campo}"]`); p.focus(); }
    else grade.querySelector('#nova-item')?.focus() ?? e.target.blur();
  });

  grade.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-apagar]');
    if (!b) return;
    const id = Number(b.closest('tr').dataset.id);
    if (!confirm('Apagar esta linha da memória?')) return;
    try { await acoes.apagar(id); linhas = linhas.filter((l) => l.id !== id); desenharGrade(); desenharResultado(); }
    catch (err) { console.error(err); mostrar(`Não foi possível apagar. ${err?.message || ''}`.trim(), 'erro'); }
  });

  // Colar várias linhas/colunas do Excel
  grade.addEventListener('paste', async (e) => {
    if (leitura) return;
    const txt = e.clipboardData?.getData('text') ?? '';
    if (!/[\t\n]/.test(txt.trim())) return; // um valor só: cola normal na célula
    e.preventDefault();
    const matriz = txt.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((r) => r.split('\t'));
    const tr = e.target.closest('tr');
    const campo = e.target.dataset.campo || (e.target.id === 'nova-item' ? chave : null);
    const c0 = Math.max(0, colsEd.findIndex((c) => c.campo === campo));
    let r0 = tr?.dataset.id ? linhas.findIndex((l) => l.id === Number(tr.dataset.id)) : linhas.length;
    let ok = 0; const erros = [];
    for (let i = 0; i < matriz.length; i++) {
      const campos = {};
      let erroLinha = false;
      matriz[i].forEach((val, j) => {
        const c = colsEd[c0 + j];
        if (!c) return;
        const r = ler(c, val.trim());
        if (r.erro) { erros.push(`linha ${i + 1}: ${r.erro}`); erroLinha = true; } else campos[c.campo] = r.v;
      });
      try {
        const alvo = linhas[r0 + i];
        if (alvo) { await gravar(alvo, campos); ok++; }
        else if (campos[chave] != null || (!cfg.chaveObrigatoria && Object.keys(campos).length)) { await incluir(campos, false); ok++; }
        else if (Object.keys(campos).length && !erroLinha) erros.push(`linha ${i + 1}: falta ${colChave.titulo} (comece a colagem por essa coluna)`);
      } catch (err) { erros.push(`linha ${i + 1}: ${err?.message || 'erro ao salvar'}`); }
    }
    desenharGrade(); desenharResultado();
    mostrar(`${ok} ${ok === 1 ? 'linha colada' : 'linhas coladas'}.${erros.length ? ` Não entraram: ${erros.slice(0, 3).join(' · ')}${erros.length > 3 ? '…' : ''}` : ''}`, erros.length ? 'erro' : 'info');
  });

  main.querySelector('#nova')?.addEventListener('click', () => { const s = grade.querySelector('#nova-item'); s?.scrollIntoView({ block: 'center' }); s?.focus(); });
  main.querySelector('#item-planilha')?.addEventListener('change', (e) => acoes.trocarItem(Number(e.target.value)));

  desenharGrade();
  desenharResultado();
  return { mostrar };
}
