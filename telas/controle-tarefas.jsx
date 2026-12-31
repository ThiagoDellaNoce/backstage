// Controle de tarefas (gestão e planejamento): todas as tarefas, em gavetas por evento ou por produtor, com filtros.
import { useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { prazoInfo, textoErro, TIPO } from '../app/js/tarefas-comum.js';
import { desempenhoDe, diaLocal, NINGUEM, nomeProdutor, produtorDe, somarTarefas } from '../app/js/tarefas-regras.js';
import { dataCurta, faltam, hoje, somarDias } from '../app/js/util.js';
import { Cabecalho, Chips, Escolha, Kpi, Vazio } from './comum/pecas.jsx';
import { AbasControle, LinhaTarefa, useTarefas } from './comum/tarefas.jsx';
import { abrirTela, ok } from './comum/tela.jsx';

const SITUACOES = {
  abertas: { nome: 'Abertas', f: (t) => t.status === 'aberta' },
  atrasadas: { nome: 'Atrasadas', f: (t) => desempenhoDe(t) === 'atrasada' },
  concluidas: { nome: 'Concluídas', f: (t) => t.status === 'concluida' },
  canceladas: { nome: 'Canceladas', f: (t) => t.status === 'cancelada' },
  todas: { nome: 'Todas', f: () => true },
};
const SEM_EVENTO = 'Tarefas gerais (sem evento)';
const encerrado = (evento) => ['encerrado', 'cancelado'].includes(evento?.status);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

const buscarTarefas = async () => ok(await supabase.from('v_tarefas').select('*').order('prazo').limit(5000));
async function buscar() {
  const [tarefas, eventos, usuarios] = await Promise.all([
    buscarTarefas(),
    supabase.from('eventos').select('id, nome, data_evento, data_fim, status').order('data_evento').then(ok),
    supabase.from('usuarios').select('id, nome, papel').eq('ativo', true).order('nome').then(ok),
  ]);
  return { tarefas, eventos, usuarios };
}

/** Gavetas recolhidas, guardadas no navegador. */
function useRecolhidos() {
  const CHAVE = 'backstage-controle-recolhidos';
  const [recolhidos, setRecolhidos] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem(CHAVE))); } catch { return new Set(); } });
  const mudar = (chaves, recolher) => {
    const novo = new Set(recolhidos);
    for (const k of chaves) if (recolher) novo.add(k); else novo.delete(k);
    setRecolhidos(novo);
    try { localStorage.setItem(CHAVE, JSON.stringify([...novo])); } catch { /* sem localStorage */ }
  };
  return [recolhidos, mudar];
}

/** Abertas primeiro, pelo prazo; depois as fechadas, da mais recente para a mais antiga. */
const ordenar = (a, b) => (a.status !== 'aberta') - (b.status !== 'aberta')
  || (a.status === 'aberta' ? a.prazo.localeCompare(b.prazo) : (b.concluida_em || '').localeCompare(a.concluida_em || '')) || a.id - b.id;

/** Junta as tarefas em gavetas: { k, nome, evento?, itens }. */
function agrupar(tarefas, porEvento, { eventos, usuarios }) {
  const grupos = new Map();
  for (const t of tarefas) {
    const k = porEvento ? `e:${t.evento_id || 0}` : `p:${produtorDe(t)}`;
    if (!grupos.has(k)) {
      const nome = porEvento ? t.evento_nome || SEM_EVENTO : nomeProdutor(produtorDe(t), usuarios);
      grupos.set(k, { k, nome, itens: [], evento: porEvento && eventos.find((e) => e.id === t.evento_id), ordem: porEvento ? `${t.evento_id ? 0 : 1}${t.data_evento || ''}` : nome });
    }
    grupos.get(k).itens.push(t);
  }
  return [...grupos.values()].sort((a, b) => a.ordem.localeCompare(b.ordem));
}

function Gaveta({ grupo: g, porEvento, fechada, aoAlternar, ...linha }) {
  const atrasadas = g.itens.filter((t) => prazoInfo(t).atrasada).length;
  const extra = porEvento
    ? [g.evento?.data_evento && `${dataCurta(g.evento.data_evento)} · ${faltam(g.evento).texto}`, plural(new Set(g.itens.map(produtorDe)).size, 'produtor', 'produtores')]
    : [plural(new Set(g.itens.map((t) => t.evento_id || 0)).size, 'evento', 'eventos')];
  return (
    <>
      <div className={`tarefas-grupo${fechada ? ' recolhido' : ''}`}>
        <button type="button" className="grupo-gaveta" aria-expanded={!fechada} title={`${fechada ? 'Mostrar' : 'Recolher'} estas tarefas`} onClick={aoAlternar}>
          <span className="seta" aria-hidden="true">{fechada ? '▸' : '▾'}</span><b>{g.nome}</b>{' '}
          <span className="muted">· {[...extra, plural(g.itens.length, 'tarefa', 'tarefas')].filter(Boolean).join(' · ')}
            {atrasadas > 0 && <> · <span className="txt-bad">{plural(atrasadas, 'atrasada', 'atrasadas')}</span></>}</span>
        </button>
        {g.evento && <a href={`tarefas.html?id=${g.evento.id}`} style={{ fontSize: 13 }}>Tarefas do evento →</a>}
      </div>
      {!fechada && g.itens.map((t) => <LinhaTarefa key={t.id} tarefa={t} comEvento={!porEvento} {...linha} />)}
    </>
  );
}

