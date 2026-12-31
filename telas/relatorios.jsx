// Relatórios (beta), só gestão e planejamento: compara eventos e soma itens por período, para fechar os pacotes do ano seguinte.
// Contas em relatorio-regras.js; busca em relatorio-dados.js.
import { useEffect, useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { brl, dataCurta, dx, numBr } from '../app/js/util.js';
import { abrirTela, ok } from './comum/tela.jsx';
import { Aviso, Cabecalho, Escolha, Kpi, Vazio } from './comum/pecas.jsx';
import { Beta, EscolhaModo, Imprimir } from './comum/relatorio.jsx';
import { dadosRelatorio } from './relatorio-dados.js';
import { filtrarPacotes, MEDIDAS, medidasPorPeriodo, pacotes, periodoDe, PERIODOS, periodosDoAno, resumoEvento, tsv } from './relatorio-regras.js';

const buscar = async () => ok(await supabase.from('eventos').select('id, nome, data_evento, data_fim, publico_estimado, status').order('data_evento'));
const destaque = Number(new URLSearchParams(location.search).get('ev')) || null;
const anoDe = (evento) => Number(evento.data_evento.slice(0, 4));

/** Uma tabela da tela como texto para o Excel, com número de verdade no lugar de "1.234,5". */
function textoDaTabela(tabela) {
  return tsv([...tabela.rows].map((linha) => [...linha.cells].map((celula) => {
    const txt = celula.innerText.replace(/\s+/g, ' ').trim();
    return /^-?[\d.]+(,\d+)?$/.test(txt) ? Number(txt.replace(/\./g, '').replace(',', '.')) : txt;
  })));
}

function Bloco({ titulo, nota, filtro, aoCopiar, children }) {
  return (
    <section className="box">
      <div className="rel-tit"><h2>{titulo}</h2>{filtro}
        <button type="button" className="btn btn-ghost btn-sm sem-print" onClick={(e) => { const t = e.target.closest('section').querySelector('table'); if (t) aoCopiar(t); }}>Copiar p/ Excel</button></div>
      {nota && <p className="muted">{nota}</p>}
      {children}
    </section>
  );
}
const Nada = () => <span className="muted">—</span>;

function Medidas({ medidas, periodos, eventosNo }) {
  const tem = MEDIDAS.filter((m) => medidas[m.k]?.total);
  if (!tem.length) return <Vazio>As memórias de cálculo destes eventos ainda não têm linhas neste modo.</Vazio>;
  return (
    <div className="tw"><table className="rel-tab">
      <thead><tr><th>Medida</th>{periodos.map((p) => <th key={p.k} className="num">{p.nome}<small>{eventosNo(p.k)} ev.</small></th>)}<th className="num">Total</th></tr></thead>
      <tbody>{tem.map((m) => (
        <tr key={m.k}><td><b>{m.nome}</b> <small className="muted">{m.un}</small></td>
          {periodos.map((p) => <td key={p.k} className="num">{medidas[m.k][p.k] ? numBr(medidas[m.k][p.k]) : <Nada />}</td>)}
          <td className="num"><b>{numBr(medidas[m.k].total)}</b></td></tr>
      ))}</tbody>
    </table></div>
  );
}

function LinhaPacote({ l, periodos }) {
  return (
    <tr>
      <td><b>{l.nome}</b> <small className="muted">{l.unidade}</small></td>
      {periodos.map((p) => {
        const c = l.por[p.k];
        return <td key={p.k} className="num">{c ? <>{numBr(c.qtd)}{c.qtdDia !== c.qtd && <small>{numBr(c.qtdDia)} ×d</small>}<small>{brl.format(c.valor)}</small></> : <Nada />}</td>;
      })}
      <td className="num"><b>{numBr(l.total.qtd)}</b></td>
      <td className="num">{numBr(l.total.qtdDia)}</td>
      <td className="num"><b>{brl.format(l.total.valor)}</b></td>
      <td className="num">{l.precoMedio != null ? brl.format(l.precoMedio) : '—'}</td>
      <td className="num">{l.precoMin == null ? '—' : l.precoMin === l.precoMax ? brl.format(l.precoMin) : `${brl.format(l.precoMin)} – ${brl.format(l.precoMax)}`}</td>
      <td className="num">{l.eventos}</td>
      <td>{l.nFornecedores ? <>{l.nFornecedores} · <span title="Fornecedor com maior valor">{l.principal}</span></> : <Nada />}</td>
    </tr>
  );
}

function Pacotes({ linhas, periodos }) {
  if (!linhas.length) return <Vazio>Nenhum item neste modo.</Vazio>;
  return (
    <div className="tw"><table className="rel-tab rel-pac">
      <thead><tr><th>Item <small>unidade</small></th>{periodos.map((p) => <th key={p.k} className="num">{p.nome}</th>)}
        <th className="num">Qtd</th><th className="num">Qtd × diárias</th><th className="num">Valor</th><th className="num">Preço médio<small>por unid. × diária</small></th>
        <th className="num">Mín – máx</th><th className="num">Eventos</th><th>Fornecedores</th></tr></thead>
      <tbody>{linhas.flatMap((l, i) => [
        l.categoria !== linhas[i - 1]?.categoria && <tr key={`c${l.categoria}`} className="rel-cat"><td colSpan={periodos.length + 8}>{l.categoria}</td></tr>,
        <LinhaPacote key={l.catalogo_item_id} l={l} periodos={periodos} />,
      ])}</tbody>
    </table></div>
  );
}

function LadoALado({ resumos, modo }) {
  const medidas = MEDIDAS.filter((m) => resumos.some(({ r }) => r.medidas[m.k]));
  const linhas = [
    ['Público', (r) => (r.publico ? numBr(r.publico) : '—')],
    ['Valor estimado', (r) => brl.format(r.valores.estimado)],
    ['Valor orçado', (r) => brl.format(r.valores.orcado)],
    ['Valor fechado', (r) => <>{brl.format(r.valores.fechado)} <small>{r.valores.pctFechado}%</small></>],
    [`Custo por pessoa (${modo})`, (r) => (r.custoPessoa != null ? brl.format(r.custoPessoa) : '—')],
    ['Itens · fornecedores', (r) => `${r.nItens} · ${r.nFornecedores}`],
    ...medidas.map((m) => [m.nome, (r) => (r.medidas[m.k] ? numBr(r.medidas[m.k]) : '—'), m.un]),
    ['Montagem · operação · desmontagem (dias)', ({ crono: c }) => (c.linhas ? `${c.montagem} · ${c.operacao} · ${c.desmontagem}` : '—')],
    ['Começa a montar', ({ crono: c }) => (c.inicio != null ? dx(c.inicio) : '—')],
    ['Tarefas concluídas · atrasadas', ({ tarefas: t }) => (t.total ? `${t.concluidas} · ${t.atrasadas}` : '—')],
    ['Tarefas no prazo', ({ tarefas: t }) => (t.noPrazoPct != null ? `${t.noPrazoPct}%` : '—')],
    ['Atrações · custo artístico', ({ artistico: a }) => `${a.atracoes} · ${brl.format(a.custo)}`],
  ];
  return (
    <div className="tw"><table className="rel-tab rel-comp">
      <thead><tr><th>Indicador</th>{resumos.map(({ ev }) => <th key={ev.id} className="num"><a href={`relatorio.html?id=${ev.id}`}>{ev.nome}</a><small>{dataCurta(ev.data_evento)}</small></th>)}</tr></thead>
      <tbody>{linhas.map(([nome, valor, un]) => (
        <tr key={nome}><td>{nome}{un && <> <small className="muted">{un}</small></>}</td>{resumos.map(({ ev, r }) => <td key={ev.id} className="num">{valor(r)}</td>)}</tr>
      ))}</tbody>
    </table></div>
  );
}

function Resultado({ eventos, dados, ano, periodo, modo, busca, aoBuscar }) {
  const [copiado, setCopiado] = useState('');
  useEffect(() => {
    if (!copiado) return undefined;
    const t = setTimeout(() => setCopiado(''), 4000);
    return () => clearTimeout(t);
  }, [copiado]);
  const copiar = (tabela) => navigator.clipboard.writeText(textoDaTabela(tabela)).then(
    () => setCopiado('Tabela copiada. Cole no Excel ou no Google Planilhas.'),
    () => setCopiado('Não consegui copiar (o navegador bloqueou). Selecione a tabela e use Ctrl+C.'),
  );

  const porId = Object.fromEntries(eventos.map((e) => [e.id, e]));
  const juntar = (campo) => eventos.flatMap((e) => dados[e.id][campo]);
  const resumos = eventos.map((ev) => ({ ev, r: resumoEvento({ evento: ev, ...dados[ev.id] }, modo) }));
  const total = resumos.reduce((s, x) => s + x.r.total, 0), publico = resumos.reduce((s, x) => s + x.r.publico, 0);
  const periodos = periodosDoAno(ano, periodo);
  const { linhas } = pacotes(juntar('itens'), porId, periodo, modo, periodos);

  return (
    <>
      <div className="kpis">
        <Kpi titulo="Eventos" valor={eventos.length} sub={`em ${ano}`} />
        <Kpi titulo="Público somado" valor={numBr(publico)} sub="pessoas" />
        <Kpi titulo={`Total ${modo}`} valor={brl.format(total)} sub="soma dos eventos" />
        <Kpi titulo="Custo médio por pessoa" valor={publico ? brl.format(total / publico) : '—'} sub="total ÷ público" />
      </div>
      <Bloco titulo={`Medidas físicas por ${PERIODOS[periodo].toLowerCase()}`} nota="Das memórias de cálculo (ex.: m² de piso somados em cada período)." aoCopiar={copiar}>
        <Medidas medidas={medidasPorPeriodo(juntar('medidas'), porId, periodo, modo)} periodos={periodos}
          eventosNo={(k) => eventos.filter((e) => periodoDe(e.data_evento, periodo).k === k).length} />
      </Bloco>
      <Bloco titulo="Pacotes por item" aoCopiar={copiar}
        nota="Soma de cada item do catálogo por período: quantidade, quantidade × diárias e valor. Preço médio = valor ÷ (quantidade × diárias)."
        filtro={<input type="search" className="sem-print" placeholder="Filtrar item, categoria ou fornecedor" aria-label="Filtrar itens" id="f-busca" value={busca} onChange={(e) => aoBuscar(e.target.value)} />}>
        <Pacotes linhas={filtrarPacotes(linhas, busca)} periodos={periodos} />
      </Bloco>
      <Bloco titulo="Eventos lado a lado" aoCopiar={copiar}><LadoALado resumos={resumos} modo={modo} /></Bloco>
      {copiado && <div className="sem-print"><Aviso tipo="ok">{copiado}</Aviso></div>}
    </>
  );
}

function EventosDoAno({ eventos, fora, aoMudar }) {
  const marcar = (id, entra) => { const novo = new Set(fora); if (entra) novo.delete(id); else novo.add(id); aoMudar(novo); };
  return (
    <details className="box rel-eventos sem-print" open>
      <summary><b>Eventos do ano</b> <span className="muted">· {eventos.filter((e) => !fora.has(e.id)).length} de {eventos.length} no relatório</span></summary>
      {!eventos.length && <Vazio>Nenhum evento neste ano.</Vazio>}
      {eventos.length > 0 && (
        <div>
          <div className="rel-ev-grade">{eventos.map((e) => (
            <label key={e.id} className={e.id === destaque ? 'destaque' : undefined}>
              <input type="checkbox" value={e.id} checked={!fora.has(e.id)} onChange={(x) => marcar(e.id, x.target.checked)} />{' '}
              <span><b>{e.nome}</b><small className="muted">{dataCurta(e.data_evento)}{e.publico_estimado ? ` · ${numBr(e.publico_estimado)} pessoas` : ''}</small></span>
            </label>
          ))}</div>
          <div className="rel-ev-acoes">
            <button type="button" className="btn-link" onClick={() => aoMudar(new Set())}>Marcar todos</button> ·{' '}
            <button type="button" className="btn-link" onClick={() => aoMudar(new Set(eventos.map((e) => e.id)))}>Desmarcar todos</button>
          </div>
        </div>
      )}
    </details>
  );
}

/** Dados dos eventos pedidos, buscados uma vez só. `dados` = null enquanto faltar algum. */
function useDadosDosEventos(ids) {
  const [guardados, setGuardados] = useState({});
  const [erro, setErro] = useState('');
  const faltam = ids.filter((id) => !guardados[id]);
  useEffect(() => {
    if (!faltam.length) return undefined;
    let atual = true;
    setErro('');
    dadosRelatorio(faltam).then(
      (novos) => setGuardados((g) => ({ ...g, ...novos })),
      (e) => { console.error(e); if (atual) setErro(`Não foi possível carregar os dados. ${e.message || ''}`); },
    );
    return () => { atual = false; };
  }, [faltam.join()]);
  return { dados: faltam.length ? null : guardados, erro };
}

function Relatorios({ dados: eventos }) {
  const anos = [...new Set(eventos.map(anoDe))].sort((a, b) => b - a);
  const [ano, setAno] = useState(() => {
    const doDestaque = eventos.find((e) => e.id === destaque), atual = new Date().getFullYear();
    return doDestaque ? anoDe(doDestaque) : anos.includes(atual) ? atual : anos[0];
  });
  const [periodo, setPeriodo] = useState('bimestre');
  const [modo, setModo] = useState('fechado');
  const [fora, setFora] = useState(new Set());   // eventos desmarcados
  const [busca, setBusca] = useState('');

  const doAno = eventos.filter((e) => anoDe(e) === ano);
  const escolhidos = doAno.filter((e) => !fora.has(e.id));
  const { dados, erro } = useDadosDosEventos(escolhidos.map((e) => e.id));

  return (
    <>
      <Cabecalho titulo={<>Relatórios <Beta /></>} lado={<Imprimir />}>Compare eventos e some o que foi contratado por período, para fechar pacotes de serviço do ano seguinte.</Cabecalho>
      <div className="filtros sem-print">
        <Escolha rotulo="Ano" valor={ano} opcoes={anos.map((a) => [a, a])} aoMudar={(v) => { setAno(Number(v)); setFora(new Set()); }} />
        <Escolha rotulo="Período" valor={periodo} opcoes={Object.entries(PERIODOS).map(([k, n]) => [k, `Por ${n.toLowerCase()}`])} aoMudar={setPeriodo} />
        <EscolhaModo valor={modo} aoEscolher={setModo} />
      </div>
      <EventosDoAno eventos={doAno} fora={fora} aoMudar={setFora} />
      <div className="rel-corpo">
        {!escolhidos.length ? <Vazio>Escolha pelo menos um evento.</Vazio>
          : erro ? <Aviso tipo="erro">{erro}</Aviso>
            : !dados ? <div className="box"><span className="sk" style={{ display: 'block', height: 160 }} /></div>
              : <Resultado {...{ eventos: escolhidos, dados, ano, periodo, modo, busca }} aoBuscar={setBusca} />}
      </div>
    </>
  );
}

abrirTela('relatorios', {
  Tela: Relatorios,
  buscar,
  podeVer: (usuario) => usuario.admin,
  semAcesso: 'Os relatórios são só para gestão e planejamento.',
  erro: 'Não foi possível carregar os relatórios. Recarregue a página em instantes.',
});
