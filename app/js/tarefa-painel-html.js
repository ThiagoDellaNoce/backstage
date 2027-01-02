// Painel lateral da tarefa: o que aparece (o HTML). Os botões são ligados em tarefa-painel.js.
import { esc, dataHora, brl, numBr, dinBr, dataCurta, MEMORIAS, MEMORIA_COM_VALOR, LIMITE_CONTRATO, SITUACAO } from './util.js';
import { PAGAMENTOS_URL } from './config.js';
import { ICONE } from './pontos-comum.js';
import { pode as permitido } from './permissoes.js';
import { diferenca, podeResponder, prazoInfo, seloTipo, TIPO } from './tarefas-comum.js';
import { ehDoPlanejamento } from './tarefas-regras.js';

/** Quem responde a tarefa, e por quê. */
function responsavel(t) {
  return t.tipo === 'aprovar' ? 'Gestores e planejamento <span class="muted">(qualquer um aprova)</span>'
    : t.tipo === 'frete' ? `${esc(t.responsavel_nome || 'Planejamento')} <span class="muted">(${t.responsavel_id ? 'produtor geral do evento' : 'evento sem produtor geral'})</span>`
    : t.atracao_id ? `${esc(t.responsavel_nome || 'Planejamento')} <span class="muted">(${t.responsavel_id ? 'produtor de logística do evento' : 'evento sem produtor de logística'} · custo do artista ${esc(t.atracao_nome || '')})</span>`
    : ehDoPlanejamento(t) ? 'Planejamento <span class="muted">(qualquer um conclui)</span>'
    : `${esc(t.responsavel_nome || '—')}${t.tipo !== 'manual' ? (t.item_responsavel_id ? ' <span class="muted">(Resp. do item)</span>' : ' <span class="txt-warn">(item sem Resp.: veio para quem criou o item)</span>') : ''}`;
}

const atividade = (ativ, nome) => ativ.map((a) => a.sistema
  ? `<div class="g-log">${dataHora(a.criado_em)} · ${esc(a.texto)}${a.usuario_id && nome(a.usuario_id) ? ` <span>(${esc(nome(a.usuario_id))})</span>` : ''}</div>`
  : `<div class="g-coment"><b>${esc(nome(a.usuario_id) || 'Alguém')}</b> <span class="muted">${dataHora(a.criado_em)}</span><div>${esc(a.texto).replace(/\n/g, '<br>')}</div></div>`).join('') || '<div class="vazio">Nada ainda.</div>';

/** O painel inteiro. ativ = comentários e avisos do sistema; nome(id) = nome do usuário. */
export function corpoDaTarefa(t, ativ, { u, nome, aviso }) {
  const p = prazoInfo(t);
  const auto = t.tipo !== 'manual';
  const pode = podeResponder(t, u);
  const editaPrazo = t.status === 'aberta' && permitido('tarefa.criar') && (auto ? (u.admin || t.responsavel_id === u.id) : pode);
  const v = Number(t.item_valor) || 0;
  const linkItem = t.planilha_item_id ? `item.html?id=${t.evento_id}&item=${t.planilha_item_id}` : null;

  return `<div class="g-corpo">
    <div class="g-cab">
      <div>${seloTipo(t.tipo)} <span class="muted">${t.tipo === 'frete' ? 'tarefa automática · anda com a lista de frete' : auto ? `tarefa automática · etapa ${TIPO[t.tipo].etapa} de 4` : t.mao_obra_data ? 'tarefa automática · todo dia, mão de obra do dia seguinte' : 'tarefa'}${t.status !== 'aberta' ? ` · <b>${t.status === 'concluida' ? 'concluída' : 'cancelada'}</b>` : ''}</span></div>
      <button type="button" class="btn-x" data-fechar aria-label="Fechar">×</button>
    </div>
    <h2 class="g-titulo">${esc(t.titulo_final)}</h2>
    ${aviso ? `<div class="msg msg-${aviso.tipo || 'info'}" role="status">${esc(aviso.texto)}</div>` : ''}
    <dl class="g-campos">
      <dt>Responsável</dt><dd>${responsavel(t)}</dd>
      <dt>Prazo</dt><dd>${editaPrazo ? `<input type="date" id="g-prazo" value="${t.prazo}" aria-label="Prazo"> ` : ''}<span class="${p.cls}">${esc(p.texto)}</span></dd>
      ${t.evento_id ? `<dt>Evento</dt><dd><a href="evento.html?id=${t.evento_id}">${esc(t.evento_nome)}</a> <span class="muted">· ${dataCurta(t.data_evento)}</span></dd>` : ''}
      ${linkItem ? `<dt>Item</dt><dd><a href="${linkItem}">${esc(t.item_nome)}</a> <span class="muted">· ${esc(t.categoria_nome)} · ${esc(SITUACAO[t.item_situacao]?.nome || '')}</span></dd>` : ''}
      ${!auto && !t.mao_obra_data ? `<dt>Criada por</dt><dd>${esc(t.criado_por_nome || '—')} <span class="muted">· ${dataHora(t.criado_em)}</span></dd>` : ''}
    </dl>
    ${auto ? descricaoAuto(t, v) : t.descricao ? `<div class="g-desc">${esc(t.descricao).replace(/\n/g, '<br>')}</div>` : ''}
    ${t.status === 'aberta' ? formResposta(t, u, pode, v) : ''}
    ${!auto && pode && permitido('tarefa.criar') ? '<div class="g-acoes-manual"><button type="button" class="btn-link" data-editar>✎ Editar tarefa</button>' + (permitido('tarefa.apagar') ? ' · <button type="button" class="btn-link txt-bad" data-apagar>Apagar</button>' : '') + '</div>' : ''}
    ${t.evento_id ? `<div class="g-acoes-manual" data-pode="ponto.pelo-item"><button type="button" class="btn btn-ghost btn-sm" data-ponto>${ICONE} Levantar ponto de atenção</button></div>` : ''}
    <div class="g-ativ">
      <h3>Atividade</h3>
      ${atividade(ativ, nome)}
      <form class="g-comentar"><textarea rows="2" placeholder="Comentar…" aria-label="Comentar"></textarea><button type="submit" class="btn btn-ghost btn-sm">Comentar</button></form>
    </div>
  </div>`;
}

