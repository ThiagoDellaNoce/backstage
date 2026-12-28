// Tarefas (substituem o Asana): o que o Painel e a aba Tarefas do evento usam em comum.
// Banco: tabelas tarefas e tarefas_atividade, visão v_tarefas, função fn_tarefa_responder (migration 15).
import { supabase } from './supabase.js';
import { esc, brl, numBr, dinBr, lerNumero, hoje, somarDias, diasEntre, dataCurta, MEMORIAS, MEMORIA_COM_VALOR, LIMITE_CONTRATO, SITUACAO } from './util.js';
import { PAGAMENTOS_URL } from './config.js';
import { abrirJanela } from './janela.js';
import { janelaPonto, pontosBanco, ICONE } from './pontos-comum.js';
import { pode as permitido } from './permissoes.js';

/** Tipos de tarefa: nome do selo, cor e etapa do ciclo automático. */
export const TIPO = {
  negociar: { nome: 'Negociar', cor: 'var(--warn)', etapa: 1 },
  aprovar: { nome: 'Aprovar', cor: 'var(--danger)', etapa: 2 },
  contratar: { nome: 'Contratar', cor: 'var(--ok)', etapa: 3 },
  pagamento: { nome: 'Pagamento', cor: 'var(--link)', etapa: 4 },
  frete: { nome: 'Frete', cor: 'var(--secondary)', etapa: 0 },
  manual: { nome: 'Geral', cor: 'var(--muted-2)', etapa: 0 },
};
export const seloTipo = (t) => `<span class="selo-tarefa tt-${t}">${TIPO[t].nome}</span>`;
export const PRAZO_PADRAO = 3;   // dias (decisão de 02/12/2026)

/** Texto e cor do prazo: "Hoje", "Amanhã", "28/11 · atrasada 4 dias" */
export function prazoInfo(t, h = hoje()) {
  if (t.status !== 'aberta') return { texto: dataCurta(t.prazo), cls: 'muted' };
  const n = diasEntre(h, t.prazo);
  if (n < 0) return { texto: `${dataCurta(t.prazo)} · atrasada${-n > 1 ? ` ${-n} dias` : ''}`, cls: 'txt-bad', atrasada: true };
  if (n === 0) return { texto: 'Hoje', cls: 'txt-warn', hoje: true };
  if (n === 1) return { texto: 'Amanhã', cls: '' };
  return { texto: dataCurta(t.prazo), cls: '' };
}

/** Quem responde: o responsável; a Aprovar é de todos os gestores e planejamento. */
export const nomeResponsavel = (t) => (t.tipo === 'aprovar' ? 'Gestão' : t.responsavel_nome || (ehDoPlanejamento(t) ? 'Planejamento' : 'sem responsável'));

/** Fica com o Planejamento (todos do papel): sem o produtor do evento (logística no custo do artista, geral no frete) e a tarefa diária da Mão de obra. */
export const ehDoPlanejamento = (t) => (!!t.mao_obra_data && !t.responsavel_id) || (t.tipo !== 'aprovar' && t.tipo !== 'manual' && !t.responsavel_id && (!!t.atracao_id || t.tipo === 'frete'));

/** A tarefa está na fila desta pessoa? */
export const ehMinha = (t, u) => t.responsavel_id === u.id || (t.tipo === 'aprovar' && u.admin) || (ehDoPlanejamento(t) && u.papel === 'planejamento');

/** Pode responder (concluir, devolver…)? Mesmas regras do banco (fn_tarefa_responder). */
export function podeResponder(t, u) {
  if (t.status !== 'aberta') return false;
  if (t.tipo === 'frete') return false;   // anda sozinha com a lista de frete
  if (t.tipo === 'aprovar') return u.admin;
  if (['negociar', 'contratar', 'pagamento'].includes(t.tipo) && !permitido('valores')) return false;   // mexem com valores
  return u.admin || t.responsavel_id === u.id || t.criado_por === u.id;
}

