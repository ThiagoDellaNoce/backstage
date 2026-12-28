// Planilha de trabalho: tabela por categoria, editável como Excel (sem acesso ao banco).
import { esc, brl, numBr, dinBr, lerNumero, MEMORIAS, MEMORIA_COM_VALOR, STATUS_ETAPA, SITUACAO, LIMITE_CONTRATO, FECHADO, quandoFoi, quandoCompleto } from './util.js';
import { arrastarComToque } from './arrastar-toque.js';
import { htmlAbas } from './layout.js';
import { pode } from './permissoes.js';
import { abrirJanela } from './janela.js';
import { MEMORIAS_PRONTAS } from './memoria-config.js';
import { ICONE, ABERTOS, faixa, janelaPonto } from './pontos-comum.js';

/** O que pode ser editado na linha, conforme a memória do item e a situação. */
export function editaveis(item, admin) {
  const mem = (item.tipo_memoria && item.tipo_memoria !== 'nenhuma') || item.tem_dias;   // tem_dias: quantidade vem da aba Mão de obra
  const memValor = MEMORIA_COM_VALOR.has(item.tipo_memoria);
  const travado = FECHADO.has(item.situacao) && !admin; // aprovado/contratado/pagamento solicitado: só gestor/planejamento mexem no valor
  const qtd = pode('item.quantidade');
  return { quantidade: !mem && !travado && qtd, frequencia: !memValor && !item.tem_dias && !travado && qtd, valor_unitario: !memValor && !travado && qtd, situacao: !travado, remover: !travado };
}

/** Soma que vale para os totais: cancelado não soma em lugar nenhum. */
export const valorQueConta = (i) => (i.situacao === 'cancelado' ? 0 : Number(i.valor_total) || 0);

/** Precisa de contrato formalizado? Evento com "Exigir contratos?" marcado (migration 34), item acima do limite, não cancelado nem sem valor. */
export const precisaContrato = (i, evento) => evento?.exige_contratos !== false
  && !['cancelado', 'sem_valor'].includes(i.situacao) && Number(i.valor_total) > LIMITE_CONTRATO;

/** Agrupa as linhas por categoria, na ordem das categorias, com subtotal. */
export function agrupar(itens) {
  const m = new Map();
  for (const i of itens) {
    if (!m.has(i.categoria_id)) m.set(i.categoria_id, { id: i.categoria_id, nome: i.categoria_nome, ordem: i.categoria_ordem, itens: [], total: 0 });
    const g = m.get(i.categoria_id);
    g.itens.push(i);
    g.total += valorQueConta(i);
  }
  const grupos = [...m.values()].sort((a, b) => a.ordem - b.ordem);
  // ordem 0 = ainda não ordenado à mão (ex.: item recém-adicionado): fica no fim da categoria, por nome
  const ord = (i) => i.ordem || Number.MAX_SAFE_INTEGER;
  for (const g of grupos) g.itens.sort((a, b) => ord(a) - ord(b) || a.item_nome.localeCompare(b.item_nome));
  return grupos;
}

// Atalhos de filtro por situação
const FILTROS_SIT = [
  { id: 'sem_valor', nome: 'Sem valor' },
  { id: 'estimado', nome: 'Para negociar' },
  { id: 'orcado', nome: 'Esperando aprovação' },
  { id: 'aprovado', nome: 'Aprovados' },
  { id: 'contratado', nome: 'Contratados' },
  { id: 'pagamento_solicitado', nome: 'Pagamento solicitado' },
  { id: 'concluido', nome: 'Concluídos' },
  { id: 'cancelado', nome: 'Cancelados' },
];

/**
 * @param dados { evento, abas, itens (v_planilha), categorias, fornecedores, usuarios }
 * @param acoes { salvar(id, campos) → Promise<linha v_planilha>, remover(id) → Promise }
 */
