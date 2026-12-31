// O que a Lista de frete lê e grava no banco.
import { carregarBase, conferir } from '../app/js/estoque-dados.js';
import { supabase } from '../app/js/supabase.js';
import { proximaOrdem } from './frete-regras.js';

export async function buscarLista(eventoId) {
  const [grupos, linhas, lista, usuarios, base] = await Promise.all([
    supabase.from('frete_grupos').select('*').eq('evento_id', eventoId).then(conferir),
    supabase.from('v_frete_itens').select('*').eq('evento_id', eventoId).then(conferir),
    supabase.from('frete_listas').select('*').eq('evento_id', eventoId).maybeSingle().then(conferir),
    supabase.from('usuarios').select('id, nome').then(conferir),
    carregarBase(),
  ]);
  return { grupos, linhas, imagem: lista?.imagem || {}, usuarios: new Map(usuarios.map((u) => [u.id, u.nome])), base };
}

/** Gravações da lista de um evento. */
export function listaDoEvento(eventoId) {
  const itens = () => supabase.from('frete_itens'), grupos = () => supabase.from('frete_grupos');
  const mudarGrupo = async (id, campos) => conferir(await grupos().update(campos).eq('id', id).select('id'));
  return {
    /** novo: { estoque_item_id, deposito_id } do estoque ou { nome } avulso, mais quantidade e grupo_id */
    adicionar: async (novo, linhas) => conferir(await itens().insert({ evento_id: eventoId, ordem: proximaOrdem(linhas, novo.grupo_id), ...novo }).select('id')),
    atualizar: async (id, campos) => conferir(await itens().update(campos).eq('id', id).eq('evento_id', eventoId).select('id')),
    apagar: async (id) => conferir(await itens().delete().eq('id', id).eq('evento_id', eventoId).select('id')),
    async reordenar(mudancas) { for (const { id, ...campos } of mudancas) conferir(await itens().update(campos).eq('id', id).select('id')); },

    criarGrupo: async (nome, atuais) => conferir(await grupos().insert({ evento_id: eventoId, nome, ordem: Math.max(0, ...atuais.map((g) => g.ordem)) + 1 }).select('id')),
    renomearGrupo: (id, nome) => mudarGrupo(id, { nome }),
    apagarGrupo: async (id) => conferir(await grupos().delete().eq('id', id).select('id')),
    /** Põe o grupo `a` no lugar do vizinho `b`. Se os dois têm a mesma ordem, `b` anda um para o lado (passo: -1 subindo, 1 descendo). */
    async trocarGrupos(a, b, passo) {
      await mudarGrupo(a.id, { ordem: b.ordem });
      await mudarGrupo(b.id, { ordem: a.ordem === b.ordem ? a.ordem - passo : a.ordem });
    },
    salvarImagem: async (imagem) => conferir(await supabase.from('frete_listas').upsert({ evento_id: eventoId, imagem, alterado_em: new Date().toISOString() }).select('evento_id')),

    /** Outros eventos que têm lista, do mais novo para o mais antigo: [{ id, nome, data, n }]. */
    async outrasListas() {
      const eventos = new Map();
      for (const l of conferir(await itens().select('evento_id, eventos(nome, data_evento)').neq('evento_id', eventoId))) {
        const e = eventos.get(l.evento_id) || { id: l.evento_id, nome: l.eventos?.nome, data: l.eventos?.data_evento, n: 0 };
        eventos.set(l.evento_id, { ...e, n: e.n + 1 });
      }
      return [...eventos.values()].sort((a, b) => String(b.data).localeCompare(String(a.data)));
    },
    /** Copia grupos e itens de outro evento para o fim desta lista, sem marcar separado. Devolve quantos itens. */
    async copiarDe(origemId, atuais) {
      const [gruposDeLa, itensDeLa] = await Promise.all([
        grupos().select('*').eq('evento_id', origemId).order('ordem').then(conferir),
        itens().select('*').eq('evento_id', origemId).order('ordem').then(conferir),
      ]);
      const daqui = new Map();   // grupo de lá → grupo daqui (aproveita o de mesmo nome)
      let ordem = Math.max(0, ...atuais.map((g) => g.ordem));
      for (const g of gruposDeLa) {
        const mesmo = atuais.find((x) => x.nome.toLowerCase() === g.nome.toLowerCase())
          || conferir(await grupos().insert({ evento_id: eventoId, nome: g.nome, ordem: ++ordem }).select('id').single());
        daqui.set(g.id, mesmo.id);
      }
      const novos = itensDeLa.map((l) => ({ evento_id: eventoId, grupo_id: daqui.get(l.grupo_id) ?? null, ordem: l.ordem + 1000, estoque_item_id: l.estoque_item_id,
        nome: l.nome, quantidade: l.quantidade, deposito_id: l.deposito_id, observacao: l.observacao }));
      if (novos.length) conferir(await itens().insert(novos).select('id'));
      return novos.length;
    },
  };
}
