// Aba Relatório (beta) do evento, só gestão e planejamento: os mesmos números para todo evento, para dar para comparar.
// Contas em relatorio-regras.js; busca em relatorio-dados.js.
import { useState } from 'react';
import { brl, dx, numBr } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Cabecalho, Kpi, Vazio } from './comum/pecas.jsx';
import { Beta, EscolhaModo, Imprimir } from './comum/relatorio.jsx';
import { dadosRelatorio } from './relatorio-dados.js';
import { MEDIDAS, resumoEvento } from './relatorio-regras.js';

const ETAPA = { negociar: 'Negociar', aprovar: 'Aprovar', contratar: 'Contratar', pagamento: 'Pagamento', frete: 'Frete', manual: 'Manuais' };
const EXPLICA = {
  fechado: 'Conta só o que está fechado: aprovado, contratado, pagamento solicitado e concluído.',
  estimado: 'Conta tudo, menos os cancelados (inclui o que ainda está estimado e orçado).',
};

const Caixa = ({ titulo, nota, children }) => <section className="box"><h2>{titulo}{nota && <> <span className="muted">({nota})</span></>}</h2>{children}</section>;

/** Barras horizontais simples: valor por categoria e por fornecedor. */
function Barras({ lista, vazio }) {
  if (!lista.length) return <Vazio>{vazio}</Vazio>;
  const max = Math.max(...lista.map((x) => x.valor)) || 1;
  return (
    <div className="rel-barras">{lista.map((x) => (
      <div key={x.nome} className="rel-barra">
        <span className="rb-nome" title={x.nome}>{x.nome}</span>
        <span className="rb-trilho"><i style={{ width: `${Math.max(2, Math.round((x.valor / max) * 100))}%` }} /></span>
        <span className="rb-valor">{brl.format(x.valor)}</span>
      </div>
    ))}</div>
  );
}

/** Quadro de números. itens: [[nome, valor, unidade, classe]]. */
const Numeros = ({ itens }) => (
  <div className="rel-medidas">{itens.map(([nome, valor, un, classe]) => (
    <div key={nome}><span>{nome}</span><b className={classe}>{valor}{un && <> <small>{un}</small></>}</b></div>
  ))}</div>
);

function MaisCaros({ itens }) {
  if (!itens.length) return <Vazio>Nenhum item neste modo.</Vazio>;
  return (
    <ol className="rel-top">{itens.map((i, n) => (
      <li key={n}>
        <span><b>{i.nome}</b>{i.descritivo && <> <span className="muted">· {i.descritivo}</span></>}<br />
          <small className="muted">{i.categoria}{i.fornecedor && ` · ${i.fornecedor}`}</small></span>
        <b>{brl.format(i.valor)}</b>
      </li>
    ))}</ol>
  );
}

function Tarefas({ t }) {
  if (!t.total) return <Vazio>Sem tarefas (o evento pode ter sido importado sem tarefas).</Vazio>;
  return (
    <>
      <Numeros itens={[
        ['Concluídas', t.concluidas, `de ${t.total}`],
        ['Abertas', t.abertas],
        ['Atrasadas', t.atrasadas, null, t.atrasadas ? 'txt-perigo' : undefined],
        ['No prazo', t.noPrazoPct != null ? `${t.noPrazoPct}%` : '—'],
        ['Tempo médio p/ concluir', t.mediaDias != null ? numBr(t.mediaDias) : '—', t.mediaDias != null && 'dia(s)'],
      ]} />
      <table className="rel-tab mini">
        <thead><tr><th>Etapa</th><th className="num">Concluídas</th><th className="num">Abertas</th><th className="num">Atrasadas</th></tr></thead>
        <tbody>{Object.entries(t.porTipo).map(([k, x]) => (
          <tr key={k}><td>{ETAPA[k] || k}</td><td className="num">{x.concluidas}</td><td className="num">{x.abertas}</td><td className="num">{x.atrasadas}</td></tr>
        ))}</tbody>
      </table>
    </>
  );
}

