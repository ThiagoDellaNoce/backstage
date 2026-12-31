// Visão geral do evento (?id=): valores, contratação, pontos de atenção, dados, equipe e os próximos dias.
import { useState } from 'react';
import { excluirEvento } from '../app/js/excluir-evento.js';
import { pode } from '../app/js/permissoes.js';
import { ABERTOS, faixa, ICONE, pontosBanco, STATUS_PONTO } from '../app/js/pontos-comum.js';
import { supabase } from '../app/js/supabase.js';
import { brl, dx, faltam, hoje, horarioEvento, lerAviso, LIMITE_CONTRATO, numBr, somarDias, STATUS_EVENTO } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Aviso, Cabecalho, SeloPrioridade, Vazio } from './comum/pecas.jsx';
import { ok } from './comum/tela.jsx';
import { plural } from './comum/texto.js';
import { Equipe } from './evento-equipe.jsx';
import { fornecedoresSemCadastro, proximosDias } from './evento-regras.js';
import { Indicadores, PorCategoria, PorResponsavel } from './evento-valores.jsx';

// ---------- dados ----------
async function buscar(evento, usuario, ativos) {
  const { id } = evento, h = hoje(), comDocumentos = ativos.includes('documentacao');
  const doEvento = (tabela, colunas) => supabase.from(tabela).select(colunas).eq('evento_id', id);
  const [dimensionamento, equipe, usuarios, planilha, documentos, cronograma, marcos, pontos, comentarios] = await Promise.all([
    doEvento('v_evento_dimensionamento', 'nome, unidade, pessoas_por_unidade, necessario, ordem').order('ordem').then(ok),
    doEvento('evento_equipe', 'usuario_id, papel, usuarios(nome)').then(ok),
    supabase.from('usuarios').select('id, nome, papel').eq('ativo', true).then(ok),
    doEvento('v_planilha', 'id, item_nome, categoria_nome, categoria_ordem, valor_total, situacao, valor_estimado, responsavel_id, fornecedor_nome, fornecedor_sem_cadastro').then(ok),
    comDocumentos ? doEvento('documentos', 'status').then(ok) : null,
    doEvento('v_cronograma', 'titulo, data, periodo, fase').gte('data', h).lte('data', somarDias(h, 2)).then(ok),
    doEvento('v_cronograma_marcos', 'tipo, titulo, dia_relativo, horario').then(ok),
    pontosBanco.doEvento(id),
    pontosBanco.comentarios(id),
  ]);
  document.title = `Backstage · ${evento.nome}`;
  return { dimensionamento, usuarios, planilha, documentos, cronograma, pontos, comentarios, aviso: lerAviso(),
    equipe: equipe.map(({ usuarios: u, ...e }) => ({ ...e, nome: u?.nome })),
    marcos: comDocumentos ? marcos : marcos.filter((m) => m.tipo !== 'documento') };
}

/** Grava o status. Encerrar conclui as tarefas abertas (o banco faz): devolve quantas eram. */
async function gravarStatus(id, status) {
  const abertas = status === 'encerrado' && (await supabase.from('tarefas').select('id', { count: 'exact', head: true }).eq('evento_id', id).eq('status', 'aberta')).count;
  ok(await supabase.from('eventos').update({ status }).eq('id', id));
  return abertas || 0;
}

// ---------- partes ----------
const dataBr = (iso) => iso.split('-').reverse().join('/');
const datasDe = (e) => (e.data_fim && e.data_fim !== e.data_evento ? `${dataBr(e.data_evento)} a ${dataBr(e.data_fim)}` : dataBr(e.data_evento));

function Subtitulo({ evento: e }) {
  const falta = faltam(e);
  return <>{[datasDe(e), horarioEvento(e), [e.local, e.cidade].filter(Boolean).join(', ')].filter(Boolean).join(' · ')} · {falta.tag ? <span className={`tag ${falta.tag}`}>{falta.texto}</span> : falta.texto}</>;
}