/** Linha de resumo do item para a lista (ex.: "Técnica · 2 UND · estimado R$ 3.000,00"). */
export function resumoItem(t) {
  if (t.tipo === 'manual') return [t.criado_por_nome && `criada por ${t.criado_por_nome}`, t.comentarios ? `${t.comentarios} comentário(s)` : ''].filter(Boolean).join(' · ');
  if (t.tipo === 'frete') return resumoFrete(t);
  const qtd = Number(t.item_quantidade) ? `${numBr(t.item_quantidade)} ${t.item_unidade || ''}${Number(t.item_frequencia) > 1 ? ` × ${numBr(t.item_frequencia)} diárias` : ''}` : 'sem quantidade';
  const v = Number(t.item_valor) || 0;
  if (!permitido('valores')) return `${t.categoria_nome} · ${qtd}`;
  const forn = t.item_fornecedor ? `${t.item_fornecedor} · ` : '';
  // descritivo curto na frente: separa linhas do mesmo item (ex.: Seguranças 1ª e 2ª parcela)
  const desc = t.item_descritivo && !t.atracao_id ? `${t.item_descritivo.length > 40 ? `${t.item_descritivo.slice(0, 39)}…` : t.item_descritivo} · ` : '';
  const partes = {
    negociar: `${desc}${t.categoria_nome} · ${qtd} · ${v ? `estimado ${brl.format(v)}` : 'sem valor ainda'}`,
    aprovar: `${desc}${forn}orçado ${brl.format(v)}${t.item_valor_estimado ? ` (estimado ${brl.format(t.item_valor_estimado)}${diferenca(t)})` : ''}`,
    contratar: `${desc}${forn}aprovado ${brl.format(v)}${v > LIMITE_CONTRATO ? ' · contrato importante' : ''}`,
    pagamento: `${desc}${forn}${brl.format(v)}`,
  };
  return partes[t.tipo];
}
/** "3 de 9 itens do estoque saíram · 5 avulsos" */
export function resumoFrete(t) {
  const n = Number(t.frete_itens) || 0, s = Number(t.frete_saidos) || 0, a = Number(t.frete_avulsos) || 0;
  const avulsos = a ? ` · ${a} ${a === 1 ? 'avulso' : 'avulsos'}` : '';
  if (!n) return `lista sem itens do estoque ainda${avulsos}`;
  return `${s} de ${n} ${n === 1 ? 'item do estoque saiu' : 'itens do estoque saíram'}${avulsos}`;
}

function diferenca(t) {
  const e = Number(t.item_valor_estimado), v = Number(t.item_valor);
  if (!e) return '';
  const p = Math.round(((v - e) / e) * 100);
  return p ? ` · ${p > 0 ? '+' : ''}${p}%` : '';
}