function descricaoAuto(t, v) {
  if (t.tipo === 'frete') return descricaoFrete(t);
  const qtd = `${numBr(t.item_quantidade) || 0} ${esc(t.item_unidade || '')}${Number(t.item_frequencia) !== 1 ? ` × ${numBr(t.item_frequencia)} diárias` : ''}`;
  const est = Number(t.item_valor_estimado) || 0;
  const linhas = [
    t.item_descritivo ? `<b>Descritivo:</b> ${esc(t.item_descritivo)}` : '<span class="muted">Sem descritivo na planilha.</span>',
    `<b>Quantidade:</b> ${qtd}${MEMORIAS[t.tipo_memoria] ? ` <span class="muted">(memória ${esc(MEMORIAS[t.tipo_memoria])})</span>` : ''}`,
    !permitido('valores') ? (t.item_fornecedor ? `<b>Fornecedor:</b> ${esc(t.item_fornecedor)}` : '')
      : t.tipo === 'negociar'
      ? `<b>Estimado:</b> ${v ? brl.format(v) : 'sem valor ainda'}`
      : `<b>Fornecedor:</b> ${esc(t.item_fornecedor || '—')} · <b>${t.tipo === 'aprovar' ? 'Orçado' : 'Valor'}:</b> ${brl.format(v)}`,
  ];
  const cartoes = t.tipo === 'aprovar' && est && permitido('valores') ? `<div class="g-cartoes">
      <div><span class="muted">Estimado</span><b>${brl.format(est)}</b></div>
      <div class="dest"><span class="muted">Orçado</span><b>${brl.format(v)}</b></div>
      <div><span class="muted">Diferença</span><b class="${v > est ? 'txt-bad' : 'txt-ok'}">${v >= est ? '+' : '−'}${brl.format(Math.abs(v - est))}${diferenca(t)}</b></div></div>` : '';
  const contrato = ['aprovar', 'contratar'].includes(t.tipo) && v > LIMITE_CONTRATO
    ? `<div class="msg msg-aviso">⚠ Acima de ${brl.format(LIMITE_CONTRATO)}: o contrato é importante. Anexe o contrato assinado quando tiver${t.planilha_item_id ? ` (<a href="item.html?id=${t.evento_id}&item=${t.planilha_item_id}#anexos">anexar no item</a>)` : ''}. Isso não impede concluir.</div>` : '';
  return `${cartoes}<div class="g-desc"><div class="muted g-rot">DESCRIÇÃO (vem da planilha e se atualiza sozinha)</div>${linhas.filter(Boolean).join('<br>')}
    ${t.descricao ? `<div class="g-obs">${esc(t.descricao)}</div>` : ''}</div>${contrato}`;
}

function descricaoFrete(t) {
  const n = Number(t.frete_itens) || 0, s = Number(t.frete_saidos) || 0, a = Number(t.frete_avulsos) || 0;
  const pc = n ? Math.round((s / n) * 100) : 0;
  const passos = n
    ? `<div class="g-barra"><span style="width:${pc}%"></span></div><div class="muted">${s} de ${n} ${n === 1 ? 'item do estoque saiu' : 'itens do estoque saíram'}${a ? ` · ${a} ${a === 1 ? 'avulso' : 'avulsos'} (não mexem no estoque)` : ''}</div>`
    : `<div class="muted">A lista ainda não tem nenhum item do estoque${a ? ` (só ${a} ${a === 1 ? 'avulso' : 'avulsos'})` : ''}.</div>`;
  return `<div class="g-desc"><div class="muted g-rot">ANDAMENTO (vem da lista de frete e se atualiza sozinho)</div>
    ${n ? '<b>Faça o frete:</b> registre a saída do material na aba Lista de frete do evento.'
        : '<b>Crie a lista de frete:</b> adicione os itens do estoque (e os avulsos) na aba Lista de frete do evento.'}
    ${passos}${t.descricao ? `<div class="g-obs">${esc(t.descricao)}</div>` : ''}</div>`;
}

