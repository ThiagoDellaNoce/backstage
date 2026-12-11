// Dados do estoque usados por várias telas (Estoque, Item, Lista de frete e a janela Registrar movimento).
import { supabase } from './supabase.js';
import { mensagemErro } from './estoque-regras.js';

const ok = (r) => { if (r.error) throw new Error(mensagemErro(r.error)); return r.data; };

/**
 * Base do estoque: itens, depósitos, saldo por item, por depósito, por lugar (fora/manutenção) e eventos.
 * Devolve { itens, depositos, saldo: Map(id → saldo), porDeposito: [...], lugares: [...], eventos: [...] }.
 */
export async function carregarBase() {
  const [it, dep, sal, pd, lug, ev] = await Promise.all([
    supabase.from('estoque_itens').select('*').order('nome'),
    supabase.from('estoque_depositos').select('*').order('ordem').order('nome'),
    supabase.from('v_estoque_saldo').select('*'),
    supabase.from('v_estoque_deposito').select('*'),
    supabase.from('v_estoque_lugares').select('*').neq('qtd', 0),
    supabase.from('eventos').select('id, nome, data_evento, data_fim, status').order('data_evento', { ascending: false }),
  ]);
  return {
    itens: ok(it), depositos: ok(dep), saldo: new Map(ok(sal).map((s) => [s.id, s])),
    porDeposito: ok(pd), lugares: ok(lug), eventos: ok(ev),
  };
}

/** Grava um ou mais movimentos (o banco confere o saldo e preenche "lançado por"). */
export async function gravarMovimentos(linhas) {
  if (!linhas.length) return [];
  return ok(await supabase.from('estoque_movimentos').insert(linhas).select('id'));
}

/** Gestor/planejamento: desfaz (apaga) um movimento. */
export async function desfazerMovimento(id) {
  const r = await supabase.from('estoque_movimentos').delete().eq('id', id).select('id');
  if (!ok(r).length) throw new Error('Você não tem permissão para desfazer movimentos.');
}

/** Quantidade no depósito por 'item:deposito'. */
export function mapaNoDeposito(porDeposito) {
  return Object.fromEntries(porDeposito.map((p) => [`${p.item_id}:${p.deposito_id}`, Number(p.qtd) || 0]));
}

export { ok as conferir };
