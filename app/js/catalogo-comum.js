// Catálogo de itens: o que Cadastros · Catálogo e Adicionar itens usam em comum
// (gravar no banco, janela de novo/editar item e o texto do "último valor orçado").
import { supabase } from './supabase.js';
import { esc, brl, numBr, MEMORIAS } from './util.js';
import { abrirJanela } from './janela.js';
import { pode } from './permissoes.js';

export const UNIDADES = ['UND', 'M²', 'ML', 'PCT', 'Diária', 'Verba'];
const COLS = 'id, nome, unidade, tipo_memoria, categoria_id, ativo, ordem';

/** Ordem dos itens dentro da categoria: a manual primeiro; 0 = ainda não ordenado (fim, por nome). */
export const ordemCatalogo = (a, b) => (a.ordem || Number.MAX_SAFE_INTEGER) - (b.ordem || Number.MAX_SAFE_INTEGER) || a.nome.localeCompare(b.nome);
const escLike = (s) => s.replace(/[%_\\]/g, '\\$&');

/** Acesso ao banco. Só gestor/planejamento gravam (o banco também só deixa eles). */
export const catalogoBanco = {
  async novo(usuario, campos) {
    // Mesmo nome na mesma categoria (sem diferenciar maiúsculas): se tinha saído do catálogo, volta; se ativo, avisa
    const ex = await supabase.from('catalogo_itens').select(COLS).eq('categoria_id', campos.categoria_id).ilike('nome', escLike(campos.nome));
    if (ex.error) throw ex.error;
    const atual = ex.data[0];
    if (atual?.ativo) throw new Error(`"${atual.nome}" já existe nessa categoria. Use a busca para achá-lo.`);
    const r = atual
      ? await supabase.from('catalogo_itens').update({ ...campos, ativo: true }).eq('id', atual.id).select(COLS).single()
      : await supabase.from('catalogo_itens').insert({ ...campos, empresa_id: usuario.empresa_id }).select(COLS).single();
    if (r.error) throw r.error.code === '42501' ? new Error('Só gestor e planejamento cadastram itens no catálogo.') : r.error;
    return r.data;
  },
  async editar(itemId, campos) {
    if (campos.nome) {
      const ex = await supabase.from('catalogo_itens').select('id, nome, ativo').eq('categoria_id', campos.categoria_id)
        .ilike('nome', escLike(campos.nome)).neq('id', itemId);
      if (ex.error) throw ex.error;
      if (ex.data.length) throw new Error(`Já existe "${ex.data[0].nome}" nessa categoria${ex.data[0].ativo ? '' : ' (fora do catálogo)'}.`);
    }
    const r = await supabase.from('catalogo_itens').update(campos).eq('id', itemId).select(COLS).maybeSingle();
    if (r.error) throw r.error;
    if (!r.data) throw new Error('Só gestor e planejamento editam o catálogo.');
    return r.data;
  },
  /** Grava a ordem manual: [{ id, ordem }] */
  async ordenar(lista) {
    const rs = await Promise.all(lista.map((x) => supabase.from('catalogo_itens').update({ ordem: x.ordem }).eq('id', x.id)));
    const erro = rs.find((r) => r.error);
    if (erro) throw erro.error;
  },
  /** Map catalogo_item_id → último valor orçado/aprovado em qualquer evento da empresa (indicação). */
  async ultimosValores() {
    const r = await supabase.rpc('fn_ultimo_valor_orcado');
    if (r.error) { console.warn('Último valor orçado indisponível (migration 10?)', r.error); return new Map(); }
    return new Map(r.data.map((u) => [u.catalogo_item_id, u]));
  },
  /** Map catalogo_item_id → [preços confirmados pelo agente Fechamento, do evento mais novo para o mais antigo] (migration 47). */
  async precosFechados() {
    const m = new Map();
    if (!pode('valores')) return m;
    const r = await supabase.from('catalogo_precos').select('catalogo_item_id, evento_nome, data_evento, valor_unitario, fornecedor_nome').order('data_evento', { ascending: false });
    if (r.error) { console.warn('Preços fechados indisponíveis (migration 47?)', r.error); return m; }
    for (const p of r.data) m.set(p.catalogo_item_id, [...(m.get(p.catalogo_item_id) || []), p]);
    return m;
  },
};