function formResposta(t, u, pode, v) {
  if (t.tipo === 'frete') {
    return `<div class="g-botoes"><a class="btn btn-primary" href="frete.html?id=${t.evento_id}">Abrir a lista de frete</a></div>
      <div class="muted">Esta tarefa fecha sozinha quando todos os itens do estoque da lista saírem. Dá para mudar o prazo e comentar aqui.</div>`;
  }
  if (!pode) {
    return `<div class="msg msg-info">${t.tipo === 'aprovar' ? 'Só gestor e planejamento respondem aprovações.' : !permitido('valores') ? 'Esta tarefa mexe com valores: quem responde é um produtor ou a gestão. Você pode comentar.' : 'Só o responsável (ou gestor/planejamento) responde esta tarefa. Você pode comentar.'}</div>`;
  }
  const motivo = (rot, ph) => `<div class="campo"><label for="g-motivo">${rot}</label><textarea id="g-motivo" rows="2" placeholder="${ph}"></textarea></div>`;
  if (t.tipo === 'negociar') {
    const memValor = MEMORIA_COM_VALOR.has(t.tipo_memoria);
    return `<form class="g-resp" onsubmit="return false">
      <h3>Responder: orçamento negociado</h3>
      <div class="grade-2">
        <div class="campo"><label for="g-forn">Fornecedor</label><input id="g-forn" value="${esc(t.item_fornecedor || '')}" placeholder="Nome do fornecedor"></div>
        ${memValor ? `<div class="campo"><label>Valor</label><div class="muted">Vem da memória ${esc(MEMORIAS[t.tipo_memoria])}: ${brl.format(v)}. <a href="memoria.html?id=${t.evento_id}&tipo=${t.tipo_memoria}">Ajustar na memória →</a></div></div>`
          : `<div class="campo"><label for="g-unit">Valor unitário (R$${t.item_unidade ? ` / ${esc(t.item_unidade)}` : ''})</label><input id="g-unit" inputmode="decimal" value="${Number(t.item_valor_unitario) ? dinBr(t.item_valor_unitario) : ''}"></div>`}
      </div>
      ${t.atracao_id ? `<div class="grade-2">
        <div class="campo"><label for="g-qtd">Quantidade (${esc(t.item_unidade || 'UND')})</label><input id="g-qtd" inputmode="decimal" value="${Number(t.item_quantidade) ? numBr(t.item_quantidade) : ''}"></div>
        <div class="campo"><label for="g-freq">Diárias</label><input id="g-freq" inputmode="decimal" value="${numBr(t.item_frequencia || 1)}"></div></div>` : ''}
      ${memValor ? '' : `<div class="muted" id="g-total"></div>`}
      ${motivo('Observação <span class="muted">(opcional, vai para a atividade)</span>', 'Ex.: incluso transporte')}
      <div class="g-botoes"><button type="button" class="btn btn-primary" data-negociar>Enviar para aprovação → item vira Orçado</button></div>
    </form>`;
  }
  if (t.tipo === 'aprovar') {
    return `<form class="g-resp" onsubmit="return false"><h3>Responder</h3>
      ${motivo('Motivo <span class="muted">(obrigatório para devolver)</span>', 'Ex.: tenta baixar a lona, o resto ok')}
      <div class="g-botoes"><button type="button" class="btn btn-ok" data-concluir>✓ Aprovar → item Aprovado</button>
        <button type="button" class="btn btn-ghost txt-bad" data-devolver>Devolver para negociar</button>
        <button type="button" class="btn btn-ghost" data-cancelar-item>Cancelar o item</button></div>
      <div class="muted">Aprovar cria “Contrate o item” para ${esc(t.item_responsavel_nome || 'o responsável do item')}. Devolver volta o item a Estimado e reabre a negociação com o seu motivo.</div>
    </form>`;
  }
  if (t.tipo === 'contratar') {
    return `<form class="g-resp" onsubmit="return false"><h3>Responder</h3>
      ${motivo('Observação <span class="muted">(opcional)</span>', 'Ex.: contrato enviado para assinatura')}
      <div class="g-botoes"><button type="button" class="btn btn-primary" data-concluir>Marcar como contratado → item Contratado</button></div>
      <div class="muted">Depois nasce a tarefa “Gere a solicitação de pagamento”.</div></form>`;
  }
  if (t.tipo === 'pagamento') {
    return `<form class="g-resp" onsubmit="return false"><h3>Responder</h3>
      <div>Gere a solicitação no <a href="${PAGAMENTOS_URL}" target="_blank" rel="noopener">sistema de pagamentos da EXP ↗</a> e marque aqui.</div>
      <div class="g-botoes"><button type="button" class="btn btn-primary" data-concluir>✓ Solicitação feita → item Pagamento solicitado</button></div></form>`;
  }
  return `<div class="g-botoes">${t.mao_obra_data ? `<a class="btn btn-ghost" href="mao-de-obra.html?id=${t.evento_id}">Abrir a Mão de obra</a>` : ''}<button type="button" class="btn btn-primary" data-concluir>✓ Concluir tarefa</button></div>`;
}
