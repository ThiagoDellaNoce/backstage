// Desempenho das tarefas: gráficos por evento e por produtor. Só gestão e planejamento.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { textoErro } from './tarefas-comum.js';
import { desenharDesempenho } from './desempenho-view.js';

const usuario = await exigirLogin();
const main = montarLayout(usuario, 'controle');

async function carregarTarefas() {
  const r = await supabase.from('v_tarefas').select('*').order('prazo').limit(5000);
  if (r.error) throw r.error;
  return r.data;
}

if (!usuario.admin) {
  main.innerHTML = '<div class="msg msg-info">O Desempenho das tarefas é só para gestão e planejamento. <a href="painel.html#tarefas">Ver minhas tarefas</a></div>';
} else {
  try {
    const [tarefas, ev, usu] = await Promise.all([
      carregarTarefas(),
      supabase.from('eventos').select('id, nome, data_evento, data_fim, status').order('data_evento'),
      supabase.from('usuarios').select('id, nome, papel').order('nome')   // inclui quem saiu: o histórico continua valendo,
    ]);
    for (const r of [ev, usu]) if (r.error) throw r.error;
    desenharDesempenho(main, usuario, { tarefas, eventos: ev.data, usuarios: usu.data }, { recarregar: carregarTarefas });
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="msg msg-erro">Não foi possível carregar as tarefas. ${textoErro(e)}</div>`;
  }
}
