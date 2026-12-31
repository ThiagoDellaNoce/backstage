// Desempenho das tarefas (gestão e planejamento): por evento, por produtor dentro do evento e por produtor no geral.
// Contas em app/js/tarefas-regras.js.
import { useRef, useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { textoErro } from '../app/js/tarefas-comum.js';
import { DESEMPENHO, DESEMPENHOS, diaLocal, NINGUEM, nomeProdutor, produtorDe, somarTarefas } from '../app/js/tarefas-regras.js';
import { dataCurta, hoje, numBr, somarDias } from '../app/js/util.js';
import { abrirTela, ok } from './comum/tela.jsx';
import { Abas, Cabecalho, ComDica, Escolha, Kpi, Legenda, LinhaBarra, Vazio } from './comum/pecas.jsx';

const PERIODOS = [[30, 'Últimos 30 dias'], [90, 'Últimos 90 dias'], [180, 'Últimos 6 meses'], [365, 'Último ano'], [0, 'Tudo']];

async function buscar() {
  const [tarefas, eventos, usuarios] = await Promise.all([
    supabase.from('v_tarefas').select('*').order('prazo').limit(5000),
    supabase.from('eventos').select('id, nome, data_evento, data_fim, status').order('data_evento'),
    supabase.from('usuarios').select('id, nome, papel').order('nome'),   // inclui quem saiu: o histórico continua valendo
  ].map((c) => c.then(ok)));
  return { tarefas, eventos, usuarios };
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const txtMedia = (m) => (m == null ? 'sem conclusões' : m < 1 ? 'menos de 1 dia' : `${numBr(Math.round(m * 10) / 10)} ${m < 1.95 ? 'dia' : 'dias'}`);
const porPct = (a, b) => (b.x.pct ?? -1) - (a.x.pct ?? -1) || b.x.total - a.x.total;

/** Uma barra por grupo de tarefas (chave), na ordem pedida. */
function Grafico({ tarefas, chave, nome, sub, ordenar, aoEscolher }) {
  const grupos = new Map();
  for (const t of tarefas) { const k = chave(t); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(t); }
  const linhas = [...grupos].map(([k, lista]) => ({ k, x: somarTarefas(lista) })).filter((l) => l.x.total).sort(ordenar);
  if (!linhas.length) return <Vazio>Nenhuma tarefa no período.</Vazio>;
  const max = Math.max(...linhas.map((l) => l.x.total));
  return (
    <div className="resp-linhas">{linhas.map(({ k, x }) => (
      <LinhaBarra key={k} nome={nome(k)} sub={sub(k, x)} max={max} aoEscolher={aoEscolher && k ? () => aoEscolher(k) : undefined}
        partes={DESEMPENHOS.map((d) => ({ ...DESEMPENHO[d], valor: x[d] }))}>
        <b>{x.pct == null ? 'nada vencido ainda' : `${x.pct}% no prazo`}</b>
        <span className="muted">{plural(x.total, 'tarefa', 'tarefas')} · {x.no_prazo} no prazo · {x.com_atraso} com atraso
          {x.atrasada > 0 && <> · <span className="txt-bad">{plural(x.atrasada, 'atrasada', 'atrasadas')}</span></>}</span>
      </LinhaBarra>
    ))}</div>
  );
}

const Caixa = ({ titulo, lado, refCaixa, children, ...resto }) => (
  <section className="box hist-graf" ref={refCaixa} {...resto}><div className="cab-box"><h2>{titulo}</h2>{lado}</div>{children}</section>
);
const Nota = ({ children }) => <span className="muted" style={{ fontSize: 12 }}>{children}</span>;

function Desempenho({ dados }) {
  const [periodo, setPeriodo] = useState(90);
  const [filtroEvento, setFiltroEvento] = useState('');
  const [filtroProdutor, setFiltroProdutor] = useState('');
  const [eventoDoGrafico, setEventoDoGrafico] = useState(null);
  const caixaProdutores = useRef(null);

  const evento = (id) => dados.eventos.find((e) => e.id === id);
  const data = (id) => evento(id)?.data_evento || '';
  const nome = (id) => nomeProdutor(id, dados.usuarios);
  const eventosDe = (lista) => [...new Set(lista.map((t) => t.evento_id))].map(evento).filter(Boolean).sort((a, b) => data(b.id).localeCompare(data(a.id)));
  const opcao = (e) => [e.id, e.nome];

  const desde = periodo ? somarDias(hoje(), -periodo + 1) : '';
  const doPeriodo = dados.tarefas.filter((t) => t.status !== 'cancelada' && diaLocal(t.criado_em) >= desde);
  const tarefas = doPeriodo.filter((t) => (!filtroEvento || t.evento_id === Number(filtroEvento)) && (!filtroProdutor || (produtorDe(t) || NINGUEM) === filtroProdutor));
  const produtores = [...new Set(doPeriodo.map(produtorDe))].map((id) => [id || NINGUEM, nome(id)]).sort((a, b) => a[1].localeCompare(b[1]));
  const comEvento = eventosDe(tarefas);
  const escolhido = comEvento.some((e) => e.id === eventoDoGrafico) ? eventoDoGrafico : comEvento[0]?.id;
  const x = somarTarefas(tarefas);

  const verProdutores = (id) => {
    setEventoDoGrafico(id);
    caixaProdutores.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <>
      <Cabecalho titulo="Desempenho das tarefas">Prazos cumpridos por evento e por produtor. Visível só para gestão e planejamento.</Cabecalho>
      <Abas rotulo="Controle de tarefas" itens={[{ href: 'controle-tarefas.html', nome: 'Todas as tarefas' }, { href: 'desempenho.html', nome: 'Desempenho', ativa: true }]} />
      <div className="filtros hist-filtros">
        <Escolha rotulo="Período" valor={periodo} opcoes={PERIODOS} aoMudar={(v) => setPeriodo(Number(v))} />
        <Escolha rotulo="Evento" vazio="Todos os eventos" valor={filtroEvento} opcoes={eventosDe(doPeriodo).map(opcao)} aoMudar={(v) => { setFiltroEvento(v); if (v) setEventoDoGrafico(Number(v)); }} />
        <Escolha rotulo="Produtor" vazio="Todos os produtores" valor={filtroProdutor} opcoes={produtores} aoMudar={setFiltroProdutor} />
      </div>
      <div className="kpis">
        <Kpi titulo="Tarefas" valor={numBr(x.total)} />
        <Kpi titulo="Concluídas" valor={numBr(x.no_prazo + x.com_atraso)} />
        <Kpi titulo="No prazo" valor={x.pct == null ? '—' : `${x.pct}%`} />
        <Kpi titulo="Abertas atrasadas" valor={x.atrasada} cor={x.atrasada ? 'var(--danger)' : undefined} />
        <Kpi titulo="Tempo médio para concluir" valor={txtMedia(x.media)} />
      </div>
      <Legenda style={{ margin: '4px 0 12px' }} itens={Object.values(DESEMPENHO)} />
      <ComDica style={{ display: 'contents' }}>
        <Caixa id="g-eventos" titulo="Por evento" lado={<Nota>Clique num evento para ver os produtores dele abaixo.</Nota>}>
          <Grafico tarefas={tarefas} chave={(t) => t.evento_id || 0} aoEscolher={verProdutores}
            nome={(k) => (k ? evento(k)?.nome || 'Evento' : 'Tarefas gerais (sem evento)')}
            sub={(k, g) => data(k) && `${dataCurta(data(k))} · tempo médio ${txtMedia(g.media)}`}
            ordenar={(a, b) => (a.k === 0) - (b.k === 0) || data(b.k).localeCompare(data(a.k))} />
        </Caixa>
        <Caixa refCaixa={caixaProdutores} titulo="Por produtor no evento"
          lado={comEvento.length > 0 && <Escolha rotulo="Evento do gráfico" valor={escolhido} opcoes={comEvento.map(opcao)} aoMudar={(v) => setEventoDoGrafico(Number(v))} />}>
          <Grafico tarefas={tarefas.filter((t) => escolhido && t.evento_id === escolhido)} chave={produtorDe} nome={nome} sub={(k, g) => `tempo médio ${txtMedia(g.media)}`} ordenar={porPct} />
        </Caixa>
        <Caixa titulo="Por produtor (geral)" lado={<Nota>Ordenado por % no prazo</Nota>}>
          <Grafico tarefas={tarefas} chave={produtorDe} nome={nome} ordenar={porPct}
            sub={(k, g) => `${plural(new Set(tarefas.filter((t) => t.evento_id && produtorDe(t) === k).map((t) => t.evento_id)).size, 'evento', 'eventos')} · tempo médio ${txtMedia(g.media)}`} />
        </Caixa>
      </ComDica>
      <div className="muted" style={{ fontSize: 13, lineHeight: 1.6 }}><b>Como ler:</b> <b>No prazo</b> = concluídas até o prazo ÷ (concluídas + abertas atrasadas);
        abertas ainda dentro do prazo não contam nem a favor nem contra. Canceladas ficam de fora. O período conta pela data de criação da tarefa.
        Tempo médio = da criação até a conclusão. Aprovações contam para quem aprovou; as abertas ficam em "Gestão (aprovações)".</div>
    </>
  );
}

abrirTela('controle', {
  Tela: Desempenho,
  buscar,
  podeVer: (usuario) => usuario.admin,
  semAcesso: 'O Desempenho das tarefas é só para gestão e planejamento.',
  voltar: ['painel.html#tarefas', 'Ver minhas tarefas'],
  erro: (e) => `Não foi possível carregar as tarefas. ${textoErro(e)}`,
});
