// Vigia: pedido ao Claude, leitura da resposta e resumo sem IA.
// Puro (sem Deno e sem rede): roda dentro da Edge Function e nos testes do node (tests/js/vigia.test.mjs).

export const MODELO_PADRAO = 'claude-haiku-5-5';
export const LIMITE_IA_POR_DIA = 8;      // execuções com IA por pessoa por dia; passou disso, vale o resumo automático
export const MAX_PRIORIDADES = 6;
const GRAVIDADES = ['alta', 'media', 'info'];
const ordemGrav = (g) => { const i = GRAVIDADES.indexOf(g); return i < 0 ? 9 : i; };
const cortar = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };

export const SISTEMA = `Você é o Vigia do Backstage, o sistema de produção de eventos da EXP Produções.
Toda manhã você lê os fatos dos eventos de uma pessoa da equipe e escreve um resumo curto do que ela precisa resolver.

Regras:
- Use SÓ os fatos recebidos. Nunca invente número, nome, data, valor ou evento.
- Comece pelo que é urgente (gravidade "alta") e pelos eventos mais próximos (dias_para_evento menor).
- Junte fatos parecidos do mesmo evento numa prioridade só. No máximo ${MAX_PRIORIDADES} prioridades.
- Cada prioridade é uma frase curta (até 160 caracteres), começando por um verbo ("Cobre…", "Confira…", "Anexe…"), com o nome do evento.
- Não repita o que já está em pontos_abertos: a equipe já levantou.
- Se não houver fatos, diga que está tudo em dia, sem inventar tarefas.
- Português do Brasil, direto, leve, sem jargão.

Responda APENAS com um JSON neste formato, sem texto antes ou depois:
{"saudacao": "Bom dia, Nome.", "resumo": "uma ou duas frases", "prioridades": [{"evento_id": 1, "texto": "…", "gravidade": "alta"}]}`;

/** Há algum fato para resumir? */
export const temFatos = (fatos) => (fatos?.eventos || []).some((e) => (e.fatos || []).length);

/** Só o que o modelo precisa ler (menos tokens). */
export function compactar(fatos) {
  return {
    hoje: fatos.hoje,
    pessoa: fatos.usuario?.nome || null,
    eventos: (fatos.eventos || []).map((e) => ({
      evento_id: e.id, nome: e.nome, cidade: e.cidade || undefined, status: e.status,
      data_evento: e.data_evento, dias_para_evento: e.dias_para_evento,
      fatos: (e.fatos || []).map((f) => ({ gravidade: f.gravidade, texto: f.texto })),
      pontos_abertos: (e.pontos_abertos || []).map((p) => p.mensagem),
    })),
  };
}

/** Corpo do pedido para a API de mensagens do Claude. */
export function montarPedido(fatos, modelo = MODELO_PADRAO, hora = 8) {
  return {
    model: modelo,
    max_tokens: 4000,                     // o raciocínio do modelo conta aqui; com 1000 a resposta podia vir cortada
    output_config: { effort: 'low' },
    system: SISTEMA,
    messages: [{
      role: 'user',
      content: `Agora são ${hora}h. Fatos de hoje (JSON):\n${JSON.stringify(compactar(fatos))}`,
    }],
  };
}

/** Saudação pela hora local. */
export function saudacao(hora, nome) {
  const primeiro = String(nome || '').trim().split(/\s+/)[0];
  const s = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  return primeiro ? `${s}, ${primeiro}.` : `${s}.`;
}

/**
 * Confere e limpa a saída do modelo: só eventos que estão nos fatos, gravidade conhecida,
 * textos cortados, no máximo MAX_PRIORIDADES. Lança erro se não der para aproveitar.
 */
export function validarSaida(obj, fatos) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('resposta fora do formato');
  const ids = new Set((fatos?.eventos || []).map((e) => Number(e.id)));
  const prioridades = (Array.isArray(obj.prioridades) ? obj.prioridades : [])
    .filter((p) => p && ids.has(Number(p.evento_id)) && cortar(p.texto, 220))
    .map((p) => ({
      evento_id: Number(p.evento_id),
      texto: cortar(p.texto, 220),
      gravidade: GRAVIDADES.includes(p.gravidade) ? p.gravidade : 'info',
    }))
    .slice(0, MAX_PRIORIDADES);
  const resumo = cortar(obj.resumo, 400);
  if (!resumo && !prioridades.length) throw new Error('resposta vazia');
  return { saudacao: cortar(obj.saudacao, 80), resumo, prioridades, origem: 'ia' };
}

/** Tira o JSON do texto do modelo (aceita cercas ``` e texto em volta). */
export function extrairJson(texto) {
  const t = String(texto || '');
  const ini = t.indexOf('{');
  const fim = t.lastIndexOf('}');
  if (ini < 0 || fim <= ini) throw new Error('resposta sem JSON');
  return JSON.parse(t.slice(ini, fim + 1));
}

/** Lê a resposta da API de mensagens: { saida, tokensEntrada, tokensSaida }. */
export function lerResposta(resp, fatos) {
  const texto = (resp?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const saida = validarSaida(extrairJson(texto), fatos);
  return { saida, tokensEntrada: resp?.usage?.input_tokens ?? null, tokensSaida: resp?.usage?.output_tokens ?? null };
}

/** Resumo só com regras (sem chave da API, sem fatos, IA fora do ar ou limite do dia). */
export function resumoSemIA(fatos, hora = 8) {
  const todos = [];
  for (const e of fatos?.eventos || []) {
    for (const f of e.fatos || []) todos.push({ e, f });
  }
  todos.sort((a, b) => ordemGrav(a.f.gravidade) - ordemGrav(b.f.gravidade)
    || a.e.dias_para_evento - b.e.dias_para_evento || a.e.id - b.e.id);
  const altas = todos.filter((x) => x.f.gravidade === 'alta').length;
  const medias = todos.filter((x) => x.f.gravidade === 'media').length;
  const eventos = new Set(todos.filter((x) => x.f.gravidade !== 'info').map((x) => x.e.id)).size;
  const n = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;

  let resumo;
  if (!todos.length) resumo = 'Nada pedindo atenção nos seus eventos dos próximos 30 dias.';
  else if (!altas && !medias) resumo = 'Nada urgente. Só novidades para acompanhar.';
  else {
    resumo = [altas && n(altas, 'ponto urgente', 'pontos urgentes'), medias && n(medias, 'para acompanhar', 'para acompanhar')]
      .filter(Boolean).join(' e ') + ` em ${n(eventos, 'evento', 'eventos')}.`;
  }

  return {
    saudacao: saudacao(hora, fatos?.usuario?.nome),
    resumo,
    prioridades: todos.slice(0, MAX_PRIORIDADES).map(({ e, f }) => ({
      evento_id: e.id, texto: cortar(`${e.nome}: ${f.texto}`, 220), gravidade: f.gravidade,
    })),
    origem: 'regras',
  };
}
