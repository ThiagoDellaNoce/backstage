// Planilha de trabalho: tabela por categoria, editável como Excel (sem acesso ao banco).
import { esc, brl, numBr, dinBr, lerNumero, MEMORIAS, MEMORIA_COM_VALOR, STATUS_ETAPA } from './util.js';
import { htmlAbas } from './layout.js';

/** O que pode ser editado na linha, conforme a memória do item. */
export function editaveis(item) {
  const mem = item.tipo_memoria && item.tipo_memoria !== 'nenhuma';
  const memValor = MEMORIA_COM_VALOR.has(item.tipo_memoria);
  return { quantidade: !mem, frequencia: !memValor, valor_unitario: !memValor };
}

/** Agrupa as linhas por categoria, na ordem das categorias, com subtotal. */
export function agrupar(itens) {
  const m = new Map();
  for (const i of itens) {
    if (!m.has(i.categoria_id)) m.set(i.categoria_id, { id: i.categoria_id, nome: i.categoria_nome, ordem: i.categoria_ordem, itens: [], total: 0 });
    const g = m.get(i.categoria_id);
    g.itens.push(i);
    g.total += Number(i.valor_total) || 0;
  }
  const grupos = [...m.values()].sort((a, b) => a.ordem - b.ordem);
  for (const g of grupos) g.itens.sort((a, b) => a.ordem - b.ordem || a.item_nome.localeCompare(b.item_nome));
  return grupos;
}

/**
 * @param dados { evento, abas, itens (v_planilha), categorias, fornecedores, usuarios }
 * @param acoes { salvar(id, campos) → Promise<linha v_planilha>, remover(id) → Promise }
 */