// ---------------------------------------------------------------- banco
export const tarefasBanco = {
  /** Fila da pessoa: abertas dela, aprovações (gestão), manuais que ela criou e as que concluiu nos últimos 30 dias. */
  async minhas(u) {
    const base = () => supabase.from('v_tarefas').select('*');
    const qs = [
      base().eq('status', 'aberta').eq('responsavel_id', u.id),
      base().eq('status', 'aberta').eq('criado_por', u.id).eq('tipo', 'manual'),
      base().eq('concluida_por', u.id).gte('concluida_em', somarDias(hoje(), -30)).order('concluida_em', { ascending: false }).limit(30),
    ];
    if (u.admin) qs.push(base().eq('status', 'aberta').eq('tipo', 'aprovar'));
    if (u.papel === 'planejamento') {
      qs.push(base().eq('status', 'aberta').is('responsavel_id', null).not('atracao_id', 'is', null).neq('tipo', 'aprovar'));
      qs.push(base().eq('status', 'aberta').is('responsavel_id', null).eq('tipo', 'frete'));
      qs.push(base().eq('status', 'aberta').is('responsavel_id', null).not('mao_obra_data', 'is', null));
    }
    const rs = await Promise.all(qs);
    const m = new Map();
    for (const r of rs) { if (r.error) throw r.error; for (const t of r.data) m.set(t.id, t); }
    return [...m.values()];
  },
  async doEvento(eventoId) {
    const r = await supabase.from('v_tarefas').select('*').eq('evento_id', eventoId);
    if (r.error) throw r.error;
    return r.data;
  },
  async uma(id) {
    const r = await supabase.from('v_tarefas').select('*').eq('id', id).maybeSingle();
    if (r.error) throw r.error;
    return r.data;
  },
  async atividade(id) {
    const r = await supabase.from('tarefas_atividade').select('id, usuario_id, sistema, texto, criado_em').eq('tarefa_id', id).order('criado_em');
    if (r.error) throw r.error;
    return r.data;
  },
  async comentar(id, texto) {
    const r = await supabase.from('tarefas_atividade').insert({ tarefa_id: id, texto }).select('id').single();
    if (r.error) throw r.error;
  },
  async criar(campos) {
    const r = await supabase.from('tarefas').insert({ tipo: 'manual', ...campos }).select('id').single();
    if (r.error) throw r.error;
    return r.data.id;
  },
  async editar(id, campos) {
    const r = await supabase.from('tarefas').update(campos).eq('id', id).select('id');
    if (r.error) throw r.error;
    if (!r.data?.length) throw new Error('Sem permissão para alterar esta tarefa.');
  },
  async apagar(id) {
    const r = await supabase.from('tarefas').delete().eq('id', id).select('id');
    if (r.error) throw r.error;
    if (!r.data?.length) throw new Error('Só gestor e planejamento apagam tarefas.');
  },
  async responder(id, acao, motivo = null) {
    const r = await supabase.rpc('fn_tarefa_responder', { p_tarefa: id, p_acao: acao, p_motivo: motivo });
    if (r.error) throw r.error;
  },
  /** Grava fornecedor e valor unitário no item (resposta da Negociar) */
  async salvarItem(itemId, campos) {
    const r = await supabase.from('planilha_itens').update(campos).eq('id', itemId).select('id');
    if (r.error) throw r.error;
    if (!r.data?.length) throw new Error('Sem permissão para alterar o item.');
  },
};

/** Erro do banco em texto para a pessoa. */
export const textoErro = (e) => (e?.code === '42P01' || /v_tarefas|tarefas/.test(e?.message || '') && /does not exist|não existe/.test(e?.message || '')
  ? 'Falta rodar as migrations 14 e 15 (tarefas) no Supabase.'
  : e?.message || 'Erro desconhecido.');

// ---------------------------------------------------------------- lista
/** Uma linha da lista de tarefas (Painel e lista do evento). */
export function linhaTarefa(t, u, { mostrarEvento = false } = {}) {
  const p = prazoInfo(t);
  const feita = t.status !== 'aberta';
  const pode = !feita && t.tipo === 'manual' && podeResponder(t, u);
  return `<div class="tarefa${feita ? ' feita' : ''}${p.atrasada ? ' atrasada' : ''}" data-tarefa="${t.id}" tabindex="0" role="button" aria-label="Abrir tarefa: ${esc(t.titulo_final)}">
    ${pode ? `<button type="button" class="t-check" data-concluir title="Concluir" aria-label="Concluir"></button>`
      : `<span class="t-check${feita ? ' ok' : ''}" title="${feita ? (t.status === 'cancelada' ? 'Cancelada' : 'Concluída') : 'Abra para responder'}" aria-hidden="true">${feita ? (t.status === 'cancelada' ? '–' : '✓') : ''}</span>`}
    <div class="t-txt"><b>${esc(mostrarEvento || t.tipo === 'manual' ? t.titulo_final : tituloCurto(t))}</b><span class="muted">${esc(resumoItem(t) || '')}</span></div>
    ${seloTipo(t.tipo)}
    <span class="muted t-resp">${esc(nomeResponsavel(t))}</span>
    <span class="t-prazo ${p.cls}">${esc(feita ? `${t.status === 'cancelada' ? 'cancelada' : 'feita'} ${dataCurta((t.concluida_em || '').slice(0, 10))}` : p.texto)}</span>
  </div>`;
}
/** Título sem "no evento X" (quando a lista já está agrupada pelo evento). */
export const tituloCurto = (t) => (t.tipo === 'manual' ? t.titulo_final : t.titulo_final.replace(/ (?:no|do) evento .*?(?= ·|$)/, ''));

