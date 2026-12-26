// Painel: carrega os dados do Supabase e desenha a tela.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { hoje } from './util.js';
import { desenharPainel } from './painel-view.js';
import { editarFrases } from './frases.js';
import { montarMinhasTarefas } from './painel-tarefas.js';
import { montarVigia } from './vigia-painel.js';
import { pode } from './permissoes.js';

const usuario = await exigirLogin();
const main = montarLayout(usuario, 'painel');

async function carregar() {
  const h = hoje();

  // O RLS já limita aos eventos que a pessoa pode ver
  const [ev, fr] = await Promise.all([
    supabase.from('eventos')
      .select('id, nome, local, cidade, data_evento, data_fim, hora_inicio, hora_fim, status')
      .in('status', ['planejamento', 'montagem', 'operacao', 'desmontagem'])
      .order('data_evento'),
    supabase.from('frases_do_dia').select('id, texto').eq('ativa', true),
  ]);
  if (ev.error) throw ev.error;

  const eventos = ev.data;
  const ids = eventos.map((e) => e.id);
  let documentos = [], cronogramaHoje = [], pontosLevantados = [];

  if (ids.length) {
    const [doc, cro, mod, pon] = await Promise.all([
      supabase.from('documentos')
        .select('id, evento_id, status, prazo_dia_relativo, descricao, tipos_documento(nome)')
        .in('evento_id', ids)
        .neq('status', 'aprovado'),
      supabase.from('v_cronograma')
        .select('evento_id, titulo, periodo, fase')
        .in('evento_id', ids)
        .eq('data', h),
      supabase.from('evento_modulos').select('evento_id').in('evento_id', ids).eq('modulo', 'documentacao').eq('ativo', true),
      // pontos de atenção levantados pela equipe: só os abertos de prioridade alta (70+)
      !pode('painel.prioridade') ? { data: [] } : supabase.from('pontos_atencao').select('id, evento_id, planilha_item_id, mensagem, prioridade, status')
        .in('evento_id', ids).in('status', ['aberto', 'em_andamento']).gte('prioridade', 70),
    ]);
    if (doc.error) throw doc.error;
    if (cro.error) throw cro.error;
    if (mod.error) throw mod.error;
    const comDocs = new Set(mod.data.map((m) => m.evento_id)); // só eventos com a Documentação ligada
    documentos = doc.data.filter((d) => comDocs.has(d.evento_id));
    cronogramaHoje = cro.data;
    if (pon.error) console.warn('Pontos de atenção indisponíveis (migration 13?)', pon.error);
    else pontosLevantados = pon.data;
  }

  return { eventos, frases: fr.data || [], documentos, cronogramaHoje, pontosLevantados };
}

try {
  const dados = await carregar();
  desenharPainel(main, usuario, dados, hoje(), { editarFrases: () => editarFrases(usuario) });
  if (pode('sugestoes')) montarVigia(main.querySelector('#vigia'), usuario).catch((e) => console.warn('Vigia indisponível', e));   // agentes (não trava o Painel)
  const usu = await supabase.from('usuarios').select('id, nome').eq('ativo', true).order('nome');
  const sec = main.querySelector('#tarefas');
  const tarefasPronto = montarMinhasTarefas(sec, usuario, { eventos: dados.eventos, usuarios: usu.data || [] });
  if (location.hash === '#tarefas') tarefasPronto.then(() => sec.scrollIntoView());
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar o painel. Recarregue a página em instantes.</div>';
}
