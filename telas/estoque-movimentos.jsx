// Estoque · aba Saídas e retornos: o que está fora ou reservado por evento e o livro de movimentos.
import { useState } from 'react';
import { desfazerMovimento } from '../app/js/estoque-dados.js';
import { TIPO_MOV } from '../app/js/estoque-regras.js';
import { dataCurta, numBr, quandoCompleto } from '../app/js/util.js';
import { Confirmar } from './comum/janela.jsx';
import { Escolha, Kpi, Vazio } from './comum/pecas.jsx';
import { contar, lugarDoMovimento, Quando, TipoMovimento } from './estoque-pecas.jsx';
import { chaveDoEvento, diasDeAtraso, filtrarMovimentos, materialPorEvento, somar } from './estoque-regras.js';

// ---------- por evento ----------
function Situacao({ evento: e }) {
  if (!e.fora) return <><span className="tag">Reservado</span> <span className="muted">ainda não saiu</span></>;
  const atraso = diasDeAtraso(e);
  return (
    <><span className="tag warn">Fora</span>{atraso > 0 && <> <span className="tag bad">Atrasado {contar(atraso, 'dia', 'dias')}</span></>}
      {e.reservado > 0 && <> <span className="muted">+ {contar(e.reservado, 'reservada', 'reservadas')}</span></>}</>
  );
}

function Acao({ evento: e, movimento }) {
  if (!e.acessa) return e.fora > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => movimento({ tipo: 'retorno', eventoId: e.id })}>Registrar retorno</button>;
  return e.fora > 0 ? <a className="btn btn-ghost btn-sm" href={`frete.html?id=${e.id}#retorno`}>Registrar retorno</a>
    : <a className="btn btn-ghost btn-sm" href={`frete.html?id=${e.id}`}>Lista de frete</a>;
}

/** lista: materialPorEvento(); curta: sem data, itens nem ações (resumo da aba Itens). */
export function TabelaPorEvento({ lista, curta, movimento }) {
  if (!lista.length) return <Vazio>Nada fora nem reservado agora.</Vazio>;
  return (
    <div className="tw"><table className="cartoes-movel">
      <thead><tr><th>Evento</th>{!curta && <th>Data</th>}<th>Situação</th>{!curta && <th className="dir">Itens</th>}<th className="dir">Peças</th><th>Volta prevista</th>{!curta && <th />}</tr></thead>
      <tbody>{lista.map((e) => (
        <tr key={e.id}>
          <td>{e.acessa ? <a href={`frete.html?id=${e.id}`}>{e.nome}</a> : e.nome}</td>
          {!curta && <td>{e.data ? dataCurta(e.data) : '—'}</td>}
          <td><Situacao evento={e} /></td>
          {!curta && <td className="dir">{numBr(e.itens)}</td>}
          <td className="dir">{numBr(e.fora || e.reservado)}</td>
          <td>{e.volta ? dataCurta(e.volta) : '—'}</td>
          {!curta && <td className="dir"><Acao evento={e} movimento={movimento} /></td>}
        </tr>
      ))}</tbody>
    </table></div>
  );
}

// ---------- livro de movimentos ----------
function TabelaMovimentos({ lista, nomeItem, nomeDeposito, usuarios, aoDesfazer }) {
  if (!lista.length) return <Vazio>Nenhum movimento com esses filtros.</Vazio>;
  return (
    <table className="cartoes-movel">
      <thead><tr><th>Data</th><th>Tipo</th><th>Item</th><th className="dir">Qtd</th><th>Depósito</th><th>Evento</th><th>Responsável</th><th>Lançado por</th><th>Obs.</th>{aoDesfazer && <th />}</tr></thead>
      <tbody>{lista.map((m, i) => (
        <tr key={m.id ?? `reserva-${i}`}>
          <Quando data={m.data} />
          <td><TipoMovimento tipo={m.tipo} /></td>
          <td><a href={`estoque-item.html?id=${m.estoque_item_id}`}>{nomeItem(m.estoque_item_id)}</a></td>
          <td className="dir">{numBr(m.quantidade)}</td>
          <td>{lugarDoMovimento(m, nomeDeposito)}</td>
          <td>{m.evento_nome || '—'}</td>
          <td>{m.responsavel || '—'}</td>
          <td>{usuarios.get(m.usuario_id) || '—'}</td>
          <td className="estq-obs">{m.observacao}</td>
          {aoDesfazer && <td className="dir">{!m.reserva && <button type="button" className="btn-x" title="Desfazer (apagar) este movimento" aria-label="Desfazer" onClick={() => aoDesfazer(m)}>×</button>}</td>}
        </tr>
      ))}</tbody>
    </table>
  );
}

