// Tabela da Lista de frete: itens por grupo, editados na própria linha, e a linha "+ Adicionar item" no fim de cada grupo.
import { useRef, useState } from 'react';
import { ordenarFrete } from '../app/js/estoque-regras.js';
import { pode } from '../app/js/permissoes.js';
import { numBr } from '../app/js/util.js';
import { Alca, useArrastar } from './comum/arrastar.jsx';
import { Campo, CampoLista } from './comum/campo.jsx';
import { N } from './estoque-regras.js';
import { depositosDoItem, disponivelEm, FILTROS, podeUsar } from './frete-regras.js';

const Nada = ({ children = '—' }) => <span className="muted">{children}</span>;

function SaiDe({ linha: l, base, aoMudar }) {
  const usavel = podeUsar(base, l), pendente = N(l.quantidade) - N(l.saiu), saiu = N(l.saiu) > 0;
  return (
    <>
      <CampoLista valor={l.deposito_id} aoMudar={(v) => aoMudar({ deposito_id: Number(v) })} aria-label="Sai de" disabled={saiu} title={saiu ? 'Já saiu deste depósito' : undefined}>
        {depositosDoItem(base, l.estoque_item_id, l.deposito_id).map((d) => <option key={d.id} value={d.id}>{d.nome} · {numBr(d.id === l.deposito_id ? usavel : disponivelEm(base, l.estoque_item_id, d.id))} disp.</option>)}
      </CampoLista>
      {pendente > 0 && pendente > usavel && <div className="txt-bad frete-falta">só {numBr(Math.max(0, usavel))} disponível</div>}
    </>
  );
}

function Voltou({ linha: l }) {
  const partes = [[l.voltou, 'ok'], [l.manutencao, 'manut.'], [l.perda, 'perda']].filter(([n]) => N(n)).map(([n, nome]) => `${numBr(n)} ${nome}`).join(' · ');
  if (!partes && !N(l.fora)) return <Nada />;
  return <>{partes}{partes && N(l.fora) > 0 && ' · '}{N(l.fora) > 0 && <b>{numBr(l.fora)} fora</b>}</>;
}

/** aoMudar(campos) grava; aoApagar tira da lista. */
function Linha({ linha: l, grupo, base, arrastando, aoMudar, aoApagar, avisarErro }) {
  const doEstoque = !!l.estoque_item_id, saiu = N(l.saiu) > 0;
  const mudarNome = (v) => (v.trim() ? aoMudar({ nome: v.trim() }) : avisarErro('O item avulso precisa de nome.'));
  return (
    <tr data-id={l.id} data-grupo={grupo} className={arrastando ? 'arrastando' : undefined}>
      <td className="frete-alca"><Alca /></td>
      <td className="frete-qtd"><Campo valor={numBr(l.quantidade)} aoMudar={(v) => aoMudar({ quantidade: v })} inputMode="decimal" aria-label="Quantidade" title={saiu ? 'Já saiu: mudar a quantidade muda só o que falta sair' : undefined} /></td>
      <td className="frete-item">{doEstoque ? <a href={`estoque-item.html?id=${l.estoque_item_id}`}>{l.item_nome}</a> : <Campo valor={l.nome || ''} aoMudar={mudarNome} aria-label="Nome do item avulso" />}</td>
      <td className="frete-origem"><span className={`tag ${doEstoque ? 'info' : ''}`}>{doEstoque ? 'Estoque' : 'Avulso'}</span></td>
      <td className="frete-dep">{doEstoque ? <SaiDe linha={l} base={base} aoMudar={aoMudar} /> : <Nada>compra · não mexe no estoque</Nada>}</td>
      <td className="frete-sep"><label className="frete-check"><input type="checkbox" name="separado" checked={l.separado} onChange={(e) => aoMudar({ separado: e.target.checked })} /><span>Separado</span></label></td>
      <td className="frete-saiu">{doEstoque && saiu ? <span className={`tag ${N(l.saiu) >= N(l.quantidade) ? 'ok' : 'warn'}`}>{numBr(l.saiu)} / {numBr(l.quantidade)}</span> : <Nada />}</td>
      <td className="frete-voltou"><Voltou linha={l} /></td>
      <td className="frete-obs"><Campo valor={l.observacao || ''} aoMudar={(v) => aoMudar({ observacao: v.trim() || null })} placeholder="Obs." aria-label="Observação" /></td>
      <td className="frete-x">{!saiu && pode('apagar') && <button type="button" className="btn-x" aria-label="Tirar da lista" title="Tirar da lista" onClick={aoApagar}>×</button>}</td>
    </tr>
  );
}

