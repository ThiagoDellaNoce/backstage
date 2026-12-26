// Sugestões dos agentes: carrega do banco e decide (aprovar/recusar) pela função fn_sugestao_decidir.
// Branch agentes · docs/agentes.md. Sem a migration 28, avisa que os agentes não estão ligados.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { desenharSugestoes } from './sugestoes-view.js';
import { barrarTela } from './permissoes.js';

const usuario = await exigirLogin();
const main = montarLayout(usuario, 'sugestoes');

if (!barrarTela(main, 'sugestoes', 'A tela de sugestões')) try {
  const [sug, usu] = await Promise.all([
    supabase.from('agente_sugestoes')
      .select('id, evento_id, agente, chave, acao, titulo, motivo, dados, status, criado_em, decidido_por, decidido_em, resultado_id, eventos(nome, data_evento)')
      .order('criado_em', { ascending: false }).limit(500),
    supabase.from('usuarios').select('id, nome'),
  ]);
  if (sug.error) {
    console.error(sug.error);
    main.innerHTML = '<h1>Sugestões dos agentes</h1><div class="msg msg-info">Os agentes ainda não foram ligados neste banco (migration 28, ver docs/agentes.md).</div>';
  } else {
    desenharSugestoes(main, { sugestoes: sug.data, usuarios: usu.data || [], eu: usuario.id }, {
      async decidir(id, aprovar) {
        const { data, error } = await supabase.rpc('fn_sugestao_decidir', { p_id: id, p_aprovar: aprovar });
        if (error) throw error;
        // número no menu: uma pendente a menos
        const conta = document.querySelector('nav.side a[href="sugestoes.html"] .conta');
        if (conta) { const n = Number(conta.textContent) - 1; if (n > 0) conta.textContent = n; else conta.remove(); }
        return data;
      },
    });
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar as sugestões. Recarregue a página em instantes.</div>';
}
