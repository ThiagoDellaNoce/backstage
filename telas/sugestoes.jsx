// Sugestões dos agentes (docs/agentes.md): aprovar ou recusar. Quem grava é a função fn_sugestao_decidir, no banco.
import { useEffect, useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { ACOES, AGENTES, camposDaCorrecao, oQueFaz, textoCorrigido } from '../app/js/agentes-comum.js';
import { janelaCorrecao } from '../app/js/agentes-correcao.js';
import { marcarConta } from '../app/js/movel.js';
import { pode } from '../app/js/permissoes.js';
import { dataCurta } from '../app/js/util.js';
import { abrirTela, ok } from './comum/tela.jsx';
import { Aviso, Cabecalho, Chips, SeloPrioridade } from './comum/pecas.jsx';

const STATUS = {
  pendente: { nome: 'Pendentes', vazio: 'Nenhuma sugestão esperando aprovação. 🎉' },
  aprovada: { nome: 'Aprovadas', vazio: 'Nenhuma sugestão aprovada ainda.' },
  recusada: { nome: 'Recusadas', vazio: 'Nenhuma sugestão recusada.' },
};
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

async function buscar() {
  const [sugestoes, usuarios] = await Promise.all([
    supabase.from('agente_sugestoes')
      .select('id, evento_id, agente, chave, acao, titulo, motivo, dados, status, criado_em, decidido_por, decidido_em, resultado_id, eventos(nome, data_evento)')
      .order('criado_em', { ascending: false }).limit(500),
    supabase.from('usuarios').select('id, nome'),
  ]);
  if (sugestoes.error) console.error(sugestoes.error);
  return { sugestoes: sugestoes.data, usuarios: usuarios.data || [] };
}

/** Agrupa por evento (o mais próximo primeiro), mantendo a ordem de chegada dentro do evento. */
function porEvento(lista) {
  const grupos = new Map();
  for (const s of lista) {
    if (!grupos.has(s.evento_id)) grupos.set(s.evento_id, { evento: s.eventos || { nome: 'Evento' }, id: s.evento_id, itens: [] });
    grupos.get(s.evento_id).itens.push(s);
  }
  return [...grupos.values()].sort((a, b) => String(a.evento.data_evento || '').localeCompare(String(b.evento.data_evento || '')) || a.id - b.id);
}

function Cartao({ sugestao: s, usuarios, aoDecidir, aoCorrigir }) {
  const [salvando, setSalvando] = useState(false);
  const acao = ACOES[s.acao], decidida = s.status !== 'pendente', corrigido = textoCorrigido(s);
  const decidir = async (aprovar) => { setSalvando(true); await aoDecidir(s, aprovar); setSalvando(false); };
  return (
    <article className={`box sug-card${decidida ? ' sug-decidida' : ''}`} data-id={s.id}>
      <div className="sug-topo">
        <div className="selos">
          {s.acao === 'ponto_atencao' && <SeloPrioridade valor={Number(s.dados?.prioridade ?? 70)} />}
          <span className="tag info">{AGENTES[s.agente] || s.agente}</span>
        </div>
        <span className="muted">{quando(s.criado_em)}</span>
      </div>
      <div className="sug-titulo">{s.titulo}</div>
      {s.motivo && <div className="muted">{s.motivo}</div>}
      {corrigido && <div><span className="tag ok">Corrigido: {corrigido}</span></div>}
      <div className="muted">Ao aprovar: {oQueFaz(s)}.</div>
      {decidida ? (
        <div className="sug-decisao">
          {s.status === 'aprovada' ? <span className="tag ok">Aprovada</span> : <span className="tag">Recusada</span>}{' '}
          <span className="muted">por {usuarios.find((u) => u.id === s.decidido_por)?.nome || '—'} · {quando(s.decidido_em)}</span>{' '}
          {s.status === 'aprovada' && acao?.href && <a href={acao.href(s)}>abrir {acao.tela} →</a>}
        </div>
      ) : (
        <div className="sug-acoes">
          <button type="button" className="btn btn-primary btn-sm" disabled={salvando} onClick={() => decidir(true)}>✓ Aprovar</button>
          {camposDaCorrecao(s).length > 0 && <button type="button" className="btn btn-ghost btn-sm" disabled={salvando} onClick={() => aoCorrigir(s)}>Corrigir</button>}
          <button type="button" className="btn btn-ghost btn-sm" disabled={salvando} onClick={() => decidir(false)}>Recusar</button>
        </div>
      )}
    </article>
  );
}

function Sugestoes({ usuario, dados }) {
  const [sugestoes, setSugestoes] = useState(dados.sugestoes);
  const [filtro, setFiltro] = useState('pendente');
  const [aviso, setAviso] = useState(null);
  const pendentes = sugestoes?.filter((s) => s.status === 'pendente').length;
  useEffect(() => { if (pendentes != null) marcarConta('sugestoes.html', pendentes, `${pendentes} sugestão(ões) para aprovar`); }, [pendentes]);
  if (!sugestoes) return <><h1>Sugestões dos agentes</h1><div className="msg msg-info">Os agentes ainda não foram ligados neste banco (migration 28, ver docs/agentes.md).</div></>;

  const com = (status) => sugestoes.filter((s) => s.status === status);
  const grupos = porEvento(com(filtro));

  async function decidir(s, aprovar) {
    try {
      const r = ok(await supabase.rpc('fn_sugestao_decidir', { p_id: s.id, p_aprovar: aprovar }));
      const decidida = { ...s, status: r.status, resultado_id: r.resultado_id, decidido_por: usuario.id, decidido_em: new Date().toISOString() };
      setSugestoes((lista) => lista.map((x) => (x.id === s.id ? decidida : x)));
      const acao = ACOES[s.acao];
      setAviso({ tipo: 'info', texto: aprovar
        ? <>Aprovada em <b>{s.eventos?.nome || 'evento'}</b>. {acao?.href && <a href={acao.href(s)}>Abrir {acao.tela} →</a>}</>
        : 'Recusada. O agente não vai sugerir isso de novo.' });
    } catch (e) {
      console.error(e);
      setAviso({ tipo: 'erro', texto: e?.message || 'Não foi possível salvar a decisão. Tente de novo.' });
    }
  }

  async function corrigir(s) {
    const nova = await janelaCorrecao(s, async (mudancas) => ok(await supabase.rpc('fn_sugestao_corrigir', { p_id: s.id, p_mudancas: mudancas })));
    if (nova) setSugestoes((lista) => lista.map((x) => (x.id === s.id ? { ...x, dados: nova.dados } : x)));
  }

  return (
    <>
      <Cabecalho titulo="Sugestões dos agentes">Os agentes só sugerem. Nada muda no evento até alguém da equipe aprovar.</Cabecalho>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      <Chips rotulo="Situação" valor={filtro} opcoes={Object.entries(STATUS).map(([k, v]) => [k, `${v.nome} (${com(k).length})`])} aoEscolher={(v) => { setFiltro(v); setAviso(null); }} />
      {!grupos.length && <div className="box vazio">{STATUS[filtro].vazio}</div>}
      {grupos.map((g) => (
        <section key={g.id} className="sug-grupo">
          <h2>
            <a href={`evento.html?id=${g.id}`}>{g.evento.nome}</a>
            {g.evento.data_evento && <> <span className="muted">· {dataCurta(g.evento.data_evento)}</span></>}
            {filtro === 'pendente' && <> <a className="sug-aba" href={`agentes.html?id=${g.id}`}>abrir aba Agentes →</a></>}
          </h2>
          <div className="sug-lista">{g.itens.map((s) => <Cartao key={s.id} sugestao={s} usuarios={dados.usuarios} aoDecidir={decidir} aoCorrigir={corrigir} />)}</div>
        </section>
      ))}
    </>
  );
}

abrirTela('sugestoes', {
  Tela: Sugestoes,
  buscar,
  podeVer: () => pode('sugestoes'),
  semAcesso: 'A tela de sugestões é só para gestores e planejamento.',
  erro: 'Não foi possível carregar as sugestões. Recarregue a página em instantes.',
});
