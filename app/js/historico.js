// Histórico: log de tudo que os usuários criam, editam e apagam. Só o planejamento acessa (o banco também só entrega a ele).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { desenharHistorico } from './historico-view.js';

const LIMITE = 5000;
const usuario = await exigirLogin();
const main = montarLayout(usuario, 'historico');
const url = new URL(location.href);
const periodo = url.searchParams.has('dias') ? Number(url.searchParams.get('dias')) || 0 : 30;   // 0 = tudo

async function carregar() {
  let q = supabase.from('historico').select('id, tabela, registro_id, acao, antes, depois, usuario_id, evento_id, em')
    .order('em', { ascending: false }).limit(LIMITE);
  if (periodo) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - periodo + 1);
    q = q.gte('em', d.toISOString());
  }
  const [h, usu, ev, cat, tip] = await Promise.all([
    q,
    supabase.from('usuarios').select('id, nome, papel').order('nome'),
    supabase.from('eventos').select('id, nome'),
    supabase.from('catalogo_itens').select('id, nome'),
    supabase.from('tipos_documento').select('id, nome'),
  ]);
  for (const r of [h, usu, ev, cat, tip]) if (r.error) throw r.error;
  return { registros: h.data, usuarios: usu.data, eventos: ev.data, catalogo: cat.data, tipos: tip.data, periodo, limite: LIMITE };
}

const acoes = {
  mudarPeriodo(dias) {
    url.searchParams.set('dias', dias || 0);
    location.href = url.toString();
  },
};

if (usuario.papel !== 'planejamento') {
  main.innerHTML = '<div class="msg msg-info">O Histórico é só para o planejamento. <a href="painel.html">Voltar para o Painel</a></div>';
} else {
  try {
    desenharHistorico(main, usuario, await carregar(), acoes);
  } catch (e) {
    console.error(e);
    main.innerHTML = e.code === '42703'
      ? '<div class="msg msg-erro">Falta rodar a migration 7 (<code>20261130000000_historico_completo.sql</code>) no Supabase.</div>'
      : '<div class="msg msg-erro">Não foi possível carregar o histórico. Recarregue a página em instantes.</div>';
  }
}