function Relatorio({ evento, abas, dados }) {
  const [modo, setModo] = useState('fechado');
  const r = resumoEvento({ evento, ...dados }, modo);
  const { valores: v, crono: c, artistico: a } = r;
  const medidas = MEDIDAS.filter((m) => r.medidas[m.k]);
  const dia = (n) => (n != null ? dx(n) : '—');

  return (
    <>
      <Cabecalho acima={<CaminhoEvento evento={evento} />} titulo={<>Relatório <Beta /></>}
        lado={<><a className="btn btn-ghost" href={`relatorios.html?ev=${evento.id}`}>Comparar com outros eventos</a> <Imprimir /></>} />
      <div className="sem-print">{abas}</div>
      <EscolhaModo className="sem-print" valor={modo} aoEscolher={setModo} />
      <div className="muted sem-print" style={{ marginTop: -10 }}>{EXPLICA[modo]}</div>
      <div className="rel-corpo">
        <div className="kpis">
          <Kpi titulo="Valor estimado" valor={brl.format(v.estimado)} sub="todos os itens, sem cancelados" />
          <Kpi titulo="Valor orçado" valor={brl.format(v.orcado)} sub="esperando aprovação" />
          <Kpi titulo="Valor fechado" valor={brl.format(v.fechado)} sub={`${v.pctFechado}% do estimado`} />
          <Kpi titulo="Custo por pessoa" valor={r.custoPessoa != null ? brl.format(r.custoPessoa) : '—'} sub={r.publico ? `${modo} ÷ ${numBr(r.publico)} pessoas` : 'informe o público no evento'} />
        </div>
        <div className="linha2">
          <Caixa titulo="Valor por categoria" nota={modo}><Barras lista={r.categorias} vazio="Nenhum item neste modo." /></Caixa>
          <Caixa titulo="Itens mais caros"><MaisCaros itens={r.topItens} /></Caixa>
        </div>
        <Caixa titulo="Medidas físicas" nota={`das memórias de cálculo, ${modo}`}>
          {medidas.length > 0
            ? <Numeros itens={medidas.map((m) => [m.nome, numBr(r.medidas[m.k]), m.un])} />
            : <Vazio>Sem medidas: as memórias de cálculo deste evento ainda não têm linhas (ou nenhum item com memória está no modo escolhido).</Vazio>}
        </Caixa>
        <div className="linha2">
          <Caixa titulo="Fornecedores" nota={`${r.nFornecedores} · ${r.nItens} itens`}><Barras lista={r.fornecedores.slice(0, 8)} vazio="Nenhum fornecedor informado nos itens." /></Caixa>
          <Caixa titulo="Cronograma">
            {c.linhas ? <Numeros itens={[
              ['Montagem', c.montagem, 'dia(s)'], ['Operação', c.operacao, 'dia(s)'], ['Desmontagem', c.desmontagem, 'dia(s)'],
              ['Começa em', dia(c.inicio)], ['Termina em', dia(c.fim)], ['Setores · linhas', `${c.setores} · ${c.linhas}`],
            ]} /> : <Vazio>Sem cronograma.</Vazio>}
          </Caixa>
        </div>
        <div className="linha2">
          <Caixa titulo="Tarefas"><Tarefas t={r.tarefas} /></Caixa>
          <Caixa titulo="Artístico">
            <Numeros itens={[
              ['Atrações', a.atracoes], ['Custo artístico', brl.format(a.custo)], ['Cachês', brl.format(a.cache)],
              ['Hospedagens · hóspedes', `${a.hospedagens} · ${a.quartos}`], ['Trechos de transporte', a.trechos],
            ]} />
          </Caixa>
        </div>
        <p className="muted">Beta: números calculados na hora a partir da Planilha, das memórias de cálculo, do Cronograma, das Tarefas e do Artístico.</p>
      </div>
    </>
  );
}

abrirAba('relatorio', {
  titulo: 'Relatório',
  Tela: Relatorio,
  buscar: async ({ id }) => (await dadosRelatorio([id]))[id],
  podeVer: (usuario) => usuario.admin,
  semAcesso: 'O relatório é só para gestão e planejamento.',
  erro: (e) => (e.code === '42P01' || /v_relatorio_medidas/.test(e.message || '')
    ? <>Falta rodar a migration 39 (<code>20261219070000_relatorio_medidas.sql</code>) no Supabase.</>
    : 'Não foi possível carregar o relatório. Recarregue a página em instantes.'),
});
