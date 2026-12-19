// Artístico do evento ?id=: atrações, cachê e alimentação, hospedagem, roomlist e transporte.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { MEMORIAS } from './util.js';
import { desenharArtistico } from './artistico-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));

const ok = (r) => { if (r.error) throw r.error; return r.data; };
// custos do artista = itens da planilha ligados à atração
const ITEM = 'id, atracao_id, catalogo_item_id, artistico, item_nome, descritivo, fornecedor_nome, fornecedor_id, responsavel_id, unidade, quantidade, quantidade_final, frequencia, valor_unitario, valor_total, situacao, ordem';

async function carregar() {
  const ev = ok(await supabase.from('eventos').select('id, nome, data_evento, cidade').eq('id', id).maybeSingle());
  if (!ev) return null;
  const [mod, atr, hot, forn, itens, usu] = await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('atracoes').select('*').eq('evento_id', id),
    supabase.from('hoteis').select('id, nome, cidade, endereco, contato, ativo').order('nome'),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('v_planilha').select(ITEM).eq('evento_id', id).not('atracao_id', 'is', null),
    supabase.from('usuarios').select('id, nome'),
  ]).then((rs) => rs.map(ok));
  const ids = atr.map((a) => a.id);
  const [hosp, transp] = ids.length ? await Promise.all([
    supabase.from('hospedagens').select('*').in('atracao_id', ids),
    supabase.from('transportes').select('*').in('atracao_id', ids),
  ]).then((rs) => rs.map(ok)) : [[], []];
  const hids = hosp.map((h) => h.id);
  const room = hids.length ? ok(await supabase.from('roomlist').select('*').in('hospedagem_id', hids)) : [];
  const ativos = mod.filter((m) => m.ativo).map((m) => m.modulo);
  return {
    evento: ev, abas: abasDoEvento(ativos), ligada: ativos.includes('artistico'),
    memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)),
    atracoes: atr, custos: itens, usuarios: usu, hospedagens: hosp, transportes: transp, roomlist: room, hoteis: hot, fornecedores: forn,
  };
}

const acoes = {
  async salvarItem(itemId, campos) {
    ok(await supabase.from('planilha_itens').update(campos).eq('id', itemId).eq('evento_id', id));
    return ok(await supabase.from('v_planilha').select(ITEM).eq('id', itemId).single());
  },
  async itensDaAtracao(atracaoId) {
    return ok(await supabase.from('v_planilha').select(ITEM).eq('atracao_id', atracaoId));
  },
  async criar(tabela, campos) {
    return ok(await supabase.from(tabela).insert(campos).select('*').single());
  },
  async criarVarios(tabela, linhas) {
    return ok(await supabase.from(tabela).insert(linhas).select('*'));
  },
  async salvar(tabela, linhaId, campos) {
    return ok(await supabase.from(tabela).update(campos).eq('id', linhaId).select('*').single());
  },
  async apagar(tabela, linhaId) {
    ok(await supabase.from(tabela).delete().eq('id', linhaId));
  },
  async novoHotel(campos) {
    return ok(await supabase.from('hoteis').insert({ empresa_id: usuario.empresa_id, ...campos }).select('id, nome, cidade, endereco, contato, ativo').single());
  },
};

try {
  const dados = id ? await carregar() : null;
  if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    document.title = `Backstage · Artístico · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: 'artistico', memorias: dados.memorias });
    desenharArtistico(main, usuario, dados, acoes);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar o artístico. Recarregue a página em instantes.</div>';
}