function Controle({ usuario, dados }) {
  const { eventos, usuarios } = dados;
  const { tarefas, abrir, concluir, criar } = useTarefas({ usuario, usuarios, inicial: dados.tarefas, buscar: buscarTarefas });
  const [situacao, setSituacao] = useState('abertas');
  const [f, setF] = useState({ produtor: '', tipo: '', evento: '', busca: '', encerrados: false, agrupar: 'evento' });
  const mudar = (campo) => (v) => setF((x) => ({ ...x, [campo]: v }));
  const [recolhidos, recolher] = useRecolhidos();

  const evento = (id) => eventos.find((e) => e.id === id);
  const produtores = [...new Set(tarefas.map(produtorDe))].map((id) => [id || NINGUEM, nomeProdutor(id, usuarios)]).sort((a, b) => a[1].localeCompare(b[1]));
  const comTarefa = eventos.filter((e) => tarefas.some((t) => t.evento_id === e.id));   // já vêm por data

  // todos os filtros menos a situação, que mostra a contagem dentro deles
  const termo = f.busca.trim().toLowerCase();
  const filtradas = tarefas.filter((t) => (f.encerrados || !encerrado(evento(t.evento_id)))
    && (!f.produtor || (produtorDe(t) || NINGUEM) === f.produtor) && (!f.tipo || t.tipo === f.tipo)
    && (!f.evento || String(t.evento_id || 0) === f.evento)
    && (!termo || `${t.titulo_final} ${t.item_nome || ''} ${t.evento_nome || ''} ${t.responsavel_nome || ''}`.toLowerCase().includes(termo)));
  const da = (s) => filtradas.filter(SITUACOES[s].f);

  // no topo: abertas e atrasadas agora; concluídas e % no prazo nos últimos 30 dias
  const desde = somarDias(hoje(), -29), atrasadas = da('atrasadas');
  const recentes = da('concluidas').filter((t) => diaLocal(t.concluida_em) >= desde);
  const { pct } = somarTarefas([...recentes, ...atrasadas]);

  const porEvento = f.agrupar === 'evento';
  const grupos = agrupar(da(situacao).sort(ordenar), porEvento, dados);
  const todasFechadas = grupos.every((g) => recolhidos.has(g.k));

  return (
    <>
      <Cabecalho titulo="Controle de tarefas" botao={<button type="button" className="btn btn-primary" onClick={() => criar({ eventos: eventos.filter((e) => !encerrado(e)) })}>+ Nova tarefa</button>}>
        Todas as tarefas de todos os eventos. Visível só para gestão e planejamento.</Cabecalho>
      <AbasControle ativa="lista" />
      <div className="kpis">
        <Kpi titulo="Abertas" valor={da('abertas').length} />
        <Kpi titulo="Atrasadas" valor={atrasadas.length} cor={atrasadas.length ? 'var(--danger)' : undefined} />
        <Kpi titulo="Concluídas · últimos 30 dias" valor={recentes.length} />
        <Kpi titulo="No prazo · últimos 30 dias" valor={pct == null ? '—' : `${pct}%`} />
      </div>
      <div className="filtros hist-filtros">
        <Escolha rotulo="Produtor" vazio="Todos os produtores" valor={f.produtor} opcoes={produtores} aoMudar={mudar('produtor')} />
        <Escolha rotulo="Etapa" vazio="Todas as etapas" valor={f.tipo} opcoes={Object.entries(TIPO).map(([k, v]) => [k, v.nome])} aoMudar={mudar('tipo')} />
        <Escolha rotulo="Evento" vazio="Todos os eventos" valor={f.evento} opcoes={[['0', SEM_EVENTO], ...comTarefa.map((e) => [e.id, e.nome])]} aoMudar={mudar('evento')} />
        <input type="search" placeholder="Buscar tarefa ou item…" aria-label="Buscar" value={f.busca} onChange={(e) => mudar('busca')(e.target.value)} />
        <Escolha rotulo="Agrupar" valor={f.agrupar} opcoes={[['evento', 'Agrupar por evento'], ['produtor', 'Agrupar por produtor']]} aoMudar={mudar('agrupar')} />
        <label className="marcar"><input type="checkbox" id="c-enc" checked={f.encerrados} onChange={(e) => mudar('encerrados')(e.target.checked)} /> Eventos encerrados e cancelados</label>
      </div>
      <Chips rotulo="Situação" valor={situacao} opcoes={Object.entries(SITUACOES).map(([k, s]) => [k, `${s.nome} (${da(k).length})`])} aoEscolher={setSituacao} />
      <section className="box">
        <div className="cab-box"><h2>{SITUACOES[situacao].nome}</h2>
          {grupos.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => recolher(grupos.map((g) => g.k), !todasFechadas)}>{todasFechadas ? '▾ Abrir todos' : '▸ Recolher todos'}</button>}</div>
        {!grupos.length && <Vazio>Nenhuma tarefa com esses filtros.</Vazio>}
        {grupos.length > 0 && <div className="tarefas-lista">{grupos.map((g) => {
          const fechada = recolhidos.has(g.k);
          return <Gaveta key={g.k} grupo={g} porEvento={porEvento} fechada={fechada} aoAlternar={() => recolher([g.k], !fechada)} usuario={usuario} aoAbrir={abrir} aoConcluir={concluir} />;
        })}</div>}
      </section>
      <div className="muted" style={{ fontSize: 13 }}>Clique na tarefa para abrir. Aprovações abertas aparecem como "Gestão (aprovações)"; depois de respondidas, contam para quem aprovou.</div>
    </>
  );
}

abrirTela('controle', {
  Tela: Controle,
  buscar,
  podeVer: (usuario) => usuario.admin,
  semAcesso: 'O Controle de tarefas é só para gestão e planejamento.',
  voltar: ['painel.html#tarefas', 'Ver minhas tarefas'],
  erro: (e) => `Não foi possível carregar as tarefas. ${textoErro(e)}`,
});
