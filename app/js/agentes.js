// Aba Agentes do evento ?id= — só gestão e planejamento (blocos 2 a 4, 28/12/2026 · docs/agentes.md).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { MEMORIAS } from './util.js';
import { barrarTela } from './permissoes.js';
import { prepararArquivos } from './agentes-arquivo.js';
import { desenharAgentes } from './agentes-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));
const ok = (r) => { if (r.error) throw r.error; return r.data; };

/** Pendentes do evento e a última vez que cada agente rodou nele. */
async function situacao() {
  const [sug, exe] = await Promise.all([
    supabase.from('agente_sugestoes').select('id, evento_id, agente, chave, acao, titulo, motivo, dados, status, criado_em')
      .eq('evento_id', id).eq('status', 'pendente').order('id').then(ok),
    supabase.from('agente_execucoes').select('id, agente, criado_em, saida').eq('evento_id', id).eq('ok', true)
      .order('criado_em', { ascending: false }).limit(100).then(ok),
  ]);
  const ultimas = {};
  for (const e of exe) ultimas[e.agente] ??= e;
  return { sugestoes: sug, ultimas };
}

async function carregar() {
  const ev = ok(await supabase.from('eventos').select('id, nome, data_evento').eq('id', id).maybeSingle());
  if (!ev) return null;
  const [mod, sit, doc, atr, itens, anx] = await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id).then(ok),
    situacao(),
    supabase.from('documentos').select('id, descricao, tipos_documento(nome)').eq('evento_id', id).then(ok),
    supabase.from('atracoes').select('id, nome').eq('evento_id', id).order('ordem').then(ok),
    supabase.from('v_planilha').select('id, item_nome, descritivo').eq('evento_id', id).eq('arquivado', false).is('atracao_id', null).then(ok),
    supabase.from('anexos').select('id, entidade, entidade_id, nome_arquivo, mime_type, storage_path, tipo').eq('evento_id', id).order('id').then(ok),
  ]);
  const ativos = mod.filter((m) => m.ativo).map((m) => m.modulo);
  return { evento: ev, ativos, abas: abasDoEvento(ativos), memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)), ...sit,
    documentos: doc.map((d) => ({ id: d.id, nome: d.tipos_documento?.nome || d.descricao || 'Documento' })), atracoes: atr, itens, anexos: anx };
}

const acoes = {
  situacao,
  /** A chave do Claude está ligada? null = a função agente-leitor não respondeu. */
  async temIA() {
    const { data, error } = await supabase.functions.invoke('agente-leitor', { body: { agente: 'status' } });
    if (error) { console.warn('agente-leitor indisponível', error); return null; }
    return data?.ia === true;
  },
  async rodar(agente) { return ok(await supabase.rpc('fn_agente_rodar', { p_agente: agente, p_evento: id })); },
  /** @param pedido { alvo_id, texto, arquivos: File[], anexos: [anexo], fase, id_foto } */
  async ler(agente, pedido) {
    const blobs = await Promise.all((pedido.anexos || []).map(async (a) => ({ nome: a.nome_arquivo, blob: ok(await supabase.storage.from('anexos').download(a.storage_path)) })));
    const lido = await prepararArquivos([...(pedido.arquivos || []).map((f) => ({ nome: f.name, blob: f })), ...blobs]);
    const { data, error } = await supabase.functions.invoke('agente-leitor', { body: {
      agente, evento_id: id, alvo_id: pedido.alvo_id, fase: pedido.fase, id_foto: pedido.id_foto,
      arquivos: lido.arquivos, texto: [pedido.texto, lido.texto].filter(Boolean).join('\n\n'),
    } });
    if (error) throw new Error('O agente não respondeu. Tente de novo em instantes.');
    if (data?.erro) throw new Error(data.erro);
    return data;
  },
  async decidir(ids, aprovar) { return ok(await supabase.rpc('fn_sugestoes_decidir', { p_ids: ids, p_aprovar: aprovar })); },
};

if (!barrarTela(main, 'sugestoes', 'A aba Agentes')) try {
  const dados = id ? await carregar() : null;
  if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    document.title = `Backstage · Agentes · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: 'agentes', memorias: dados.memorias });
    desenharAgentes(main, dados, acoes);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar os agentes. Recarregue a página em instantes.</div>';
}