/** aoAdicionar(texto, quantidade) => true se entrou na lista. */
function NovaLinha({ grupo, campo, aoAdicionar }) {
  const [texto, setTexto] = useState('');
  const [qtd, setQtd] = useState('1');
  const proprio = useRef(null), nome = campo || proprio;
  const enter = (agir) => (e) => { if (e.key === 'Enter') { e.preventDefault(); agir(); } };
  const adicionar = async (t) => { if (t.trim() && await aoAdicionar(t.trim(), qtd)) { setTexto(''); setQtd('1'); } };
  const digitar = (e) => {
    setTexto(e.target.value);
    if (e.nativeEvent.inputType === 'insertReplacementText') adicionar(e.target.value);   // escolheu da lista: entra na hora
  };
  return (
    <tr className="frete-add" data-grupo={grupo}>
      <td className="frete-alca" />
      <td className="frete-qtd"><input inputMode="decimal" aria-label="Quantidade do novo item" value={qtd} onChange={(e) => setQtd(e.target.value)} onKeyDown={enter(() => nome.current.focus())} /></td>
      <td colSpan={8}><input ref={nome} list="frete-estq" aria-label="Adicionar item" placeholder={`+ Adicionar item${grupo ? ' no grupo' : ''} (busca no estoque; Enter sem achar = avulso)`}
        value={texto} onChange={digitar} onKeyDown={enter(() => adicionar(texto))} /></td>
    </tr>
  );
}

function CabecalhoGrupo({ grupo, total, primeiro, ultimo, aoMover, aoRenomear, aoApagar }) {
  const botao = (texto, titulo, aoClicar, resto) => <button type="button" className="btn-x" aria-label={`${titulo} grupo`} title={titulo} onClick={aoClicar} {...resto}>{texto}</button>;
  return (
    <tr className="frete-grupo"><td colSpan={10}><div className="frete-grupo-cab">
      <span className="frete-losango" aria-hidden="true">◇</span><b>{grupo.nome}</b><span className="muted">· {total}</span>
      <span className="frete-grupo-acoes">
        {botao('↑', 'Subir', () => aoMover(-1), { disabled: primeiro })}
        {botao('↓', 'Descer', () => aoMover(1), { disabled: ultimo })}
        {botao('✎', 'Renomear', aoRenomear)}
        {pode('apagar') && botao('×', 'Apagar', aoApagar, { title: 'Apagar grupo' })}
      </span>
    </div></td></tr>
  );
}
const SemGrupo = () => <tr className="frete-grupo"><td colSpan={10}><div className="frete-grupo-cab"><b>Sem grupo</b></div></td></tr>;

const chave = (grupo) => String(grupo?.id ?? '');
/**
 * acoes: { mudar(linha, campos), apagar(linha), adicionar(texto, qtd, grupoId), ordenar(ids, grupoId), moverGrupo(grupo, vizinho, passo), renomearGrupo(grupo), apagarGrupo(grupo), avisarErro(texto) }
 * campoNovo: ref do primeiro "+ Adicionar item".
 */
export function TabelaFrete({ dados: { grupos, linhas, base }, filtro, acoes, campoNovo }) {
  const blocos = ordenarFrete(grupos, linhas), comGrupo = blocos.filter((b) => b.grupo), tudo = filtro === 'tudo';
  const { arrasto, eventos } = useArrastar({
    entreGrupos: true,
    podeComecar: () => tudo,
    idsDoGrupo: (k) => (blocos.find((b) => chave(b.grupo) === k)?.linhas || []).map((l) => l.id),
    aoSoltar: (ids, k) => acoes.ordenar(ids, k ? Number(k) : null),
  });
  const naTela = (b) => {
    if (!arrasto) return b.linhas.filter(FILTROS[filtro].f);
    return chave(b.grupo) === arrasto.grupo ? arrasto.ids.map((id) => linhas.find((l) => l.id === id)) : b.linhas.filter((l) => l.id !== arrasto.id);
  };
  if (!blocos.length) blocos.push({ grupo: null, linhas: [] });
  const corpo = blocos.flatMap((b, i) => {
    const k = chave(b.grupo), posicao = comGrupo.indexOf(b);
    return [
      b.grupo ? <CabecalhoGrupo key={`g${k}`} grupo={b.grupo} total={b.linhas.length} primeiro={posicao === 0} ultimo={posicao === comGrupo.length - 1}
        aoMover={(passo) => acoes.moverGrupo(b.grupo, comGrupo[posicao + passo].grupo, passo)} aoRenomear={() => acoes.renomearGrupo(b.grupo)} aoApagar={() => acoes.apagarGrupo(b.grupo)} />
        : grupos.length > 0 && <SemGrupo key="sem" />,
      ...naTela(b).map((l) => <Linha key={l.id} linha={l} grupo={k} base={base} arrastando={arrasto?.id === l.id} aoMudar={(campos) => acoes.mudar(l, campos)} aoApagar={() => acoes.apagar(l)} avisarErro={acoes.avisarErro} />),
      tudo && <NovaLinha key={`n${k}`} grupo={k} campo={i === 0 ? campoNovo : null} aoAdicionar={(texto, qtd) => acoes.adicionar(texto, qtd, b.grupo?.id ?? null)} />,
    ];
  });
  return (
    <div className="tw" {...eventos}><table className="frete cartoes-movel">
      <thead><tr><th /><th>Qtd</th><th>Item</th><th>Origem</th><th>Sai de</th><th>Separado</th><th>Saiu</th><th>Voltou</th><th>Obs.</th><th /></tr></thead>
      <tbody>{corpo}</tbody>
    </table></div>
  );
}
