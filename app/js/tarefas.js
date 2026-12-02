// Aba Tarefas do evento ?id= (quadro por etapa + lista).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { MEMORIAS } from './util.js';
import { tarefasBanco, textoErro } from './tarefas-comum.js';
import { desenharTarefasEvento } from './tarefas-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));

try {
  const ev = id ? await supabase.from('eventos').select('id, nome, data_evento, data_fim').eq('id', id).maybeSingle() : { data: null };
  if (ev.error) throw ev.error;
  if (!ev.data) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    const [mod, usu, eq, tarefas] = await Promise.all([
      supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
      supabase.from('usuarios').select('id, nome, papel').eq('ativo', true).order('nome'),
      supabase.from('evento_equipe').select('usuario_id').eq('evento_id', id),
      tarefasBanco.doEvento(id),
    ]);
    for (const r of [mod, usu, eq]) if (r.error) throw r.error;
    const ativos = mod.data.filter((m) => m.ativo).map((m) => m.modulo);
    const abas = abasDoEvento(ativos);
    document.title = `Backstage · Tarefas · ${ev.data.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: ev.data, abas, aba: 'tarefas', memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)) });
    // quem pode receber tarefa do evento: a equipe e gestor/planejamento (que veem todos os eventos)
    const naEquipe = new Set(eq.data.map((x) => x.usuario_id));
    const equipe = usu.data.filter((x) => naEquipe.has(x.id) || ['gestor', 'planejamento'].includes(x.papel));
    desenharTarefasEvento(main, usuario, { evento: ev.data, abas, tarefas, usuarios: usu.data, equipe }, {
      recarregar: () => tarefasBanco.doEvento(id),
    });
  }
} catch (e) {
  console.error(e);
  main.innerHTML = `<div class="msg msg-erro">Não foi possível carregar as tarefas. ${textoErro(e)}</div>`;
}