const dataBr = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');

/** "Preço fechado: R$ 225,00 / UND · Evento X (01/06/2026) · Fornecedor · +2 eventos" */
export function textoPrecos(ps, item) {
  const p = ps[0];
  return `Preço fechado: ${brl.format(p.valor_unitario)} / ${item.unidade} · ${p.evento_nome} (${dataBr(p.data_evento)})${p.fornecedor_nome ? ` · ${p.fornecedor_nome}` : ''}${ps.length > 1 ? ` · +${ps.length - 1} ${ps.length === 2 ? 'evento' : 'eventos'}` : ''}`;
}

/** "Último orçado: R$ 1.200,00 / UND · Evento X (01/06/2026) · Fornecedor" */
// Memórias em que o valor soma coisas de medidas diferentes (tenda + gradil + lona; piso + fechamento):
// dividir pelo total da quantidade não dá um valor por unidade que faça sentido.
const SEM_POR_UNIDADE = new Set(['gradil_tenda', 'piso_fechamento']);

export function textoUltimo(u, item, curto = false) {
  if (!u) return '';
  const semMemoria = !item.tipo_memoria || item.tipo_memoria === 'nenhuma';
  const total = Number(u.valor_total), unit = Number(u.valor_unitario), qtdFinal = Number(u.quantidade_final);
  let valor, conta = '';
  if (semMemoria && unit > 0) {
    // sem memória: o valor unitário digitado (por unidade e por diária)
    valor = `${brl.format(unit)} / ${item.unidade}`;
    if (total !== unit) conta = ` (total ${brl.format(total)}: ${numBr(Number(u.quantidade))} × ${numBr(Number(u.frequencia))} ${Number(u.frequencia) === 1 ? 'diária' : 'diárias'})`;
  } else if (!semMemoria && !SEM_POR_UNIDADE.has(item.tipo_memoria) && qtdFinal > 0) {
    // com memória: total e o valor médio por unidade (total ÷ quantidade da memória)
    const porUn = `média ${brl.format(total / qtdFinal)} / ${item.unidade}`;
    valor = curto ? `${porUn} (total ${brl.format(total)})` : `${porUn}`;
    conta = curto ? '' : ` (total ${brl.format(total)} ÷ ${numBr(qtdFinal)} ${item.unidade})`;
  } else valor = brl.format(total);
  const sit = ['aprovado', 'contratado', 'pagamento_solicitado', 'concluido'].includes(u.situacao) ? 'fechado' : 'orçado';
  if (curto) return `Último ${sit}: ${valor} · ${u.evento_nome}`;
  return `Último ${sit}: ${valor}${conta} · ${u.evento_nome}${u.data_evento ? ` (${dataBr(u.data_evento)})` : ''}${u.fornecedor_nome ? ` · ${u.fornecedor_nome}` : ''}`;
}

/**
 * Janela de cadastrar (item = null) ou editar um item do catálogo.
 * @param ctx { usuario, categorias, categoriaPadrao?, nomePadrao?, marcar?: bool (mostra "Marcar para adicionar a este evento"),
 *              memoriasDoEvento?: [codigo], ultimo?: linha de ultimosValores }
 * @returns Promise<null | { item, marcar? } | { tirado: true }>
 */
