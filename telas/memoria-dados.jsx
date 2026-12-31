// Memória de cálculo: leitura e gravação no banco.
import { MEMORIAS_CONFIG, semValores } from '../app/js/memoria-config.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { FECHADO, MEMORIAS } from '../app/js/util.js';
import { montarMenuDoEvento, SemEvento } from './comum/evento.jsx';
import { Abas } from './comum/pecas.jsx';
import { ok } from './comum/tela.jsx';

// ---------- banco ----------
const p = new URLSearchParams(location.search);
export const id = Number(p.get('id')), tipo = p.get('tipo');
export const enderecoDoItem = (item) => `memoria.html?id=${id}&tipo=${tipo}&item=${item}`;

export async function buscar(usuario) {
  const completa = MEMORIAS_CONFIG[tipo];
  if (!completa) return { aviso: <div className="msg msg-info">A tela da memória {MEMORIAS[tipo] || tipo} ainda não existe. <a href={`planilha.html?id=${id}`}>Voltar para a planilha</a></div> };
  const cfg = pode('valores') ? completa : semValores(completa);
  const evento = id ? ok(await supabase.from('eventos').select('id, nome, publico_estimado').eq('id', id).maybeSingle()) : null;
  if (!evento) return { aviso: <SemEvento /> };
  const [modulos, itens, setores] = (await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('v_planilha').select('id, item_nome, situacao').eq('evento_id', id).eq('tipo_memoria', tipo).order('id'),
    supabase.from('setores').select('id, nome, ordem').eq('evento_id', id).order('ordem'),
  ])).map(ok);
  const itemId = Number(p.get('item')) || itens[0]?.id || null, item = itens.find((i) => i.id === itemId);
  const [linhas, fornecedores, extra, catalogo] = await Promise.all([
    itemId ? supabase.from(cfg.tabela).select('*').eq('planilha_item_id', itemId).order('ordem').then(ok) : [],
    cfg.colunas.some((c) => c.tipo === 'fornecedor') ? supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome').then(ok) : [],
    necessarioPeloPublico(evento.publico_estimado),
    !itemId && pode('item.adicionar') ? supabase.from('catalogo_itens').select('id, nome').eq('tipo_memoria', tipo).eq('ativo', true).then(ok) : [],
  ]);
  document.title = `Backstage · ${cfg.nome} · ${evento.nome}`;
  const ativos = modulos.filter((m) => m.ativo).map((m) => m.modulo);
  const abas = montarMenuDoEvento(usuario, evento, [...ativos, tipo], `mem:${tipo}`).map((a) => ({ href: `${a.href}?id=${id}`, nome: a.nome, ativa: a.codigo === 'planilha' }));
  return {
    evento, cfg, itens, itemId, setores, fornecedores, extra, catalogo, abas: <Abas rotulo="Seções do evento" itens={abas} />,
    linhas: linhas.sort((a, b) => a.ordem - b.ordem || a.id - b.id), leitura: FECHADO.has(item?.situacao) && !usuario.admin,
  };
}

/** Banheiros: quantos o público pede (parâmetro editável). */
async function necessarioPeloPublico(publico) {
  if (tipo !== 'banheiro' || !publico) return {};
  const { data } = await supabase.from('parametros_dimensionamento').select('pessoas_por_unidade').eq('codigo', 'banheiros').maybeSingle();
  if (!data) return {};
  const pessoasPorBanheiro = Number(data.pessoas_por_unidade);
  return { publico, pessoasPorBanheiro, necessarioBanheiros: Math.ceil(publico / pessoasPorBanheiro) };
}

export const bancoDe = (tabela, itemId) => ({
  atualizar: async (linhaId, campos) => ok(await supabase.from(tabela).update(campos).eq('id', linhaId).eq('planilha_item_id', itemId).select().single()),
  inserir: async (campos) => ok(await supabase.from(tabela).insert({ ...campos, evento_id: id, planilha_item_id: itemId }).select().single()),
  apagar: async (linhaId) => ok(await supabase.from(tabela).delete().eq('id', linhaId).eq('planilha_item_id', itemId)),
  async novoSetor(nome) {
    const r = await supabase.from('setores').insert({ evento_id: id, nome }).select('id, nome, ordem').single();
    if (r.error?.code === '23505') throw new Error(`Já existe um setor "${nome}".`);
    return ok(r);
  },
  estimar: async () => ok(await supabase.from('planilha_itens').update({ situacao: 'estimado' }).eq('id', itemId).eq('situacao', 'sem_valor')),
});
