// Item do estoque: estoque-item.html?id= (ver/editar) ou ?novo (cadastrar).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { avisar } from './util.js';
import { nomeSeguro, validarArquivo } from './anexos-nome.js';
import { carregarBase, gravarMovimentos, conferir } from './estoque-dados.js';
import { abrirMovimento } from './estoque-movimento.js';
import { desenharItem } from './estoque-item-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'estoque');
const p = new URLSearchParams(location.search);
const id = Number(p.get('id')) || null;

async function carregar() {
  const base = await carregarBase();
  if (!id) return { base, item: null, movimentos: [], reservas: [], usuarios: new Map(), foto: null };
  const item = base.itens.find((i) => i.id === id);
  if (!item) return null;
  const [mov, res, usu] = await Promise.all([
    supabase.from('estoque_movimentos').select('*').eq('estoque_item_id', id).order('data', { ascending: false }),
    supabase.from('v_estoque_reservas').select('*').eq('estoque_item_id', id),
    supabase.from('usuarios').select('id, nome'),
  ]);
  let foto = null;
  if (item.foto_caminho) {
    const s = await supabase.storage.from('anexos').createSignedUrl(item.foto_caminho, 600);
    foto = s.data?.signedUrl || null;
  }
  return { base, item, movimentos: conferir(mov), reservas: conferir(res), usuarios: new Map(conferir(usu).map((u) => [u.id, u.nome])), foto };
}

const acoes = {
  movimento: (base, opcoes) => abrirMovimento(base, usuario, { itemId: id, ...opcoes }),
  /** Salva os dados e os lugares (e as entradas dos lugares novos); item novo é criado. Devolve o id. */
  async salvar(campos, lugares, entradas = []) {
    let itemId = id;
    if (itemId) {
      conferir(await supabase.from('estoque_itens').update(campos).eq('id', itemId).select('id'));
    } else {
      itemId = conferir(await supabase.from('estoque_itens').insert({ ...campos, empresa_id: usuario.empresa_id }).select('id').single()).id;
    }
    for (const l of lugares) {
      const linha = { estoque_item_id: itemId, deposito_id: l.deposito_id, local: l.local || null, prateleira: l.prateleira || null, caixa: l.caixa || null };
      conferir(await supabase.from('estoque_posicoes').upsert(linha, { onConflict: 'estoque_item_id,deposito_id' }).select('id'));
    }
    await gravarMovimentos(entradas.map((e) => ({ tipo: 'entrada', estoque_item_id: itemId, para_deposito_id: e.deposito_id,
      quantidade: e.quantidade, observacao: e.observacao })));
    return itemId;
  },
  async tirarLugar(depositoId) {
    conferir(await supabase.from('estoque_posicoes').delete().eq('estoque_item_id', id).eq('deposito_id', depositoId).select('id'));
  },
  async foto(arquivo, antigo) {
    const erro = validarArquivo(arquivo);
    if (erro) throw new Error(erro);
    if (!arquivo.type.startsWith('image/')) throw new Error('Envie uma imagem (foto).');
    const caminho = `estoque/${id}/${Date.now().toString(36)}-${nomeSeguro(arquivo.name)}`;
    const up = await supabase.storage.from('anexos').upload(caminho, arquivo, { contentType: arquivo.type });
    if (up.error) throw new Error(up.error.message);
    conferir(await supabase.from('estoque_itens').update({ foto_caminho: caminho }).eq('id', id).select('id'));
    if (antigo) await supabase.storage.from('anexos').remove([antigo]);
  },
  async excluir() {
    // os lugares saem junto (ON DELETE CASCADE); se o item tiver movimentos o banco recusa e nada se perde
    const r = await supabase.from('estoque_itens').delete().eq('id', id).select('id');
    conferir(r);
    if (!r.data.length) throw new Error('Você não tem permissão para excluir itens.');
    avisar('Item excluído.');
    location.href = 'estoque.html';
  },
  carregar,
};

try {
  const dados = await carregar();
  if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Item não encontrado. <a href="estoque.html">Voltar para o Estoque</a></div>';
  } else if (!id && !usuario.admin) {
    main.innerHTML = '<div class="msg msg-info">Só gestor e planejamento cadastram itens. <a href="estoque.html">Voltar para o Estoque</a></div>';
  } else {
    document.title = `Backstage · ${dados.item ? dados.item.nome : 'Novo item'} · Estoque`;
    main = montarLayout(usuario, 'estoque');
    desenharItem(main, usuario, dados, acoes);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar o item. Recarregue a página em instantes.</div>';
}
