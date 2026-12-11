// Cartão do Vigia no Painel (branch agentes · docs/agentes.md).
// Mostra o resumo do dia da pessoa. Na primeira visita do dia, chama a Edge Function agente-vigia,
// que lê os fatos, pede o resumo ao Claude (se houver chave) e guarda. Depois, só lê o que foi guardado.
// Sem a migration 28 o cartão some. Sem a função publicada, mostra os fatos direto do banco.
import { supabase } from './supabase.js';
import { esc, hoje } from './util.js';

const GRAV = {
  alta: { tag: 'bad', nome: 'Urgente' },
  media: { tag: 'warn', nome: 'Atenção' },
  info: { tag: 'info', nome: 'Novidade' },
};
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Fatos do banco → mesmo formato do resumo (quando a função não está publicada). */
export function prioridadesDosFatos(fatos, max = 6) {
  const ordem = { alta: 0, media: 1, info: 2 };
  const todos = (fatos?.eventos || []).flatMap((e) => (e.fatos || []).map((f) => ({ e, f })));
  todos.sort((a, b) => (ordem[a.f.gravidade] ?? 9) - (ordem[b.f.gravidade] ?? 9) || a.e.dias_para_evento - b.e.dias_para_evento);
  return todos.slice(0, max).map(({ e, f }) => ({ evento_id: e.id, texto: `${e.nome}: ${f.texto}`, gravidade: f.gravidade }));
}

/** HTML do conteúdo do cartão (sem acesso ao banco). */
export function htmlVigia({ saida, modelo, criado_em, aviso, pendentes }) {
  const prio = saida?.prioridades || [];
  const origem = modelo ? `resumo do Claude (${esc(modelo)})` : 'resumo automático, sem IA';
  return `
    <div class="vigia-topo">
      <h2>Vigia <span class="tag info" title="Agente: olha seus eventos e sugere; nada muda sem alguém aprovar">agente</span></h2>
      <div class="vigia-acoes">
        ${pendentes ? `<a class="btn btn-ghost btn-sm" href="sugestoes.html">${pendentes} sugest${pendentes === 1 ? 'ão' : 'ões'} para aprovar →</a>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" data-vigia-atualizar title="Olhar os eventos de novo agora">↻ Olhar de novo</button>
      </div>
    </div>
    <p class="vigia-resumo">${saida?.saudacao ? `<b>${esc(saida.saudacao)}</b> ` : ''}${esc(saida?.resumo || '')}</p>
    ${prio.length ? `<div class="atencao">${prio.map((p) => {
      const g = GRAV[p.gravidade] || GRAV.info;
      return `<a class="atencao-link" href="evento.html?id=${Number(p.evento_id)}"><span class="tag ${g.tag}">${g.nome}</span><span>${esc(p.texto)}</span></a>`;
    }).join('')}</div>` : ''}
    ${aviso ? `<div class="msg msg-info" style="margin-top:10px">${esc(aviso)}</div>` : ''}
    <div class="muted vigia-rodape">${criado_em ? `Olhou às ${hora(criado_em)} · ` : ''}${origem}</div>`;
}

/** Monta o cartão dentro de `sec` (a seção já existe no Painel, escondida). */
export async function montarVigia(sec, usuario) {
  if (!sec) return;

  // Última execução de hoje (sem a migration 28, dá erro: o cartão fica escondido)
  const ult = await supabase.from('agente_execucoes')
    .select('id, criado_em, modelo, saida, erro')
    .eq('agente', 'vigia').eq('usuario_id', usuario.id).eq('dia', hoje())
    .order('criado_em', { ascending: false }).limit(1);
  if (ult.error) { sec.remove(); return; }

  const pendentes = async () => {
    const r = await supabase.from('agente_sugestoes').select('id', { count: 'exact', head: true }).eq('status', 'pendente');
    return r.error ? 0 : r.count || 0;
  };
  const desenhar = async (dados) => {
    sec.innerHTML = htmlVigia({ ...dados, pendentes: await pendentes() });
    sec.removeAttribute('aria-busy');
    sec.querySelector('[data-vigia-atualizar]').addEventListener('click', olhar);
  };

  async function olhar() {
    const b = sec.querySelector('[data-vigia-atualizar]');
    if (b) { b.disabled = true; b.textContent = '↻ Olhando…'; }
    else sec.innerHTML = '<h2>Vigia</h2><span class="sk sk-linha" style="width:70%"></span><span class="sk sk-linha" style="width:55%"></span>';

    const { data, error } = await supabase.functions.invoke('agente-vigia', { body: {} });
    if (!error && data?.saida) {
      await desenhar(data);
      return;
    }
    // Função não publicada ou fora do ar: mostra os fatos direto do banco (sem gravar nada)
    console.warn('Vigia: função indisponível', error);
    const f = await supabase.rpc('fn_vigia_fatos');
    if (f.error) {
      sec.innerHTML = '<h2>Vigia</h2><div class="msg msg-erro">Não foi possível olhar os eventos agora.</div>';
      sec.removeAttribute('aria-busy');
      return;
    }
    const prioridades = prioridadesDosFatos(f.data);
    await desenhar({
      saida: { resumo: prioridades.length ? 'O que encontrei nos seus eventos:' : 'Nada pedindo atenção nos seus eventos dos próximos 30 dias.', prioridades },
      aviso: 'O Vigia ainda não está publicado no Supabase: estes são os fatos direto do banco, sem resumo e sem sugestões.',
    });
  }

  if (ult.data.length) await desenhar(ult.data[0]);
  else await olhar();   // primeira visita do dia
}
