// Mão de obra: um quadro (carregadores, seguranças…) com as linhas de fornecedor.
import { useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { brl, dinBr, numBr, SITUACAO } from '../app/js/util.js';
import { Campo } from './comum/campo.jsx';
import { diarias, totais, valorFinal } from './mao-de-obra-regras.js';

// ---------- peças ----------
export const Resumo = ({ total: t }) => <>{numBr(t.diarias)} {t.diarias === 1 ? 'diária' : 'diárias'}{pode('valores') && <> · <b>{brl.format(t.valor)}</b></>}</>;

function ValorFinal({ linha: l }) {
  const digitado = !l.dias.size && Number(l.quantidade) > 0;
  const dica = digitado ? `Digitado na planilha: ${numBr(l.quantidade)} × ${numBr(l.frequencia)}. Ao marcar o 1º dia, passa a valer a soma dos dias.` : 'Valor final: diárias × valor unitário';
  return <b title={dica}>{digitado && 'ⓘ '}{brl.format(valorFinal(l))}</b>;
}

/** Quem recebe a tarefa das 16h deste quadro. Só gente da equipe do evento; ninguém escolhido = Planejamento. */
function Responsavel({ quadro: q, equipe, escolhido, aoEscolher }) {
  const dica = 'Recebe todo dia, às 16h, a tarefa de definir este quadro para o dia seguinte';
  if (!pode('tarefa.criar')) return <span className="mo-resp muted">Responsável: {equipe.find((u) => u.id === escolhido)?.nome || 'Planejamento'}</span>;
  return (
    <label className="mo-resp" title={dica}>Responsável{' '}
      <select aria-label={`Responsável por ${q.nome}. ${dica}`} value={equipe.some((u) => u.id === escolhido) ? escolhido : ''} onChange={(e) => aoEscolher(e.target.value || null)}>
        <option value="">Planejamento</option>
        {equipe.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
      </select></label>
  );
}

function Linha({ linha: l, evento, dias, travada, previa, aoMudarDia, aoMudarCampo, aoTirar }) {
  const nome = l.fornecedor_nome || 'fornecedor';
  const trava = travada ? { disabled: true, title: 'Item aprovado: só gestor e planejamento alteram' } : {};
  return (
    <tr data-id={l.id} className={l.situacao === 'cancelado' ? 'cancelada' : ''}>
      <td className="n"><div className="mo-lin">
        <div className="mo-forn">
          <Campo className="cel" list="mo-fornecedores" valor={l.fornecedor_nome || ''} aoMudar={(t) => aoMudarCampo(l, 'fornecedor_nome', t)} placeholder="Fornecedor" aria-label="Fornecedor" title={l.fornecedor_nome || ''} />
          <a className="sem-print" href={`${pode('valores') ? 'item' : 'planilha'}.html?id=${evento.id}&item=${l.id}`} title={`Abrir o item · ${SITUACAO[l.situacao]?.nome || ''}`} aria-label={`Abrir o item de ${nome}`}>↗</a>
          {!travada && pode('item.tirar') && <button type="button" className="x-linha sem-print" data-tirar="" title="Tirar (sai também da planilha)" aria-label={`Tirar ${nome}`} onClick={() => aoTirar(l)}>×</button>}
        </div>
        {pode('valores') && (
          <div className="mo-valor"><label><span data-diarias="">{diarias(l.dias)}</span> × <Campo className="cel num" data-unit="" inputMode="decimal" valor={Number(l.valor_unitario) ? dinBr(l.valor_unitario) : ''}
            aoMudar={(t) => aoMudarCampo(l, 'valor_unitario', t)} placeholder="unitário" aria-label={`Valor unitário de ${nome} (por pessoa, por dia)`} {...trava} /></label><span data-final=""><ValorFinal linha={l} /></span></div>
        )}
      </div></td>
      {dias.map(({ d, nome: rotulo, data, classe }) => {
        const n = previa?.dias.has(d) ? previa.pessoas : l.dias.get(d);
        return (
          <td key={d} className={`c${classe}${n ? ' tem' : ''}`} data-rot={rotulo} data-data={data}>
            <Campo data-dia={d} inputMode="numeric" maxLength={4} autoComplete="off" valor={n ? String(n) : ''} aoMudar={(t) => aoMudarDia(l, d, t)} aria-label={`${nome}, ${rotulo}`} {...trava} /></td>
        );
      })}
    </tr>
  );
}

/** Última linha do quadro: escrever o nome cria o fornecedor (e o item na planilha). */
function NovoFornecedor({ quadro: q, aoCriar }) {
  const [nome, setNome] = useState(''), [salvando, setSalvando] = useState(false);
  async function criar() {
    if (!nome.trim()) return;
    setSalvando(true);
    if (await aoCriar(q, nome.trim())) setNome('');
    setSalvando(false);
  }
  return <input className="cel" list="mo-fornecedores" placeholder="+ Fornecedor" aria-label={`Novo fornecedor em ${q.nome}`} value={nome} disabled={salvando} onChange={(e) => setNome(e.target.value)} onBlur={criar} />;
}

export function Quadro({ quadro: q, evento, dias, linhas, catalogo, equipe, responsavel, travada, arrasto, acoes }) {
  const t = totais(linhas), adiciona = pode('item.adicionar') && catalogo[q.id];
  return (
    <section className="box mo-quadro" data-quadro={q.id} aria-label={q.nome}>
      <div className="cab-box"><h2>{q.nome}</h2><Responsavel quadro={q} equipe={equipe} escolhido={responsavel} aoEscolher={(u) => acoes.responsavel(q, u)} /><span className="muted" data-resumo=""><Resumo total={t} /></span></div>
      <div className="tw"><table className="mo">
        <thead><tr>
          <th className="n"><div className="mo-lin"><span>Fornecedor</span>{pode('valores') && <div className="mo-valor"><span>Diárias × unitário</span><span>Valor final</span></div>}</div></th>
          {dias.map((x) => <th key={x.d} className={x.classe}>{x.nome}<small>{x.data}</small></th>)}
        </tr></thead>
        <tbody>
          {linhas.map((l) => <Linha key={l.id} linha={l} evento={evento} dias={dias} travada={travada(l)} previa={arrasto?.id === l.id ? arrasto : null} aoMudarDia={acoes.mudarDia} aoMudarCampo={acoes.mudarCampo} aoTirar={acoes.tirar} />)}
          {adiciona ? <tr className="nova sem-print"><td className="n"><NovoFornecedor quadro={q} aoCriar={acoes.criar} /></td><td colSpan={dias.length} /></tr>
            : !linhas.length && <tr><td className="n vazio">Nenhum fornecedor ainda.</td><td colSpan={dias.length} /></tr>}
        </tbody>
        <tfoot><tr><td className="n">Pessoas no dia</td>{dias.map((x) => <td key={x.d} className={`c${x.classe}`} data-rot={x.nome} data-soma={x.d}>{t.porDia.get(x.d) || ''}</td>)}</tr></tfoot>
      </table></div>
    </section>
  );
}
