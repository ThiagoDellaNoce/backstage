// Cronograma do evento ?id=.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { MEMORIAS } from './util.js';
import { MEMORIAS_CONFIG } from './memoria-config.js';
import { desenharCronograma } from './cronograma-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));

async function carregar() {
  const ev = await supabase.from('eventos').select('id, nome, data_evento, data_fim').eq('id', id).maybeSingle();
  if (ev.error) throw ev.error;
  if (!ev.data) return null;
  const [mod, set, lin, pla, cat, mar, tar, eqp, usu] = await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('setores').select('id, nome, ordem').eq('evento_id', id),
    supabase.from('cronograma_linhas').select('id, setor_id, planilha_item_id, memoria_tipo, memoria_id, linha_pai_id, titulo, ordem, cronograma_marcacoes(dia_relativo, periodo, fase)').eq('evento_id', id),
    supabase.from('v_planilha').select('id, item_nome, tipo_memoria, categoria_id, categoria_nome, categoria_ordem, quantidade_final, unidade, fornecedor_nome').eq('evento_id', id),
    supabase.from('categorias').select('id, entra_no_cronograma'),
    supabase.from('v_cronograma_marcos').select('tipo, titulo, dia_relativo, horario').eq('evento_id', id),
    acoes.tarefasAtividades(true),
    supabase.from('evento_equipe').select('usuario_id').eq('evento_id', id),
    supabase.from('usuarios').select('id, nome').eq('ativo', true),
  ]);
  for (const r of [mod, set, lin, pla, cat, mar, eqp, usu]) if (r.error) throw r.error;
  const nomes = Object.fromEntries(usu.data.map((u) => [u.id, u.nome]));
  const ativos = mod.data.filter((m) => m.ativo).map((m) => m.modulo);
  const estrutura = new Set(cat.data.filter((c) => c.entra_no_cronograma).map((c) => c.id));
  return {
    evento: ev.data, ativos,
    abas: abasDoEvento(ativos),
    memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)),
    setores: set.data, linhas: lin.data,
    planilha: pla.data.sort((a, b) => a.categoria_ordem - b.categoria_ordem || a.item_nome.localeCompare(b.item_nome)),
    podeEstrutura: (i) => estrutura.has(i.categoria_id),
    marcos: ativos.includes('documentacao') ? mar.data : mar.data.filter((m) => m.tipo !== 'documento'),
    // atividade avulsa → tarefa (migration 38): responsável só da equipe
    tarefas: tar,
    equipe: eqp.data.map((e) => ({ id: e.usuario_id, nome: nomes[e.usuario_id] || '—' })).sort((a, b) => a.nome.localeCompare(b.nome)),
    usuarios: usu.data,
  };
}

const acoes = {
  async marcar(lista) {
    const gravar = lista.filter((m) => m.fase);
    const apagar = lista.filter((m) => !m.fase);
    if (gravar.length) {
      const r = await supabase.from('cronograma_marcacoes').upsert(gravar, { onConflict: 'linha_id,dia_relativo,periodo' });
      if (r.error) throw r.error;
    }
    for (const m of apagar) {
      const r = await supabase.from('cronograma_marcacoes').delete().eq('linha_id', m.linha_id).eq('dia_relativo', m.dia_relativo).eq('periodo', m.periodo);
      if (r.error) throw r.error;
    }
  },
  async novoSetor(nome, ordem) {
    const r = await supabase.from('setores').insert({ evento_id: id, nome, ordem }).select('id, nome, ordem').single();
    if (r.error) throw r.error.code === '23505' ? new Error(`Já existe um setor "${nome}".`) : r.error;
    return r.data;
  },
  async renomearSetor(setorId, nome) {
    const r = await supabase.from('setores').update({ nome }).eq('id', setorId).eq('evento_id', id);
    if (r.error) throw r.error.code === '23505' ? new Error(`Já existe um setor "${nome}".`) : r.error;
  },
  async apagarSetor(setorId) {
    const r = await supabase.from('setores').delete().eq('id', setorId).eq('evento_id', id);
    if (r.error) throw r.error;
  },
  async ordenarSetores(ids) {
    const rs = await Promise.all(ids.map((s, i) => supabase.from('setores').update({ ordem: i + 1 }).eq('id', s).eq('evento_id', id)));
    for (const r of rs) if (r.error) throw r.error;
  },
  async novaLinha(campos) {
    const r = await supabase.from('cronograma_linhas').insert({ evento_id: id, ...campos })
      .select('id, setor_id, planilha_item_id, memoria_tipo, memoria_id, linha_pai_id, titulo, ordem').single();
    if (r.error) throw r.error;
    return r.data;
  },
  async apagarLinha(linhaId) {
    const r = await supabase.from('cronograma_linhas').delete().eq('id', linhaId).eq('evento_id', id);
    if (r.error) throw r.error;
  },
  // ---- atividade avulsa → tarefa (migration 38) ----
  async tarefasAtividades() {
    const r = await supabase.from('tarefas').select('id, cronograma_linha_id, status, responsavel_id, prazo, concluida_em')
      .eq('evento_id', id).not('cronograma_linha_id', 'is', null).neq('status', 'cancelada').order('id');
    if (r.error) throw r.error;
    return r.data || [];
  },
  async criarTarefa(linhaId, responsavel) {
    const r = await supabase.rpc('fn_atividade_tarefa', { p_linha: linhaId, p_responsavel: responsavel });
    if (r.error) throw r.error;
    return r.data;
  },
  async trocarResponsavel(linhaId, responsavel) {
    const r = await supabase.rpc('fn_atividade_responsavel', { p_linha: linhaId, p_responsavel: responsavel });
    if (r.error) throw r.error;
  },
  async renomearLinha(linhaId, titulo) {
    const r = await supabase.from('cronograma_linhas').update({ titulo }).eq('id', linhaId).eq('evento_id', id);
    if (r.error) throw r.error;
  },
  async linhasMemoria(tipo, itemId) {
    const r = await supabase.from(MEMORIAS_CONFIG[tipo].tabela).select('*').eq('planilha_item_id', itemId).order('ordem');
    if (r.error) throw r.error;
    return r.data;
  },
};

try {
  const dados = id ? await carregar() : null;
  if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    document.title = `Backstage · Cronograma · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: 'cronograma', memorias: dados.memorias });
    desenharCronograma(main, usuario, dados, acoes);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar o cronograma. Recarregue a página em instantes.</div>';
}
