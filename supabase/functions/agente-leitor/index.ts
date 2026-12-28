// Edge Function dos agentes que leem arquivo: Documentação, Briefing, Rider e Check (docs/agentes.md).
//
// 1. Confere o login (como a agente-vigia) e lê o contexto COM o login de quem chamou: vale o RLS, nunca a service_role.
// 2. Pede a leitura ao Claude (esquema fechado) e transforma em sugestões (leitor.js).
// 3. Grava por fn_agente_registrar, que só aceita gestor e planejamento. Nada muda no evento até alguém aprovar.
//
// O arquivo vem do navegador (que já o abriu com o login da pessoa) e não fica guardado aqui.
// Segredos: ANTHROPIC_API_KEY (obrigatória para ler) · AGENTE_MODELO_LEITURA (opcional; padrão em leitor.js).
// Publicar com --no-verify-jwt, pelo mesmo motivo da agente-vigia.
import Anthropic from 'npm:@anthropic-ai/sdk@1';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AGENTES, LIMITE_LEITURAS_POR_DIA, MODELO_PADRAO, erroEntrada, lerResposta, montarPedido, montarSugestoes } from './leitor.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
// Erro de uso volta com 200 e { erro }: o supabase-js esconde o corpo das respostas 4xx
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

class Aviso extends Error {}
// deno-lint-ignore no-explicit-any
const ok = (r: any) => { if (r.error) throw new Error(r.error.message); return r.data; };

// Memórias: só medidas e quantidades vão para o Claude, nunca valores
const SEM_VALOR = /valor|preco|teto|total|_id$|^id$|ordem|tipo_memoria/;

