// Cartão do Vigia no Painel (docs/agentes.md): o resumo do dia da pessoa. Na primeira visita do dia chama a função agente-vigia,
// que olha os eventos e guarda; depois só lê o que foi guardado. Sem a função publicada, mostra os fatos direto do banco.
import { useEffect, useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { hoje } from '../app/js/util.js';
import { plural } from './comum/texto.js';
import { ok } from './comum/tela.jsx';
import { prioridadesDosFatos } from './painel-regras.js';

const GRAVIDADE = {
  alta: { tag: 'bad', nome: 'Urgente' },
  media: { tag: 'warn', nome: 'Atenção' },
  info: { tag: 'info', nome: 'Novidade' },
};
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const ultimaDeHoje = async (usuario) => ok(await supabase.from('agente_execucoes').select('id, criado_em, modelo, saida, erro')
  .eq('agente', 'vigia').eq('usuario_id', usuario.id).eq('dia', hoje()).order('criado_em', { ascending: false }).limit(1))[0];

async function olharAgora() {
  const { data, error } = await supabase.functions.invoke('agente-vigia', { body: {} });
  if (!error && data?.saida) return data;
  console.warn('Vigia: função indisponível', error);
  const prioridades = prioridadesDosFatos(ok(await supabase.rpc('fn_vigia_fatos')));
  return {
    saida: { resumo: prioridades.length ? 'O que encontrei nos seus eventos:' : 'Nada pedindo atenção nos seus eventos dos próximos 30 dias.', prioridades },
    aviso: 'O Vigia ainda não está publicado no Supabase: estes são os fatos direto do banco, sem resumo e sem sugestões.',
  };
}

async function sugestoesPendentes() {
  const r = await supabase.from('agente_sugestoes').select('id', { count: 'exact', head: true }).eq('status', 'pendente');
  return r.error ? 0 : r.count || 0;
}

/** Sem a tabela do Vigia, o cartão some e o Painel continua. */
export function Vigia({ usuario }) {
  const [estado, setEstado] = useState('buscando');   // buscando, olhando, pronto, erro ou fora
  const [olhada, setOlhada] = useState(null);
  const [pendentes, setPendentes] = useState(0);

  const mostrar = async (dados) => { setPendentes(await sugestoesPendentes()); setOlhada(dados); setEstado('pronto'); };
  async function olhar() {
    setEstado('olhando');
    try { await mostrar(await olharAgora()); } catch (e) { console.warn('Vigia indisponível', e); setEstado('erro'); }
  }
  useEffect(() => {
    ultimaDeHoje(usuario).then((u) => (u ? mostrar(u) : olhar()), () => setEstado('fora'));
  }, []);

  if (estado === 'fora') return null;
  if (estado === 'erro') return <section className="box vigia"><h2>Vigia</h2><div className="msg msg-erro">Não foi possível olhar os eventos agora.</div></section>;
  if (!olhada) {
    return (
      <section className="box vigia" aria-busy="true"><h2>Vigia</h2>
        {[70, 55, 62].map((l) => <span key={l} className="sk sk-linha" style={{ width: `${l}%` }} />)}</section>
    );
  }
  const { saida, modelo, criado_em: criadoEm, aviso } = olhada, prioridades = saida?.prioridades || [], olhando = estado === 'olhando';
  return (
    <section className="box vigia">
      <div className="vigia-topo">
        <h2>Vigia <span className="tag info" title="Agente: olha seus eventos e sugere; nada muda sem alguém aprovar">agente</span></h2>
        <div className="vigia-acoes">
          {pendentes > 0 && <a className="btn btn-ghost btn-sm" href="sugestoes.html">{plural(pendentes, 'sugestão', 'sugestões')} para aprovar →</a>}
          <button type="button" className="btn btn-ghost btn-sm" title="Olhar os eventos de novo agora" disabled={olhando} onClick={olhar}>{olhando ? '↻ Olhando…' : '↻ Olhar de novo'}</button>
        </div>
      </div>
      <p className="vigia-resumo">{saida?.saudacao && <><b>{saida.saudacao}</b> </>}{saida?.resumo}</p>
      {prioridades.length > 0 && <div className="atencao">{prioridades.map((p, i) => {
        const g = GRAVIDADE[p.gravidade] || GRAVIDADE.info;
        return <a key={i} className="atencao-link" href={`evento.html?id=${p.evento_id}`}><span className={`tag ${g.tag}`}>{g.nome}</span><span>{p.texto}</span></a>;
      })}</div>}
      {aviso && <div className="msg msg-info" style={{ marginTop: 10 }}>{aviso}</div>}
      <div className="muted vigia-rodape">{criadoEm && `Olhou às ${hora(criadoEm)} · `}{modelo ? `resumo do Claude (${modelo})` : 'resumo automático, sem IA'}</div>
    </section>
  );
}