export function desenharPlanilha(main, usuario, dados, acoes) {
  const { evento } = dados;
  const admin = !!usuario.admin;
  const filtro = { cat: '', sit: new Set(), q: '' };   // sit: várias situações ao mesmo tempo · q: busca por nome (sem acento)
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const opcoes = (lista, sel, vazio = '—') => `<option value="">${vazio}</option>` +
    lista.map((x) => `<option value="${x.id}"${String(x.id) === String(sel ?? '') ? ' selected' : ''}>${esc(x.nome)}</option>`).join('');
  const opcoesStatus = (sel) => Object.entries(STATUS_ETAPA).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v.nome}</option>`).join('');
  const opcoesSituacao = (sel) => Object.entries(SITUACAO).map(([k, v]) =>
    `<option value="${k}"${k === sel ? ' selected' : ''}${FECHADO.has(k) && !admin && !FECHADO.has(sel) ? ' disabled' : ''}>${v.nome}${k === 'aprovado' && !admin ? ' (gestor)' : ''}</option>`).join('');

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
        <h1>${esc(evento.nome)}</h1>
        <div class="muted ultima-geral" id="ultima-geral" data-pode="alteracoes"></div>
      </div>
      <div class="lado">
        <a data-pode="conferencia" class="btn btn-ghost" aria-disabled="true" title="Conferência em campo: em breve">Conferência</a>
        <a data-pode="exportar" class="btn btn-ghost" aria-disabled="true" title="Exportar para Google Sheets: em breve">Exportar p/ Sheets</a>
        <a data-pode="item.adicionar" class="btn btn-primary" href="adicionar-itens.html?id=${evento.id}">+ Item do catálogo</a>
      </div>
    </div>
    <div id="aviso" class="msg" role="status" hidden></div>
    ${htmlAbas(evento, dados.abas, 'planilha')}
    <div class="filtros-pl">
      <input id="busca-pl" type="search" placeholder="Buscar item, descritivo ou fornecedor…" aria-label="Filtrar itens por nome"
        title="Procura no nome do item, no descritivo e no fornecedor">
      <div id="filtros"></div>
    </div>
    <section class="box" style="padding:8px">
      <div class="tw congela" id="tabela"></div>
    </section>
    <datalist id="lista-fornecedores">${dados.fornecedores.map((f) => `<option value="${esc(f.nome)}"></option>`).join('')}</datalist>
    <div class="muted" style="font-size:12px;line-height:1.6">
      Clique numa célula para editar; Enter desce para a linha de baixo. Itens com memória de cálculo recebem a quantidade${pode('valores') ? ' (e, nas memórias com R$, o valor)' : ''} da própria memória.<br>
      Situação: <span class="leg sit-estimado">Estimado · liberado para negociar</span> <span class="leg sit-orcado">Orçado · esperando aprovação</span>
      <span class="leg sit-aprovado">Aprovado · fechado (só gestor/planejamento aprovam e alteram)</span> <span class="leg sit-cancelado">Cancelado · não soma</span>
    </div>`;

  const aviso = main.querySelector('#aviso');
  const mostrar = (texto, tipo = 'info') => { aviso.className = `msg msg-${tipo}`; aviso.textContent = texto; aviso.hidden = false; };
  const boxFiltros = main.querySelector('#filtros'), boxTabela = main.querySelector('#tabela');

  // Filtros numa linha: busca · categoria (lista) · situação (menu com caixinhas) · limpar
  let sitAberto = false;
  function desenharFiltros() {
    const cats = dados.categorias.filter((c) => dados.itens.some((i) => i.categoria_id === c.id));
    const nCat = (id) => dados.itens.filter((i) => i.categoria_id === id).length;
    const marcadas = FILTROS_SIT.filter((f) => filtro.sit.has(f.id));
    const rotSit = !marcadas.length ? 'todas' : marcadas.length === 1 ? marcadas[0].nome : `${marcadas[0].nome} +${marcadas.length - 1}`;
    const ativo = filtro.cat || filtro.sit.size || filtro.q.trim();
    const n = visiveis().length;
    boxFiltros.innerHTML = `
      <select data-f-cat aria-label="Categoria" class="${filtro.cat ? 'on' : ''}">
        <option value="">Todas as categorias</option>
        ${cats.map((c) => `<option value="${c.id}"${String(filtro.cat) === String(c.id) ? ' selected' : ''}>${esc(c.nome)} (${nCat(c.id)})</option>`).join('')}
      </select>
      <div class="f-sit">
        <button type="button" class="f-sit-btn${filtro.sit.size ? ' on' : ''}" data-f-sit aria-haspopup="true" aria-expanded="${sitAberto}">Situação: <b>${esc(rotSit)}</b> <span aria-hidden="true">▾</span></button>
        <div class="f-sit-menu" role="group" aria-label="Situação"${sitAberto ? '' : ' hidden'}>
          ${FILTROS_SIT.map((f) => {
            const k = dados.itens.filter((i) => i.situacao === f.id).length;
            return `<label class="sit-${f.id}${k ? '' : ' vazio'}"><input type="checkbox" data-sit="${f.id}"${filtro.sit.has(f.id) ? ' checked' : ''}><i class="pt"></i>${f.nome}<span class="muted">${k}</span></label>`;
          }).join('')}
          ${filtro.sit.size ? '<button type="button" class="btn-link" data-sit-limpar>Todas as situações</button>' : ''}
        </div>
      </div>
      ${ativo ? `<span class="muted f-conta">${n} de ${dados.itens.length} itens</span><button type="button" class="btn-link" data-f-limpar>Limpar filtros</button>` : ''}`;
  }
  boxFiltros.addEventListener('change', (e) => {
    if (e.target.matches('[data-f-cat]')) { filtro.cat = e.target.value; desenharFiltros(); desenharTabela(); return; }
    const c = e.target.closest('[data-sit]');
    if (c) { if (c.checked) filtro.sit.add(c.dataset.sit); else filtro.sit.delete(c.dataset.sit); desenharFiltros(); desenharTabela(); }
  });
  boxFiltros.addEventListener('click', (e) => {
    if (e.target.closest('[data-f-sit]')) { sitAberto = !sitAberto; desenharFiltros(); return; }
    if (e.target.closest('[data-sit-limpar]')) { filtro.sit.clear(); desenharFiltros(); desenharTabela(); return; }
    if (e.target.closest('[data-f-limpar]')) {
      filtro.cat = ''; filtro.sit.clear(); filtro.q = ''; sitAberto = false;
      main.querySelector('#busca-pl').value = '';
      desenharFiltros(); desenharTabela();
    }
  });
  document.addEventListener('click', (e) => { if (sitAberto && !e.target.closest('.f-sit')) { sitAberto = false; desenharFiltros(); } });
  document.addEventListener('keydown', (e) => { if (sitAberto && e.key === 'Escape') { sitAberto = false; desenharFiltros(); } });

  // ---------- Última alteração (por item e geral) ----------
  const alteracoes = dados.alteracoes || new Map();
  const nomeUsu = (id) => (id ? dados.nomes?.get(id) || dados.usuarios.find((u) => u.id === id)?.nome || '' : '');
  function celAlterado(i) {
    const a = alteracoes.get(i.id);
    if (!a) return '<td class="w-alt muted" data-pode="alteracoes">—</td>';
    const quem = nomeUsu(a.por);
    return `<td class="w-alt" data-pode="alteracoes" title="Última alteração: ${esc(quandoCompleto(a.em))}${quem ? ` por ${esc(quem)}` : ''}">${esc(quandoFoi(a.em))}${quem ? `<small>${esc(quem.split(' ')[0])}</small>` : ''}</td>`;
  }
  function desenharUltimaGeral() {
    const el = main.querySelector('#ultima-geral');
    let max = null, idMax = null;
    for (const [id, a] of alteracoes) if (!max || a.em > max.em) { max = a; idMax = id; }
    if (!max) { el.textContent = ''; return; }
    const quem = nomeUsu(max.por);
    const item = dados.itens.find((x) => x.id === idMax);
    el.innerHTML = `Última atualização: <b title="${esc(quandoCompleto(max.em))}">${esc(quandoFoi(max.em))}</b>${quem ? ` por ${esc(quem)}` : ''}` +
      (item ? ` · ${esc(item.item_nome)}` : ' · item tirado da planilha');
  }
  /** Registra na tela uma alteração feita agora por quem está logado (o banco grava o mesmo). */
  function marcarAlterado(id) {
    alteracoes.set(id, { em: new Date().toISOString(), por: usuario.id });
    desenharUltimaGeral();
  }

  // ---------- Seleção de linhas: soma no fim da barra de abas ----------
  const sel = new Set();   // ids selecionados (continua valendo com filtro; some se o item sair da planilha)
  let ultimoSel = null;    // para Shift+clique selecionar um intervalo
  const recolhidas = new Set();   // categorias recolhidas (ao abrir a tela, todas expandidas)
  const oculta = (i) => (recolhidas.has(i.categoria_id) ? ' hidden' : '');
  const caixaSel = (i) => `<input type="checkbox" class="sel" data-sel="${i.id}"${sel.has(i.id) ? ' checked' : ''} title="Selecionar para somar (Shift+clique seleciona um intervalo)" aria-label="Selecionar ${esc(i.item_nome)}">`;
  main.querySelector('nav.abas')?.insertAdjacentHTML('beforeend', '<div class="soma-sel" id="soma-sel" role="status" hidden></div>');
  function atualizarSelecao() {
    for (const id of [...sel]) if (!dados.itens.some((x) => x.id === id)) sel.delete(id);
    const itens = dados.itens.filter((x) => sel.has(x.id));
    const box = main.querySelector('#soma-sel');
    if (box) {
      box.hidden = !itens.length;
      const total = itens.reduce((t, x) => t + valorQueConta(x), 0);
      const canc = itens.filter((x) => x.situacao === 'cancelado').length;
      box.innerHTML = itens.length ? `<span>${itens.length} ${itens.length === 1 ? 'selecionado' : 'selecionados'}</span><b><span data-pode="valores">${brl.format(total)}</span></b>${canc ? `<span class="muted" title="Cancelados não somam">· ${canc} cancelado${canc > 1 ? 's' : ''}</span>` : ''}<button type="button" class="btn-link" data-limpar-sel>Limpar</button>` : '';
    }
    for (const tr of boxTabela.querySelectorAll('tr[data-id]')) {
      const on = sel.has(Number(tr.dataset.id));
      tr.classList.toggle('selecionada', on);
      const c = tr.querySelector('[data-sel]'); if (c) c.checked = on;
    }
    for (const c of boxTabela.querySelectorAll('[data-sel-cat]')) {
      const ids = [...boxTabela.querySelectorAll(`tr[data-cat-item="${c.dataset.selCat}"]`)].map((tr) => Number(tr.dataset.id));
      const n = ids.filter((id) => sel.has(id)).length;
      c.checked = ids.length > 0 && n === ids.length; c.indeterminate = n > 0 && n < ids.length;
    }
  }
  main.querySelector('#soma-sel')?.addEventListener('click', (e) => { if (e.target.closest('[data-limpar-sel]')) { sel.clear(); atualizarSelecao(); } });
  boxTabela.addEventListener('click', (e) => {
    const c = e.target.closest('[data-sel]');
    if (c) {
      const id = Number(c.dataset.sel);
      if (e.shiftKey && ultimoSel != null) {   // intervalo, na ordem da tela
        const ids = [...boxTabela.querySelectorAll('tr[data-id]:not([hidden])')].map((tr) => Number(tr.dataset.id));
        const [a, b] = [ids.indexOf(ultimoSel), ids.indexOf(id)].sort((x, y) => x - y);
        if (a >= 0) ids.slice(a, b + 1).forEach((x) => (c.checked ? sel.add(x) : sel.delete(x)));
      }
      if (c.checked) sel.add(id); else sel.delete(id);
      ultimoSel = id;
      atualizarSelecao();
      return;
    }
    // Recolher/expandir: clique na linha da categoria (menos na caixinha)
    const cat = e.target.closest('tr.cat');
    if (cat && !e.target.closest('[data-sel-cat]')) {
      const id = Number(cat.dataset.cat);
      const fechar = !recolhidas.has(id);
      if (fechar) recolhidas.add(id); else recolhidas.delete(id);
      cat.classList.toggle('recolhida', fechar);
      cat.querySelector('[data-toggle-cat]')?.setAttribute('aria-expanded', String(!fechar));
      boxTabela.querySelectorAll(`tr[data-cat-item="${id}"]`).forEach((tr) => { tr.hidden = fechar; });
      return;
    }
    const cc = e.target.closest('[data-sel-cat]');
    if (cc) {
      boxTabela.querySelectorAll(`tr[data-cat-item="${cc.dataset.selCat}"]`).forEach((tr) => (cc.checked ? sel.add(Number(tr.dataset.id)) : sel.delete(Number(tr.dataset.id))));
      atualizarSelecao();
    }
  });

  const seloForn = (i) => (i.fornecedor_sem_cadastro
    ? '<span class="sem-cad" title="Fornecedor sem cadastro: pode seguir assim e cadastrar depois">⚠</span>' : '');

  function celNum(i, campo, ed) {
    const v = campo === 'quantidade' ? i.quantidade_final : i[campo];
    const mostra = campo === 'valor_unitario' ? (Number(v) ? dinBr(v) : '') : numBr(v);
    if (!ed[campo]) {
      const mem = MEMORIA_COM_VALOR.has(i.tipo_memoria) || (campo === 'quantidade' && i.tipo_memoria !== 'nenhuma');
      const porque = i.tem_dias && campo !== 'valor_unitario' ? 'Vem da aba Mão de obra (soma dos dias)' : mem ? `Vem da memória ${MEMORIAS[i.tipo_memoria]}` : !pode('item.quantidade') ? 'Só produtores e gestão alteram' : 'Item aprovado: só gestor e planejamento alteram';
      const txt = campo === 'valor_unitario' && MEMORIA_COM_VALOR.has(i.tipo_memoria) ? '—' : mostra;
      return `<span class="cel-fixa" title="${esc(porque)}">${txt}</span>`;
    }
    const faltaQtd = campo === 'quantidade' && !Number(i.quantidade_final) && Number(i.valor_unitario) > 0;
    const input = `<input class="cel num" data-campo="${campo}" inputmode="decimal" value="${esc(mostra)}" aria-label="${campo}">`;
    return faltaQtd ? `<div class="falta-qtd" title="Falta a quantidade: o total fica zero">⚠${input}</div>` : input;
  }

  function seloSituacao(i) {
    if (i.situacao === 'estimado') return '<span class="selo-sit sit-estimado" title="Liberado para negociar">Negociar</span>';
    if (i.situacao === 'orcado') {
      return admin ? '<button type="button" class="selo-sit sit-orcado btn-aprovar" data-aprovar title="Aprovar o valor negociado">✓ Aprovar</button>'
        : '<span class="selo-sit sit-orcado" title="Esperando aprovação do gestor/planejamento">Aguardando aprovação</span>';
    }
    if (i.situacao === 'aprovado') return '<span class="selo-sit sit-aprovado">Aprovado</span>';
    if (i.situacao === 'contratado') return '<span class="selo-sit sit-contratado">Contratado</span>';
    if (i.situacao === 'pagamento_solicitado') return '<span class="selo-sit sit-pagamento_solicitado">Pagamento solicitado</span>';
    if (i.situacao === 'concluido') return '<span class="selo-sit sit-concluido">✓ Concluído</span>';
    return '';
  }

  // Botão ☠ do ponto de atenção: mostra quantos estão abertos no item, na cor da maior prioridade
  const pontosDoItem = (id) => (dados.pontos || []).filter((p) => p.planilha_item_id === id && ABERTOS.has(p.status));
  function botaoPonto(i) {
    const ps = pontosDoItem(i.id);
    const max = ps.reduce((m, p) => Math.max(m, p.prioridade), -1);
    return `<button type="button" data-pode="ponto.pelo-item" class="btn-ponto${ps.length ? ` tem prio-${faixa(max).id}` : ''}" data-ponto
      title="${ps.length ? `${ps.length} ${ps.length === 1 ? 'ponto de atenção aberto' : 'pontos de atenção abertos'} (maior prioridade ${max}) · clique para levantar outro` : 'Levantar ponto de atenção'}"
      aria-label="Ponto de atenção em ${esc(i.item_nome)}">${ICONE}${ps.length ? `<small>${ps.length}</small>` : ''}</button>`;
  }

  /** Custo do artista: só se vê aqui; edita na aba Artístico (a memória dele). */
  function linhaArtistico(i) {
    const fixa = (txt) => `<span class="cel-fixa" title="Edite na aba Artístico">${txt}</span>`;
    const resp = dados.usuarios.find((u) => u.id === i.responsavel_id)?.nome || 'Planejamento';
    const sit = i.situacao === 'cancelado' ? 'Não necessário' : SITUACAO[i.situacao]?.nome || '';
    return `<tr data-id="${i.id}" data-cat-item="${i.categoria_id}" class="sit-${i.situacao} art-item${sel.has(i.id) ? ' selecionada' : ''}"${oculta(i)}>
      <td>${caixaSel(i)}<span class="alca" data-pode="item.adicionar" title="Arraste para mudar a ordem" aria-hidden="true">⋮⋮</span><b>${esc(i.item_nome)}</b>
        <a class="selo-mem" href="artistico.html?id=${evento.id}&at=${i.atracao_id}" title="Custo do artista: edite na aba Artístico">♪ Artístico ↗</a>
        ${seloSituacao(i).replace(/<button[^>]*>✓ Aprovar<\/button>/, '<span class="selo-sit sit-orcado">Aguardando aprovação</span>')}</td>
      <td class="w-desc">${fixa(esc(i.descritivo || '—')).replace('cel-fixa"', 'cel-fixa" style="text-align:left"')}</td>
      <td class="w-forn">${fixa(esc(i.fornecedor_nome || '—')).replace('cel-fixa"', 'cel-fixa" style="text-align:left"')}</td>
      <td class="w-num num">${fixa(numBr(i.quantidade_final))}</td>
      <td class="w-num num">${fixa(numBr(i.frequencia))}</td>
      <td>${esc(i.unidade || '')}</td>
      <td class="w-num num" data-pode="valores">${fixa(Number(i.valor_unitario) ? dinBr(i.valor_unitario) : '')}</td>
      <td class="num" data-total data-pode="valores"><b>${brl.format(Number(i.valor_total) || 0)}</b></td>
      <td class="w-st">${fixa(esc(sit)).replace('cel-fixa"', 'cel-fixa" style="text-align:left"')}</td>
      <td class="w-st">${fixa(STATUS_ETAPA[i.status_producao]?.nome || '').replace('cel-fixa"', 'cel-fixa" style="text-align:left"')}</td>
      <td class="w-resp">${fixa(esc(resp)).replace('cel-fixa"', 'cel-fixa" style="text-align:left" title="Produtor de logística do evento (sem ele: Planejamento)"').replace(' title="Edite na aba Artístico"', '')}</td>
      ${celAlterado(i)}
      <td class="w-acoes">${botaoPonto(i)}</td>
    </tr>`;
  }

  function linha(i) {
    if (i.atracao_id) return linhaArtistico(i);
    const ed = editaveis(i, admin);
    const mem = i.tipo_memoria && i.tipo_memoria !== 'nenhuma';
    const estimativa = i.situacao !== 'estimado' && i.valor_estimado != null && Number(i.valor_estimado) !== Number(i.valor_total)
      ? ` title="Estimado: ${brl.format(Number(i.valor_estimado))}"` : '';
    return `<tr data-id="${i.id}" data-cat-item="${i.categoria_id}" class="sit-${i.situacao}${sel.has(i.id) ? ' selecionada' : ''}"${oculta(i)}>
      <td>${caixaSel(i)}<span class="alca" data-pode="item.adicionar" title="Arraste para mudar a ordem" aria-hidden="true">⋮⋮</span><a class="nome-item" href="item.html?id=${evento.id}&item=${i.id}" title="Abrir o detalhe do item"><b>${esc(i.item_nome)}</b></a>${mem ? (MEMORIAS_PRONTAS.has(i.tipo_memoria)
          ? `<a class="selo-mem" href="memoria.html?id=${evento.id}&tipo=${i.tipo_memoria}&item=${i.id}" title="Abrir a memória de cálculo">▸ ${esc(MEMORIAS[i.tipo_memoria])}</a>`
          : `<span class="selo-mem" title="Quantidade${MEMORIA_COM_VALOR.has(i.tipo_memoria) ? ' e valor vêm' : ' vem'} da memória de cálculo (tela em breve)">▸ ${esc(MEMORIAS[i.tipo_memoria])}</span>`) : ''}
        ${i.mao_obra && dados.ativos?.includes('mao_de_obra') ? `<a class="selo-mem" href="mao-de-obra.html?id=${evento.id}" title="Pessoas por dia, por fornecedor">▸ Mão de obra</a>` : ''}
        ${seloSituacao(i)}
        ${!precisaContrato(i, evento) || !pode('contratos') ? '' : dados.comContrato?.has(i.id)
          ? '<div class="alerta-contrato contrato-ok" title="Contrato assinado anexado no detalhe do item">📄 Contrato anexado</div>'
          : `<div class="alerta-contrato" title="Acima de ${brl.format(LIMITE_CONTRATO)}: precisa de contrato formalizado">📄 Precisa de contrato ·
          <a href="item.html?id=${evento.id}&item=${i.id}#anexos">Subir assinado</a></div>`}</td>
      <td class="w-desc"><input class="cel" data-campo="descritivo" value="${esc(i.descritivo ?? '')}" placeholder="—" aria-label="Descritivo"></td>
      <td class="w-forn"><div class="forn">${seloForn(i)}<input class="cel" data-campo="fornecedor_nome" list="lista-fornecedores" value="${esc(i.fornecedor_nome ?? '')}" placeholder="—" aria-label="Fornecedor"></div></td>
      <td class="w-num num">${celNum(i, 'quantidade', ed)}</td>
      <td class="w-num num">${celNum(i, 'frequencia', ed)}</td>
      <td>${esc(i.unidade || '')}</td>
      <td class="w-num num" data-pode="valores">${celNum(i, 'valor_unitario', ed)}</td>
      <td class="num" data-total data-pode="valores"${estimativa}><b>${brl.format(Number(i.valor_total) || 0)}</b>${estimativa ? '<span class="est">ⓘ</span>' : ''}</td>
      <td class="w-st"><select class="cel sel-sit sit-${i.situacao}" data-campo="situacao" aria-label="Situação"${ed.situacao ? '' : ' disabled title="Item aprovado: só gestor e planejamento alteram"'}>${opcoesSituacao(i.situacao)}</select></td>
      <td class="w-st"><select class="cel st-${i.status_producao}" data-campo="status_producao" aria-label="Produção">${opcoesStatus(i.status_producao)}</select></td>
      <td class="w-resp"><select class="cel" data-campo="responsavel_id" aria-label="Responsável">${opcoes(dados.usuarios, i.responsavel_id)}</select></td>
      ${celAlterado(i)}
      <td class="w-acoes">${botaoPonto(i)}<button type="button" class="btn-x btn-dup" data-pode="item.adicionar" data-duplicar title="Duplicar: outra linha do mesmo item (ex.: 2ª parcela)" aria-label="Duplicar ${esc(i.item_nome)}">⧉</button>${ed.remover ? `<button type="button" class="btn-x" data-pode="item.tirar" data-remover title="Tirar da planilha" aria-label="Tirar ${esc(i.item_nome)} da planilha">×</button>` : ''}</td>
    </tr>`;
  }

  function visiveis() {
    const q = semAcento(filtro.q.trim());
    return dados.itens.filter((i) => (!filtro.cat || String(i.categoria_id) === String(filtro.cat)) && (!filtro.sit.size || filtro.sit.has(i.situacao))
      && (!q || semAcento(`${i.item_nome} ${i.descritivo || ''} ${i.fornecedor_nome || ''}`).includes(q)));
  }

  function desenharTabela() {
    if (!dados.itens.length) {
      boxTabela.innerHTML = `<div class="vazio" style="padding:16px">A planilha ainda não tem itens. <a data-pode="item.adicionar" href="adicionar-itens.html?id=${evento.id}">+ Adicionar itens do catálogo</a></div>`;
      return;
    }
    const grupos = agrupar(visiveis());
    const nAntes = pode('valores') ? 7 : 6, nDepois = pode('alteracoes') ? 5 : 4;   // colspans: colunas de valor e "Alterado" somem para quem não vê
    boxTabela.innerHTML = `<table class="planilha">
      <thead><tr><th>Item</th><th>Descritivo</th><th>Fornecedor</th><th class="num">Qtd</th><th class="num">Freq.</th><th>Und</th>
        <th class="num" data-pode="valores">V. unit.</th><th class="num" data-pode="valores">V. total</th><th>Situação</th><th>Produção</th><th>Resp.</th><th data-pode="alteracoes" title="Última alteração do item (inclui a memória de cálculo)">Alterado</th><th></th></tr></thead>
      <tbody>${grupos.length ? grupos.map((g) => `
        <tr class="cat${recolhidas.has(g.id) ? ' recolhida' : ''}" data-cat="${g.id}"><td colspan="${nAntes}"><input type="checkbox" class="sel" data-sel-cat="${g.id}" title="Selecionar os itens desta categoria" aria-label="Selecionar os itens de ${esc(g.nome)}"><button type="button" class="cat-toggle" data-toggle-cat="${g.id}" aria-expanded="${!recolhidas.has(g.id)}" title="Recolher ou expandir a categoria"><span class="seta" aria-hidden="true">▾</span>${esc(g.nome.toUpperCase())} <span class="cat-n">· ${g.itens.length} ${g.itens.length === 1 ? 'item' : 'itens'}</span></button></td><td class="num" data-pode="valores"><span class="sub"></span></td><td colspan="${nDepois}"></td></tr>
        ${g.itens.map(linha).join('')}`).join('') : '<tr><td colspan="13" class="vazio">Nenhum item com esses filtros.</td></tr>'}
        <tr class="total" data-pode="valores"><td colspan="${nAntes}">TOTAL ${filtro.cat || filtro.sit.size || filtro.q.trim() ? '(filtrado)' : 'DO EVENTO'} <span class="muted" style="font-weight:400">· cancelados não somam</span></td>
          <td class="num" id="total"></td><td colspan="${nDepois}"></td></tr>
      </tbody></table>`;
    atualizarTotais();
  }

  function atualizarTotais() {
    for (const g of agrupar(visiveis())) {
      const s = boxTabela.querySelector(`tr.cat[data-cat="${g.id}"] .sub`);
      if (s) s.textContent = brl.format(g.total);
    }
    const t = boxTabela.querySelector('#total');
    if (t) t.textContent = brl.format(visiveis().reduce((s, i) => s + valorQueConta(i), 0));
    atualizarSelecao();
  }

  /** Redesenha uma linha mantendo o foco onde estava. */
  function redesenharLinha(item) {
    const tr = boxTabela.querySelector(`tr[data-id="${item.id}"]`);
    if (!tr) return;
    const foco = tr.contains(document.activeElement) ? document.activeElement.dataset.campo : null;
    tr.outerHTML = linha(item);
    if (foco) boxTabela.querySelector(`tr[data-id="${item.id}"] [data-campo="${foco}"]`)?.focus();
  }

  // ---------- Edição ----------
  async function salvar(item, campos) {
    const nova = await acoes.salvar(item.id, campos);
    Object.assign(item, nova);
    // Item sem valor que ganhou valor vira "Estimado" (liberado para negociar)
    if (item.situacao === 'sem_valor' && Number(item.valor_total) > 0 && !('situacao' in campos)) {
      Object.assign(item, await acoes.salvar(item.id, { situacao: 'estimado' }));
    }
  }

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
    if (antes === valor || (antes == null && valor == null)) return;
    if (['quantidade', 'frequencia', 'valor_unitario'].includes(campo) && Number(antes) === valor) return;

    tr.classList.add('salvando'); tr.classList.remove('erro-linha');
    try {
      await salvar(item, { [campo]: valor });
      marcarAlterado(item.id);
      aviso.hidden = true;
    } catch (e) {
      console.error(e);
      mostrar(`Não foi possível salvar ${item.item_nome}. ${e?.message || ''}`.trim(), 'erro');
    }
    redesenharLinha(item);
    atualizarTotais();
    desenharFiltros();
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
    const bp = e.target.closest('[data-ponto]');
    if (bp) {
      const item = dados.itens.find((x) => x.id === Number(bp.closest('tr').dataset.id));
      const r = await janelaPonto(null, { itemNome: item.item_nome, abertos: pontosDoItem(item.id), linkAba: `pontos.html?id=${evento.id}&item=${item.id}` });
      if (!r) return;
      try {
        const p = await acoes.criarPonto({ evento_id: evento.id, planilha_item_id: item.id, ...r });
        (dados.pontos ||= []).push(p);
        redesenharLinha(item);
        mostrar(`${ICONE} Ponto de atenção levantado em "${item.item_nome}" (prioridade ${p.prioridade}).`);
      } catch (err) { console.error(err); mostrar(`Não foi possível levantar o ponto. ${err?.message || ''}`.trim(), 'erro'); }
      return;
    }
    const bd = e.target.closest('[data-duplicar]');
    if (bd) { duplicar(dados.itens.find((x) => x.id === Number(bd.closest('tr').dataset.id))); return; }
    const ap = e.target.closest('[data-aprovar]');
    if (ap) {
      const item = dados.itens.find((x) => x.id === Number(ap.closest('tr').dataset.id));
      ap.disabled = true;
      try { await salvar(item, { situacao: 'aprovado' }); marcarAlterado(item.id); mostrar(`"${item.item_nome}" aprovado: ${brl.format(Number(item.valor_total) || 0)}.`); }
      catch (err) { console.error(err); mostrar(`Não foi possível aprovar. ${err?.message || ''}`.trim(), 'erro'); }
      redesenharLinha(item); atualizarTotais(); desenharFiltros();
      return;
    }
    const b = e.target.closest('[data-remover]');
    if (!b) return;
    const id = Number(b.closest('tr').dataset.id);
    const item = dados.itens.find((x) => x.id === id);
    if (!confirm(`Tirar "${item.item_nome}" da planilha?\n\nO item é arquivado (não é apagado): se for adicionado de novo pelo catálogo, volta com os dados que tinha.`)) return;
    try {
      await acoes.remover(id);
      marcarAlterado(id);
      dados.itens = dados.itens.filter((x) => x.id !== id);
      desenharFiltros(); desenharTabela();
      mostrar(`"${item.item_nome}" saiu da planilha.`);
    } catch (err) { console.error(err); mostrar(`Não foi possível tirar o item da planilha. ${err?.message || ''}`.trim(), 'erro'); }
  });

  // ---------- Duplicar: mesmo item do catálogo em mais de uma linha (ex.: parcelas) ----------
  function janelaDuplicar(item) {
    const mem = item.tipo_memoria && item.tipo_memoria !== 'nenhuma';
    return abrirJanela({
      titulo: `Duplicar ${item.item_nome}`,
      rodape: '<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>Duplicar</button>',
    }, (corpo, fechar, dlg) => {
      corpo.innerHTML = `<p class="muted" style="margin-top:0">Cria outra linha de <b>${esc(item.item_nome)}</b> logo abaixo desta, com situação e tarefas próprias. Use o descritivo para diferenciar as duas.</p>
        <div class="form-grid">
          <div class="campo largo"><label for="d-atual">Descritivo desta linha</label><input id="d-atual" value="${esc(item.descritivo ?? '')}" placeholder="ex.: 1ª parcela"></div>
          <div class="campo largo"><label for="d-nova">Descritivo da nova linha</label><input id="d-nova" placeholder="ex.: 2ª parcela"></div>
          <label class="campo largo" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="d-copiar" checked>
            Copiar fornecedor, responsável, unidade${mem ? '' : ', quantidade'} e valores${mem ? ' <span class="muted">(as linhas da memória não são copiadas)</span>' : ''}</label>
        </div>`;
      corpo.querySelector('#d-nova').focus();
      corpo.addEventListener('keydown', (e) => { if (e.key === 'Enter') dlg.querySelector('[data-sim]').click(); });
      dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
      dlg.querySelector('[data-sim]').addEventListener('click', () => fechar({
        atual: corpo.querySelector('#d-atual').value.trim() || null,
        nova: corpo.querySelector('#d-nova').value.trim() || null,
        copiar: corpo.querySelector('#d-copiar').checked,
      }));
    });
  }

  async function duplicar(item) {
    const r = await janelaDuplicar(item);
    if (!r) return;
    const mem = item.tipo_memoria && item.tipo_memoria !== 'nenhuma';
    const campos = { catalogo_item_id: item.catalogo_item_id, descritivo: r.nova, unidade: item.unidade,
      ordem: item.ordem ? item.ordem + 1 : 0, quantidade: mem ? 0 : 1 };
    if (r.copiar) {
      Object.assign(campos, { fornecedor_nome: item.fornecedor_nome, responsavel_id: item.responsavel_id, frequencia: item.frequencia,
        valor_unitario: item.valor_unitario });
      if (!mem) campos.quantidade = item.quantidade;
    }
    try {
      if ((r.atual ?? null) !== (item.descritivo ?? null)) { await salvar(item, { descritivo: r.atual }); marcarAlterado(item.id); }
      const nova = await acoes.duplicar(campos);
      dados.itens.push(nova);
      if (Number(nova.valor_total) > 0) await salvar(nova, { situacao: 'estimado' });   // com valor: liberado para negociar
      marcarAlterado(nova.id);
      desenharFiltros(); desenharTabela();
      boxTabela.querySelector(`tr[data-id="${nova.id}"]`)?.classList.add('destaque');
      mostrar(`Nova linha de "${item.item_nome}"${r.nova ? ` (${r.nova})` : ''} criada logo abaixo.`, 'ok');
    } catch (err) { console.error(err); mostrar(`Não foi possível duplicar. ${err?.message || ''}`.trim(), 'erro'); }
  }

  main.querySelector('#busca-pl').addEventListener('input', (e) => { filtro.q = e.target.value; desenharFiltros(); desenharTabela(); });

  desenharFiltros();
  desenharTabela();
  desenharUltimaGeral();
  // ---------- Ordem manual: arrastar pela alça ⋮⋮, dentro da mesma categoria ----------
  let arrastando = null;
  const podeOrdenar = () => {
    if (filtro.sit.size || filtro.q.trim()) { mostrar('Para mudar a ordem, tire o filtro de situação e a busca por nome (a ordem vale para a categoria inteira).', 'erro'); return false; }
    return true;
  };
  boxTabela.addEventListener('mousedown', (e) => {
    const alca = e.target.closest('.alca');
    if (!alca || !podeOrdenar()) return;
    alca.closest('tr').draggable = true;
  });
  boxTabela.addEventListener('dragstart', (e) => {
    const tr = e.target.closest?.('tr[data-id]');
    if (!tr?.draggable) return;
    arrastando = tr;
    tr.classList.add('arrastando');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', tr.dataset.id);
  });
  boxTabela.addEventListener('dragover', (e) => {
    if (!arrastando) return;
    const alvo = e.target.closest('tr[data-id]');
    if (!alvo || alvo === arrastando || alvo.dataset.catItem !== arrastando.dataset.catItem) return;
    e.preventDefault();
    const r = alvo.getBoundingClientRect();
    if (e.clientY < r.top + r.height / 2) alvo.before(arrastando); else alvo.after(arrastando);
  });
  boxTabela.addEventListener('dragend', async () => {
    if (!arrastando) return;
    const tr = arrastando;
    arrastando = null;
    tr.classList.remove('arrastando');
    tr.draggable = false;
    await salvarOrdem(tr);
  });
  arrastarComToque(boxTabela, { podeComecar: podeOrdenar, soltar: salvarOrdem });   // celular: arrastar pela alça com o dedo

  async function salvarOrdem(tr) {
    // Renumera a categoria inteira (10, 20, 30…) na ordem que ficou na tela e grava só o que mudou
    const ids = [...boxTabela.querySelectorAll(`tr[data-cat-item="${tr.dataset.catItem}"]`)].map((x) => Number(x.dataset.id));
    const mudou = [];
    ids.forEach((id, k) => {
      const item = dados.itens.find((x) => x.id === id);
      if (item.ordem !== (k + 1) * 10) { item.ordem = (k + 1) * 10; mudou.push({ id, ordem: item.ordem }); }
    });
    if (!mudou.length) return;
    try { await acoes.ordenar(mudou); } catch (err) {
      console.error(err);
      mostrar(`Não foi possível salvar a nova ordem. ${err?.message || ''}`.trim(), 'erro');
    }
  }

  return { mostrar };
}
