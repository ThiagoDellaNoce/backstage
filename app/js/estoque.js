// Estoque da empresa: Itens · Saídas e retornos · Listas de frete · Depósitos · Necessidades (?aba=).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { carregarBase, desfazerMovimento, conferir } from './estoque-dados.js';
import { abrirMovimento } from './estoque-movimento.js';
import { desenharEstoque } from './estoque-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'estoque');

async function carregar() {
  const [base, mov, res, fr, nec, usu] = await Promise.all([
    carregarBase(),
    supabase.from('estoque_movimentos').select('*').order('data', { ascending: false }).limit(1000),
    supabase.from('v_estoque_reservas').select('*'),
    supabase.from('v_frete_itens').select('id, evento_id, estoque_item_id, quantidade, saiu, voltou, manutencao, perda, fora, reservado, separado, alterado_em'),
    supabase.from('estoque_necessidades').select('*').order('criado_em', { ascending: false }),
    supabase.from('usuarios').select('id, nome'),
  ]);
  return { ...base, movimentos: conferir(mov), reservas: conferir(res), frete: conferir(fr), necessidades: conferir(nec),
    usuarios: new Map(conferir(usu).map((u) => [u.id, u.nome])) };
}

const acoes = {
  /** Abre Registrar movimento; devolve true se registrou. */
  movimento: (dados, opcoes) => abrirMovimento(dados, usuario, opcoes),
  desfazer: desfazerMovimento,
  async salvarDeposito(id, campos) {
    const r = id
      ? await supabase.from('estoque_depositos').update(campos).eq('id', id).select('id')
      : await supabase.from('estoque_depositos').insert({ ...campos, empresa_id: usuario.empresa_id }).select('id');
    conferir(r);
  },
  async salvarNecessidade(campos) {
    conferir(await supabase.from('estoque_necessidades').insert({ ...campos, empresa_id: usuario.empresa_id }).select('id'));
  },
  async situacaoNecessidade(id, situacao) {
    conferir(await supabase.from('estoque_necessidades').update({ situacao }).eq('id', id).select('id'));
  },
  async apagarNecessidade(id) {
    conferir(await supabase.from('estoque_necessidades').delete().eq('id', id).select('id'));
  },
  carregar,
};

try {
  const dados = await carregar();
  main = montarLayout(usuario, 'estoque');
  desenharEstoque(main, usuario, dados, acoes);
} catch (e) {
  console.error(e);
  main.innerHTML = `<div class="msg msg-erro">Não foi possível carregar o estoque. ${e.message?.includes('does not exist') || e.message?.includes('schema cache')
    ? 'O banco ainda não tem o módulo de estoque (migration 29).' : 'Recarregue a página em instantes.'}</div>`;
}
