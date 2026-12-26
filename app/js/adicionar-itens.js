// Adicionar itens do catálogo ao evento ?id=.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { barrarTela } from './permissoes.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { avisar, MEMORIAS } from './util.js';
import { desenharAdicionarItens } from './adicionar-itens-view.js';
import { catalogoBanco } from './catalogo-comum.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));
let arquivados = new Map(); // catalogo_item_id → id do item tirado da planilha (volta em vez de duplicar)
let catalogo = [];

async function carregar() {
  const ev = await supabase.from('eventos').select('id, nome').eq('id', id).maybeSingle();
  if (ev.error) throw ev.error;
  if (!ev.data) return null;
  const [mod, cat, cig, pla, outros, ultimos] = await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('categorias').select('id, nome, ordem').order('ordem'),
    supabase.from('catalogo_itens').select('id, nome, unidade, tipo_memoria, categoria_id, ordem').eq('ativo', true).is('artistico', null),
    supabase.from('planilha_itens').select('id, catalogo_item_id, arquivado').eq('evento_id', id),
    supabase.from('eventos').select('id, nome, data_evento').neq('id', id).order('data_evento', { ascending: false }),
    catalogoBanco.ultimosValores(),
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
    ultimos,
  };
}

const acoes = {
  async itensDoEvento(outroId) {
    const r = await supabase.from('planilha_itens').select('catalogo_item_id').eq('evento_id', outroId).eq('arquivado', false);
    if (r.error) throw r.error;
    return r.data.map((x) => x.catalogo_item_id);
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

if (!barrarTela(main, 'item.adicionar', 'Adicionar itens', 'produtores e gestão')) try {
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