// ---------------------------------------------------------------- nova tarefa
/**
 * Janela de tarefa manual.
 * @param ctx { eventos?: [{id,nome}] (escolher; eventoId = já escolhido), evento?: {id,nome} (fixo), usuarios: [{id,nome}], eu: usuario, tarefa?: (editar) }
 * @returns Promise<null | campos>
 */
export function janelaTarefa(ctx) {
  const t = ctx.tarefa;
  return abrirJanela({
    titulo: t ? 'Editar tarefa' : 'Nova tarefa',
    rodape: `<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${t ? 'Salvar' : 'Criar tarefa'}</button>`,
  }, (corpo, fechar, dlg) => {
    const pr = t?.prazo || somarDias(hoje(), PRAZO_PADRAO);
    const resp = t ? t.responsavel_id : ctx.eu.id;
    corpo.innerHTML = `
      <div class="campo"><label for="t-tit">O que precisa ser feito?</label>
        <input id="t-tit" value="${esc(t?.titulo || '')}" placeholder="Ex.: Confirmar acesso de caminhões no portão 2" autofocus></div>
      <div class="campo"><label for="t-desc">Detalhes <span class="muted">(opcional)</span></label>
        <textarea id="t-desc" rows="3">${esc(t?.descricao || '')}</textarea></div>
      <div class="grade-2">
        <div class="campo"><label for="t-resp">Responsável</label>
          <select id="t-resp">${t && ehDoPlanejamento(t) ? '<option value="" selected>Planejamento (todos)</option>' : ''}${ctx.usuarios.map((x) => `<option value="${x.id}"${x.id === resp ? ' selected' : ''}>${esc(x.nome)}${x.id === ctx.eu.id ? ' (eu)' : ''}</option>`).join('')}</select></div>
        <div class="campo"><label for="t-prazo">Prazo</label><input id="t-prazo" type="date" value="${pr}"></div>
      </div>
      ${ctx.evento ? `<div class="muted">Evento: <b style="color:var(--text)">${esc(ctx.evento.nome)}</b></div>`
        : t ? '' : `<div class="campo"><label for="t-ev">Evento</label><select id="t-ev"><option value="">Nenhum (tarefa geral)</option>${(ctx.eventos || []).map((e) => `<option value="${e.id}"${e.id === ctx.eventoId ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></div>`}
      <div class="msg msg-erro" id="t-erro" role="alert" hidden></div>`;
    dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
    dlg.querySelector('[data-sim]').addEventListener('click', () => {
      const titulo = corpo.querySelector('#t-tit').value.trim();
      const prazo = corpo.querySelector('#t-prazo').value;
      const erro = corpo.querySelector('#t-erro');
      if (!titulo || !prazo) { erro.textContent = titulo ? 'Escolha o prazo.' : 'Escreva o que precisa ser feito.'; erro.hidden = false; return; }
      const r = { titulo, descricao: corpo.querySelector('#t-desc').value.trim() || null, responsavel_id: corpo.querySelector('#t-resp').value || null, prazo };
      if (!t) r.evento_id = ctx.evento?.id ?? (Number(corpo.querySelector('#t-ev')?.value) || null);
      fechar(r);
    });
  });
}

// ---------------------------------------------------------------- painel lateral
const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/**
 * Abre o painel lateral da tarefa (à direita, como no Asana).
 * @param id      tarefa
 * @param u       usuário logado
 * @param ctx     { usuarios: [{id,nome}], aoMudar(): chamado depois de qualquer alteração (para redesenhar a lista) }
 */
export async function abrirTarefa(id, u, ctx = {}) {
  document.querySelector('dialog.gaveta')?.close();
  const d = document.createElement('dialog');
  d.className = 'gaveta';
  d.setAttribute('aria-label', 'Tarefa');
  d.innerHTML = '<div class="g-corpo"><span class="sk sk-titulo"></span><span class="sk" style="height:120px"></span><span class="sk" style="height:200px"></span></div>';
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });   // clique fora fecha
  d.showModal();
  const nome = (uid) => ctx.usuarios?.find((x) => x.id === uid)?.nome || '';
  let mudou = false;

  async function desenhar(aviso) {
    let t, ativ;
    try { [t, ativ] = await Promise.all([tarefasBanco.uma(id), tarefasBanco.atividade(id)]); }
    catch (e) { console.error(e); d.innerHTML = `<div class="g-corpo"><div class="msg msg-erro">${esc(textoErro(e))}</div></div>`; return; }
    if (!t) { d.innerHTML = '<div class="g-corpo"><div class="msg msg-info">Tarefa não encontrada.</div></div>'; return; }

    const p = prazoInfo(t);
    const auto = t.tipo !== 'manual';
    const pode = podeResponder(t, u);
    const editaPrazo = t.status === 'aberta' && permitido('tarefa.criar') && (auto ? (u.admin || t.responsavel_id === u.id) : pode);
    const v = Number(t.item_valor) || 0;
    const linkItem = t.planilha_item_id ? `item.html?id=${t.evento_id}&item=${t.planilha_item_id}` : null;

    d.innerHTML = `<div class="g-corpo">
      <div class="g-cab">
        <div>${seloTipo(t.tipo)} <span class="muted">${t.tipo === 'frete' ? 'tarefa automática · anda com a lista de frete' : auto ? `tarefa automática · etapa ${TIPO[t.tipo].etapa} de 4` : t.mao_obra_data ? 'tarefa automática · todo dia, mão de obra do dia seguinte' : 'tarefa'}${t.status !== 'aberta' ? ` · <b>${t.status === 'concluida' ? 'concluída' : 'cancelada'}</b>` : ''}</span></div>
        <button type="button" class="btn-x" data-fechar aria-label="Fechar">×</button>
      </div>
      <h2 class="g-titulo">${esc(t.titulo_final)}</h2>
      ${aviso ? `<div class="msg msg-${aviso.tipo || 'info'}" role="status">${esc(aviso.texto)}</div>` : ''}
      <dl class="g-campos">
        <dt>Responsável</dt><dd>${t.tipo === 'aprovar' ? 'Gestores e planejamento <span class="muted">(qualquer um aprova)</span>'
          : t.tipo === 'frete' ? `${esc(t.responsavel_nome || 'Planejamento')} <span class="muted">(${t.responsavel_id ? 'produtor geral do evento' : 'evento sem produtor geral'})</span>`
          : t.atracao_id ? `${esc(t.responsavel_nome || 'Planejamento')} <span class="muted">(${t.responsavel_id ? 'produtor de logística do evento' : 'evento sem produtor de logística'} · custo do artista ${esc(t.atracao_nome || '')})</span>`
          : ehDoPlanejamento(t) ? 'Planejamento <span class="muted">(qualquer um conclui)</span>'
          : `${esc(t.responsavel_nome || '—')}${auto ? (t.item_responsavel_id ? ' <span class="muted">(Resp. do item)</span>' : ' <span class="txt-warn">(item sem Resp.: veio para quem criou o item)</span>') : ''}`}</dd>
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
        ${ativ.map((a) => a.sistema
          ? `<div class="g-log">${dataHora(a.criado_em)} · ${esc(a.texto)}${a.usuario_id && nome(a.usuario_id) ? ` <span>(${esc(nome(a.usuario_id))})</span>` : ''}</div>`
          : `<div class="g-coment"><b>${esc(nome(a.usuario_id) || 'Alguém')}</b> <span class="muted">${dataHora(a.criado_em)}</span><div>${esc(a.texto).replace(/\n/g, '<br>')}</div></div>`).join('') || '<div class="vazio">Nada ainda.</div>'}
        <form class="g-comentar"><textarea rows="2" placeholder="Comentar…" aria-label="Comentar"></textarea><button type="submit" class="btn btn-ghost btn-sm">Comentar</button></form>
      </div>
    </div>`;

    const $ = (s) => d.querySelector(s);
    const agir = async (btn, fn, ok) => {
      if (btn) btn.disabled = true;
      try { await fn(); mudou = true; await desenhar({ texto: ok, tipo: 'ok' }); ctx.aoMudar?.(); }
      catch (e) { console.error(e); if (btn) btn.disabled = false; await desenhar({ texto: `Não foi possível: ${textoErro(e)}`, tipo: 'erro' }); }
    };
    $('[data-fechar]').addEventListener('click', () => d.close());
    $('#g-prazo')?.addEventListener('change', (e) => e.target.value && agir(null, () => tarefasBanco.editar(t.id, { prazo: e.target.value }), 'Prazo alterado.'));
    $('.g-comentar').addEventListener('submit', (e) => {
      e.preventDefault();
      const txt = e.target.querySelector('textarea').value.trim();
      if (txt) agir(e.submitter, () => tarefasBanco.comentar(t.id, txt), 'Comentário enviado.');
    });
    $('[data-editar]')?.addEventListener('click', async () => {
      const r = await janelaTarefa({ tarefa: t, usuarios: ctx.usuarios || [], eu: u });
      if (r) agir(null, () => tarefasBanco.editar(t.id, r), 'Tarefa alterada.');
    });
    $('[data-ponto]')?.addEventListener('click', async () => {
      const r = await janelaPonto(null, { itemNome: t.item_nome || t.titulo_final, linkAba: `pontos.html?id=${t.evento_id}${t.planilha_item_id ? `&item=${t.planilha_item_id}` : ''}` });
      if (!r) return;
      agir(null, async () => {
        await pontosBanco.criar({ evento_id: t.evento_id, planilha_item_id: t.planilha_item_id || null, ...r });
        await tarefasBanco.comentar(t.id, `${ICONE} Levantou ponto de atenção (prioridade ${r.prioridade}): ${r.mensagem}`);
      }, `${ICONE} Ponto de atenção levantado no evento ${t.evento_nome}.`);
    });
    $('[data-apagar]')?.addEventListener('click', async () => {
      if (!confirm(`Apagar a tarefa "${t.titulo_final}"?`)) return;
      try { await tarefasBanco.apagar(t.id); ctx.aoMudar?.(); d.close(); } catch (e) { desenhar({ texto: textoErro(e), tipo: 'erro' }); }
    });

    // Respostas (erro de preenchimento aparece no formulário, sem apagar o que foi digitado)
    const motivo = () => $('#g-motivo')?.value.trim() || null;
    const erroForm = (txt) => {
      const f = $('.g-resp') || $('.g-botoes');
      let m = f.querySelector('.msg-erro');
      if (!m) { m = document.createElement('div'); m.className = 'msg msg-erro'; m.setAttribute('role', 'alert'); f.append(m); }
      m.textContent = txt;
    };
    const unitIn = $('#g-unit'), totalEl = $('#g-total');
    // custo do artista: a quantidade e as diárias também são combinadas na tarefa
    const qtdIn = $('#g-qtd'), freqIn = $('#g-freq');
    const qtdDe = () => (qtdIn ? lerNumero(qtdIn.value) : Number(t.item_quantidade)) || 0;
    const freqDe = () => (freqIn ? lerNumero(freqIn.value) : Number(t.item_frequencia)) || 1;
    const calcTotal = () => {
      const n = lerNumero(unitIn.value);
      const tot = qtdDe() * freqDe() * (n || 0);
      const est = Number(t.item_valor) || 0;
      totalEl.innerHTML = n ? `Total: <b>${brl.format(tot)}</b>${est ? ` <span class="${tot > est ? 'txt-bad' : 'txt-ok'}">(${brl.format(Math.abs(tot - est))} ${tot > est ? 'acima' : 'abaixo'} do estimado)</span>` : ''}` : '';
    };
    if (unitIn && totalEl) { [unitIn, qtdIn, freqIn].forEach((x) => x?.addEventListener('input', calcTotal)); calcTotal(); }
    $('[data-negociar]')?.addEventListener('click', (e) => {
      const forn = $('#g-forn').value.trim();
      const unit = $('#g-unit') ? lerNumero($('#g-unit').value) : undefined;
      if (!forn) return erroForm('Diga o fornecedor.');
      if (qtdIn && !(qtdDe() > 0)) return erroForm('Diga a quantidade.');
      if (unit !== undefined && (unit == null || Number.isNaN(unit) || unit <= 0)) return erroForm('Diga o valor unitário negociado.');
      const qtd = qtdIn ? { quantidade: qtdDe(), frequencia: freqDe() } : {};
      agir(e.target, async () => {
        await tarefasBanco.salvarItem(t.planilha_item_id, { fornecedor_nome: forn, ...qtd, ...(unit !== undefined ? { valor_unitario: unit } : {}) });
        await tarefasBanco.responder(t.id, 'concluir', motivo());
      }, 'Enviado para aprovação: o item virou Orçado.');
    });
    $('[data-concluir]')?.addEventListener('click', (e) => agir(e.target, () => tarefasBanco.responder(t.id, 'concluir', motivo()),
      { aprovar: 'Aprovado: o item virou Aprovado e o responsável recebeu a tarefa Contratar.', contratar: 'Contratado: o item virou Contratado e nasceu a tarefa de pagamento.', pagamento: 'Pagamento solicitado: o item virou Pagamento solicitado e o ciclo terminou.' }[t.tipo] || 'Tarefa concluída.'));
    $('[data-devolver]')?.addEventListener('click', (e) => {
      if (!motivo()) return erroForm('Para devolver, escreva o motivo.');
      agir(e.target, () => tarefasBanco.responder(t.id, 'devolver', motivo()), 'Devolvido: o item voltou a Estimado e a negociação foi reaberta.');
    });
    $('[data-cancelar-item]')?.addEventListener('click', (e) => {
      if (!confirm(`Cancelar o item "${t.item_nome}"? Ele deixa de somar no evento.`)) return;
      agir(e.target, () => tarefasBanco.responder(t.id, 'cancelar_item', motivo()), 'Item cancelado.');
    });
  }

  d.addEventListener('close', () => { if (mudou) ctx.aoMudar?.(); });
  await desenhar();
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

// ---------- Controle e desempenho (gestão e planejamento) ----------

/** Situação da tarefa quanto ao prazo. Cores validadas para daltonismo (com legenda e números ao lado). */
export const DESEMPENHO = {
  no_prazo: { nome: 'Concluída no prazo', cor: '#2fa86a' },
  com_atraso: { nome: 'Concluída com atraso', cor: '#c4892b' },
  em_dia: { nome: 'Aberta no prazo', cor: '#9a66e0' },
  atrasada: { nome: 'Aberta atrasada', cor: '#d4604f' },
};
export const DESEMPENHOS = Object.keys(DESEMPENHO);

/** Data (AAAA-MM-DD) no fuso do navegador de um timestamp do banco. */
export function diaLocal(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** no_prazo · com_atraso · em_dia · atrasada (cancelada = null, não conta). */
export function desempenhoDe(t, h = hoje()) {
  if (t.status === 'cancelada') return null;
  if (t.status === 'concluida') return diaLocal(t.concluida_em) <= t.prazo ? 'no_prazo' : 'com_atraso';
  return t.prazo < h ? 'atrasada' : 'em_dia';
}

/** Produtor a quem a tarefa conta: o responsável; Aprovar conta para quem aprovou (aberta: "gestao"). */
export function produtorDe(t) {
  if (t.tipo === 'aprovar') return t.status !== 'aberta' && t.concluida_por ? t.concluida_por : 'gestao';
  return t.responsavel_id || (ehDoPlanejamento(t) ? 'planejamento' : '');
}
export function nomeProdutor(id, usuarios) {
  if (id === 'gestao') return 'Gestão (aprovações)';
  if (id === 'planejamento') return 'Planejamento (artístico sem logística)';
  if (!id) return 'Sem responsável';
  return usuarios.find((x) => x.id === id)?.nome || 'Usuário removido';
}

/** Abas das telas de gestão de tarefas. */
export const htmlAbasControle = (ativa) => `<nav class="abas" aria-label="Controle de tarefas">
  <a href="controle-tarefas.html"${ativa === 'lista' ? ' class="on" aria-current="page"' : ''}>Todas as tarefas</a>
  <a href="desempenho.html"${ativa === 'desempenho' ? ' class="on" aria-current="page"' : ''}>Desempenho</a></nav>`;
