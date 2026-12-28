// Mão de obra: 5 quadros (fornecedor × dia D-x) com quantas pessoas vão em cada dia, valor unitário e valor final. Sem acesso ao banco.
import { esc, brl, numBr, dinBr, lerNumero, hoje, diasEntre, somarDias, dx, SITUACAO, FECHADO } from './util.js';
import { htmlAbas } from './layout.js';
import { pode } from './permissoes.js';
import { QUADROS, lerPessoas, diarias, valorFinal, totais, periodo } from './mao-de-obra-calc.js';

/**
 * @param dados { evento, abas, ligada, catalogo: { quadro: id do item }, linhas: [{ id, quadro, fornecedor_nome, valor_unitario, situacao, dias: Map }], fornecedores,
 *   equipe: [{ id, nome }], responsaveis: { quadro: id do usuário } }
 * @param acoes { marcar(id, [{dia, pessoas}]), responsavel(quadro, usuarioId), criar(catalogoItemId, fornecedor), salvar(id, campos), tirar(id) }
 */
export function desenharMaoDeObra(main, usuario, dados, acoes, h = hoje()) {
  const { evento } = dados;
  const admin = !!usuario.admin;
  let { de, ate, duracao } = periodo(evento, dados.linhas);
  const hojeRel = diasEntre(evento.data_evento, h);
  const travada = (l) => FECHADO.has(l.situacao) && !admin;   // mesma trava das memórias
  const doQuadro = (q) => dados.linhas.filter((l) => l.quadro === q).sort((a, b) => (a.ordem || 1e9) - (b.ordem || 1e9) || a.id - b.id);
  const linhaDe = (el) => dados.linhas.find((l) => l.id === Number(el.closest('tr[data-id]')?.dataset.id));

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
        <h1>${esc(evento.nome)}</h1>
      </div>
      <div class="lado sem-print"><button type="button" class="btn btn-ghost" id="imprimir">Imprimir</button></div>
    </div>
    <div id="aviso" class="msg sem-print" role="status" hidden></div>
    <div class="sem-print">${htmlAbas(evento, dados.abas, 'mao_de_obra')}</div>
    ${dados.ligada ? '' : '<div class="msg msg-info sem-print">A tela Mão de obra está desligada neste evento. Gestão e planejamento ligam em Editar evento.</div>'}
    <div class="crono-barra mo-barra">
      <span>Mão de obra do evento: <b id="mo-geral"></b></span>
      <span class="espaco"></span>
      <button type="button" class="btn-link sem-print" data-antes>◀ mostrar dia antes</button>
      <button type="button" class="btn-link sem-print" data-depois>mostrar dia depois ▶</button>
    </div>
    <div class="mo-quadros">${QUADROS.map((q) => `<section class="box mo-quadro" data-quadro="${q.id}" aria-label="${q.nome}"></section>`).join('')}</div>
    <datalist id="mo-fornecedores">${dados.fornecedores.map((f) => `<option value="${esc(f.nome)}"></option>`).join('')}</datalist>
    <div class="regras sem-print">
      <div><b>Digite</b> quantas pessoas vão em cada dia. <span class="so-mouse"><b>Arraste</b> a partir de um número para repetir nos outros dias. Enter desce, setas andam pela grade.</span></div>
      <div>Cada linha é um item da <a href="planilha.html?id=${evento.id}">Planilha de trabalho</a>: a soma dos dias vira a quantidade${pode('valores') ? ' e o valor final sobe sozinho' : ''}.</div>
      <div><b>Responsável</b> do quadro recebe, todo dia às 16h, a tarefa de definir o dia seguinte. Sem responsável, ela vai para o Planejamento. Só aparece quem está na equipe do evento.</div>
    </div>`;

  const aviso = main.querySelector('#aviso');
  const mostrar = (t, tipo = 'info') => { aviso.className = `msg msg-${tipo} sem-print`; aviso.textContent = t; aviso.hidden = false; };
  const erro = (e, txt) => { console.error(e); mostrar(`${txt} ${e?.message || ''}`.trim(), 'erro'); };
  const caixa = (q) => main.querySelector(`[data-quadro="${q}"]`);

  // ---------- Desenho ----------
  const dias = () => Array.from({ length: ate - de + 1 }, (_, i) => de + i);
  const classeDia = (d) => `${d >= 0 && d <= duracao ? ' ev' : ''}${d === hojeRel ? ' hoje' : ''}`;
  const rotuloDia = (d) => (d >= 0 && d <= duracao ? (duracao ? `EV ${d + 1}` : 'EV') : dx(d));
  const ddmm = (d) => somarDias(evento.data_evento, d).split('-').reverse().slice(0, 2).join('/');

  const resumoQuadro = (t) => `${numBr(t.diarias)} ${t.diarias === 1 ? 'diária' : 'diárias'}${pode('valores') ? ` · <b>${brl.format(t.valor)}</b>` : ''}`;
  function htmlFinal(l) {
    const digitado = !l.dias.size && Number(l.quantidade) > 0;
    const dica = digitado ? `Digitado na planilha: ${numBr(l.quantidade)} × ${numBr(l.frequencia)}. Ao marcar o 1º dia, passa a valer a soma dos dias.` : 'Valor final: diárias × valor unitário';
    return `<b title="${esc(dica)}">${digitado ? 'ⓘ ' : ''}${brl.format(valorFinal(l))}</b>`;
  }

  /** Quem recebe a tarefa das 16h deste quadro. Só gente da equipe do evento; ninguém escolhido = Planejamento. */
  function htmlResponsavel(q) {
    const id = dados.responsaveis[q.id], nome = dados.equipe.find((u) => u.id === id)?.nome || 'Planejamento';
    const dica = 'Recebe todo dia, às 16h, a tarefa de definir este quadro para o dia seguinte';
    if (!pode('tarefa.criar')) return `<span class="mo-resp muted">Responsável: ${esc(nome)}</span>`;
    return `<label class="mo-resp" title="${dica}">Responsável <select data-resp aria-label="Responsável por ${q.nome}. ${dica}">
      <option value="">Planejamento</option>${dados.equipe.map((u) => `<option value="${u.id}"${u.id === id ? ' selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></label>`;
  }

  function htmlLinha(l) {
    const t = travada(l), nome = l.fornecedor_nome || 'fornecedor';
    const dis = t ? ' disabled title="Item aprovado: só gestor e planejamento alteram"' : '';
    return `<tr data-id="${l.id}" class="${l.situacao === 'cancelado' ? 'cancelada' : ''}">
      <td class="n"><div class="mo-lin"><div class="mo-forn">
          <input class="cel" data-forn list="mo-fornecedores" value="${esc(l.fornecedor_nome || '')}" placeholder="Fornecedor" aria-label="Fornecedor" title="${esc(l.fornecedor_nome || '')}">
          <a class="sem-print" href="${pode('valores') ? 'item' : 'planilha'}.html?id=${evento.id}&item=${l.id}" title="Abrir o item · ${esc(SITUACAO[l.situacao]?.nome || '')}" aria-label="Abrir o item de ${esc(nome)}">↗</a>
          ${t ? '' : `<button type="button" class="x-linha sem-print" data-pode="item.tirar" data-tirar title="Tirar (sai também da planilha)" aria-label="Tirar ${esc(nome)}">×</button>`}</div>
        <div class="mo-valor" data-pode="valores"><label><span data-diarias>${diarias(l.dias)}</span> × <input class="cel num" data-unit inputmode="decimal" value="${Number(l.valor_unitario) ? dinBr(l.valor_unitario) : ''}" placeholder="unitário" aria-label="Valor unitário de ${esc(nome)} (por pessoa, por dia)"${dis}></label><span data-final>${htmlFinal(l)}</span></div></div></td>
      ${dias().map((d) => { const n = l.dias.get(d); return `<td class="c${classeDia(d)}${n ? ' tem' : ''}" data-rot="${rotuloDia(d)}" data-data="${ddmm(d)}"><input data-dia="${d}" inputmode="numeric" maxlength="4" autocomplete="off" value="${n || ''}" aria-label="${esc(nome)}, ${rotuloDia(d)}"${dis}></td>`; }).join('')}</tr>`;
  }

  function desenharQuadro(q) {
    const el = caixa(q.id), rol = el.querySelector('.tw')?.scrollLeft;
    const ls = doQuadro(q.id), t = totais(ls);
    el.innerHTML = `<div class="cab-box"><h2>${q.nome}</h2>${htmlResponsavel(q)}<span class="muted" data-resumo>${resumoQuadro(t)}</span></div>
      <div class="tw"><table class="mo">
        <thead><tr><th class="n"><div class="mo-lin"><span>Fornecedor</span><div class="mo-valor" data-pode="valores"><span>Diárias × unitário</span><span>Valor final</span></div></div></th>${dias().map((d) => `<th class="${classeDia(d)}">${rotuloDia(d)}<small>${ddmm(d)}</small></th>`).join('')}</tr></thead>
        <tbody>${ls.map(htmlLinha).join('')}
          ${pode('item.adicionar') && dados.catalogo[q.id] ? `<tr class="nova sem-print"><td class="n"><input class="cel" data-novo list="mo-fornecedores" placeholder="+ Fornecedor" aria-label="Novo fornecedor em ${q.nome}"></td><td colspan="${dias().length}"></td></tr>` : ''}
          ${!ls.length && !(pode('item.adicionar') && dados.catalogo[q.id]) ? `<tr><td class="n vazio">Nenhum fornecedor ainda.</td><td colspan="${dias().length}"></td></tr>` : ''}</tbody>
        <tfoot><tr><td class="n">Pessoas no dia</td>${dias().map((d) => `<td class="c${classeDia(d)}" data-rot="${rotuloDia(d)}" data-soma="${d}">${t.porDia.get(d) || ''}</td>`).join('')}</tr></tfoot>
      </table></div>`;
    if (rol != null) el.querySelector('.tw').scrollLeft = rol;
  }

  /** Atualiza só os números de uma linha e do quadro (não perde o foco de quem está digitando). */
  function atualizarNumeros(l) {
    const el = caixa(l.quadro), tr = el.querySelector(`tr[data-id="${l.id}"]`), t = totais(doQuadro(l.quadro));
    if (tr) { tr.querySelector('[data-final]').innerHTML = htmlFinal(l); tr.querySelector('[data-diarias]').textContent = diarias(l.dias); }
    el.querySelector('[data-resumo]').innerHTML = resumoQuadro(t);
    el.querySelectorAll('[data-soma]').forEach((td) => { td.textContent = t.porDia.get(Number(td.dataset.soma)) || ''; });
    desenharGeral();
  }
  const desenharGeral = () => { main.querySelector('#mo-geral').innerHTML = resumoQuadro(totais(dados.linhas)); };
  const mostrarCelula = (inp, n) => { inp.value = n || ''; inp.parentElement.classList.toggle('tem', n > 0); };

  // Se os dias não couberem, os 5 quadros rolam juntos: o mesmo dia fica sempre na mesma posição
  const rolagens = () => [...main.querySelectorAll('.mo-quadro .tw')];
  const mandadas = new WeakMap();   // onde a tela pôs cada quadro: o scroll que ela mesma causa não puxa os outros (os largos param antes)
  function rolar(x, menos) {
    for (const r of rolagens()) if (r !== menos) { r.scrollLeft = x; mandadas.set(r, r.scrollLeft); }
  }
  main.querySelector('.mo-quadros').addEventListener('scroll', (e) => {
    const r = e.target;
    if (!r.matches?.('.tw') || Math.abs((mandadas.get(r) ?? -9) - r.scrollLeft) < 1) return;
    mandadas.delete(r);
    rolar(r.scrollLeft, r);
  }, true);
  function irParaDia(d) {
    const th = main.querySelector('table.mo thead th:nth-child(2)');
    rolar(Math.max(0, d - de) * (th?.offsetWidth || 36));
  }

  // ---------- Gravar ----------
  /** Ganhou valor: vira "Estimado" (liberado para negociar), como na planilha. */
  async function estimar(l) {
    if (pode('valores') && l.situacao === 'sem_valor' && valorFinal(l) > 0) Object.assign(l, await acoes.salvar(l.id, { situacao: 'estimado' }));
  }
  async function marcar(l, lista) {
    const antes = new Map(l.dias);
    for (const x of lista) if (x.pessoas) l.dias.set(x.dia, x.pessoas); else l.dias.delete(x.dia);
    atualizarNumeros(l);
    try {
      await acoes.marcar(l.id, lista);
      if (!antes.size && l.dias.size) l.frequencia = 1;   // o banco faz o mesmo no 1º dia marcado
      await estimar(l);
      aviso.hidden = true;
    } catch (e) {
      const tr = caixa(l.quadro).querySelector(`tr[data-id="${l.id}"]`);
      for (const x of lista) {
        const n = antes.get(x.dia) || 0;
        if (n) l.dias.set(x.dia, n); else l.dias.delete(x.dia);
        const inp = tr?.querySelector(`[data-dia="${x.dia}"]`);
        if (inp) mostrarCelula(inp, n);
      }
      atualizarNumeros(l);
      erro(e, 'Não foi possível salvar.');
    }
  }

  async function mudou(el) {
    if (el.matches('[data-resp]')) {
      const q = el.closest('.mo-quadro').dataset.quadro, antes = dados.responsaveis[q] || '';
      try { await acoes.responsavel(q, el.value || null); dados.responsaveis[q] = el.value || null; aviso.hidden = true; }
      catch (e) { el.value = antes; erro(e, 'Não foi possível mudar o responsável.'); }
      return;
    }
    if (el.matches('[data-novo]')) {
      const nome = el.value.trim(), q = QUADROS.find((x) => x.id === el.closest('.mo-quadro').dataset.quadro);
      if (!nome) return;
      el.disabled = true;
      try {
        const nova = { ...(await acoes.criar(dados.catalogo[q.id], nome)), quadro: q.id, dias: new Map() };
        dados.linhas.push(nova);
        desenharQuadro(q);
        caixa(q.id).querySelector(`tr[data-id="${nova.id}"] ${pode('valores') ? '[data-unit]' : '[data-dia]'}`)?.focus({ preventScroll: true });
        aviso.hidden = true;
      } catch (e) { el.disabled = false; erro(e, 'Não foi possível adicionar o fornecedor.'); }
      return;
    }
    const l = linhaDe(el);
    if (!l) return;
    if (el.dataset.dia != null) {
      const n = lerPessoas(el.value), dia = Number(el.dataset.dia), antes = l.dias.get(dia) || 0;
      if (Number.isNaN(n)) { mostrarCelula(el, antes); mostrar('Use só número inteiro de pessoas (ex.: 7).', 'erro'); return; }
      mostrarCelula(el, n);
      if (n !== antes) await marcar(l, [{ dia, pessoas: n }]);
      return;
    }
    const campo = el.matches('[data-unit]') ? 'valor_unitario' : 'fornecedor_nome';
    const valor = campo === 'valor_unitario' ? lerNumero(el.value) ?? 0 : el.value.trim() || null;
    const volta = () => { el.value = campo === 'valor_unitario' ? (Number(l.valor_unitario) ? dinBr(l.valor_unitario) : '') : l.fornecedor_nome || ''; };
    if (campo === 'valor_unitario' && (Number.isNaN(valor) || valor < 0)) { volta(); mostrar('Use só números no valor (ex.: 180,00).', 'erro'); return; }
    if (campo === 'valor_unitario' ? Number(l.valor_unitario) === valor : l.fornecedor_nome === valor) return;
    try { Object.assign(l, await acoes.salvar(l.id, { [campo]: valor })); await estimar(l); aviso.hidden = true; }
    catch (e) { erro(e, 'Não foi possível salvar.'); }
    volta(); atualizarNumeros(l);
  }

  const quadros = main.querySelector('.mo-quadros');
  quadros.addEventListener('change', (e) => mudou(e.target));
  quadros.addEventListener('focusin', (e) => { if (e.target.matches('input')) e.target.select(); });
  quadros.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-tirar]');
    if (!b) return;
    const l = linhaDe(b), q = QUADROS.find((x) => x.id === l.quadro);
    if (!confirm(`Tirar "${l.fornecedor_nome || 'este fornecedor'}" de ${q.nome}?\n\nO item sai também da Planilha de trabalho (é arquivado, não apagado).`)) return;
    try { await acoes.tirar(l.id); dados.linhas = dados.linhas.filter((x) => x !== l); desenharQuadro(q); desenharGeral(); aviso.hidden = true; }
    catch (err) { erro(err, 'Não foi possível tirar o fornecedor.'); }
  });

  // Teclado: Enter e ↓ descem, ↑ sobe, ← → mudam de dia
  quadros.addEventListener('keydown', (e) => {
    const el = e.target;
    if (!el.matches('input') || !['Enter', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    if (el.dataset.dia == null) { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } return; }
    e.preventDefault();
    const dia = Number(el.dataset.dia), tr = el.closest('tr');
    const alvo = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? tr.querySelector(`[data-dia="${dia + (e.key === 'ArrowRight' ? 1 : -1)}"]`)
      : (e.key === 'ArrowUp' ? tr.previousElementSibling : tr.nextElementSibling)?.querySelector(`[data-dia="${dia}"]`);
    if (alvo) alvo.focus(); else el.blur();
  });

  // Arrastar com o mouse repete o número nos outros dias da mesma linha
  let arrasto = null;   // { tr, de, pessoas, dias: Set }
  quadros.addEventListener('mousedown', (e) => {
    const el = e.target.closest('[data-dia]');
    const n = el && !el.disabled && e.button === 0 ? lerPessoas(el.value) : 0;
    arrasto = n > 0 ? { tr: el.closest('tr'), de: Number(el.dataset.dia), pessoas: n, dias: new Set() } : null;
  });
  quadros.addEventListener('dragstart', (e) => e.preventDefault());   // senão o navegador arrasta o texto selecionado da célula
  quadros.addEventListener('mouseover', (e) => {
    if (!arrasto || !(e.buttons & 1)) return;
    const el = e.target.closest('td')?.querySelector('[data-dia]');
    if (!el || el.closest('tr') !== arrasto.tr) return;
    const fim = Number(el.dataset.dia);
    if (fim === arrasto.de && !arrasto.dias.size) return;
    document.activeElement?.blur();
    getSelection()?.removeAllRanges();
    const [a, b] = [Math.min(arrasto.de, fim), Math.max(arrasto.de, fim)];
    for (let d = a; d <= b; d++) if (d !== arrasto.de) { arrasto.dias.add(d); mostrarCelula(arrasto.tr.querySelector(`[data-dia="${d}"]`), arrasto.pessoas); }
  });
  document.addEventListener('mouseup', () => {
    const a = arrasto;
    arrasto = null;
    if (a?.dias.size) marcar(linhaDe(a.tr), [...a.dias].map((dia) => ({ dia, pessoas: a.pessoas })));
  });

  main.querySelector('.mo-barra').addEventListener('click', (e) => {
    if (e.target.closest('[data-antes]')) de -= 1; else if (e.target.closest('[data-depois]')) ate += 1; else return;
    QUADROS.forEach(desenharQuadro);
    if (e.target.closest('[data-antes]')) irParaDia(de); else irParaDia(ate);
  });
  main.querySelector('#imprimir').addEventListener('click', () => window.print());

  QUADROS.forEach(desenharQuadro);
  desenharGeral();
  // Abre em hoje, se estiver no período; senão no primeiro dia marcado; sem nada marcado, em D-3
  const marcados = dados.linhas.flatMap((l) => [...l.dias.keys()]);
  irParaDia(hojeRel >= de && hojeRel <= ate ? hojeRel : marcados.length ? Math.min(...marcados) : -3);
  return { mostrar };
}
