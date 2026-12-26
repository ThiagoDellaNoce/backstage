// Documentação do evento ?id=.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { pode } from './permissoes.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { MEMORIAS } from './util.js';
import { desenharDocumentacao } from './documentacao-view.js';
import { listarAnexos } from './anexos.js';
import { montarAnexos } from './anexos-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));
const COLUNAS = 'id, tipo_id, descricao, protocolo, status, data_solicitacao, prazo_dia_relativo, data_emissao, validade, vistoria_em, depende_de_id, responsavel_id, tipos_documento(nome)';

async function carregar() {
  const ev = await supabase.from('eventos').select('id, nome, data_evento').eq('id', id).maybeSingle();
  if (ev.error) throw ev.error;
  if (!ev.data) return null;
  const [mod, doc, tip, usu, anx] = await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('documentos').select(COLUNAS).eq('evento_id', id),
    supabase.from('tipos_documento').select('id, nome').order('nome'),
    supabase.from('usuarios').select('id, nome').eq('ativo', true).order('nome'),
    listarAnexos(id, 'documento').catch((e) => { console.warn('Anexos indisponíveis (migration 27?)', e); return []; }),
  ]);
  for (const r of [mod, doc, tip, usu]) if (r.error) throw r.error;
  const ativos = mod.data.filter((m) => m.ativo).map((m) => m.modulo);
  return {
    evento: ev.data, ativos, abas: abasDoEvento(ativos), ligada: ativos.includes('documentacao'),
    memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)),
    documentos: doc.data, tipos: tip.data, usuarios: usu.data,
    // quantos arquivos cada documento tem
    anexos: anx.reduce((m, a) => m.set(a.entidade_id, (m.get(a.entidade_id) || 0) + 1), new Map()),
  };
}

const acoes = {
  /** Bloco de anexos de um documento (Storage, migration 27). */
  anexos: (el, ctx) => montarAnexos(el, { eventoId: id, entidade: 'documento', podeApagar: () => pode('apagar'), ...ctx }),
  async salvar(docId, campos) {
    const r = await supabase.from('documentos').update(campos).eq('id', docId).eq('evento_id', id).select(COLUNAS).single();
    if (r.error) throw r.error;
    return r.data;
  },
  async criar(tipoId) {
    const r = await supabase.from('documentos').insert({ evento_id: id, tipo_id: tipoId }).select(COLUNAS).single();
    if (r.error) throw r.error.code === '23505' ? new Error('Esse documento já existe neste evento.') : r.error;
    return r.data;
  },
  async novoTipo(nome) {
    const r = await supabase.from('tipos_documento').insert({ empresa_id: usuario.empresa_id, nome, padrao: false }).select('id, nome').single();
    if (r.error) throw r.error.code === '23505' ? new Error(`O tipo "${nome}" já existe.`) : r.error;
    return r.data;
  },
  async apagar(docId) {
    // quem dependia dele deixa de depender (senão o banco não deixa apagar)
    const u = await supabase.from('documentos').update({ depende_de_id: null }).eq('evento_id', id).eq('depende_de_id', docId);
    if (u.error) throw u.error;
    const r = await supabase.from('documentos').delete().eq('id', docId).eq('evento_id', id);
    if (r.error) throw r.error;
  },
};

try {
  const dados = id ? await carregar() : null;
  if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    document.title = `Backstage · Documentação · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: 'documentacao', memorias: dados.memorias });
    desenharDocumentacao(main, usuario, dados, acoes);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar a documentação. Recarregue a página em instantes.</div>';
}
