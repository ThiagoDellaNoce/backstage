// Adicionar itens do catálogo: marcar de uma vez o que o evento vai contratar (sem acesso ao banco).
import { esc, MEMORIAS } from './util.js';
import { abrirJanela } from './janela.js';

const UNIDADES = ['UND', 'M²', 'ML', 'PCT', 'Diária', 'Verba'];

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * @param dados { evento, categorias, catalogo: [{id, nome, unidade, tipo_memoria, categoria_id}], naPlanilha: Set(catalogo_item_id), outrosEventos: [{id, nome}] }
 * @param acoes { adicionar(ids) → Promise, itensDoEvento(eventoId) → Promise<[catalogo_item_id]>, novoItemCatalogo(campos) → Promise<item> }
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
      ? '<button type="button" class="btn-link" id="novo-cat">+ Cadastrar novo item no catálogo</button>'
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
          .sort((a, b) => a.nome.localeCompare(b.nome)),
      }))
      .filter((g) => g.itens.length);
    lista.innerHTML = grupos.length ? grupos.map(({ c, itens }) => {
      const sel = itens.filter((i) => marcados.has(i.id)).length;
      return `<div class="grp"><span>${esc(c.nome)}</span><span>${sel ? `${sel} selecionado${sel > 1 ? 's' : ''}` : ''}</span></div>` +
        itens.map((i) => {
          const ja = dados.naPlanilha.has(i.id), on = ja || marcados.has(i.id);
          const mem = i.tipo_memoria !== 'nenhuma' ? ` · memória: ${MEMORIAS[i.tipo_memoria]}` : '';
          const selo = ja ? '<span class="tag">Já na planilha</span>'
            : i.tipo_memoria !== 'nenhuma' ? '<span class="tag info" title="Quantidade calculada pela memória de cálculo">Calcula</span>' : '';
          return `<label class="row${ja ? ' dis' : on ? ' sel' : ''}">
            <input type="checkbox" value="${i.id}"${on ? ' checked' : ''}${ja ? ' disabled' : ''}>
            <span class="nome"><span>${esc(i.nome)}</span><small>${esc(i.unidade)}${esc(mem)}</small></span>${selo}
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

  // Novo item no catálogo (só gestor/planejamento; o banco também só deixa eles)
  main.querySelector('#novo-cat')?.addEventListener('click', async () => {
    const r = await abrirJanela({
      titulo: 'Novo item no catálogo',
      rodape: '<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>Cadastrar</button>',
    }, (corpo, fechar, dlg) => {
      const catAtual = filtro.cat || '';
      corpo.innerHTML = `<p class="muted" style="margin-top:0">O item passa a valer para todos os eventos da empresa.</p>
        <div class="form-grid">
          <div class="campo largo"><label for="n-nome">Nome do item</label><input id="n-nome" name="nome" value="${esc(filtro.q.trim())}" placeholder="Ex.: Camarim climatizado" autocomplete="off" autofocus></div>
          <div class="campo"><label for="n-cat">Categoria</label><select id="n-cat" name="categoria_id"><option value="">Escolha…</option>${dados.categorias.map((c) =>
            `<option value="${c.id}"${String(c.id) === String(catAtual) ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></div>
          <div class="campo"><label for="n-un">Unidade</label><input id="n-un" name="unidade" list="n-uns" value="UND" autocomplete="off">
            <datalist id="n-uns">${UNIDADES.map((u) => `<option value="${u}">`).join('')}</datalist></div>
          <div class="campo largo"><label for="n-mem">Memória de cálculo</label><select id="n-mem" name="tipo_memoria">
            <option value="nenhuma">Nenhuma (quantidade e valor digitados na planilha)</option>
            ${Object.entries(MEMORIAS).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select>
            <span class="dica" id="n-mem-dica"></span></div>
          <label class="campo largo" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="marcar" checked> Marcar para adicionar a este evento</label>
        </div><div class="msg msg-erro" id="n-erro" role="alert" hidden></div>`;
      const mem = corpo.querySelector('#n-mem'), dica = corpo.querySelector('#n-mem-dica');
      mem.addEventListener('change', () => {
        dica.textContent = mem.value === 'nenhuma' ? ''
          : (dados.memorias || []).includes(mem.value) ? 'A quantidade (ou o valor) vem dessa memória.'
            : 'A quantidade vem dessa memória, mas a tela dela está desligada neste evento (dá para ligar em Editar evento).';
      });
      dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
      dlg.querySelector('[data-sim]').addEventListener('click', async () => {
        const v = (n) => corpo.querySelector(`[name="${n}"]`).value.trim();
        const err = corpo.querySelector('#n-erro');
        const falta = !v('nome') ? 'Dê um nome ao item.' : !v('categoria_id') ? 'Escolha a categoria.' : !v('unidade') ? 'Informe a unidade.' : '';
        if (falta) { err.textContent = falta; err.hidden = false; return; }
        const b = dlg.querySelector('[data-sim]');
        b.disabled = true; b.textContent = 'Cadastrando…';
        try {
          const item = await acoes.novoItemCatalogo({ nome: v('nome'), categoria_id: Number(v('categoria_id')), unidade: v('unidade'), tipo_memoria: v('tipo_memoria') });
          fechar({ item, marcar: corpo.querySelector('[name="marcar"]').checked });
        } catch (e) {
          console.error(e);
          err.textContent = e.message || 'Não foi possível cadastrar o item.'; err.hidden = false;
          b.disabled = false; b.textContent = 'Cadastrar';
        }
      });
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
