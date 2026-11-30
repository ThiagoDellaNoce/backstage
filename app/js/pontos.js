// Aba Pontos de atenção do evento ?id= (opcional &item= para filtrar um item da planilha).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { MEMORIAS } from './util.js';
import { pontosBanco } from './pontos-comum.js';
import { desenharPontos } from './pontos-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const url = new URLSearchParams(location.search);
const id = Number(url.get('id'));

try {
  const ev = id ? await supabase.from('eventos').select('id, nome, data_evento').eq('id', id).maybeSingle() : { data: null };
  if (ev.error) throw ev.error;
  if (!ev.data) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    const [mod, itens, usu, pontos, comentarios] = await Promise.all([
      supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
      supabase.from('v_planilha').select('id, item_nome, categoria_nome').eq('evento_id', id),
      supabase.from('usuarios').select('id, nome'),
      pontosBanco.doEvento(id),
      pontosBanco.comentarios(id),
    ]);
    for (const r of [mod, itens, usu]) if (r.error) throw r.error;
    const ativos = mod.data.filter((m) => m.ativo).map((m) => m.modulo);
    const abas = abasDoEvento(ativos);
    document.title = `Backstage · Pontos de atenção · ${ev.data.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: ev.data, abas, aba: 'pontos', memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)) });
    desenharPontos(main, usuario, {
      evento: ev.data, abas, pontos, comentarios, itens: itens.data, usuarios: usu.data,
      itemFiltro: Number(url.get('item')) || null,
    }, {
      criar: (c) => pontosBanco.criar(c),
      editar: (pid, c) => pontosBanco.editar(pid, c),
      apagar: (pid) => pontosBanco.apagar(pid),
      comentar: (pid, t) => pontosBanco.comentar(pid, t),
      apagarComentario: (cid) => pontosBanco.apagarComentario(cid),
    });
  }
} catch (e) {
  console.error(e);
  main.innerHTML = e.code === '42P01' || /pontos_atencao/.test(e.message || '')
    ? '<div class="msg msg-erro">Falta rodar a migration 13 (<code>20261130060000_pontos_atencao.sql</code>) no Supabase.</div>'
    : '<div class="msg msg-erro">Não foi possível carregar os pontos de atenção. Recarregue a página em instantes.</div>';
}
