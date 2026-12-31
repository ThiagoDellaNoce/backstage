// Anexos: arquivos no Supabase Storage (bucket privado "anexos", migration 27) + registro na tabela anexos.
// O acesso ao arquivo é o do evento (1ª pasta do caminho). Bloco na tela: telas/comum/anexos.jsx.
import { supabase } from './supabase.js';
import { caminhoAnexo, validarArquivo } from './anexos-nome.js';

const BUCKET = 'anexos';
const ok = (r) => { if (r.error) throw r.error; return r.data; };

/** Anexos de uma entidade do evento (todas, ou só as de entidadeIds), mais recente primeiro. */
export async function listarAnexos(eventoId, entidade, entidadeIds) {
  let q = supabase.from('anexos').select('*').eq('evento_id', eventoId).eq('entidade', entidade);
  if (entidadeIds) q = q.in('entidade_id', entidadeIds);
  return ok(await q.order('enviado_em', { ascending: false }));
}

/** Sobe o arquivo e cria o registro. Se o registro falhar, o arquivo é apagado (nada fica órfão). */
export async function enviarAnexo({ eventoId, entidade, entidadeId, arquivo, tipo = 'outro' }) {
  const erro = validarArquivo(arquivo);
  if (erro) throw new Error(erro);
  const caminho = caminhoAnexo({ eventoId, entidade, entidadeId, nome: arquivo.name, uid: crypto.randomUUID().slice(0, 8) });
  ok(await supabase.storage.from(BUCKET).upload(caminho, arquivo, { contentType: arquivo.type || undefined }));
  try {
    return ok(await supabase.from('anexos').insert({
      evento_id: eventoId, entidade, entidade_id: entidadeId, storage_path: caminho,
      nome_arquivo: arquivo.name, mime_type: arquivo.type || null, tipo, tamanho_bytes: arquivo.size,
    }).select().single());
  } catch (e) {
    await supabase.storage.from(BUCKET).remove([caminho]).catch((x) => console.warn('Arquivo não removido:', caminho, x));
    throw e;
  }
}

/** Abre o arquivo numa aba nova (link temporário de 5 minutos). */
export async function abrirAnexo(anexo) {
  const aba = window.open('', '_blank');   // abre já no clique, para o navegador não bloquear
  if (aba) aba.opener = null;              // o arquivo aberto não consegue mexer na aba do Backstage
  try {
    const { signedUrl } = ok(await supabase.storage.from(BUCKET).createSignedUrl(anexo.storage_path, 300));
    if (aba) aba.location = signedUrl; else window.location.assign(signedUrl);
  } catch (e) { aba?.close(); throw e; }
}

/** Apaga o registro e depois o arquivo (arquivo que sobra não quebra a tela; link quebrado quebraria). */
export async function apagarAnexo(anexo) {
  ok(await supabase.from('anexos').delete().eq('id', anexo.id));
  const r = await supabase.storage.from(BUCKET).remove([anexo.storage_path]);
  if (r.error) console.warn('Arquivo não removido do Storage:', anexo.storage_path, r.error);
}

/** Apaga do Storage todos os arquivos do evento (usado antes de excluir o evento). */
export async function apagarArquivosDoEvento(eventoId) {
  const caminhos = ok(await supabase.from('anexos').select('storage_path').eq('evento_id', eventoId)).map((a) => a.storage_path);
  for (let i = 0; i < caminhos.length; i += 100) ok(await supabase.storage.from(BUCKET).remove(caminhos.slice(i, i + 100)));
}