// deno-lint-ignore no-explicit-any
async function contexto(sb: any, agente: string, eventoId: number, alvoId: number, corpo: any) {
  const evento = ok(await sb.from('eventos').select('id, nome, data_evento, data_fim, publico_estimado, local, cidade').eq('id', eventoId).maybeSingle());
  if (!evento) throw new Aviso('Evento não encontrado.');
  const base = { evento: { nome: evento.nome, data: evento.data_evento, data_fim: evento.data_fim, publico: evento.publico_estimado, local: evento.local, cidade: evento.cidade } };

  if (agente === 'documentacao') {
    const d = ok(await sb.from('documentos').select('id, descricao, protocolo, data_emissao, validade, tipos_documento(nome)').eq('id', alvoId).eq('evento_id', eventoId).maybeSingle());
    if (!d) throw new Aviso('Documento não encontrado.');
    const documento = { ...d, nome: d.tipos_documento?.nome || d.descricao || 'Documento' };
    return { documento, paraIA: { ...base, documento: { nome: documento.nome, descricao: d.descricao } } };
  }

  if (agente === 'check') {
    const i = ok(await sb.from('v_planilha').select('id, item_nome, descritivo, unidade, quantidade_final, tipo_memoria').eq('id', alvoId).eq('evento_id', eventoId).maybeSingle());
    if (!i) throw new Aviso('Item não encontrado.');
    const memoria = i.tipo_memoria === 'nenhuma' ? [] : ok(await sb.from(`mem_${i.tipo_memoria}`).select('*').eq('planilha_item_id', i.id).limit(40));
    const fase = ['montagem', 'operacao', 'desmontagem'].includes(corpo.fase) ? corpo.fase : 'montagem';
    return {
      item: { id: i.id, nome: i.item_nome }, fase, idFoto: String(corpo.id_foto || '').slice(0, 60),
      paraIA: { fase, item: { nome: i.item_nome, descritivo: i.descritivo, quantidade: i.quantidade_final, unidade: i.unidade,
        medidas: memoria.map((m: Record<string, unknown>) => Object.fromEntries(Object.entries(m).filter(([k, v]) => v !== null && !SEM_VALOR.test(k)))) } },
    };
  }

  const [catalogo, planilha] = await Promise.all([
    sb.from('catalogo_itens').select('id, nome, unidade, categorias(nome)').eq('ativo', true).is('artistico', null).order('id').then(ok),
    sb.from('v_planilha').select('id, item_nome, descritivo, quantidade, observacao, situacao, atracao_id, artistico').eq('evento_id', eventoId).then(ok),
  ]);
  // deno-lint-ignore no-explicit-any
  const comum = { ...base, catalogo: catalogo.map((c: any) => ({ id: c.id, nome: c.nome, unidade: c.unidade, categoria: c.categorias?.nome })),
    // deno-lint-ignore no-explicit-any
    na_planilha: planilha.filter((p: any) => !p.atracao_id && p.situacao !== 'cancelado').map((p: any) => [p.item_nome, p.descritivo].filter(Boolean).join(' · ')) };

  if (agente === 'rider') {
    const atracao = ok(await sb.from('atracoes').select('id, nome').eq('id', alvoId).eq('evento_id', eventoId).maybeSingle());
    if (!atracao) throw new Aviso('Atração não encontrada.');
    // deno-lint-ignore no-explicit-any
    return { atracao, catalogo, custos: planilha.filter((p: any) => p.atracao_id === atracao.id && p.situacao !== 'cancelado'), paraIA: { ...comum, atracao: atracao.nome } };
  }

  const [modulos, doEvento] = await Promise.all([
    sb.from('modulos').select('codigo, nome, pergunta').eq('disponivel', true).eq('sempre_ativo', false).then(ok),
    sb.from('evento_modulos').select('modulo').eq('evento_id', eventoId).eq('ativo', true).then(ok),
  ]);
  const ligados = new Set(doEvento.map((m: { modulo: string }) => m.modulo));
  const telas = modulos.filter((m: { codigo: string }) => !ligados.has(m.codigo));
  return { catalogo, telas, paraIA: { ...comum, telas_desligadas: telas } };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erro: 'Use POST.' }, 405);
  const auth = req.headers.get('Authorization');
  if (!auth) return json({ erro: 'Entre no sistema.' }, 401);
  const chavePublica = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY');
  if (!chavePublica) return json({ erro: 'Chave pública do Supabase ausente.' }, 500);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, chavePublica, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user } } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!user) return json({ erro: 'Entre no sistema.' }, 401);

  try {
    const corpo = await req.json().catch(() => null);
    const chave = Deno.env.get('ANTHROPIC_API_KEY');
    if (corpo?.agente === 'status') return json({ ia: !!chave });

    const agente = String(corpo?.agente || '');
    const eventoId = Number(corpo?.evento_id), alvoId = Number(corpo?.alvo_id) || 0;
    const entrada = { arquivos: Array.isArray(corpo?.arquivos) ? corpo.arquivos : [], texto: String(corpo?.texto || '') };
    const errado = erroEntrada(agente, entrada);
    if (errado) return json({ erro: errado });
    if (!chave) return json({ erro: 'Falta a chave do Claude (ANTHROPIC_API_KEY) nos segredos do Supabase.' });

    // Quem não é gestor nem planejamento para aqui, antes de gastar (fn_agente_registrar confere de novo)
    const eu = ok(await sb.from('usuarios').select('papel, ativo').eq('id', user.id).maybeSingle());
    if (!eu?.ativo || !['gestor', 'planejamento'].includes(eu.papel)) return json({ erro: 'Os agentes do evento são do gestor e do planejamento.' }, 403);

    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const { count } = await sb.from('agente_execucoes').select('id', { count: 'exact', head: true })
      .in('agente', AGENTES).eq('usuario_id', user.id).eq('dia', hoje).not('modelo', 'is', null);
    if ((count ?? 0) >= LIMITE_LEITURAS_POR_DIA) return json({ erro: `Você já usou as ${LIMITE_LEITURAS_POR_DIA} leituras de hoje. Amanhã libera de novo.` });

    const ctx = await contexto(sb, agente, eventoId, alvoId, corpo);
    const modelo = Deno.env.get('AGENTE_MODELO_LEITURA') || MODELO_PADRAO;
    const registrar = async (sugestoes: unknown[], saida: unknown, uso: { input_tokens?: number; output_tokens?: number } | null, erro: string | null) =>
      ok(await sb.rpc('fn_agente_registrar', {
        p_agente: agente, p_evento: eventoId, p_sugestoes: sugestoes, p_saida: saida, p_modelo: modelo,
        p_tokens_entrada: uso?.input_tokens ?? null, p_tokens_saida: uso?.output_tokens ?? null, p_erro: erro,
      }));

    let uso = null;
    try {
      const claude = new Anthropic({ apiKey: chave, timeout: 120_000, maxRetries: 1 });
      // deno-lint-ignore no-explicit-any
      const resp: any = await claude.beta.messages.create({ ...montarPedido(agente, ctx, entrada, modelo), betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } as any);
      uso = resp.usage;
      const { sugestoes, saida } = montarSugestoes(agente, lerResposta(resp), ctx);
      return json(await registrar(sugestoes, saida, uso, null));
    } catch (e) {
      const erro = String((e as Error)?.message || e).slice(0, 500);
      console.error(agente, erro);
      await registrar([], {}, uso, erro);   // conta para o limite do dia
      return json({ erro: 'O Claude não conseguiu ler agora. Tente de novo em instantes; se repetir, confira a chave e o saldo em console.anthropic.com.' });
    }
  } catch (e) {
    if (e instanceof Aviso) return json({ erro: e.message });
    console.error(e);
    return json({ erro: 'Não foi possível rodar o agente.' }, 500);
  }
});
