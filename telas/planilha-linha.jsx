// Uma linha da Planilha, editada na própria célula. O custo do artista só se vê aqui: edita-se na aba Artístico.
import { pode } from '../app/js/permissoes.js';
import { ABERTOS, faixa, ICONE } from '../app/js/pontos-comum.js';
import { brl, dinBr, FECHADO, LIMITE_CONTRATO, MEMORIA_COM_VALOR, MEMORIAS, numBr, quandoCompleto, quandoFoi, SITUACAO, STATUS_ETAPA } from '../app/js/util.js';
import { Alca } from './comum/arrastar.jsx';
import { Campo, CampoLista } from './comum/campo.jsx';
import { plural } from './comum/texto.js';
import { editaveis, precisaContrato, temMemoria } from './planilha-regras.js';

const NUMEROS = ['quantidade', 'frequencia', 'valor_unitario'];
const SELOS = { estimado: ['Negociar', 'Liberado para negociar'], orcado: ['Aguardando aprovação', 'Esperando aprovação do gestor/planejamento'], aprovado: ['Aprovado'], contratado: ['Contratado'],
  pagamento_solicitado: ['Pagamento solicitado'], concluido: ['✓ Concluído'] };

const Fixa = ({ children, esquerda, ...resto }) => <span className="cel-fixa" style={esquerda && { textAlign: 'left' }} {...resto}>{children}</span>;
const numeroNaTela = (item, campo) => (campo === 'valor_unitario' ? (Number(item[campo]) ? dinBr(item[campo]) : '') : numBr(campo === 'quantidade' ? item.quantidade_final : item[campo]));

function Selo({ situacao, aoAprovar }) {
  const [texto, dica] = SELOS[situacao] || [];
  if (!texto) return null;
  return aoAprovar ? <button type="button" className="selo-sit sit-orcado btn-aprovar" title="Aprovar o valor negociado" onClick={aoAprovar}>✓ Aprovar</button> : <span className={`selo-sit sit-${situacao}`} title={dica}>{texto}</span>;
}

function porqueFixo(item, campo) {
  if (item.tem_dias && campo !== 'valor_unitario') return 'Vem da aba Mão de obra (soma dos dias)';
  if (MEMORIA_COM_VALOR.has(item.tipo_memoria) || (campo === 'quantidade' && temMemoria(item))) return `Vem da memória ${MEMORIAS[item.tipo_memoria]}`;
  return pode('item.quantidade') ? 'Item aprovado: só gestor e planejamento alteram' : 'Só produtores e gestão alteram';
}
function Numero({ item, campo, livre, aoMudar }) {
  const valor = numeroNaTela(item, campo);
  if (!livre) return <Fixa title={porqueFixo(item, campo)}>{campo === 'valor_unitario' && MEMORIA_COM_VALOR.has(item.tipo_memoria) ? '—' : valor}</Fixa>;
  const celula = <Campo className="cel num" data-campo={campo} inputMode="decimal" aria-label={campo} valor={valor} aoMudar={(v) => aoMudar({ [campo]: v })} />;
  return campo === 'quantidade' && !Number(item.quantidade_final) && Number(item.valor_unitario) > 0 ? <div className="falta-qtd" title="Falta a quantidade: o total fica zero">⚠{celula}</div> : celula;
}

function Contrato({ evento, item, anexado }) {
  if (anexado) return <div className="alerta-contrato contrato-ok" title="Contrato assinado anexado no detalhe do item">📄 Contrato anexado</div>;
  return <div className="alerta-contrato" title={`Acima de ${brl.format(LIMITE_CONTRATO)}: precisa de contrato formalizado`}>📄 Precisa de contrato · <a href={`item.html?id=${evento.id}&item=${item.id}#anexos`}>Subir assinado</a></div>;
}

function Alterado({ alteracao: a, nomes }) {
  if (!a) return <td className="w-alt muted" data-pode="alteracoes">—</td>;
  const quem = nomes.get(a.por);
  return <td className="w-alt" data-pode="alteracoes" title={`Última alteração: ${quandoCompleto(a.em)}${quem ? ` por ${quem}` : ''}`}>{quandoFoi(a.em)}{quem && <small>{quem.split(' ')[0]}</small>}</td>;
}