/** Os 5 abertos de maior prioridade, e um aviso forte quando há mais. */
function Pontos({ evento, pontos, comentarios, planilha }) {
  const abertos = pontos.filter((p) => ABERTOS.has(p.status)).sort((a, b) => b.prioridade - a.prioridade || Date.parse(b.criado_em) - Date.parse(a.criado_em));
  const deFora = abertos.slice(5), altas = (l) => l.filter((p) => faixa(p.prioridade).id === 'alta').length;
  const link = `pontos.html?id=${evento.id}`, abrir = <a href={link}>Abrir a aba →</a>;
  if (!abertos.length) {
    return <section className="box cartao-pontos vazio-pontos"><div className="cab-box"><h2>{ICONE} Pontos de atenção</h2>{abrir}</div>
      <div className="muted">Nenhum ponto aberto. Levante pelo {ICONE} na planilha de trabalho ou na aba Pontos de atenção.</div></section>;
  }
  return (
    <section className={`box cartao-pontos${altas(abertos) ? ' tem-alta' : ''}`}>
      <div className="cab-box"><h2>{ICONE} Pontos de atenção <span className="muted" style={{ fontWeight: 400 }}>· {plural(abertos.length, 'aberto', 'abertos')}
        {altas(abertos) > 0 && <> · <b style={{ color: 'var(--danger)' }}>{altas(abertos)} de prioridade alta</b></>}</span></h2>{abrir}</div>
      <div className="pontos-mini">{abertos.slice(0, 5).map((p) => (
        <a key={p.id} className="ponto-mini" href={`${link}${p.planilha_item_id ? `&item=${p.planilha_item_id}` : ''}`}>
          <SeloPrioridade valor={p.prioridade} /><span className="pm-msg">{p.mensagem}</span>
          <span className="muted pm-item">{p.planilha_item_id ? planilha.find((i) => i.id === p.planilha_item_id)?.item_nome || 'Item' : 'Geral'}</span>
          <span className={`selo-status st-ponto-${p.status}`}>{STATUS_PONTO[p.status].nome}</span><span className="muted pm-n">💬 {comentarios.filter((c) => c.ponto_id === p.id).length}</span></a>
      ))}</div>
      {deFora.length > 0 && <a className={`pontos-mais${altas(deFora) ? ' alta' : ''}`} href={link}>
        <b>⚠ Mais {plural(deFora.length, 'ponto aberto', 'pontos abertos')} fora desta lista{altas(deFora) > 0 && ` · ${altas(deFora)} de prioridade alta`}</b>
        <span>Ver todos os {abertos.length} →</span></a>}
    </section>
  );
}

function SemCadastro({ planilha }) {
  const lista = fornecedoresSemCadastro(planilha);
  return lista.length > 0 && (
    <section className="box" style={{ borderColor: 'rgba(245,194,107,.45)' }}>
      <h2 style={{ color: 'var(--warn)' }}>⚠ Fornecedores sem cadastro ({lista.length})</h2>
      <div className="muted" style={{ margin: '-6px 0 12px' }}>Estão na planilha mas ainda não foram cadastrados. Não trava nada; ao cadastrar com o mesmo nome, os itens se ligam sozinhos.</div>
      <ul className="lista-forn">{lista.map((f) => <li key={f.nome}><b>{f.nome}</b> <span className="muted">· {f.itens.join(', ')}</span></li>)}</ul>
    </section>
  );
}

function DadosDoEvento({ evento: e, dimensionamento }) {
  const horario = horarioEvento(e);
  const ficha = [['Local', e.local], ['Cidade', e.cidade], ['Data', <>{datasDe(e)}{horario && <><br /><span className="muted">{horario}</span></>}</>], ['Público estimado', e.publico_estimado != null && numBr(e.publico_estimado)],
    ['Contratante', e.contratante], ['Contratos', !e.exige_contratos ? 'Não exigidos' : pode('valores') ? `Exigidos acima de ${brl.format(LIMITE_CONTRATO)}` : 'Exigidos']];
  return (
    <section className="box">
      <h2>Dados do evento</h2>
      <dl className="ficha">{ficha.flatMap(([nome, valor]) => [<dt key={nome}>{nome}</dt>, <dd key={`${nome} valor`}>{valor || '—'}</dd>])}</dl>
      <hr className="div" />
      {dimensionamento.length ? <>
        <div className="muted" style={{ marginBottom: 8 }}>Dimensionamento pelo público ({numBr(e.publico_estimado)})</div>
        <dl className="ficha">{dimensionamento.flatMap((d) => {
          const m = d.unidade === 'm' ? ' m' : '';
          return [<dt key={d.nome}>{d.nome}</dt>, <dd key={`${d.nome} valor`}><b>{numBr(d.necessario)}{m}</b> <span className="muted">· 1{m} para cada {numBr(d.pessoas_por_unidade)} pessoas</span></dd>];
        })}</dl>
      </> : <Vazio>Informe o público estimado para ver o dimensionamento.</Vazio>}
    </section>
  );
}

