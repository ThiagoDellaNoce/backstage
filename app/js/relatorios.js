// Relatórios (beta): compara eventos e soma itens por período para montar os pacotes do ano seguinte (item 9, 19/12/2026).
// Só gestão e planejamento.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { dadosRelatorio } from './relatorio-dados.js';
import { desenharRelatorios } from './relatorios-view.js';

const usuario = await exigirLogin();
const main = montarLayout(usuario, 'relatorios');

if (!usuario.admin) {
  main.innerHTML = '<h1>Relatórios</h1><div class="msg msg-info">Os relatórios são só para gestão e planejamento. <a href="painel.html">Voltar para o Painel</a></div>';
} else {
  try {
    const ev = await supabase.from('eventos').select('id, nome, data_evento, data_fim, publico_estimado, status').order('data_evento');
    if (ev.error) throw ev.error;
    const destaque = Number(new URLSearchParams(location.search).get('ev')) || null;
    desenharRelatorios(main, { eventos: ev.data, destaque }, { dados: dadosRelatorio });
  } catch (e) {
    console.error(e);
    main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar os relatórios. Recarregue a página em instantes.</div>';
  }
}