export function desenharPlanilha(main, usuario, dados, acoes) {
  const { evento } = dados;
  const filtro = { cat: '', contrato: '' };
  const opcoes = (lista, sel, vazio = '—') => `<option value="">${vazio}</option>` +
    lista.map((x) => `<option value="${x.id}"${String(x.id) === String(sel ?? '') ? ' selected' : ''}>${esc(x.nome)}</option>`).join('');
  const opcoesStatus = (sel) => Object.entries(STATUS_ETAPA).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v.nome}</option>`).join('');

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
        <h1>${esc(evento.nome)}</h1>
      </div>
      <div class="lado">
        <a class="btn btn-ghost" aria-disabled="true" title="Conferência em campo: em breve">Conferência</a>
        <a class="btn btn-ghost" aria-disabled="true" title="Exportar para Google Sheets: em breve">Exportar p/ Sheets</a>
        <a class="btn btn-primary" href="adicionar-itens.html?id=${evento.id}">+ Item do catálogo</a>
      </div>
    </div>
    <div id="aviso" class="msg" role="status" hidden></div>
    ${htmlAbas(evento, dados.abas, 'planilha')}
    <div class="chips" id="filtros"></div>
    <section class="box" style="padding:8px">
      <div class="tw" id="tabela"></div>
    </section>
    <datalist id="lista-fornecedores">${dados.fornecedores.map((f) => `<option value="${esc(f.nome)}"></option>`).join('')}</datalist>
    <div class="muted" style="font-size:12px">Clique numa célula para editar; Enter desce para a linha de baixo. Itens com memória de cálculo
      recebem a quantidade (e, nas memórias com R$, o valor) da própria memória.</div>`;

  const aviso = main.querySelector('#aviso');
  const mostrar = (texto, tipo = 'info') => { aviso.className = `msg msg-${tipo}`; aviso.textContent = texto; aviso.hidden = false; };
  const boxFiltros = main.querySelector('#filtros'), boxTabela = main.querySelector('#tabela');

  function desenharFiltros() {
    const cats = dados.categorias.filter((c) => dados.itens.some((i) => i.categoria_id === c.id));
    boxFiltros.innerHTML = `<button type="button" class="chip" data-cat="" aria-pressed="${!filtro.cat}">Todas</button>` +
      cats.map((c) => `<button type="button" class="chip" data-cat="${c.id}" aria-pressed="${String(filtro.cat) === String(c.id)}">${esc(c.nome)}</button>`).join('') +
      `<span class="espaco"></span><select id="f-contrato" aria-label="Filtrar status de contrato">
        <option value="">Contrato: todos</option>${opcoesStatus(filtro.contrato)}</select>`;
    boxFiltros.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { filtro.cat = b.dataset.cat; desenharFiltros(); desenharTabela(); }));
    boxFiltros.querySelector('#f-contrato').addEventListener('change', (e) => { filtro.contrato = e.target.value; desenharTabela(); });
  }

  const seloForn = (i) => (i.fornecedor_sem_cadastro
    ? '<span class="sem-cad" title="Fornecedor sem cadastro: pode seguir assim e cadastrar depois">⚠</span>' : '');

  function celNum(i, campo, ed) {
    const v = campo === 'quantidade' ? i.quantidade_final : i[campo];
    if (!ed[campo]) {
      const mem = MEMORIAS[i.tipo_memoria] || 'memória';
      const txt = campo === 'valor_unitario' ? '—' : numBr(v);
      return `<span class="cel-fixa" title="Vem da memória ${esc(mem)}">${txt}</span>`;
    }
    const mostrar = campo === 'valor_unitario' ? (Number(v) ? dinBr(v) : '') : numBr(v);
    return `<input class="cel num" data-campo="${campo}" inputmode="decimal" value="${esc(mostrar)}" aria-label="${campo}">`;
  }

  function linha(i) {
    const ed = editaveis(i);
    const mem = i.tipo_memoria && i.tipo_memoria !== 'nenhuma';
    return `<tr data-id="${i.id}">
      <td><b>${esc(i.item_nome)}</b>${mem ? `<span class="selo-mem" title="Quantidade${MEMORIA_COM_VALOR.has(i.tipo_memoria) ? ' e valor vêm' : ' vem'} da memória de cálculo (tela em breve)">▸ ${esc(MEMORIAS[i.tipo_memoria])}</span>` : ''}</td>
      <td class="w-desc"><input class="cel" data-campo="descritivo" value="${esc(i.descritivo ?? '')}" placeholder="—" aria-label="Descritivo"></td>
      <td class="w-forn"><div class="forn">${seloForn(i)}<input class="cel" data-campo="fornecedor_nome" list="lista-fornecedores" value="${esc(i.fornecedor_nome ?? '')}" placeholder="—" aria-label="Fornecedor"></div></td>
      <td class="w-num num">${celNum(i, 'quantidade', ed)}</td>
      <td class="w-num num">${celNum(i, 'frequencia', ed)}</td>
      <td>${esc(i.unidade || '')}</td>
      <td class="w-num num">${celNum(i, 'valor_unitario', ed)}</td>
      <td class="num" data-total><b>${brl.format(Number(i.valor_total) || 0)}</b></td>
      <td class="w-st"><select class="cel st-${i.status_contrato}" data-campo="status_contrato" aria-label="Contrato">${opcoesStatus(i.status_contrato)}</select></td>
      <td class="w-st"><select class="cel st-${i.status_producao}" data-campo="status_producao" aria-label="Produção">${opcoesStatus(i.status_producao)}</select></td>
      <td class="w-resp"><select class="cel" data-campo="responsavel_id" aria-label="Responsável">${opcoes(dados.usuarios, i.responsavel_id)}</select></td>
      <td><button type="button" class="btn-x" data-remover title="Tirar da planilha" aria-label="Tirar ${esc(i.item_nome)} da planilha">×</button></td>
    </tr>`;
  }

  function visiveis() {
    return dados.itens.filter((i) => (!filtro.cat || String(i.categoria_id) === String(filtro.cat)) && (!filtro.contrato || i.status_contrato === filtro.contrato));
  }

  function desenharTabela() {
    if (!dados.itens.length) {
      boxTabela.innerHTML = `<div class="vazio" style="padding:16px">A planilha ainda não tem itens. <a href="adicionar-itens.html?id=${evento.id}">+ Adicionar itens do catálogo</a></div>`;
      return;
    }
    const grupos = agrupar(visiveis());
    const total = grupos.reduce((s, g) => s + g.total, 0);
    boxTabela.innerHTML = `<table class="planilha">
      <thead><tr><th>Item</th><th>Descritivo</th><th>Fornecedor</th><th class="num">Qtd</th><th class="num">Freq.</th><th>Und</th>
        <th class="num">V. unit.</th><th class="num">V. total</th><th>Contrato</th><th>Produção</th><th>Resp.</th><th></th></tr></thead>
      <tbody>${grupos.length ? grupos.map((g) => `
        <tr class="cat" data-cat="${g.id}"><td colspan="7">${esc(g.nome.toUpperCase())}</td><td class="num"><span class="sub">${brl.format(g.total)}</span></td><td colspan="4"></td></tr>
        ${g.itens.map(linha).join('')}`).join('') : '<tr><td colspan="12" class="vazio">Nenhum item com esses filtros.</td></tr>'}
        <tr class="total"><td colspan="7">TOTAL ${filtro.cat || filtro.contrato ? '(filtrado)' : 'DO EVENTO'}</td><td class="num" id="total">${brl.format(total)}</td><td colspan="4"></td></tr>
      </tbody></table>`;
  }

  function atualizarTotais() {
    for (const g of agrupar(visiveis())) {
      const s = boxTabela.querySelector(`tr.cat[data-cat="${g.id}"] .sub`);
      if (s) s.textContent = brl.format(g.total);
    }
    const t = boxTabela.querySelector('#total');
    if (t) t.textContent = brl.format(visiveis().reduce((s, i) => s + (Number(i.valor_total) || 0), 0));
  }

  // ---------- Edição ----------
  async function salvarCampo(el) {
    const tr = el.closest('tr[data-id]');
    const id = Number(tr.dataset.id);
    const item = dados.itens.find((x) => x.id === id);
    const campo = el.dataset.campo;
    let valor = el.value;

    if (['quantidade', 'frequencia', 'valor_unitario'].includes(campo)) {
      valor = lerNumero(valor);
      if (valor == null) valor = campo === 'frequencia' ? 1 : 0;
      if (Number.isNaN(valor) || valor < 0 || (campo === 'frequencia' && valor === 0)) {
        tr.classList.add('erro-linha');
        mostrar(Number.isNaN(valor) ? 'Use só números (ex.: 1.234,50).' : valor < 0 ? 'O valor não pode ser negativo.' : 'A frequência precisa ser maior que zero.', 'erro');
        el.value = campo === 'valor_unitario' ? dinBr(item[campo]) : numBr(campo === 'quantidade' ? item.quantidade_final : item[campo]);
        return;
      }
    } else if (campo === 'responsavel_id') {
      valor = valor === '' ? null : valor;
    } else if (campo === 'descritivo' || campo === 'fornecedor_nome') {
      valor = valor.trim() || null;
    }
    const antes = campo === 'quantidade' ? Number(item.quantidade) : item[campo];
    if (antes === valor || (typeof antes === 'string' && antes === String(valor)) || (antes == null && valor == null)) return;
    if (['quantidade', 'frequencia', 'valor_unitario'].includes(campo) && Number(antes) === valor) return;

    tr.classList.add('salvando'); tr.classList.remove('erro-linha');
    try {
      const nova = await acoes.salvar(id, { [campo]: valor });
      Object.assign(item, nova);
      tr.querySelector('[data-total]').innerHTML = `<b>${brl.format(Number(item.valor_total) || 0)}</b>`;
      if (el.tagName === 'SELECT' && campo.startsWith('status_')) el.className = `cel st-${valor}`;
      if (campo === 'fornecedor_nome') {
        el.value = item.fornecedor_nome ?? '';
        el.closest('.forn').querySelector('.sem-cad')?.remove();
        if (item.fornecedor_sem_cadastro) el.insertAdjacentHTML('beforebegin', seloForn(item));
      }
      if (el.tagName === 'INPUT' && el.classList.contains('num')) el.value = campo === 'valor_unitario' ? dinBr(item.valor_unitario) : numBr(campo === 'quantidade' ? item.quantidade_final : item[campo]);
      atualizarTotais();
      aviso.hidden = true;
    } catch (e) {
      console.error(e);
      tr.classList.add('erro-linha');
      mostrar(`Não foi possível salvar ${item.item_nome}.`, 'erro');
    } finally {
      tr.classList.remove('salvando');
    }
  }

  boxTabela.addEventListener('change', (e) => { if (e.target.dataset.campo) salvarCampo(e.target); });
  boxTabela.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const campo = e.target.dataset.campo;
    let tr = e.target.closest('tr').nextElementSibling;
    while (tr && !tr.querySelector(`input[data-campo="${campo}"]`)) tr = tr.nextElementSibling;
    if (tr) { const prox = tr.querySelector(`input[data-campo="${campo}"]`); prox.focus(); prox.select(); }
    else e.target.blur();
  });
  boxTabela.addEventListener('focusin', (e) => { if (e.target.matches('input.cel')) e.target.select(); });
  boxTabela.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-remover]');
    if (!b) return;
    const id = Number(b.closest('tr').dataset.id);
    const item = dados.itens.find((x) => x.id === id);
    if (!confirm(`Tirar "${item.item_nome}" da planilha?\n\nO item é arquivado (não é apagado): se for adicionado de novo pelo catálogo, volta com os dados que tinha.`)) return;
    try {
      await acoes.remover(id);
      dados.itens = dados.itens.filter((x) => x.id !== id);
      desenharFiltros(); desenharTabela();
      mostrar(`"${item.item_nome}" saiu da planilha.`);
    } catch (err) { console.error(err); mostrar('Não foi possível tirar o item da planilha.', 'erro'); }
  });

  desenharFiltros();
  desenharTabela();
  return { mostrar };
}