/** ☠ com quantos pontos estão abertos no item, na cor da maior prioridade. */
function BotaoPonto({ item, abertos, aoClicar }) {
  const n = abertos.length, maior = Math.max(...abertos.map((p) => p.prioridade));
  return <button type="button" data-pode="ponto.pelo-item" className={`btn-ponto${n ? ` tem prio-${faixa(maior).id}` : ''}`} aria-label={`Ponto de atenção em ${item.item_nome}`} onClick={aoClicar}
    title={n ? `${plural(n, 'ponto de atenção aberto', 'pontos de atenção abertos')} (maior prioridade ${maior}) · clique para levantar outro` : 'Levantar ponto de atenção'}>{ICONE}{n > 0 && <small>{n}</small>}</button>;
}

/** As células do meio, editáveis. */
function Editaveis({ item: i, admin, usuarios, aoMudar }) {
  const ed = editaveis(i, admin), numero = (campo) => <Numero item={i} campo={campo} livre={ed[campo]} aoMudar={aoMudar} />;
  const estimativa = i.situacao !== 'estimado' && i.valor_estimado != null && Number(i.valor_estimado) !== Number(i.valor_total);
  const lista = (campo, resto) => ({ className: 'cel', 'data-campo': campo, valor: i[campo] ?? '', aoMudar: (v) => aoMudar({ [campo]: v || null }), ...resto });
  const texto = (campo, resto) => <Campo className="cel" data-campo={campo} placeholder="—" valor={i[campo] ?? ''} aoMudar={(v) => aoMudar({ [campo]: v.trim() || null })} {...resto} />;
  return (
    <>
      <td className="w-desc">{texto('descritivo', { 'aria-label': 'Descritivo' })}</td>
      <td className="w-forn"><div className="forn">{i.fornecedor_sem_cadastro && <span className="sem-cad" title="Fornecedor sem cadastro: pode seguir assim e cadastrar depois">⚠</span>}{texto('fornecedor_nome', { 'aria-label': 'Fornecedor', list: 'lista-fornecedores' })}</div></td>
      <td className="w-num num">{numero('quantidade')}</td>
      <td className="w-num num">{numero('frequencia')}</td>
      <td>{i.unidade}</td>
      <td className="w-num num" data-pode="valores">{numero('valor_unitario')}</td>
      <td className="num" data-total data-pode="valores" title={estimativa ? `Estimado: ${brl.format(i.valor_estimado)}` : undefined}><b>{brl.format(Number(i.valor_total) || 0)}</b>{estimativa && <span className="est">ⓘ</span>}</td>
      <td className="w-st"><CampoLista {...lista('situacao', { className: `cel sel-sit sit-${i.situacao}` })} aria-label="Situação" disabled={!ed.situacao} title={ed.situacao ? undefined : 'Item aprovado: só gestor e planejamento alteram'}>
        {Object.entries(SITUACAO).map(([k, { nome }]) => <option key={k} value={k} disabled={FECHADO.has(k) && !admin && !FECHADO.has(i.situacao)}>{nome}{k === 'aprovado' && !admin && ' (gestor)'}</option>)}</CampoLista></td>
      <td className="w-st"><CampoLista {...lista('status_producao', { className: `cel st-${i.status_producao}` })} aria-label="Produção">{Object.entries(STATUS_ETAPA).map(([k, { nome }]) => <option key={k} value={k}>{nome}</option>)}</CampoLista></td>
      <td className="w-resp"><CampoLista {...lista('responsavel_id')} aria-label="Responsável"><option value="">—</option>{usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</CampoLista></td>
    </>
  );
}

/** As mesmas células, só para ver (custo do artista). */
function SoVer({ item: i, usuarios }) {
  const ver = (texto, resto) => <Fixa title="Edite na aba Artístico" {...resto}>{texto}</Fixa>;
  return (
    <>
      <td className="w-desc">{ver(i.descritivo || '—', { esquerda: true })}</td>
      <td className="w-forn">{ver(i.fornecedor_nome || '—', { esquerda: true })}</td>
      <td className="w-num num">{ver(numeroNaTela(i, 'quantidade'))}</td>
      <td className="w-num num">{ver(numeroNaTela(i, 'frequencia'))}</td>
      <td>{i.unidade}</td>
      <td className="w-num num" data-pode="valores">{ver(numeroNaTela(i, 'valor_unitario'))}</td>
      <td className="num" data-total data-pode="valores"><b>{brl.format(Number(i.valor_total) || 0)}</b></td>
      <td className="w-st">{ver(i.situacao === 'cancelado' ? 'Não necessário' : SITUACAO[i.situacao].nome, { esquerda: true })}</td>
      <td className="w-st">{ver(STATUS_ETAPA[i.status_producao]?.nome, { esquerda: true })}</td>
      <td className="w-resp">{ver(usuarios.find((u) => u.id === i.responsavel_id)?.nome || 'Planejamento', { esquerda: true, title: 'Produtor de logística do evento (sem ele: Planejamento)' })}</td>
    </>
  );
}

function Nome({ evento, item: i, comAbaMaoDeObra, aoAprovar, contratoAnexado }) {
  const selo = (href, title, texto) => <a className="selo-mem" href={href} title={title}>{texto}</a>;
  if (i.atracao_id) return <><b>{i.item_nome}</b> {selo(`artistico.html?id=${evento.id}&at=${i.atracao_id}`, 'Custo do artista: edite na aba Artístico', '♪ Artístico ↗')} <Selo situacao={i.situacao} /></>;
  return (
    <>
      <a className="nome-item" href={`item.html?id=${evento.id}&item=${i.id}`} title="Abrir o detalhe do item"><b>{i.item_nome}</b></a>
      {temMemoria(i) && selo(`memoria.html?id=${evento.id}&tipo=${i.tipo_memoria}&item=${i.id}`, 'Abrir a memória de cálculo', `▸ ${MEMORIAS[i.tipo_memoria]}`)}{' '}
      {i.mao_obra && comAbaMaoDeObra && selo(`mao-de-obra.html?id=${evento.id}`, 'Pessoas por dia, por fornecedor', '▸ Mão de obra')}{' '}
      <Selo situacao={i.situacao} aoAprovar={i.situacao === 'orcado' && aoAprovar} />
      {precisaContrato(i, evento) && pode('contratos') && <Contrato evento={evento} item={i} anexado={contratoAnexado} />}
    </>
  );
}

/**
 * dados: o que a tela buscou, com a lista atual de pontos e alterações
 * estado: { selecionada, escondida, arrastando, salvando, comErro, nova }
 * acoes: { selecionar(id, comShift), mudar(item, campos), aprovar(item), levantarPonto(item, abertos), duplicar(item), tirar(item) }
 */
export function Linha({ evento, item: i, admin, dados, estado, acoes }) {
  const classes = { 'art-item': i.atracao_id, selecionada: estado.selecionada, arrastando: estado.arrastando, salvando: estado.salvando, 'erro-linha': estado.comErro, destaque: estado.nova };
  const abertos = dados.pontos.filter((p) => p.planilha_item_id === i.id && ABERTOS.has(p.status));
  return (
    <tr data-id={i.id} data-grupo={i.categoria_id} className={[`sit-${i.situacao}`, ...Object.keys(classes).filter((c) => classes[c])].join(' ')} hidden={estado.escondida}>
      <td><input type="checkbox" className="sel" checked={estado.selecionada} title="Selecionar para somar (Shift+clique seleciona um intervalo)" aria-label={`Selecionar ${i.item_nome}`} onChange={(e) => acoes.selecionar(i.id, e.nativeEvent.shiftKey)} />
        {pode('item.adicionar') && <Alca />}<Nome evento={evento} item={i} comAbaMaoDeObra={dados.comAbaMaoDeObra} contratoAnexado={dados.comContrato.has(i.id)} aoAprovar={admin && !estado.salvando && (() => acoes.aprovar(i))} /></td>
      {i.atracao_id ? <SoVer item={i} usuarios={dados.usuarios} /> : <Editaveis item={i} admin={admin} usuarios={dados.usuarios} aoMudar={(campos) => acoes.mudar(i, campos)} />}
      <Alterado alteracao={dados.alteracoes.get(i.id)} nomes={dados.nomes} />
      <td className="w-acoes"><BotaoPonto item={i} abertos={abertos} aoClicar={() => acoes.levantarPonto(i, abertos)} />
        {!i.atracao_id && <>
          {pode('item.adicionar') && <button type="button" className="btn-x btn-dup" title="Duplicar: outra linha do mesmo item (ex.: 2ª parcela)" aria-label={`Duplicar ${i.item_nome}`} onClick={() => acoes.duplicar(i)}>⧉</button>}
          {editaveis(i, admin).remover && pode('item.tirar') && <button type="button" className="btn-x" title="Tirar da planilha" aria-label={`Tirar ${i.item_nome} da planilha`} onClick={() => acoes.tirar(i)}>×</button>}
        </>}</td>
    </tr>
  );
}
export const eNumero = (campo) => NUMEROS.includes(campo);
