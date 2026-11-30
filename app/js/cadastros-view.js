// Cadastros · Catálogo de itens: lista, busca, novo, editar, tirar/voltar ao catálogo e último valor orçado (sem acesso direto ao banco).
import { esc, MEMORIAS } from './util.js';
import { janelaItemCatalogo, textoUltimo, catalogoBanco } from './catalogo-comum.js';

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ABAS = [['catalogo', 'Catálogo de itens'], ['fornecedores', 'Fornecedores'], ['hoteis', 'Hotéis'], ['usuarios', 'Usuários']];

/** @param dados { categorias, catalogo: [{id, nome, unidade, tipo_memoria, categoria_id, ativo}], ultimos: Map } */
export function desenharCadastros(main, usuario, dados) {
  const filtro = { q: '', cat: '', ver: 'ativos' };
  const admin = usuario.admin;

  main.innerHTML = `
    <div class="cabecalho">
      <div><h1>Cadastros</h1><div class="muted">Dados da empresa usados em todos os eventos.</div></div>
      ${admin ? '<button type="button" class="btn btn-primary" id="novo">+ Novo item</button>' : ''}
    </div>
    <nav class="abas" aria-label="Cadastros">${ABAS.map(([k, n]) => (k === 'catalogo'
      ? `<a href="cadastros.html" class="on" aria-current="page">${n}</a>`
      : `<span class="item-off" aria-disabled="true" title="${n}: em breve">${n}</span>`)).join('')}</nav>
    <div id="aviso" class="msg" role="status" hidden></div>
    <div class="filtros">
      <input id="busca" type="search" placeholder="Buscar item: ambulância, tenda, gerador…" aria-label="Buscar item">
      <select id="ver" aria-label="Mostrar">
        <option value="ativos">No catálogo</option><option value="fora">Fora do catálogo</option><option value="todos">Todos</option>
      </select>
    </div>
    <div class="chips" id="cats"></div>
    <section class="box" style="padding:8px"><div class="tw" id="lista"></div></section>
    <div class="muted" style="font-size:12px;line-height:1.6">
      <b>Último valor</b>: o orçamento mais recente do item em qualquer evento da empresa (Orçado ou Aprovado), só como referência.
      Itens sem memória mostram o valor unitário; com memória, o valor total.
      ${admin ? '' : '<br>Só gestor e planejamento cadastram e editam itens.'}
    </div>`;

  const $ = (s) => main.querySelector(s);
  const aviso = $('#aviso');
  const mostrar = (txt, tipo = 'info') => { aviso.className = `msg msg-${tipo}`; aviso.textContent = txt; aviso.hidden = false; };

  function desenharCats() {
    $('#cats').innerHTML = `<button type="button" class="chip" data-cat="" aria-pressed="${!filtro.cat}">Todas</button>` +
      dados.categorias.map((c) => `<button type="button" class="chip" data-cat="${c.id}" aria-pressed="${String(filtro.cat) === String(c.id)}">${esc(c.nome)}</button>`).join('');
  }

  function desenharLista() {
    const termo = semAcento(filtro.q.trim());
    const ok = (i) => (filtro.ver === 'todos' || (filtro.ver === 'ativos' ? i.ativo : !i.ativo))
      && (!termo || semAcento(i.nome).includes(termo));
    const grupos = dados.categorias.filter((c) => !filtro.cat || String(c.id) === String(filtro.cat))
      .map((c) => ({ c, itens: dados.catalogo.filter((i) => i.categoria_id === c.id && ok(i)).sort((a, b) => a.nome.localeCompare(b.nome)) }))
      .filter((g) => g.itens.length);
    const n = grupos.reduce((s, g) => s + g.itens.length, 0);
    $('#lista').innerHTML = grupos.length ? `<table class="planilha cat-tabela">
      <thead><tr><th>Item</th><th>Unidade</th><th>Memória de cálculo</th><th>Último valor</th><th></th></tr></thead>
      <tbody>${grupos.map(({ c, itens }) => `<tr class="cat"><td colspan="5">${esc(c.nome.toUpperCase())} <span class="muted" style="font-weight:400">· ${itens.length}</span></td></tr>
        ${itens.map((i) => {
          const u = dados.ultimos.get(i.id);
          return `<tr data-id="${i.id}"${i.ativo ? '' : ' class="fora"'}>
            <td><b>${esc(i.nome)}</b>${i.ativo ? '' : ' <span class="tag">Fora do catálogo</span>'}</td>
            <td>${esc(i.unidade)}</td>
            <td>${i.tipo_memoria === 'nenhuma' ? '<span class="muted">—</span>' : esc(MEMORIAS[i.tipo_memoria])}</td>
            <td class="w-ult">${u ? `<span title="${esc(textoUltimo(u, i))}">${esc(textoUltimo(u, i))}</span>` : '<span class="muted">sem orçamento ainda</span>'}</td>
            <td style="text-align:right">${admin ? (i.ativo
              ? `<button type="button" class="btn-link" data-editar="${i.id}">✎ Editar</button>`
              : `<button type="button" class="btn-link" data-voltar="${i.id}">Voltar ao catálogo</button>`) : ''}</td>
          </tr>`;
        }).join('')}`).join('')}</tbody></table>
      <div class="muted" style="font-size:12px;padding:8px">${n} ${n === 1 ? 'item' : 'itens'}</div>`
      : '<div class="vazio" style="padding:12px">Nenhum item encontrado.</div>';
  }

  $('#cats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    filtro.cat = b.dataset.cat; desenharCats(); desenharLista();
  });
  $('#busca').addEventListener('input', (e) => { filtro.q = e.target.value; desenharLista(); });
  $('#ver').addEventListener('change', (e) => { filtro.ver = e.target.value; desenharLista(); });

  $('#novo')?.addEventListener('click', async () => {
    const r = await janelaItemCatalogo(null, { usuario, categorias: dados.categorias, categoriaPadrao: filtro.cat, nomePadrao: filtro.q.trim() });
    if (!r) return;
    const i = dados.catalogo.findIndex((x) => x.id === r.item.id);
    if (i >= 0) dados.catalogo[i] = r.item; else dados.catalogo.push(r.item);
    mostrar(`"${r.item.nome}" cadastrado no catálogo.`);
    desenharLista();
  });

  $('#lista').addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-editar]'), volta = e.target.closest('[data-voltar]');
    if (ed) {
      const item = dados.catalogo.find((x) => x.id === Number(ed.dataset.editar));
      const r = await janelaItemCatalogo(item, { usuario, categorias: dados.categorias, ultimo: dados.ultimos.get(item.id) });
      if (!r) return;
      if (r.tirado) { item.ativo = false; mostrar(`"${item.nome}" saiu do catálogo (continua nas planilhas que já o usam).`); }
      else { Object.assign(item, r.item); mostrar(`"${item.nome}" salvo.`); }
      desenharLista();
    } else if (volta) {
      const item = dados.catalogo.find((x) => x.id === Number(volta.dataset.voltar));
      try { Object.assign(item, await catalogoBanco.editar(item.id, { ativo: true })); mostrar(`"${item.nome}" voltou ao catálogo.`); desenharLista(); }
      catch (err) { console.error(err); mostrar(err.message || 'Não foi possível voltar o item.', 'erro'); }
    }
  });

  desenharCats(); desenharLista();
}
