// Aba Relatório (beta) do evento ?id= — só gestão e planejamento (item 9, 19/12/2026).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { MEMORIAS } from './util.js';
import { desenharRelatorio } from './relatorio-view.js';
import { dadosRelatorio } from './relatorio-dados.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));

try {
  const ev = id ? await supabase.from('eventos').select('id, nome, data_evento, data_fim, publico_estimado, status').eq('id', id).maybeSingle() : { data: null };
  if (ev.error) throw ev.error;
  if (!ev.data) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else if (!usuario.admin) {
    main.innerHTML = `<h1>Relatório</h1><div class="msg msg-info">O relatório é só para gestão e planejamento. <a href="evento.html?id=${id}">Voltar para o evento</a></div>`;
  } else {
    const mod = await supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id);
    if (mod.error) throw mod.error;
    const ativos = mod.data.filter((m) => m.ativo).map((m) => m.modulo);
    const abas = abasDoEvento(ativos);
    document.title = `Backstage · Relatório · ${ev.data.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: ev.data, abas, aba: 'relatorio', memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)) });
    const dados = (await dadosRelatorio([id]))[id];
    desenharRelatorio(main, { evento: ev.data, abas, ...dados });
  }
} catch (e) {
  console.error(e);
  main.innerHTML = e.code === '42P01' || /v_relatorio_medidas/.test(e.message || '')
    ? '<div class="msg msg-erro">Falta rodar a migration 39 (<code>20261219070000_relatorio_medidas.sql</code>) no Supabase.</div>'
    : '<div class="msg msg-erro">Não foi possível carregar o relatório. Recarregue a página em instantes.</div>';
}
