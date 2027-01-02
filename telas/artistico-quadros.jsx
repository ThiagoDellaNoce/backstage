// Artístico: indicadores, ficha da atração e os quadros de custos, hospedagem e transporte.
import { useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { brl, numBr, SITUACAO } from '../app/js/util.js';
import { chegada, dataHoraBr, diaMes, horaBr, naoNecessario, noites, quando, soma, TIPO_ATRACAO, totalDo, TRECHO, VEICULO } from './artistico-regras.js';
import { Kpi, Vazio, comoBotao, Escolha } from './comum/pecas.jsx';
import { plural } from './comum/texto.js';
import { PASSOS } from './lineup-regras.js';

const Miudo = ({ children }) => <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{children}</div>;
export const BotaoMais = ({ children, aoClicar }) => <button type="button" className="btn btn-ghost btn-sm" onClick={aoClicar}>{children}</button>;

/** Caixa com título e tabela. colunas: [nome, é número?]; vazio: texto quando não há linhas. */
const Quadro = ({ titulo, lado, colunas, vazio, classe = 'art-tab', depois, pe, children }) => (
  <section className="box">
    <div className="cab-box"><h3>{titulo}</h3>{lado}</div>
    {children.length ? <><div className="tw"><table className={classe}>
      <thead><tr>{colunas.map(([nome, num], i) => <th key={i} className={num ? 'num' : undefined}>{nome}</th>)}</tr></thead>
      <tbody>{children}</tbody>{pe}</table></div>{depois}</> : <Vazio>{vazio}</Vazio>}
  </section>
);
/** Linha de tabela que age como botão. */
const linhaBotao = (aoAgir) => ({ ...comoBotao(aoAgir), role: undefined });

export function Indicadores({ dados: d }) {
  const caches = soma(d.custos.filter((c) => c.artistico === 'cache'));
  return (
    <div className="kpis sem-print">
      <Kpi titulo="Atrações" valor={d.atracoes.length} />
      {pode('valores') && <Kpi titulo="Custo do artístico" valor={brl.format(soma(d.custos))} sub={caches > 0 && <span style={{ fontSize: 12 }}>cachês {brl.format(caches)}</span>} />}
      <Kpi titulo="Hóspedes na roomlist" valor={d.roomlist.length} />
      <Kpi titulo="Trechos de transporte" valor={d.transportes.length} />
    </div>
  );
}

export const CartaoAtracao = ({ atracao: a, escolhida, aoEscolher }) => (
  <button type="button" className={`at${escolhida ? ' on' : ''}`} aria-current={escolhida || undefined} onClick={aoEscolher}>
    <b>{a.nome}</b>{a.tipo !== 'artistico' && <> <span className="tag">{TIPO_ATRACAO[a.tipo]}</span></>}
    <span className="muted">{a.show_em ? `Show ${dataHoraBr(a.show_em)}` : 'Show sem horário'}{a.passagem_som_em && ` · passagem ${horaBr(a.passagem_som_em)}`}</span>
  </button>
);

const Horario = ({ rotulo, em, min, dataEvento }) => <div><span className="muted">{rotulo}</span><b>{quando(em, dataEvento)}{min ? ` · ${min} min` : ''}</b></div>;

export const FichaAtracao = ({ atracao: a, dataEvento, aoEditar }) => (
  <section className="box art-cab">
    <div><h2>{a.nome} <span className="tag">{TIPO_ATRACAO[a.tipo]}</span></h2>
      <div className="muted">Contato produção: {a.contato_producao || '—'}{a.telefone_producao && ` · ${a.telefone_producao}`}</div></div>
    <div className="art-horas">
      <Horario rotulo="♪ Passagem de som" em={a.passagem_som_em} min={a.passagem_som_min} dataEvento={dataEvento} />
      <Horario rotulo="★ Show" em={a.show_em} min={a.duracao_min} dataEvento={dataEvento} />
      <BotaoMais aoClicar={aoEditar}>✎ Editar</BotaoMais>
    </div>
  </section>
);

function Situacao({ custo: c, admin, aoAprovar }) {
  const [indo, setIndo] = useState(false);
  if (naoNecessario(c)) return <span className="muted">—</span>;
  if (c.situacao !== 'orcado') return <span className={`selo-sit sit-${c.situacao}`}>{SITUACAO[c.situacao]?.nome || c.situacao}</span>;
  if (!admin) return <span className="selo-sit sit-orcado" title="Esperando aprovação do gestor/planejamento">Aguardando aprovação</span>;
  return <button type="button" className="selo-sit sit-orcado btn-aprovar" title="Aprovar o valor negociado" disabled={indo}
    onClick={async (e) => { e.stopPropagation(); setIndo(true); await aoAprovar(c); setIndo(false); }}>✓ Aprovar</button>;
}

export function Custos({ eventoId, custos, usuarios, admin, acoes }) {
  const veValores = pode('valores');
  const item = custos.find((c) => !naoNecessario(c)) ?? custos[0];
  const responsavel = usuarios.find((u) => u.id === item?.responsavel_id)?.nome;
  return (
    <Quadro titulo={`${veValores ? 'Custos' : 'Itens'} do artista`} classe="art-tab art-custos" vazio="Os itens de custo ainda não foram criados para esta atração."
      lado={<a className="muted" style={{ fontSize: 12 }} href={`planilha.html?id=${eventoId}`}>Na Planilha de trabalho (categoria Artístico) ↗</a>}
      colunas={[['Item'], ['Necessário?'], ['Fornecedor'], ['Qtd', true], ['Diárias', true], ...(veValores ? [['Unitário', true], ['Total', true]] : []), ['Situação']]}
      pe={veValores && <tfoot><tr><td colSpan={6}>Total (sem os não necessários)</td><td className="num"><b>{brl.format(soma(custos))}</b></td><td /></tr></tfoot>}
      depois={<Miudo>Tarefas destes itens: {responsavel ? <><b>{responsavel}</b> (produtor de logística)</> : <><b>Planejamento</b> (o evento não tem produtor de logística na equipe)</>}.
        {veValores && ' Os valores andam junto com a planilha e as tarefas (Negociar → Aprovar → Contratar → Pagamento).'}</Miudo>}>
      {custos.map((c) => {
        const nao = naoNecessario(c);
        const linha = nao ? { className: 'nao-nec' } : veValores ? { className: 'clicavel', title: 'Editar valores', ...linhaBotao(() => acoes.editarCusto(c)) } : {};
        return (
          <tr key={c.id} {...linha}>
            <td><b>{c.item_nome}</b></td>
            <td><button type="button" className={`nec${nao ? '' : ' on'}`} aria-pressed={!nao} title={nao ? 'Marcar como necessário' : 'Marcar como não necessário (fica Cancelado na planilha)'}
              onClick={(e) => { e.stopPropagation(); acoes.trocarNecessario(c); }}>{nao ? 'Não necessário' : '✓ Necessário'}</button></td>
            <td>{c.fornecedor_nome || '—'}</td>
            <td className="num">{!nao && <>{numBr(c.quantidade_final)} <span className="muted">{c.unidade}</span></>}</td>
            <td className="num">{!nao && numBr(c.frequencia)}</td>
            {veValores && <><td className="num">{!nao && Number(c.valor_unitario) ? brl.format(c.valor_unitario) : ''}</td><td className="num"><b>{!nao && brl.format(totalDo(c))}</b></td></>}
            <td><Situacao custo={c} admin={admin} aoAprovar={acoes.aprovar} /></td>
          </tr>
        );
      })}
    </Quadro>
  );
}

export const Hospedagens = ({ hospedagens, hotel, hospedesDe, escolhida, aoEscolher, aoEditar }) => (
  <Quadro titulo="Hospedagem" lado={<BotaoMais aoClicar={() => aoEditar()}>+ Hotel</BotaoMais>} vazio="Nenhuma hospedagem. Use “+ Hotel”."
    colunas={[['Hotel'], ['Quem'], ['Check-in / out'], ['Hóspedes', true], ['']]}>
    {hospedagens.map((h) => (
      <tr key={h.id} className={`clicavel${h === escolhida ? ' sel' : ''}`} title="Ver a roomlist" {...linhaBotao(() => aoEscolher(h.id))}>
        <td><b>{hotel(h)}</b>{h.observacao && <div className="muted">{h.observacao}</div>}</td><td>{h.quem || '—'}</td>
        <td>{diaMes(h.checkin) || '—'} – {diaMes(h.checkout) || '—'}{noites(h) != null && <> <span className="muted">· {plural(noites(h), 'noite', 'noites')}</span></>}</td>
        <td className="num">{hospedesDe(h).length}</td>
        <td className="dir"><button type="button" className="btn btn-ghost btn-sm" title="Editar hospedagem" onClick={(e) => { e.stopPropagation(); aoEditar(h); }}>✎</button></td>
      </tr>
    ))}
  </Quadro>
);

export const Transportes = ({ transportes, fornecedor, aoEditar }) => (
  <Quadro titulo="Transporte" lado={<BotaoMais aoClicar={() => aoEditar()}>+ Trecho</BotaoMais>}
    vazio="Nenhum trecho. Chegada na cidade, ida e volta da passagem de som, ida e volta do show, saída da cidade."
    colunas={[['Trecho'], ['Veículo'], ['Saída'], ['Chegada'], ['Origem → destino'], ['Pax', true], ['Fornecedor / motorista (ou voo)']]}>
    {transportes.map((t) => (
      <tr key={t.id} className="clicavel" title="Editar" {...linhaBotao(() => aoEditar(t))}>
        <td>{TRECHO[t.trecho]}</td><td>{VEICULO[t.veiculo]}</td><td>{dataHoraBr(t.saida_em)}</td><td>{chegada(t)}</td><td>{t.origem || '?'} → {t.destino || '?'}</td>
        <td className="num">{t.passageiros ?? '—'}</td><td>{[fornecedor(t), t.motorista, t.voo_localizador && `Voo ${t.voo_localizador}`].filter(Boolean).join(' · ') || '—'}</td>
      </tr>
    ))}
  </Quadro>
);

/** Botões da grade de horários. */
export function BarraDaLineup({ passo, setPasso, copiarLineup }) {
  return (
    <span className="lu-ferr">
      <label className="muted" style={{ fontSize: 13 }}>Faixas de <Escolha rotulo="Tamanho da faixa" valor={passo} opcoes={PASSOS.map((p) => [p, `${p} min`])} aoMudar={setPasso} /></label>
      <button type="button" className="btn btn-ghost btn-sm" title="Copia a grade para colar no Excel" onClick={copiarLineup}>Copiar p/ Excel</button>
      <BotaoMais aoClicar={() => window.print()}>Imprimir</BotaoMais>
    </span>
  );
}