export function janelaItemCatalogo(item, ctx) {
  const editar = !!item;
  return abrirJanela({
    titulo: editar ? 'Editar item do catálogo' : 'Novo item no catálogo',
    rodape: `${editar && item.ativo !== false ? '<button type="button" class="btn btn-ghost" data-tirar style="margin-right:auto;color:var(--danger)">Tirar do catálogo</button>' : ''}<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${editar ? 'Salvar' : 'Cadastrar'}</button>`,
  }, (corpo, fechar, dlg) => {
    const catAtual = editar ? item.categoria_id : ctx.categoriaPadrao || '';
    const memAtual = editar ? item.tipo_memoria : 'nenhuma';
    corpo.innerHTML = `<p class="muted" style="margin-top:0">${editar
        ? 'A mudança vale para todos os eventos, inclusive os que já têm este item na planilha.'
        : 'O item passa a valer para todos os eventos da empresa.'}</p>
      ${editar && ctx.ultimo ? `<div class="msg msg-info" style="margin:0">${esc(textoUltimo(ctx.ultimo, item))}</div>` : ''}
      <div class="form-grid">
        <div class="campo largo"><label for="n-nome">Nome do item</label><input id="n-nome" name="nome" value="${esc(editar ? item.nome : ctx.nomePadrao || '')}" placeholder="Ex.: Camarim climatizado" autocomplete="off" autofocus></div>
        <div class="campo"><label for="n-cat">Categoria</label><select id="n-cat" name="categoria_id"><option value="">Escolha…</option>${ctx.categorias.map((c) =>
          `<option value="${c.id}"${String(c.id) === String(catAtual) ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></div>
        <div class="campo"><label for="n-un">Unidade</label><input id="n-un" name="unidade" list="n-uns" value="${esc(editar ? item.unidade : 'UND')}" autocomplete="off">
          <datalist id="n-uns">${UNIDADES.map((u) => `<option value="${u}">`).join('')}</datalist></div>
        <div class="campo largo"><label for="n-mem">Memória de cálculo</label><select id="n-mem" name="tipo_memoria"${editar ? ' disabled' : ''}>
          <option value="nenhuma">Nenhuma (quantidade e valor digitados na planilha)</option>
          ${Object.entries(MEMORIAS).map(([k, n]) => `<option value="${k}"${k === memAtual ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
          <span class="dica" id="n-mem-dica">${editar ? 'A memória não muda depois de cadastrado: os eventos que já usam o item dependem dela.' : ''}</span></div>
        ${!editar && ctx.marcar ? '<label class="campo largo" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="marcar" checked> Marcar para adicionar a este evento</label>' : ''}
      </div><div class="msg msg-erro" id="n-erro" role="alert" hidden></div>`;
    const mem = corpo.querySelector('#n-mem'), dica = corpo.querySelector('#n-mem-dica'), err = corpo.querySelector('#n-erro');
    if (!editar && ctx.memoriasDoEvento) mem.addEventListener('change', () => {
      dica.textContent = mem.value === 'nenhuma' ? ''
        : ctx.memoriasDoEvento.includes(mem.value) ? 'A quantidade (ou o valor) vem dessa memória.'
          : 'A quantidade vem dessa memória, mas a tela dela está desligada neste evento (dá para ligar em Editar evento).';
    });
    dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
    dlg.querySelector('[data-tirar]')?.addEventListener('click', async () => {
      if (!confirm(`Tirar "${item.nome}" do catálogo? Ele some da lista de Adicionar itens, mas continua nas planilhas que já o usam.`)) return;
      try { await catalogoBanco.editar(item.id, { ativo: false }); fechar({ tirado: true }); }
      catch (e) { console.error(e); err.textContent = e.message || 'Não foi possível tirar o item.'; err.hidden = false; }
    });
    dlg.querySelector('[data-sim]').addEventListener('click', async () => {
      const v = (n) => corpo.querySelector(`[name="${n}"]`).value.trim();
      const falta = !v('nome') ? 'Dê um nome ao item.' : !v('categoria_id') ? 'Escolha a categoria.' : !v('unidade') ? 'Informe a unidade.' : '';
      if (falta) { err.textContent = falta; err.hidden = false; return; }
      const b = dlg.querySelector('[data-sim]');
      b.disabled = true; b.textContent = editar ? 'Salvando…' : 'Cadastrando…';
      const campos = { nome: v('nome'), categoria_id: Number(v('categoria_id')), unidade: v('unidade') };
      try {
        if (editar) fechar({ item: await catalogoBanco.editar(item.id, campos) });
        else fechar({ item: await catalogoBanco.novo(ctx.usuario, { ...campos, tipo_memoria: v('tipo_memoria') }), marcar: !!corpo.querySelector('[name="marcar"]')?.checked });
      } catch (e) {
        console.error(e);
        err.textContent = e.message || 'Não foi possível salvar o item.'; err.hidden = false;
        b.disabled = false; b.textContent = editar ? 'Salvar' : 'Cadastrar';
      }
    });
  });
}
