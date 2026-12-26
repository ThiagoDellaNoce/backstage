// Aba Lista de frete do evento: desenho e interação (sem banco: tudo passa por `acoes`).
import { esc, numBr, lerNumero, dataPorExtenso, faltamHtml, quandoFoi } from './util.js';
import { htmlAbas } from './layout.js';
import { abrirJanela } from './janela.js';
import { arrastarComToque } from './arrastar-toque.js';
import { ordenarFrete, etapaFrete, ETAPAS_FRETE, mensagemErro } from './estoque-regras.js';
import { janelaSaida, janelaRetorno, janelaCopiar, perguntarTexto, confirmar } from './frete-janelas.js';

const N = (v) => Number(v) || 0;
const FILTROS = [['tudo', 'Mostrar tudo'], ['estoque', 'Só do estoque'], ['avulsos', 'Só avulsos'], ['separar', 'Falta separar']];

export function desenharFrete(main, usuario, inicial, acoes) {
  let dados = inicial;
  const st = { filtro: 'tudo' };
  const ev = () => dados.evento;

  // ---------- contas ----------
  const pos = (itemId, depId) => dados.base.porDeposito.find((p) => p.item_id === itemId && p.deposito_id === depId);
  const depNome = (id) => dados.base.depositos.find((d) => d.id === id)?.nome || '—';
  /** O que esta linha pode usar do depósito: disponível + o que ela mesma já reservou. */
  const podeUsar = (l) => N(pos(l.estoque_item_id, l.deposito_id)?.disponivel) + N(l.reservado);
  const depsDoItem = (itemId, atual) => dados.base.depositos.filter((d) => d.id === atual
    || (d.ativo && dados.base.porDeposito.some((p) => p.item_id === itemId && p.deposito_id === d.id && (N(p.qtd) > 0 || p.guardado))));
  const melhorDep = (itemId) => {
    const ps = dados.base.porDeposito.filter((p) => p.item_id === itemId && dados.base.depositos.find((d) => d.id === p.deposito_id)?.ativo);
    ps.sort((a, b) => N(b.disponivel) - N(a.disponivel) || N(b.qtd) - N(a.qtd));
    return ps[0]?.deposito_id || dados.base.depositos.find((d) => d.ativo)?.id;
  };
  const itensAtivos = () => dados.base.itens.filter((i) => i.situacao === 'ativo');
  const dispItem = (id) => N(dados.base.saldo.get(id)?.disponivel);

  // ---------- moldura ----------
  function render() {
    const e = ev();
    const et = etapaFrete(dados.linhas);
    const est = dados.linhas.filter((l) => l.estoque_item_id);
    const avulsos = dados.linhas.length - est.length;
    const reservadas = est.reduce((s, l) => s + N(l.reservado), 0);
    const fora = est.reduce((s, l) => s + N(l.fora), 0);
    const pendentes = est.filter((l) => N(l.quantidade) > N(l.saiu)).length;
    const ultima = [...dados.linhas].sort((a, b) => String(b.alterado_em).localeCompare(String(a.alterado_em)))[0];
    const idx = ETAPAS_FRETE.findIndex((x) => x.codigo === et.codigo);
    const extra = { separando: et.total ? ` · ${et.separados} de ${et.total}` : '', saiu: et.estoque ? ` · ${et.saiu} de ${et.estoque}` : '', voltou: et.estoque ? ` · ${et.voltou} de ${et.estoque}` : '' };
    const kpi = (t, v, s) => `<div class="box kpi"><span class="muted">${t}</span><b>${v}</b><span class="muted">${s}</span></div>`;
    main.innerHTML = `
      <div class="cabecalho"><div>
          <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${e.id}">${esc(e.nome)}</a></div>
          <h1>Lista de frete</h1>
          <div class="muted">${esc(dataPorExtenso(new Date(e.data_evento + 'T12:00')))}${e.local ? ` · ${esc(e.local)}` : ''}${e.cidade ? `, ${esc(e.cidade)}` : ''} · ${faltamHtml(e)}</div></div>
        <div class="lado">
          <button type="button" class="btn btn-ghost" data-imagem${dados.linhas.length ? '' : ' disabled'}>Imagem p/ celular</button>
          <a class="btn btn-ghost" href="frete-folha.html?id=${e.id}" target="_blank" rel="noopener">Imprimir folha A4</a>
          <button type="button" class="btn btn-ghost" data-retorno${fora ? '' : ' disabled title="Nada fora agora"'}>Registrar retorno</button>
          <button type="button" class="btn btn-primary" data-saida${pendentes ? '' : ' disabled title="Nada do estoque para sair"'}>Registrar saída</button></div></div>
      <div id="aviso" class="msg" role="status" hidden></div>
      ${dados.ligada ? '' : '<div class="msg msg-info">A tela Lista de frete está desligada no checklist deste evento: a lista continua aqui e reserva o material. Para ligar, use “Editar evento”.</div>'}
      ${htmlAbas(e, dados.abas, 'frete')}
      <ol class="passos frete-etapas" aria-label="Etapas da lista">${ETAPAS_FRETE.map((x, k) =>
        `<li class="${k < idx ? 'feito' : k === idx ? 'on' : ''}"${k === idx ? ' aria-current="step"' : ''}>${x.nome}${k <= idx ? extra[x.codigo] || '' : ''}</li>`).join('')}</ol>
      <div class="muted frete-ultima">${ultima ? `Última alteração: ${esc(dados.usuarios.get(ultima.alterado_por) || '—')} · ${esc(quandoFoi(ultima.alterado_em))}` : 'Lista vazia: adicione itens do estoque ou avulsos.'}</div>
      <div class="kpis">
        ${kpi('Itens na lista', numBr(dados.linhas.length), `${dados.grupos.length} ${dados.grupos.length === 1 ? 'grupo' : 'grupos'}`)}
        ${kpi('Do estoque', numBr(est.length), `${numBr(reservadas)} ${reservadas === 1 ? 'peça reservada' : 'peças reservadas'}`)}
        ${kpi('Avulsos', numBr(avulsos), 'compra · não mexe no estoque')}
        ${kpi('Saíram', `${et.saiu} / ${et.estoque}`, fora ? `${numBr(fora)} ${fora === 1 ? 'peça fora' : 'peças fora'}` : 'itens do estoque')}
        ${kpi('Voltaram', `${et.voltou} / ${et.estoque}`, 'itens do estoque')}
      </div>
      <div class="frete-barra">
        <div class="frete-botoes">
          <button type="button" class="btn btn-ghost btn-sm" data-add-estoque>+ Do estoque</button>
          <button type="button" class="btn btn-ghost btn-sm" data-add-avulso>+ Item avulso</button>
          <button type="button" class="btn btn-ghost btn-sm" data-novo-grupo>+ Grupo</button>
          <button type="button" class="btn btn-ghost btn-sm" data-copiar>Copiar de outro evento</button></div>
        <div class="chips" role="group" aria-label="Mostrar">${FILTROS.map(([v, t]) => `<button type="button" class="chip" data-filtro="${v}" aria-pressed="${st.filtro === v}">${t}</button>`).join('')}</div>
      </div>
      <section class="box"><div class="tw" id="tabela"></div></section>
      <datalist id="frete-estq">${itensAtivos().map((i) => `<option value="${esc(i.nome)}">${numBr(dispItem(i.id))} disponível</option>`).join('')}</datalist>
      <section class="box frete-ajuda"><h2>Como funciona</h2><ul>
        <li><b>Item do estoque</b> entra reservado no depósito escolhido em “Sai de”. Ao registrar a saída, a reserva vira saída (baixa a reserva).</li>
        <li><b>Item avulso</b> (bebidas, copos, compras) não mexe no estoque: só aparece na imagem e na folha.</li>
        <li><b>Separado</b> é o check do pessoal do depósito enquanto separa. <b>Saiu</b> e <b>Voltou</b> vêm de Registrar saída e Registrar retorno.</li>
        <li>Imagem p/ celular e Imprimir folha A4 usam esta lista, na ordem dos grupos.</li></ul></section>`;
    desenharTabela();
    ligar();
    if (location.hash === '#saida' || location.hash === '#retorno') {
      const h = location.hash; history.replaceState(null, '', location.pathname + location.search);
      setTimeout(() => main.querySelector(h === '#saida' ? '[data-saida]' : '[data-retorno]')?.click(), 50);
    }
  }

  function aviso(txt, erro = false) {
    const a = main.querySelector('#aviso');
    a.className = `msg ${erro ? 'msg-erro' : 'msg-info'}`; a.textContent = txt; a.hidden = !txt;
    if (txt) a.scrollIntoView({ block: 'nearest' });
  }
  async function recarregar(msg) {
    try {
      const foco = document.activeElement?.dataset?.foco;
      dados = await acoes.carregar(); render(); if (msg) aviso(msg);
      if (foco) main.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus();
    } catch (e) { aviso(mensagemErro(e), true); }
  }
  async function tentar(fn, msg) {
    try { await fn(); await recarregar(msg); } catch (e) { aviso(mensagemErro(e), true); }
  }

  // ---------- tabela ----------
  function passa(l) {
    if (st.filtro === 'estoque') return !!l.estoque_item_id;
    if (st.filtro === 'avulsos') return !l.estoque_item_id;
    if (st.filtro === 'separar') return !l.separado;
    return true;
  }

  function linhaHtml(l) {
    const doEst = !!l.estoque_item_id;
    const pendente = N(l.quantidade) - N(l.saiu);
    const falta = doEst && pendente > 0 && pendente > podeUsar(l);
    const deps = doEst ? depsDoItem(l.estoque_item_id, l.deposito_id) : [];
    const saiu = !doEst ? '<span class="muted">—</span>' : N(l.saiu) ? `<span class="tag ${N(l.saiu) >= N(l.quantidade) ? 'ok' : 'warn'}">${numBr(l.saiu)} / ${numBr(l.quantidade)}</span>` : '<span class="muted">—</span>';
    const volt = [N(l.voltou) ? `${numBr(l.voltou)} ok` : '', N(l.manutencao) ? `${numBr(l.manutencao)} manut.` : '', N(l.perda) ? `${numBr(l.perda)} perda` : '', N(l.fora) ? `<b>${numBr(l.fora)} fora</b>` : ''].filter(Boolean).join(' · ');
    return `<tr data-id="${l.id}" data-cat-item="f">
      <td class="frete-alca"><span class="alca" title="Arraste para mudar a ordem" aria-hidden="true">⋮⋮</span></td>
      <td class="frete-qtd"><input data-l="${l.id}" data-campo="quantidade" data-foco="q${l.id}" inputmode="decimal" value="${numBr(l.quantidade)}" aria-label="Quantidade"${N(l.saiu) ? ' title="Já saiu: mudar a quantidade muda só o que falta sair"' : ''}></td>
      <td class="frete-item">${doEst ? `<a href="estoque-item.html?id=${l.estoque_item_id}">${esc(l.item_nome)}</a>`
        : `<input data-l="${l.id}" data-campo="nome" data-foco="n${l.id}" value="${esc(l.nome || '')}" aria-label="Nome do item avulso">`}</td>
      <td class="frete-origem"><span class="tag ${doEst ? 'info' : ''}">${doEst ? 'Estoque' : 'Avulso'}</span></td>
      <td class="frete-dep">${doEst ? `<select data-l="${l.id}" data-campo="deposito_id" data-foco="d${l.id}" aria-label="Sai de"${N(l.saiu) ? ' disabled title="Já saiu deste depósito"' : ''}>${deps.map((d) =>
          `<option value="${d.id}"${d.id === l.deposito_id ? ' selected' : ''}>${esc(d.nome)} · ${numBr(d.id === l.deposito_id ? podeUsar(l) : N(pos(l.estoque_item_id, d.id)?.disponivel))} disp.</option>`).join('')}</select>
          ${falta ? `<div class="txt-bad frete-falta">só ${numBr(Math.max(0, podeUsar(l)))} disponível</div>` : ''}`
        : '<span class="muted">compra · não mexe no estoque</span>'}</td>
      <td class="frete-sep"><label class="frete-check"><input type="checkbox" data-l="${l.id}" data-campo="separado" data-foco="s${l.id}"${l.separado ? ' checked' : ''}><span>Separado</span></label></td>
      <td class="frete-saiu">${saiu}</td>
      <td class="frete-voltou">${volt || '<span class="muted">—</span>'}</td>
      <td class="frete-obs"><input data-l="${l.id}" data-campo="observacao" data-foco="o${l.id}" value="${esc(l.observacao || '')}" placeholder="Obs." aria-label="Observação"></td>
      <td class="frete-x">${N(l.saiu) ? '' : `<button type="button" class="btn-x" data-pode="apagar" data-apagar="${l.id}" aria-label="Tirar da lista" title="Tirar da lista">×</button>`}</td></tr>`;
  }

  function addHtml(grupoId) {
    const g = grupoId ?? '';
    return `<tr class="frete-add"><td class="frete-alca"></td>
      <td class="frete-qtd"><input data-add-qtd="${g}" inputmode="decimal" value="1" aria-label="Quantidade do novo item"></td>
      <td colspan="8"><input data-add="${g}" data-foco="add${g}" list="frete-estq" placeholder="+ Adicionar item${grupoId ? ' no grupo' : ''} (busca no estoque; Enter sem achar = avulso)" aria-label="Adicionar item"></td></tr>`;
  }

  function desenharTabela() {
    const blocos = ordenarFrete(dados.grupos, dados.linhas);
    const temGrupos = dados.grupos.length > 0;
    const corpo = [];
    if (!blocos.length) corpo.push(addHtml(null));
    blocos.forEach((b, k) => {
      const linhas = b.linhas.filter(passa);
      if (b.grupo) {
        const gs = blocos.filter((x) => x.grupo);
        const i = gs.indexOf(b);
        corpo.push(`<tr class="frete-grupo" data-grupo="${b.grupo.id}"><td colspan="10"><div class="frete-grupo-cab">
          <span class="frete-losango" aria-hidden="true">◇</span><b>${esc(b.grupo.nome)}</b><span class="muted">· ${b.linhas.length}</span>
          <span class="frete-grupo-acoes">
            <button type="button" class="btn-x" data-subir="${b.grupo.id}" aria-label="Subir grupo" title="Subir"${i === 0 ? ' disabled' : ''}>↑</button>
            <button type="button" class="btn-x" data-descer="${b.grupo.id}" aria-label="Descer grupo" title="Descer"${i === gs.length - 1 ? ' disabled' : ''}>↓</button>
            <button type="button" class="btn-x" data-renomear="${b.grupo.id}" aria-label="Renomear grupo" title="Renomear">✎</button>
            <button type="button" class="btn-x" data-pode="apagar" data-apagar-grupo="${b.grupo.id}" aria-label="Apagar grupo" title="Apagar grupo">×</button></span></div></td></tr>`);
      } else if (temGrupos) {
        corpo.push('<tr class="frete-grupo" data-grupo=""><td colspan="10"><div class="frete-grupo-cab"><b>Sem grupo</b></div></td></tr>');
      }
      corpo.push(...linhas.map(linhaHtml));
      if (st.filtro === 'tudo' && (b.grupo || !temGrupos || k === 0)) corpo.push(addHtml(b.grupo?.id ?? null));
    });
    main.querySelector('#tabela').innerHTML = `<table class="frete cartoes-movel"><thead><tr><th></th><th>Qtd</th><th>Item</th><th>Origem</th><th>Sai de</th>
      <th>Separado</th><th>Saiu</th><th>Voltou</th><th>Obs.</th><th></th></tr></thead><tbody>${corpo.join('')}</tbody></table>`;
  }

  // ---------- ações ----------
  async function adicionar(input) {
    const texto = input.value.trim();
    if (!texto) return;
    const grupoId = input.dataset.add ? Number(input.dataset.add) : null;
    const q = lerNumero(main.querySelector(`[data-add-qtd="${input.dataset.add}"]`)?.value || '1');
    if (!q || q <= 0) { aviso('Quantidade maior que zero.', true); return; }
    const item = itensAtivos().find((i) => i.nome.toLowerCase() === texto.toLowerCase());
    await tentar(() => acoes.adicionar(dados, item
      ? { estoqueItemId: item.id, depositoId: melhorDep(item.id), quantidade: q, grupoId }
      : { nome: texto, quantidade: q, grupoId }), item ? `${item.nome} reservado.` : `${texto} entrou como avulso.`);
  }

  function ligar() {
    const t = main.querySelector('#tabela');
    t.addEventListener('change', async (e) => {
      const x = e.target.closest('[data-campo]');
      if (!x) return;
      const id = Number(x.dataset.l); const c = x.dataset.campo;
      let v = x.type === 'checkbox' ? x.checked : x.value;
      if (c === 'quantidade') { v = lerNumero(v); if (!v || v <= 0) { aviso('Quantidade maior que zero.', true); return; } }
      if (c === 'deposito_id') v = Number(v);
      if (c === 'nome' && !String(v).trim()) { aviso('O item avulso precisa de nome.', true); return; }
      if (c === 'observacao' || c === 'nome') v = String(v).trim() || null;
      await tentar(() => acoes.atualizar(id, { [c]: v }));
    });
    t.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('[data-add]')) { e.preventDefault(); adicionar(e.target); }
      if (e.key === 'Enter' && e.target.matches('[data-add-qtd]')) { e.preventDefault(); main.querySelector(`[data-add="${e.target.dataset.addQtd}"]`)?.focus(); }
    });
    t.addEventListener('input', (e) => {   // escolheu da lista (datalist) = adiciona na hora
      if (e.target.matches('[data-add]') && e.inputType === 'insertReplacementText') adicionar(e.target);
    });
    t.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const g = (k) => dados.grupos.find((x) => x.id === Number(b.dataset[k]));
      const ordenados = [...dados.grupos].sort((a, c) => a.ordem - c.ordem || a.id - c.id);
      if (b.dataset.apagar) {
        const l = dados.linhas.find((x) => x.id === Number(b.dataset.apagar));
        await tentar(() => acoes.apagar(l.id), `${l.item_nome} saiu da lista.`);
      } else if (b.dataset.subir || b.dataset.descer) {
        const a = g(b.dataset.subir ? 'subir' : 'descer'); const i = ordenados.indexOf(a);
        const viz = ordenados[i + (b.dataset.subir ? -1 : 1)];
        if (viz) await tentar(() => acoes.trocarGrupos(a.ordem === viz.ordem ? { ...a, ordem: a.ordem + (b.dataset.subir ? 1 : -1) } : a, viz));
      } else if (b.dataset.renomear) {
        const a = g('renomear');
        const nome = await perguntarTexto('Renomear grupo', 'Nome do grupo', a.nome);
        if (nome) await tentar(() => acoes.renomearGrupo(a.id, nome));
      } else if (b.dataset.apagarGrupo) {
        const a = g('apagarGrupo');
        if (await confirmar('Apagar grupo', `Apagar o grupo <b>${esc(a.nome)}</b>? Os itens dele continuam na lista, sem grupo.`, 'Apagar grupo')) {
          await tentar(() => acoes.apagarGrupo(a.id), 'Grupo apagado.');
        }
      }
    });
    main.querySelectorAll('[data-filtro]').forEach((b) => b.addEventListener('click', () => {
      st.filtro = b.dataset.filtro;
      main.querySelectorAll('[data-filtro]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      desenharTabela();
    }));
    main.querySelector('[data-add-estoque]').addEventListener('click', () => { st.filtro = 'tudo'; desenharTabela(); const i = main.querySelector('[data-add]'); i.focus(); i.scrollIntoView({ block: 'center' }); });
    main.querySelector('[data-add-avulso]').addEventListener('click', async () => {
      const nome = await perguntarTexto('Item avulso', 'Nome (bebida, copo, compra…)', '');
      if (nome) await tentar(() => acoes.adicionar(dados, { nome, quantidade: 1, grupoId: null }), `${nome} entrou como avulso.`);
    });
    main.querySelector('[data-novo-grupo]').addEventListener('click', async () => {
      const nome = await perguntarTexto('Novo grupo', 'Nome do grupo', '', 'Ex.: Estrutura e equipamentos');
      if (nome) await tentar(() => acoes.novoGrupo(dados, nome), 'Grupo criado.');
    });
    main.querySelector('[data-copiar]').addEventListener('click', async () => {
      const n = await janelaCopiar({ acoes, dados });
      if (n != null) recarregar(`${n} ${n === 1 ? 'item copiado' : 'itens copiados'}.`);
    });
    main.querySelector('[data-saida]').addEventListener('click', async () => {
      const r = await janelaSaida({ dados, usuario, acoes });
      if (r) recarregar(`Saída registrada: ${r.itens} ${r.itens === 1 ? 'item' : 'itens'}, ${numBr(r.pecas)} ${r.pecas === 1 ? 'peça' : 'peças'}.`);
    });
    main.querySelector('[data-retorno]').addEventListener('click', async () => {
      const r = await janelaRetorno({ dados, usuario, acoes });
      if (r) recarregar(`Retorno registrado: ${numBr(r.ok)} de volta ao depósito${r.avaria ? `, ${numBr(r.avaria)} em manutenção` : ''}${r.perda ? `, ${numBr(r.perda)} perdida${r.perda === 1 ? '' : 's'}` : ''}${r.fica ? `; ${numBr(r.fica)} continua${r.fica === 1 ? '' : 'm'} fora` : ''}.`);
    });
    main.querySelector('[data-imagem]').addEventListener('click', async () => {
      const { janelaImagem } = await import('./frete-imagem.js');
      await janelaImagem({ dados, acoes });
      dados = await acoes.carregar();
    });
    ligarArrastar(t);
  }

  function ligarArrastar(t) {
    let arrastando = null;
    const pode = () => st.filtro === 'tudo';
    t.addEventListener('mousedown', (e) => { const a = e.target.closest('.alca'); if (a && pode()) a.closest('tr').draggable = true; });
    t.addEventListener('dragstart', (e) => {
      const tr = e.target.closest?.('tr[data-id]'); if (!tr?.draggable) return;
      arrastando = tr; tr.classList.add('arrastando'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', tr.dataset.id);
    });
    t.addEventListener('dragover', (e) => {
      if (!arrastando) return;
      const alvo = e.target.closest('tr[data-id], tr.frete-add'); if (!alvo || alvo === arrastando) return;
      e.preventDefault();
      const r = alvo.getBoundingClientRect();
      if (alvo.classList.contains('frete-add') || e.clientY < r.top + r.height / 2) alvo.before(arrastando); else alvo.after(arrastando);
    });
    t.addEventListener('dragend', async () => {
      if (!arrastando) return;
      const tr = arrastando; arrastando = null; tr.classList.remove('arrastando'); tr.draggable = false;
      await salvarOrdem();
    });
    arrastarComToque(t, { podeComecar: pode, soltar: salvarOrdem });
  }

  /** Lê a ordem da tela (grupo = último cabeçalho acima da linha) e grava o que mudou. */
  async function salvarOrdem() {
    let grupo = null; const n = new Map(); const mud = [];
    for (const tr of main.querySelectorAll('#tabela tbody tr')) {
      if (tr.classList.contains('frete-grupo')) { grupo = tr.dataset.grupo ? Number(tr.dataset.grupo) : null; continue; }
      if (!tr.dataset.id) continue;
      const ordem = (n.get(grupo) || 0) + 1; n.set(grupo, ordem);
      const l = dados.linhas.find((x) => x.id === Number(tr.dataset.id));
      if ((l.grupo_id ?? null) !== grupo || l.ordem !== ordem) mud.push({ id: l.id, grupo_id: grupo, ordem });
    }
    if (mud.length) await tentar(() => acoes.reordenar(mud));
  }

  render();
}
