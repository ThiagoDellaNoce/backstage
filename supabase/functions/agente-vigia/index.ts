// Edge Function do agente Vigia (branch agentes · docs/agentes.md).
//
// 1. Lê os fatos com o login de quem chamou: o banco só devolve os eventos que a pessoa vê (RLS).
// 2. Se houver ANTHROPIC_API_KEY, pede ao Claude um resumo curto. Sem chave, com erro ou
//    passado o limite do dia, vale o resumo automático (só regras). A tela funciona igual.
// 3. Grava a execução e as sugestões novas (fn_vigia_registrar). Nada muda no evento:
//    as sugestões esperam alguém aprovar na tela Sugestões dos agentes.
//
// Segredos (Supabase → Edge Functions → Secrets, ou `supabase secrets set`):
//   ANTHROPIC_API_KEY  chave da API do Claude (console.anthropic.com). Nunca no código.
//   AGENTE_MODELO      opcional; padrão em vigia.js (MODELO_PADRAO).
//
// Publicada com verify_jwt desligado (`supabase functions deploy agente-vigia --no-verify-jwt`):
// o login é conferido aqui dentro (auth.getUser), o que funciona com as chaves novas do Supabase
// (sb_publishable_…). Sem login válido a função responde 401 e não lê nada.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { LIMITE_IA_POR_DIA, MODELO_PADRAO, lerResposta, montarPedido, resumoSemIA, temFatos } from './vigia.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const horaBrasilia = () =>
  Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }).format(new Date()));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erro: 'Use POST.' }, 405);

  const auth = req.headers.get('Authorization');
  if (!auth) return json({ erro: 'Entre no sistema.' }, 401);

  // Chave pública do projeto: a que o navegador mandou (apikey = a publicável do config.js) ou a do ambiente
  const chavePublica = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY');
  if (!chavePublica) return json({ erro: 'Chave pública do Supabase ausente.' }, 500);

  // Cliente com o login de quem chamou (nunca a service_role): vale o RLS
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, chavePublica, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = auth.replace(/^Bearer\s+/i, '');
  const { data: { user } } = await sb.auth.getUser(token);   // confere o login no servidor de autenticação
  if (!user) return json({ erro: 'Entre no sistema.' }, 401);

  // 1. Fatos (só regras)
  const { data: fatos, error: erroFatos } = await sb.rpc('fn_vigia_fatos');
  if (erroFatos) return json({ erro: erroFatos.message }, 400);

  const hora = horaBrasilia();
  let saida = resumoSemIA(fatos, hora);
  let modelo: string | null = null;
  let tokensEntrada: number | null = null;
  let tokensSaida: number | null = null;
  let erroIA: string | null = null;

  // 2. Resumo pelo Claude (opcional)
  const chave = Deno.env.get('ANTHROPIC_API_KEY');
  if (chave && temFatos(fatos)) {
    const { count } = await sb.from('agente_execucoes')
      .select('id', { count: 'exact', head: true })
      .eq('agente', 'vigia').eq('usuario_id', user.id).eq('dia', fatos.hoje).not('modelo', 'is', null);
    if ((count ?? 0) < LIMITE_IA_POR_DIA) {
      modelo = Deno.env.get('AGENTE_MODELO') || MODELO_PADRAO;
      try {
        const r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify(montarPedido(fatos, modelo, hora)),
          signal: AbortSignal.timeout(30_000),
        });
        const resp = await r.json();
        if (!r.ok) throw new Error(resp?.error?.message || `HTTP ${r.status}`);
        const lido = lerResposta(resp, fatos);
        saida = lido.saida;
        tokensEntrada = lido.tokensEntrada;
        tokensSaida = lido.tokensSaida;
      } catch (e) {
        erroIA = String((e as Error)?.message || e).slice(0, 500);   // fica o resumo automático
      }
    }
  }

  // 3. Grava a execução (conta para o limite do dia mesmo se a IA falhou) e as sugestões novas
  const { data: reg, error: erroReg } = await sb.rpc('fn_vigia_registrar', {
    p_saida: saida, p_modelo: modelo, p_tokens_entrada: tokensEntrada, p_tokens_saida: tokensSaida, p_erro: erroIA,
  });
  if (erroReg) return json({ erro: erroReg.message }, 400);

  return json({
    saida,
    modelo: erroIA ? null : modelo,
    aviso: erroIA ? 'A IA não respondeu agora; este é o resumo automático.' : null,
    execucao_id: reg?.execucao_id ?? null,
    sugestoes_novas: reg?.sugestoes_novas ?? 0,
    criado_em: new Date().toISOString(),
  });
});
