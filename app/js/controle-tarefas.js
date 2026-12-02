// Controle de tarefas: todas as tarefas de todos os eventos. Só gestão e planejamento.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { textoErro } from './tarefas-comum.js';
import { desenharControle } from './controle-tarefas-view.js';

const usuario = await exigirLogin();
const main = montarLayout(usuario, 'controle');

async function carregarTarefas() {
  const r = await supabase.from('v_tarefas').select('*').order('prazo').limit(5000);
  if (r.error) throw r.error;
  return r.data;
}

if (!usuario.admin) {
  main.innerHTML = '<div class="msg msg-info">O Controle de tarefas é só para gestão e planejamento. <a href="painel.html#tarefas">Ver minhas tarefas</a></div>';
} else {
  try {
    const [tarefas, ev, usu] = await Promise.all([
      carregarTarefas(),
      supabase.from('eventos').select('id, nome, data_evento, data_fim, status').order('data_evento'),
      supabase.from('usuarios').select('id, nome, papel').eq('ativo', true).order('nome'),
    ]);
    for (const r of [ev, usu]) if (r.error) throw r.error;
    desenharControle(main, usuario, { tarefas, eventos: ev.data, usuarios: usu.data }, { recarregar: carregarTarefas });
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="msg msg-erro">Não foi possível carregar as tarefas. ${textoErro(e)}</div>`;
  }
}
