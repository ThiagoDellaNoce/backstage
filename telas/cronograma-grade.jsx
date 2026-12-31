// Cronograma: as linhas da grade (marcos, setor, atividade e tarefa).
import { dataCurta, hoje, numBr } from '../app/js/util.js';
import { plural } from './comum/texto.js';
import { LETRA, marcosPorPeriodo, PERIODOS } from './cronograma-regras.js';

// ---------- a grade ----------
/** Os três períodos de cada dia. dias: [{ d, classe }]; children: (dia, código do período) => <td>, com a classe pronta. */
export const porPeriodo = (dias, desenhar) => dias.flatMap(({ d, classe }) => PERIODOS.map(([p, curto], i) => desenhar({ d, p, curto, key: `${d}|${p}`, classe: `${classe}${i === 2 ? ' e' : ''}` })));

export const CelulasDaLinha = ({ linha, dias, faseEm }) => porPeriodo(dias, ({ d, p, key, classe }) => {
  const letra = LETRA[faseEm(linha, d, p)] || '';
  return <td key={key} className={`c${classe}${letra && ` ${letra}`}`} data-dia={d} data-per={p}>{letra}</td>;
});

export function LinhaMarcos({ marcos, dias }) {
  const porCelula = marcosPorPeriodo(marcos);
  return (
    <tr className="marcos">
      <td className="n"><div className="nn"><div><b>Marcos do evento</b><span>vêm de Artístico e Documentação</span></div></div></td>
      {porPeriodo(dias, ({ key, classe }) => { const m = porCelula.get(key); return <td key={key} className={`c${classe}${m ? ' mk' : ''}`} title={m?.texto}>{m?.simbolos}</td>; })}
    </tr>
  );
}

/** Linha sem dias para marcar (carregando, vazio). */
export const LinhaTexto = ({ colunas, children }) => <tr className="it l2"><td className="n"><div className="nn"><span className="muted">{children}</span></div></td><td colSpan={colunas} /></tr>;

/** Embaixo do nome da atividade avulsa: a situação da tarefa dela. */
function SituacaoTarefa({ linha, tarefa: t, nomeDe, acoes }) {
  if (!t) return <>atividade avulsa · <button type="button" className="btn-link sem-print" onClick={() => acoes.criarTarefa(linha)}>+ Criar tarefa</button></>;
  const feita = t.status === 'concluida', atrasada = !feita && t.prazo < hoje();
  return (
    <button type="button" className={`btn-link tar-ativ${feita ? ' ok' : ''}${atrasada ? ' atrasada' : ''}`} title="Abrir a tarefa" onClick={() => acoes.abrirTarefa(t)}>
      {feita ? `✓ feita · ${nomeDe(t.responsavel_id)}` : `☐ ${nomeDe(t.responsavel_id)} · até ${dataCurta(t.prazo)}${atrasada ? ' (atrasada)' : ''}`}
    </button>
  );
}

/** item: o da planilha; sem ele é uma atividade avulsa. aberta: undefined quando não há memória para abrir. */
export function Linha({ linha: l, item, aberta, tarefa, eventoId, nomeDe, acoes, children }) {
  const comMemoria = aberta !== undefined, feita = tarefa?.status === 'concluida';
  const resumo = item && [Number(item.quantidade_final) > 0 && `${numBr(item.quantidade_final)} ${item.unidade || ''}`.trim(), item.fornecedor_nome].filter(Boolean).join(' · ');
  return (
    <tr className={`it${item ? '' : ' act'}${feita ? ' feita' : ''}`} data-linha={l.id}>
      <td className="n"><div className="nn">
        {comMemoria ? <button type="button" className="ar" aria-expanded={aberta} title="Linhas da memória" onClick={() => acoes.abrir(l)}>{aberta ? '▾' : '▸'}</button> : <span className="ar" />}
        <div>
          <b>{!item ? <button type="button" className="btn-link ativ-nome" title="Editar a atividade" onClick={() => acoes.editarAtividade(l)}>{feita && '✓ '}{l.titulo}</button>
            : comMemoria ? <a href={`memoria.html?id=${eventoId}&tipo=${item.tipo_memoria}&item=${item.id}`}>{item.item_nome}</a> : item.item_nome}</b>
          <span>{item ? resumo : <SituacaoTarefa linha={l} tarefa={tarefa} nomeDe={nomeDe} acoes={acoes} />}</span>
        </div>
        <button type="button" className="x-linha sem-print" data-pode="apagar" title="Tirar do cronograma" aria-label="Tirar do cronograma" onClick={() => acoes.apagarLinha(l)}>×</button>
      </div></td>
      {children}
    </tr>
  );
}

export function CabecalhoSetor({ setor: s, quantas, primeiro, ultimo, colunas, acoes }) {
  return (
    <tr className="sec">
      <td className="n"><div className="nn"><b>{s.nome}</b>
        <span className="cnt">{plural(quantas, 'linha', 'linhas')}</span>
        <span className="mv sem-print">
          <button type="button" aria-label="Mover setor para cima" disabled={primeiro} onClick={() => acoes.moverSetor(s, -1)}>↑</button>
          <button type="button" aria-label="Mover setor para baixo" disabled={ultimo} onClick={() => acoes.moverSetor(s, 1)}>↓</button>
          <button type="button" title="Renomear setor" onClick={() => acoes.renomearSetor(s)}>✎</button>
          <button type="button" title="Adicionar estrutura neste setor" onClick={() => acoes.novaEstrutura(s.id)}>+</button>
          <button type="button" data-pode="apagar" title="Apagar setor" onClick={() => acoes.apagarSetor(s)}>×</button>
        </span></div></td>
      <td colSpan={colunas} />
    </tr>
  );
}

export const Regras = () => (
  <div className="regras sem-print">
    <div><b>Clique</b> numa célula para marcar: vazio → M → O → D → vazio. <b>Arraste</b> na linha para marcar vários períodos de uma vez.</div>
    <div><b>▸</b> abre as linhas da memória de cálculo do item, cada uma com seus próprios dias.</div>
    <div><b>Só estruturas:</b> itens de Staff ficam fora (vão para a aba Mão de obra). ◆ prazo de documento · ♪ passagem de som · ★ show.</div>
    <div>As marcações guardam o dia relativo (D-x): se a data do evento mudar, o cronograma acompanha.</div>
  </div>
);
