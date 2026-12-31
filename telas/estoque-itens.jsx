// Estoque · aba Itens: indicadores, filtros, a tabela de itens e os resumos de compras e do que está fora.
import { statusItem, TIPOS_ITEM } from '../app/js/estoque-regras.js';
import { pode } from '../app/js/permissoes.js';
import { brl, numBr } from '../app/js/util.js';
import { Chips, Escolha, Kpi, LinkAba, Vazio } from './comum/pecas.jsx';
import { TabelaPorEvento } from './estoque-movimentos.jsx';
import { TabelaNecessidades } from './estoque-necessidades.jsx';
import { contar } from './estoque-pecas.jsx';
import { filtrarItens, guardadoEm, materialPorEvento, N, ondeEsta, somar } from './estoque-regras.js';

const SITUACOES = [['disponivel', 'Com disponível'], ['reservado', 'Reservado'], ['fora', 'Fora em evento'], ['manutencao', 'Em manutenção'], ['baixado', 'Baixado']];

function Indicadores({ itens, saldo, noEvento }) {
  const ativos = itens.filter((i) => i.situacao !== 'baixado');
  const soma = (campo) => somar(ativos, (i) => saldo.get(i.id)?.[campo]);
  const custo = somar(ativos, (i) => N(i.custo_unitario) * N(saldo.get(i.id)?.total));
  return (
    <div className="kpis">
      <Kpi titulo="Itens cadastrados" valor={numBr(ativos.length)} sub={contar(soma('total'), 'peça', 'peças')} />
      <Kpi titulo="Fora em eventos agora" valor={numBr(soma('fora'))} sub={contar(noEvento.filter((e) => e.fora > 0).length, 'evento', 'eventos')} />
      <Kpi titulo="Reservadas" valor={numBr(soma('reservado'))} sub="para listas de frete" />
      <Kpi titulo="Em manutenção" valor={numBr(soma('manutencao'))} sub="peças" />
      {pode('valores') && <Kpi titulo="Custo do estoque" valor={custo ? brl.format(custo) : '—'} sub="custo und. × total" />}
    </div>
  );
}

function OndeEsta({ lugares, nomeDeposito }) {
  if (!lugares.length) return <span className="muted">—</span>;
  if (lugares.length === 1) return ondeEsta(lugares[0], nomeDeposito);
  return <>{lugares.length} depósitos<div className="muted">{lugares.map((p) => nomeDeposito(p.deposito_id)).join(' · ')}</div></>;
}

const Numero = ({ valor, className = '' }) => <td className={`dir ${className}`}>{N(valor) ? numBr(valor) : <span className="muted">0</span>}</td>;

function LinhaItem({ item: i, saldo: s = {}, lugares, nomeDeposito }) {
  const status = statusItem(s, i);
  return (
    <tr className={i.situacao === 'baixado' ? 'apagado' : undefined}>
      <td className="muted">{i.id}</td>
      <td className="estq-nome"><a href={`estoque-item.html?id=${i.id}`}>{i.nome}</a></td>
      <td>{i.tipo || '—'}</td>
      <td>{[i.grupo, i.subgrupo].filter(Boolean).join(' / ') || '—'}</td>
      <td className="estq-onde"><OndeEsta lugares={lugares} nomeDeposito={nomeDeposito} /></td>
      <Numero valor={s.total} />
      <Numero valor={s.disponivel} className={N(s.disponivel) < 0 ? 'txt-bad' : 'estq-disp'} />
      <Numero valor={s.reservado} /><Numero valor={s.fora} /><Numero valor={s.manutencao} />
      <td><span className={`tag ${status.tag}`}>{status.nome}</span></td>
    </tr>
  );
}

export function Itens({ dados, filtro, filtrar, ir }) {
  const { itens, saldo, porDeposito, depositos, necessidades, usuarios } = dados;
  const noEvento = materialPorEvento(dados);
  const lista = filtrarItens(dados, filtro);
  const nomeDeposito = (id) => depositos.find((d) => d.id === id)?.nome || '—';
  const noDeposito = (id) => itens.filter((i) => guardadoEm(porDeposito, i.id).some((p) => p.deposito_id === id)).length;
  const mudar = (campo) => (valor) => filtrar({ [campo]: valor });
  return (
    <>
      <Indicadores itens={itens} saldo={saldo} noEvento={noEvento} />
      <Chips rotulo="Depósito" valor={filtro.deposito || ''} aoEscolher={(id) => filtrar({ deposito: id || null })}
        opcoes={[['', `Todos os depósitos · ${itens.length}`], ...depositos.filter((d) => d.ativo).map((d) => [d.id, `${d.nome} · ${noDeposito(d.id)}`])]}>
        <LinkAba className="btn-link" href="?aba=depositos" aoAbrir={() => ir('depositos')}>✎ Depósitos</LinkAba>
      </Chips>
      <div className="filtros">
        <input type="search" placeholder="Buscar item, grupo ou subgrupo" aria-label="Buscar" value={filtro.busca} onChange={(e) => mudar('busca')(e.target.value)} />
        <Escolha rotulo="Tipo" vazio="Todos os tipos" valor={filtro.tipo} opcoes={TIPOS_ITEM.map((t) => [t, t])} aoMudar={mudar('tipo')} />
        <Escolha rotulo="Situação" vazio="Todas as situações" valor={filtro.situacao} opcoes={SITUACOES} aoMudar={mudar('situacao')} />
      </div>
      <section className="box"><div className="tw">
        {lista.length > 0 ? <table className="cartoes-movel estq-itens">
          <thead><tr><th>ID</th><th>Item</th><th>Tipo</th><th>Grupo / subgrupo</th><th>Onde está</th>
            <th className="dir">Total</th><th className="dir">Disponível</th><th className="dir">Reservado</th><th className="dir">Fora</th><th className="dir">Manutenção</th><th>Status</th></tr></thead>
          <tbody>{lista.map((i) => <LinhaItem key={i.id} item={i} saldo={saldo.get(i.id)} lugares={guardadoEm(porDeposito, i.id)} nomeDeposito={nomeDeposito} />)}</tbody>
        </table> : <Vazio>{itens.length ? 'Nenhum item com esses filtros.' : 'Nenhum item cadastrado ainda.'}</Vazio>}
      </div></section>
      <div className="linha2">
        <section className="box">
          <div className="cab-box"><h2>Necessidades (lista de compras)</h2><LinkAba className="btn-link" href="?aba=necessidades" aoAbrir={() => ir('necessidades')}>Ver todas</LinkAba></div>
          <TabelaNecessidades lista={necessidades.filter((n) => n.situacao === 'a_comprar').slice(0, 5)} usuarios={usuarios} curta />
        </section>
        <section className="box">
          <div className="cab-box"><h2>Fora agora</h2><LinkAba className="btn-link" href="?aba=movimentos" aoAbrir={() => ir('movimentos')}>Ver saídas e retornos</LinkAba></div>
          <TabelaPorEvento lista={noEvento} curta />
        </section>
      </div>
    </>
  );
}
