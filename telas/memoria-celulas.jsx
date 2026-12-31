// Memória de cálculo: células, linha de incluir, totais e resultado.
import { brl, dinBr, numBr, SITUACAO } from '../app/js/util.js';
import { Campo, CampoLista } from './comum/campo.jsx';
import { chaveDe } from './memoria-regras.js';

// ---------- células ----------
const Opcoes = ({ lista }) => lista.map((o) => <option key={o.v} value={o.v}>{o.n}</option>);
const deCadastro = (lista) => lista.map((x) => ({ v: x.id, n: x.nome }));
const Bloqueada = () => <td className="bloq" title="Em branco para este item" />;

export function Celula({ coluna: c, linha: l, cfg, setores, fornecedores, leitura, aoMudar }) {
  const v = l[c.campo], vale = !c.ativo || c.ativo(l);
  const campo = { className: 'cel', 'data-campo': c.campo, 'aria-label': c.titulo, disabled: leitura, aoMudar: (txt) => aoMudar(l.id, c, txt), valor: v == null ? '' : String(v) };
  switch (c.tipo) {
    case 'item': return <td><CampoLista {...campo}><Opcoes lista={cfg.itens} /></CampoLista></td>;
    case 'lista': return <td><CampoLista {...campo}><option value="">—</option><Opcoes lista={c.opcoes} /></CampoLista></td>;
    case 'fornecedor': return <td className="w-setor"><CampoLista {...campo}><option value="">—</option><Opcoes lista={deCadastro(fornecedores)} /></CampoLista></td>;
    case 'setor': return <td className="w-setor"><CampoLista {...campo}><option value="">—</option><Opcoes lista={deCadastro(setores)} />{!leitura && <option value="__novo">+ Novo setor…</option>}</CampoLista></td>;
    case 'texto': return <td className="w-texto"><Campo {...campo} placeholder="—" /></td>;
    case 'num': case 'int': case 'din': {
      if (!vale) return c.senao ? <td className="calc num"><b>{brl.format(Number(l[c.senao]) || 0)}</b></td> : <Bloqueada />;   // não editável: mostra o calculado
      const valor = c.tipo !== 'din' ? numBr(v) : c.calculado || v ? dinBr(v) : '';
      return (
        <td className={`num${c.calculado && v != null ? ' manual' : ''}`}><Campo {...campo} className="cel num" inputMode={c.tipo === 'int' ? 'numeric' : 'decimal'} valor={valor}
          placeholder={c.calculado && v == null ? dinBr(l[c.calculado] || 0) : undefined} title={c.dica} /></td>
      );
    }
    case 'calc': return vale ? <td className="calc num">{v == null ? '' : numBr(v)}</td> : <Bloqueada />;
    case 'calc_din': return <td className="calc num"><b>{brl.format(Number(v) || 0)}</b></td>;
    case 'calc_flag':
      if (!vale) return <td />;
      return <td className="calc">{v ? <span className="selo-sit" style={{ background: 'rgba(255,154,133,.16)', color: 'var(--danger)' }}>{c.sim || 'Sim'}</span> : c.nao && <span className="muted">{c.nao}</span>}</td>;
    default: return <td />;
  }
}

/** Última linha da grade: preencher a coluna que cria a linha já inclui. */
export function LinhaDeIncluir({ cfg, aoIncluir }) {
  const campo = (c) => {
    const comum = { className: 'cel', id: 'nova-item', valor: '', aoMudar: aoIncluir };
    if (c.tipo === 'texto') return <Campo {...comum} aria-label={`Nova linha: ${c.titulo}`} placeholder={`+ ${c.novo || `Novo ${c.titulo.toLowerCase()}`}…`} />;
    const item = c.tipo === 'item';
    return <CampoLista {...comum} aria-label={`Nova linha: ${item ? 'escolha o item' : c.titulo}`}><option value="">{`+ ${item ? 'Escolha o item' : c.titulo}…`}</option><Opcoes lista={item ? cfg.itens : c.opcoes} /></CampoLista>;
  };
  return <tr className="nova">{cfg.colunas.map((c) => (c.campo === chaveDe(cfg) ? <td key={c.campo} className={c.tipo === 'texto' ? 'w-texto' : ''}>{campo(c)}</td> : <td key={c.campo} />))}<td /></tr>;
}

export function Totais({ cfg, linhas }) {
  return (
    <tr className="total">
      {cfg.colunas.map((c, i) => {
        if (!i) return <td key={c.campo}><b>Total</b></td>;
        const t = cfg.totais[c.campo];
        if (!t) return <td key={c.campo} />;
        const unidade = t.u || t, campo = t.campo || c.campo;   // { campo, u } = soma outra coluna (ex.: valor final)
        const soma = linhas.reduce((s, l) => s + (Number(l[campo]) || 0), 0);
        return <td key={c.campo} className="num"><b>{unidade === 'R$' ? brl.format(soma) : `${numBr(soma)} ${unidade}`}</b></td>;
      })}
      <td />
    </tr>
  );
}

export function Resultado({ resultado: r, indicadores, item, situacao }) {
  const quantidade = `${numBr(r.quantidade)} ${r.unidade}`;
  return (
    <section className="box res">
      <div className="destaque"><span className="muted">Vai para a planilha de trabalho</span>
        <b>{r.comValor ? brl.format(r.valor) : quantidade}</b>
        <span className="muted">{r.comValor && `quantidade: ${quantidade}`}{item && ` · ${item.item_nome} (${SITUACAO[situacao]?.nome || ''})`}</span></div>
      {indicadores.map((i) => (
        <div key={i.t}><span className="muted">{i.t}</span>
          <b style={i.cor && { color: i.cor }}>{i.din ? brl.format(Number(i.v) || 0) : typeof i.v === 'number' ? numBr(i.v) : i.v}{i.u && !i.din && ` ${i.u}`}</b>
          {i.sub && <span className="muted" style={{ fontSize: 12 }}>{i.sub}</span>}</div>
      ))}
    </section>
  );
}

/** Enter desce na mesma coluna, pulando célula bloqueada; no fim, vai para a linha de incluir. */
export function descer(e) {
  if (e.key !== 'Enter' || !e.target.matches('input.cel')) return;
  e.preventDefault();
  if (e.target.id === 'nova-item') { e.target.blur(); return; }
  const alvo = `input[data-campo="${e.target.dataset.campo}"]`;
  let tr = e.target.closest('tr').nextElementSibling;
  while (tr?.dataset.id && !tr.querySelector(alvo)) tr = tr.nextElementSibling;
  const proximo = tr?.dataset.id ? tr.querySelector(alvo) : e.currentTarget.querySelector('#nova-item');
  if (proximo) proximo.focus(); else e.target.blur();
}