function ProximosDias({ evento, cronograma, marcos }) {
  const h = hoje();
  return (
    <section className="box">
      <h2>Próximos 3 dias</h2>
      {(evento.data_fim || evento.data_evento) < h ? <Vazio>O evento já aconteceu.</Vazio> : <div className="tempo">{proximosDias(evento.data_evento, cronograma, marcos, h).map(({ data, dia, itens }) => (
        <div key={data} className="dia"><span className={`tag${data === h ? ' info' : ''}`}>{dx(dia)}</span>
          <div><div className="muted">{data === h ? 'Hoje' : new Date(`${data}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</div>
            {itens.length ? <ul>{itens.map((t) => <li key={t}>{t}</li>)}</ul> : <span className="vazio" style={{ padding: 0 }}>Nada marcado.</span>}</div>
        </div>
      ))}</div>}
    </section>
  );
}

// ---------- tela ----------
function VisaoGeral({ usuario, evento, abas, dados }) {
  const [status, setStatus] = useState(evento.status);
  const [gravando, setGravando] = useState(false);
  const [aviso, setAviso] = useState(dados.aviso && { texto: dados.aviso });
  const { planilha } = dados, todos = pode('evento.valores');
  const meus = !todos && pode('evento.meus-valores') ? planilha.filter((i) => i.responsavel_id === usuario.id) : null;   // produtor vê só os próprios valores
  const avisarErro = (texto) => setAviso({ tipo: 'erro', texto });

  async function mudarStatus(novo) {
    setStatus(novo);
    setGravando(true);
    try {
      const n = await gravarStatus(evento.id, novo);
      setAviso({ texto: `Status alterado para ${STATUS_EVENTO[novo].nome}.${n ? ` ${plural(n, 'tarefa em aberto foi concluída', 'tarefas em aberto foram concluídas')}.` : ''}` });
    } catch (e) { console.error(e); setStatus(status); avisarErro('Não foi possível alterar o status.'); }
    setGravando(false);
  }
  return (
    <>
      <Cabecalho titulo={evento.nome} acima={<CaminhoEvento evento={evento} />} lado={<>
        <label htmlFor="status" className="muted">Status</label>
        <select id="status" className="status" value={status} disabled={gravando || !pode('evento.editar')} title={pode('evento.editar') ? undefined : 'Só gestor e planejamento mudam o status'} onChange={(e) => mudarStatus(e.target.value)}>
          {Object.entries(STATUS_EVENTO).map(([k, { nome }]) => <option key={k} value={k}>{nome}</option>)}</select>
        {pode('evento.editar') && <a className="btn btn-ghost" href={`editar-evento.html?id=${evento.id}`}>✎ Editar evento</a>}
        {usuario.admin && <button type="button" className="btn btn-ghost" title="Excluir evento e tudo dele" style={{ color: 'var(--danger)' }} onClick={async () => { if (await excluirEvento(evento)) location.href = 'eventos.html'; }}>Excluir</button>}
      </>}><Subtitulo evento={evento} /></Cabecalho>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      {abas}
      <Indicadores evento={evento} planilha={planilha} todos={todos} meus={meus} documentos={dados.documentos} />
      {pode('evento.pontos') && <Pontos evento={evento} pontos={dados.pontos} comentarios={dados.comentarios} planilha={planilha} />}
      {todos && <PorResponsavel itens={planilha} usuarios={dados.usuarios} />}
      {meus && <PorResponsavel titulo="Os seus itens" itens={meus} usuarios={dados.usuarios} />}
      <SemCadastro planilha={planilha} />
      <div className="linha2">
        <DadosDoEvento evento={evento} dimensionamento={dados.dimensionamento} />
        <Equipe evento={evento} inicial={dados.equipe} usuarios={dados.usuarios} usuario={usuario} avisarErro={avisarErro} />
      </div>
      <div className="linha2">
        {todos && <PorCategoria planilha={planilha} />}
        <ProximosDias evento={evento} cronograma={dados.cronograma} marcos={dados.marcos} />
      </div>
    </>
  );
}

abrirAba('visao_geral', { titulo: 'Visão geral', colunas: '*', Tela: VisaoGeral, buscar, erro: 'Não foi possível carregar o evento. Recarregue a página em instantes.' });
