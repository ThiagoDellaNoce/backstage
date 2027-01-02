// Peças usadas por várias telas. As classes são as de app/css/.
import { useState } from 'react';
import { faixa, ICONE } from '../../app/js/pontos-comum.js';

/** Título da tela, com o subtítulo em `children`. acima: caminho de volta; lado: botões à direita (no celular, na largura toda); botao: um botão só. */
export const Cabecalho = ({ titulo, acima, lado, botao, children }) => (
  <div className="cabecalho">
    <div>{acima && <div className="muted">{acima}</div>}<h1>{titulo}</h1>{children && <div className="muted">{children}</div>}</div>
    {lado && <div className="lado sem-print">{lado}</div>}
    {botao}
  </div>
);

/** Link que troca de aba sem recarregar a página (e continua abrindo em outra guia do navegador). */
export const LinkAba = ({ aoAbrir, children, ...resto }) => (
  <a {...resto} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); aoAbrir(); }}>{children}</a>
);

/** Barra de abas. itens: [{ href, nome, ativa, aoAbrir? }]; com aoAbrir, troca sem recarregar a página. children: o que vai no fim da barra. */
export const Abas = ({ rotulo, itens, children }) => (
  <nav className="abas" aria-label={rotulo}>
    {itens.map(({ href, nome, ativa, aoAbrir }) => {
      const link = { href, className: ativa ? 'on' : undefined, 'aria-current': ativa ? 'page' : undefined };
      return aoAbrir ? <LinkAba key={href} {...link} aoAbrir={aoAbrir}>{nome}</LinkAba> : <a key={href} {...link}>{nome}</a>;
    })}
    {children}
  </nav>
);

/** Cartão de número. href: o cartão inteiro vira link. */
export const Kpi = ({ titulo, valor, sub, cor, href }) => {
  const conteudo = <><span className="muted">{titulo}</span><b style={cor && { color: cor }}>{valor}</b>{sub && <span className="muted">{sub}</span>}</>;
  return href ? <a className="box kpi" href={href} style={{ textDecoration: 'none', color: 'var(--text)' }}>{conteudo}</a> : <div className="box kpi">{conteudo}</div>;
};

export const Nada = ({ children = '—' }) => <span className="muted">{children}</span>;
export const Vazio = ({ children }) => <div className="vazio">{children}</div>;

/** Selo "☠ 85" de um ponto de atenção, na cor da faixa. */
export const SeloPrioridade = ({ valor }) => (
  <span className={`selo-prio prio-${faixa(valor).id}`} title={`Prioridade ${valor} (${faixa(valor).nome.toLowerCase()})`}>{ICONE} {valor}</span>
);

/** tipo: 'info', 'ok' ou 'erro'. */
export const Aviso = ({ tipo = 'info', children }) => <div className={`msg msg-${tipo}`} role="status">{children}</div>;

/** Botões-filtro. opcoes: [[valor, nome]]; valor: o escolhido, ou um Set quando dá para marcar vários; antes e children: o que vem em volta. */
export const Chips = ({ rotulo, opcoes, valor, aoEscolher, className = '', style, antes, children }) => (
  <div className={`chips ${className}`} role="group" aria-label={rotulo} style={style}>
    {antes}
    {opcoes.map(([v, nome]) => (
      <button key={v} type="button" className="chip" aria-pressed={valor instanceof Set ? valor.has(v) : valor === v} onClick={() => aoEscolher(v)}>{nome}</button>
    ))}
    {children}
  </div>
);

/** Os botões de ano no topo de Eventos e Relatórios: valem antes de todos os outros filtros. */
export const EscolhaAno = ({ anos, valor, aoEscolher }) => (
  <Chips className="anos sem-print" rotulo="Ano" opcoes={anos.map((a) => [a, a])} valor={valor} aoEscolher={aoEscolher} />
);

/** Atributos de um elemento que age como botão (clique, Enter e espaço), sem disparar pelo que está dentro dele. */
export const comoBotao = (aoAgir) => ({
  role: 'button', tabIndex: 0, onClick: aoAgir,
  onKeyDown: (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); aoAgir(e); } },
});

/** Lista de escolha. opcoes: [[valor, nome]]; vazio: texto da opção sem valor. */
export const Escolha = ({ rotulo, valor, vazio, opcoes, aoMudar, ...resto }) => (
  <select aria-label={rotulo} value={valor} onChange={(e) => aoMudar(e.target.value)} {...resto}>
    {vazio && <option value="">{vazio}</option>}
    {opcoes.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
  </select>
);

/** Legenda de gráfico. itens: [{ nome, cor }]. */
export const Legenda = ({ itens, ...resto }) => (
  <div className="legenda-graf" {...resto}>{itens.map((i) => <span key={i.nome}><i style={{ background: i.cor }} />{i.nome}</span>)}</div>
);

/** Linha de barra empilhada. partes: [{ nome, cor, valor }]; max: total da maior linha; aoEscolher: deixa a linha clicável; children: números à direita. */
export function LinhaBarra({ nome, sub, partes, max, aoEscolher, children }) {
  return (
    <div className={`resp-linha hist-linha${aoEscolher ? ' clicavel' : ''}`} {...(aoEscolher && comoBotao(() => aoEscolher()))}>
      <div className="resp-nome"><b>{nome}</b>{sub && <span className="muted">{sub}</span>}</div>
      <div className="resp-barra" role="img" aria-label={`${nome}: ${partes.map((p) => `${p.nome} ${p.valor}`).join(', ')}`}>
        {partes.filter((p) => p.valor).map((p) => <span key={p.nome} className="seg" style={{ width: `${(p.valor / max) * 100}%`, background: p.cor }} data-tip={`${nome} · ${p.nome}: ${p.valor}`} />)}
      </div>
      <div className="resp-num">{children}</div>
    </div>
  );
}

/** Área de gráficos: mostra o texto de `data-tip` do que estiver sob o mouse. */
export function ComDica({ children, ...resto }) {
  const [dica, setDica] = useState(null);
  const mover = (e) => {
    const texto = e.target.closest('[data-tip]')?.dataset.tip;
    setDica(texto ? { texto, left: e.clientX + 12, top: e.clientY + 12 } : null);
  };
  return (
    <>
      <div {...resto} onMouseMove={mover} onMouseLeave={() => setDica(null)}>{children}</div>
      {dica && <div className="tip-graf" style={{ position: 'fixed', left: dica.left, top: dica.top }}>{dica.texto}</div>}
    </>
  );
}
