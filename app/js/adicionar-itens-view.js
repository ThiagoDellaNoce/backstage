// Adicionar itens do catálogo: marcar de uma vez o que o evento vai contratar (sem acesso ao banco).
import { esc, MEMORIAS } from './util.js';
import { janelaItemCatalogo, textoUltimo, ordemCatalogo } from './catalogo-comum.js';

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * @param dados { evento, categorias, catalogo: [{id, nome, unidade, tipo_memoria, categoria_id}], naPlanilha: Set(catalogo_item_id), outrosEventos: [{id, nome}] }
 * @param dados.ultimos Map(catalogo_item_id → último valor orçado), para indicação
 * @param acoes { adicionar(ids) → Promise, itensDoEvento(eventoId) → Promise<[catalogo_item_id]> }
 */
export function desenharAdicionarItens(main, usuario, dados, acoes) {
  const { evento } = dados;
  const marcados = new Set();
  const filtro = { q: '', cat: '' };

  main.innerHTML = `
    <div>
      <div class="muted"><a href="planilha.html?id=${evento.id}">← Planilha</a> · ${esc(evento.nome)}</div>
      <h1>Adicionar itens do catálogo</h1>
      <div class="muted">Marque os itens que este evento vai contratar. Fornecedor e valores você preenche depois, na planilha.</div>
    </div>
    <input id="busca" type="search" placeholder="Buscar: tenda, gerador, segurança…" aria-label="Buscar item">
    <div class="chips" id="cats"></div>
    ${dados.outrosEventos.length ? `<div class="linha-add">
      <select id="modelo-ev" aria-label="Usar itens de outro evento"><option value="">+ Usar itens de outro evento…</option>
        ${dados.outrosEventos.map((e) => `<option value="${e.id}">${esc(e.nome)}</option>`).join('')}</select>
      <span class="muted" id="modelo-msg" style="align-self:center"></span>
    </div>` : ''}
    <section class="box cat-lista" id="lista"></section>
    <div class="muted">Não achou? ${usuario.admin
      ? '<button type="button" class="btn-link" id="novo-cat">+ Cadastrar novo item no catálogo</button> · <a href="cadastros.html">editar itens em Cadastros</a>'
      : 'Peça ao gestor ou ao planejamento para cadastrar no catálogo.'}</div>
    <div id="erro" class="msg msg-erro" role="alert" hidden></div>
    <div class="rodape-fixo">
      <span class="muted"><b id="qtd" style="color:var(--text)">0 itens</b> selecionados</span>
      <div style="display:flex;gap:8px">
        <a class="btn btn-ghost" href="planilha.html?id=${evento.id}">Cancelar</a>
        <button type="button" class="btn btn-primary" id="adicionar" disabled>Adicionar</button>
      </div>
    </div>`;

  const lista = main.querySelector('#lista'), cats = main.querySelector('#cats');
  const btn = main.querySelector('#adicionar'), qtd = main.querySelector('#qtd'), erro = main.querySelector('#erro');

  function desenharCats() {
    cats.innerHTML = `<button type="button" class="chip" data-cat="" aria-pressed="${!filtro.cat}">Todas</button>` +
      dados.categorias.map((c) => `<button type="button" class="chip" data-cat="${c.id}" aria-pressed="${String(filtro.cat) === String(c.id)}">${esc(c.nome)}</button>`).join('');
  }
  cats.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    filtro.cat = b.dataset.cat; desenharCats(); desenharLista();
  });

  function rodape() {
    const n = marcados.size;
    qtd.textContent = `${n} ${n === 1 ? 'item' : 'itens'}`;
    btn.textContent = n ? `Adicionar ${n}` : 'Adicionar';
    btn.disabled = !n;
  }

  function desenharLista() {
    const termo = semAcento(filtro.q.trim());
    const grupos = dados.categorias
      .filter((c) => !filtro.cat || String(c.id) === String(filtro.cat))
      .map((c) => ({
        c,
        itens: dados.catalogo.filter((i) => i.categoria_id === c.id && (!termo || semAcento(i.nome).includes(termo)))
          .sort(ordemCatalogo),
      }))
      .filter((g) => g.itens.length);
    lista.innerHTML = grupos.length ? grupos.map(({ c, itens }) => {
      const sel = itens.filter((i) => marcados.has(i.id)).length;
      return `<div class="grp"><span>${esc(c.nome)}</span><span>${sel ? `${sel} selecionado${sel > 1 ? 's' : ''}` : ''}</span></div>` +
        itens.map((i) => {
          const ja = dados.naPlanilha.has(i.id), on = ja || marcados.has(i.id);
          const mem = i.tipo_memoria !== 'nenhuma' ? ` · memória: ${MEMORIAS[i.tipo_memoria]}` : '';
          const selo = ja ? '<span class="tag" title="Para ter mais de uma linha deste item (ex.: parcelas), use ⧉ Duplicar na planilha">Já na planilha · ⧉ duplica lá</span>'
            : i.tipo_memoria !== 'nenhuma' ? '<span class="tag info" title="Quantidade calculada pela memória de cálculo">Calcula</span>' : '';
          return `<label class="row${ja ? ' dis' : on ? ' sel' : ''}">
            <input type="checkbox" value="${i.id}"${on ? ' checked' : ''}${ja ? ' disabled' : ''}>
            <span class="nome"><span>${esc(i.nome)}</span><small>${esc(i.unidade)}${esc(mem)}</small></span>
            ${dados.ultimos?.get(i.id) ? `<span class="ultimo-valor" title="${esc(textoUltimo(dados.ultimos.get(i.id), i))}">${esc(textoUltimo(dados.ultimos.get(i.id), i, true))}</span>` : ''}${selo}
          </label>`;
        }).join('');
    }).join('') : '<div class="vazio">Nenhum item encontrado.</div>';
  }

  lista.addEventListener('change', (e) => {
    const id = Number(e.target.value);
    if (e.target.checked) marcados.add(id); else marcados.delete(id);
    desenharLista(); rodape();
  });
  main.querySelector('#busca').addEventListener('input', (e) => { filtro.q = e.target.value; desenharLista(); });

  main.querySelector('#modelo-ev')?.addEventListener('change', async (e) => {
    const msg = main.querySelector('#modelo-msg');
    if (!e.target.value) return;
    try {
      const ids = await acoes.itensDoEvento(Number(e.target.value));
      let n = 0;
      for (const cid of ids) if (!dados.naPlanilha.has(cid) && !marcados.has(cid)) { marcados.add(cid); n++; }
      msg.textContent = n ? `${n} ${n === 1 ? 'item marcado' : 'itens marcados'} a partir desse evento.` : 'Esse evento não tem itens novos para este.';
      desenharLista(); rodape();
    } catch (err) { console.error(err); msg.textContent = 'Não foi possível ler os itens desse evento.'; }
    e.target.value = '';
  });

  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.textContent = 'Adicionando…'; erro.hidden = true;
    try { await acoes.adicionar([...marcados]); } catch (err) {
      console.error(err);
      erro.textContent = `Não foi possível adicionar os itens. ${err?.message || ''}`.trim();
      erro.hidden = false;
      rodape();
    }
  });

  main.querySelector('#novo-cat')?.addEventListener('click', async () => {
    const r = await janelaItemCatalogo(null, {
      usuario, categorias: dados.categorias, categoriaPadrao: filtro.cat, nomePadrao: filtro.q.trim(), marcar: true, memoriasDoEvento: dados.memorias || [],
    });
    if (!r) return;
    const { item } = r;
    if (!dados.catalogo.some((i) => i.id === item.id)) dados.catalogo.push(item);
    if (r.marcar && !dados.naPlanilha.has(item.id)) marcados.add(item.id);
    filtro.q = item.nome; filtro.cat = '';
    main.querySelector('#busca').value = item.nome;
    desenharCats(); desenharLista(); rodape();
  });

  desenharCats(); desenharLista(); rodape();
}
