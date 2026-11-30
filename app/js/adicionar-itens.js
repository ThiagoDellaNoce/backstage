// Adicionar itens do catálogo ao evento ?id=.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { avisar, MEMORIAS } from './util.js';
import { desenharAdicionarItens } from './adicionar-itens-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));
let arquivados = new Map(); // catalogo_item_id → id do item tirado da planilha (volta em vez de duplicar)
let catalogo = [];

async function carregar() {
  const ev = await supabase.from('eventos').select('id, nome').eq('id', id).maybeSingle();
  if (ev.error) throw ev.error;
  if (!ev.data) return null;
  const [mod, cat, cig, pla, outros] = await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('categorias').select('id, nome, ordem').order('ordem'),
    supabase.from('catalogo_itens').select('id, nome, unidade, tipo_memoria, categoria_id').eq('ativo', true),
    supabase.from('planilha_itens').select('id, catalogo_item_id, arquivado').eq('evento_id', id),
    supabase.from('eventos').select('id, nome, data_evento').neq('id', id).order('data_evento', { ascending: false }),
  ]);
  for (const r of [mod, cat, cig, pla, outros]) if (r.error) throw r.error;
  arquivados = new Map(pla.data.filter((p) => p.arquivado).map((p) => [p.catalogo_item_id, p.id]));
  catalogo = cig.data;
  const ativos = mod.data.filter((m) => m.ativo).map((m) => m.modulo);
  return {
    evento: ev.data,
    abas: abasDoEvento(ativos),
    memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)),
    categorias: cat.data,
    catalogo: cig.data,
    naPlanilha: new Set(pla.data.filter((p) => !p.arquivado).map((p) => p.catalogo_item_id)),
    outrosEventos: outros.data,
  };
}

const acoes = {
  async itensDoEvento(outroId) {
    const r = await supabase.from('planilha_itens').select('catalogo_item_id').eq('evento_id', outroId).eq('arquivado', false);
    if (r.error) throw r.error;
    return r.data.map((x) => x.catalogo_item_id);
  },
  async novoItemCatalogo(campos) {
    // Mesmo nome na mesma categoria (sem diferenciar maiúsculas): se estiver desativado, volta; se ativo, avisa
    const ex = await supabase.from('catalogo_itens').select('id, nome, unidade, tipo_memoria, categoria_id, ativo')
      .eq('categoria_id', campos.categoria_id).ilike('nome', campos.nome.replace(/[%_\\]/g, '\\$&'));
    if (ex.error) throw ex.error;
    let item = ex.data[0];
    if (item?.ativo) throw new Error(`"${item.nome}" já existe nessa categoria. Use a busca para achá-lo.`);
    if (item) {
      const r = await supabase.from('catalogo_itens').update({ ...campos, ativo: true }).eq('id', item.id)
        .select('id, nome, unidade, tipo_memoria, categoria_id').single();
      if (r.error) throw r.error;
      item = r.data;
    } else {
      const r = await supabase.from('catalogo_itens').insert({ ...campos, empresa_id: usuario.empresa_id })
        .select('id, nome, unidade, tipo_memoria, categoria_id').single();
      if (r.error) throw r.error.code === '42501' ? new Error('Só gestor e planejamento cadastram itens no catálogo.') : r.error;
      item = r.data;
    }
    catalogo.push(item);
    return item;
  },
  async editarItemCatalogo(itemId, campos) {
    if (campos.nome) {
      // mesmo nome em outro item da mesma categoria: avisa
      const ex = await supabase.from('catalogo_itens').select('id, nome, ativo').eq('categoria_id', campos.categoria_id)
        .ilike('nome', campos.nome.replace(/[%_\\]/g, '\\$&')).neq('id', itemId);
      if (ex.error) throw ex.error;
      if (ex.data.length) throw new Error(`Já existe "${ex.data[0].nome}" nessa categoria${ex.data[0].ativo ? '' : ' (tirado do catálogo)'}.`);
    }
    const r = await supabase.from('catalogo_itens').update(campos).eq('id', itemId)
      .select('id, nome, unidade, tipo_memoria, categoria_id').maybeSingle();
    if (r.error) throw r.error;
    if (!r.data) throw new Error('Só gestor e planejamento editam o catálogo.');
    const i = catalogo.findIndex((x) => x.id === itemId);
    if (i >= 0) catalogo[i] = { ...catalogo[i], ...r.data };
    return r.data;
  },
  async adicionar(ids) {
    const voltar = ids.filter((c) => arquivados.has(c)).map((c) => arquivados.get(c));
    // Item sem memória entra com quantidade 1 (a maioria é 1 unidade); com memória, a quantidade vem da memória
    const semMemoria = new Set(catalogo.filter((i) => i.tipo_memoria === 'nenhuma').map((i) => i.id));
    const novos = ids.filter((c) => !arquivados.has(c)).map((c) => ({ evento_id: id, catalogo_item_id: c, quantidade: semMemoria.has(c) ? 1 : 0 }));
    if (novos.length) {
      const r = await supabase.from('planilha_itens').insert(novos);
      if (r.error) throw r.error;
    }
    if (voltar.length) {
      const r = await supabase.from('planilha_itens').update({ arquivado: false }).in('id', voltar);
      if (r.error) throw r.error;
    }
    avisar(`${ids.length} ${ids.length === 1 ? 'item adicionado' : 'itens adicionados'} à planilha.`);
    location.href = `planilha.html?id=${id}`;
  },
};

try {
  const dados = id ? await carregar() : null;
  if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    document.title = `Backstage · Adicionar itens · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: 'planilha', memorias: dados.memorias });
    desenharAdicionarItens(main, usuario, dados, acoes);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar o catálogo. Recarregue a página em instantes.</div>';
}