export function Movimentos({ dados, usuario, filtro, filtrar, gravar, movimento }) {
  const { saldo, movimentos, reservas, depositos, itens, usuarios } = dados;
  const [desfazendo, setDesfazendo] = useState(null);
  const noEvento = materialPorEvento(dados), atrasados = noEvento.filter((e) => diasDeAtraso(e) > 0);
  const soma = (campo) => numBr(somar([...saldo.values()], (s) => s[campo]));
  const eventos = new Map(movimentos.filter((m) => m.evento_nome).map((m) => [chaveDoEvento(m), m.evento_nome]));
  const nomeItem = (id) => itens.find((i) => i.id === id)?.nome || 'Item';
  const escolha = (campo, rotulo, vazio, opcoes) => <Escolha rotulo={rotulo} vazio={vazio} valor={filtro[campo]} opcoes={opcoes} aoMudar={(v) => filtrar({ [campo]: v })} />;
  return (
    <>
      <div className="kpis">
        <Kpi titulo="Peças fora agora" valor={soma('fora')} sub={contar(noEvento.filter((e) => e.fora > 0).length, 'evento', 'eventos')} />
        <Kpi titulo="Peças reservadas" valor={soma('reservado')} sub={contar(new Set(reservas.map((r) => r.evento_id)).size, 'lista de frete', 'listas de frete')} />
        <Kpi titulo="Atrasadas para voltar" valor={numBr(somar(atrasados, (e) => e.fora))} sub={contar(atrasados.length, 'evento', 'eventos')} />
        <Kpi titulo="Em manutenção" valor={soma('manutencao')} sub="peças" />
      </div>
      <section className="box"><h2>Por evento</h2><TabelaPorEvento lista={noEvento} movimento={movimento} /></section>
      <div className="filtros">
        {escolha('tipo', 'Tipo', 'Todos os tipos', Object.entries(TIPO_MOV).map(([k, t]) => [k, t.nome]))}
        {escolha('deposito', 'Depósito', 'Todos os depósitos', depositos.map((d) => [d.id, d.nome]))}
        {escolha('evento', 'Evento', 'Todos os eventos', [...eventos])}
        {escolha('periodo', 'Período', null, [['30', 'Últimos 30 dias'], ['mes', 'Este mês'], ['tudo', 'Tudo']])}
      </div>
      <section className="box">
        <div className="tw"><TabelaMovimentos lista={filtrarMovimentos(dados, filtro)} nomeItem={nomeItem} nomeDeposito={(id) => depositos.find((d) => d.id === id)?.nome || '—'}
          usuarios={usuarios} aoDesfazer={usuario.admin && setDesfazendo} /></div>
        <p className="muted" style={{ margin: '12px 0 0' }}>Responsável é quem pegou ou devolveu o material (pode não ter login); “lançado por” é quem registrou no sistema.</p>
      </section>
      {desfazendo && (
        <Confirmar titulo="Desfazer movimento" botao="Desfazer" aoFechar={() => setDesfazendo(null)} aoConfirmar={() => gravar(() => desfazerMovimento(desfazendo.id), 'Movimento desfeito.')}>
          Apagar <b>{TIPO_MOV[desfazendo.tipo].nome}</b> de {numBr(desfazendo.quantidade)} × <b>{nomeItem(desfazendo.estoque_item_id)}</b> ({quandoCompleto(desfazendo.data)})? O saldo volta a ser o de antes.
        </Confirmar>
      )}
    </>
  );
}
