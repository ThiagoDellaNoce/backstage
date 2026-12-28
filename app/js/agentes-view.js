// Aba Agentes: desenho (sem acesso ao banco). Uma caixa por agente, na ordem da vida do evento;
// dentro dela, o que ele achou e as sugestões esperando aprovação.
import { esc, brl, numBr, quandoFoi, quandoCompleto } from './util.js';
import { htmlAbas } from './layout.js';
import { abrirJanela } from './janela.js';
import { AGENTES, ACOES, oQueFaz } from './agentes-comum.js';
import { tipoLeitura } from './agentes-arquivo.js';

/** ia = lê arquivo com o Claude · sozinho = roda no banco quando a data muda · senão, regra fixa */
export const CAIXAS = [
  { id: 'briefing', ia: true, faz: 'Lê o briefing do cliente e monta um rascunho: telas do evento e itens da planilha.', botao: 'Ler briefing' },
  { id: 'dimensionamento', faz: 'Pelo público estimado, calcula banheiros e seguranças e avisa quando o lançado é menos.', botao: 'Calcular' },
  { id: 'cronograma', faz: 'Põe no cronograma as estruturas que faltam, contando os dias de trás para a frente a partir do dia 0.', botao: 'Montar cronograma' },
  { id: 'rider', ia: true, faz: 'Lê o rider da atração: itens técnicos para a planilha, hotel, transporte e alimentação para os custos do artista.', botao: 'Ler rider' },
  { id: 'documentacao', ia: true, faz: 'Lê validade, emissão e protocolo dos arquivos e avisa quando um documento vence antes do fim do evento.', botao: 'Ler documento', regra: 'Conferir validades' },
  { id: 'mudanca_data', sozinho: true, faz: 'Trabalha sozinho: quando a data do evento muda, sugere as novas datas de hotel, transporte, show e passagem de som.' },
  { id: 'check', ia: true, faz: 'Compara a foto da montagem com o que está na planilha e diz se bate.', botao: 'Conferir foto' },
  { id: 'fechamento', faz: 'Depois do evento: compara estimado e fechado, mostra o que ficou aberto e guarda os preços no catálogo.', botao: 'Fechar evento' },
];

/** O que o agente achou, além das sugestões. */
export function htmlSaida(agente, s) {
  if (!s) return '';
  const linhas = (tit, l) => (l?.length ? `<div class="ag-extra"><b>${tit}</b><ul>${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');
  if (s.aviso) return `<div class="msg msg-info">${esc(s.aviso)}</div>`;
  if (agente === 'dimensionamento' && s.medidas) {
    return `<div class="ag-medidas">${s.medidas.map((m) => `<span class="ag-medida"><span class="muted">${esc(m.nome)}</span><b>${numBr(m.necessario)}${m.unidade === 'm' ? ' m' : ''}</b>${m.lancado != null
      ? `<span class="tag ${m.lancado >= m.necessario ? 'ok' : 'warn'}">${numBr(m.lancado)} na planilha</span>` : ''}</span>`).join('')}</div>`;
  }
  if (agente === 'fechamento' && s.categorias) {
    const dif = (l) => { const d = Math.round((l.fechado - l.estimado) * 100) / 100; if (!d) return '<span class="muted">igual</span>'; return `<span style="color:var(--${d > 0 ? 'danger' : 'ok'})">${d > 0 ? '+' : '−'}${brl.format(Math.abs(d))}</span>`; };
    const linha = (n, l, forte) => `<tr><td>${forte ? `<b>${n}</b>` : n}</td><td class="dir">${brl.format(l.estimado)}</td><td class="dir">${brl.format(l.fechado)}</td><td class="dir">${dif(l)}</td></tr>`;
    return `<p style="margin:0">Total fechado do evento: <b>${brl.format(s.fechado_total)}</b></p>
      ${s.categorias.length ? `<div class="tw"><table><thead><tr><th>Itens que tinham estimativa</th><th class="dir">Estimado</th><th class="dir">Fechado</th><th class="dir">Diferença</th></tr></thead>
        <tbody>${s.categorias.map((c) => linha(esc(c.nome), c)).join('')}${linha('Total', s, true)}</tbody></table></div>` : '<p class="muted" style="margin:0">Nenhum item fechado tinha estimativa para comparar.</p>'}
      ${linhas('Passaram mais de 10% do estimado', s.estouros?.map((x) => `${x.item}: de ${brl.format(x.estimado)} para ${brl.format(x.fechado)}`))}`;
  }
  return `${s.resumo ? `<p style="margin:0">${esc(s.resumo)}</p>` : ''}${linhas('Sem item no catálogo', s.sem_catalogo)}${linhas('Perguntas para responder', s.duvidas)}`;
}

/** Frase depois de rodar: "3 sugestões novas · 1 já tinha sido decidida". */
export function resumoRodada(r) {
  const n = r.novas || 0, p = r.ja_pendentes || 0, d = r.ja_decididas || 0;
  const partes = [];
  if (n) partes.push(`${n} ${n === 1 ? 'sugestão nova' : 'sugestões novas'}`);
  if (p) partes.push(`${p} já ${p === 1 ? 'esperava' : 'esperavam'} aprovação`);
  if (d) partes.push(`${d} já ${d === 1 ? 'tinha sido decidida' : 'tinham sido decididas'}`);
  return partes.length ? `${partes.join(' · ')}.` : r.saida?.aviso ? '' : 'Nada para sugerir agora.';
}

export function htmlSugestao(s) {
  return `<li class="ag-sug" data-id="${s.id}">
    <div class="ag-texto"><b>${esc(s.titulo)}</b>${s.motivo ? `<span class="muted">${esc(s.motivo)}</span>` : ''}
      <span class="muted">Ao aprovar: ${esc(oQueFaz(s))}.</span></div>
    <div class="ag-botoes"><button type="button" class="btn btn-primary btn-sm" data-sim="${s.id}">✓ Aprovar</button>
      <button type="button" class="btn btn-ghost btn-sm" data-nao="${s.id}">Recusar</button></div></li>`;
}

export function desenharAgentes(main, dados, acoes) {
  const { evento } = dados;
  const st = { ia: undefined, rodando: null, msg: {} };   // ia: undefined conferindo · null fora do ar · false sem chave · true

  main.innerHTML = `
    <div class="cabecalho"><div>
      <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
      <h1>Agentes</h1>
      <div class="muted">Eles leem, calculam e sugerem. Nada muda no evento até alguém aprovar.</div>
    </div></div>
    ${htmlAbas(evento, dados.abas, 'agentes')}
    <div id="aviso-ia"></div>
    ${CAIXAS.map((c) => `<section class="box ag-caixa" data-agente="${c.id}" aria-label="${AGENTES[c.id]}"></section>`).join('')}`;

  const semIA = (c) => c.ia && st.ia !== true;
  function caixa(c) {
    const el = main.querySelector(`[data-agente="${c.id}"]`);
    const sug = dados.sugestoes.filter((s) => s.agente === c.id);
    const ult = dados.ultimas[c.id];
    const rodando = st.rodando === c.id;
    const m = st.msg[c.id];
    el.toggleAttribute('aria-busy', rodando);
    el.innerHTML = `
      <div class="ag-topo"><div>
          <h2>${AGENTES[c.id]}${sug.length ? ` <span class="tag warn">${sug.length} para aprovar</span>` : ''}</h2>
          <div class="muted">${c.faz}</div></div>
        <div class="ag-rodar">
          ${c.regra ? `<button type="button" class="btn btn-ghost btn-sm" data-rodar="${c.id}"${st.rodando ? ' disabled' : ''}>${c.regra}</button>` : ''}
          ${c.botao ? `<button type="button" class="btn btn-ghost btn-sm" ${c.ia ? 'data-ler' : 'data-rodar'}="${c.id}"${st.rodando || semIA(c) ? ' disabled' : ''}${c.ia && st.ia === false ? ' title="Falta a chave do Claude"' : ''}>${rodando ? (c.ia ? 'Lendo…' : 'Rodando…') : c.botao}</button>` : ''}
          ${ult ? `<span class="muted" title="${esc(quandoCompleto(ult.criado_em))}">Rodou ${esc(quandoFoi(ult.criado_em))}</span>` : ''}
        </div></div>
      ${rodando && c.ia ? '<div class="msg msg-info" role="status">Lendo com o Claude. Costuma levar até um minuto; pode deixar a tela aberta.</div>' : ''}
      ${m ? `<div class="msg msg-${m.tipo}" role="${m.tipo === 'erro' ? 'alert' : 'status'}">${m.html}</div>` : ''}
      ${ult && !rodando ? htmlSaida(c.id, ult.saida) : ''}
      ${sug.length ? `${sug.length > 1 ? `<div class="ag-todas"><button type="button" class="btn btn-ghost btn-sm" data-todas="sim">✓ Aprovar todas (${sug.length})</button>
          <button type="button" class="btn btn-ghost btn-sm" data-todas="nao">Recusar todas</button></div>` : ''}
        <ul class="ag-lista">${sug.map(htmlSugestao).join('')}</ul>` : ''}`;
  }
  const todas = () => CAIXAS.forEach(caixa);

  async function executar(id, fn) {
    st.rodando = id; delete st.msg[id]; todas();
    try {
      const r = await fn();
      Object.assign(dados, await acoes.situacao());
      const t = resumoRodada(r);
      if (t) st.msg[id] = { tipo: 'info', html: esc(t) };
    } catch (e) {
      console.error(e);
      st.msg[id] = { tipo: 'erro', html: esc(e?.message || 'Não foi possível rodar o agente.') };
    }
    st.rodando = null; todas();
  }

  async function decidir(id, ids, aprovar) {
    main.querySelectorAll(`[data-agente="${id}"] button`).forEach((b) => { b.disabled = true; });
    try {
      const r = await acoes.decidir(ids, aprovar);
      const feitas = new Set(r.filter((x) => !x.erro).map((x) => x.id));
      const erros = r.filter((x) => x.erro);
      const decididas = dados.sugestoes.filter((s) => feitas.has(s.id));
      dados.sugestoes = dados.sugestoes.filter((s) => !feitas.has(s.id));
      const telas = aprovar ? [...new Map(decididas.map((s) => ACOES[s.acao]?.href && [ACOES[s.acao].tela, ACOES[s.acao].href(s)]).filter(Boolean)).entries()] : [];
      const n = decididas.length;
      // o lançado mudou: refaz a conta · validade nova: o banco já confere se ela cobre o evento
      if (aprovar && decididas.length && (id === 'dimensionamento' || decididas.some((s) => s.acao === 'documento_dados'))) {
        await acoes.rodar(id).then(acoes.situacao).then((s) => Object.assign(dados, s)).catch((e) => console.warn('Conferência depois de aprovar falhou', e));
      }
      st.msg[id] = {
        tipo: erros.length ? 'erro' : 'info',
        html: `${n ? `${n} ${aprovar ? (n === 1 ? 'aprovada' : 'aprovadas') : (n === 1 ? 'recusada' : 'recusadas')}. ${telas.map(([t, h]) => `<a href="${h}">Abrir ${esc(t)} →</a>`).join(' ')}` : ''}
          ${erros.length ? `${erros.length} não ${erros.length === 1 ? 'entrou' : 'entraram'}: ${esc([...new Set(erros.map((x) => (/violates|constraint|null value/.test(x.erro) ? 'o banco não aceitou, confira na tela do evento.' : x.erro)))].join(' '))}` : ''}`,
      };
    } catch (e) {
      console.error(e);
      st.msg[id] = { tipo: 'erro', html: 'Não foi possível salvar a decisão. Tente de novo.' };
    }
    caixa(CAIXAS.find((c) => c.id === id));
  }

  main.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    const id = b?.closest('[data-agente]')?.dataset.agente;
    if (!id) return;
    if (b.dataset.rodar) await executar(id, () => acoes.rodar(id));
    else if (b.dataset.ler) {
      const pedido = await janelaLeitura(id, dados);
      if (pedido) await executar(id, () => acoes.ler(id, pedido));
    } else if (b.dataset.sim || b.dataset.nao) await decidir(id, [Number(b.dataset.sim || b.dataset.nao)], !!b.dataset.sim);
    else if (b.dataset.todas) {
      const lista = dados.sugestoes.filter((s) => s.agente === id).map((s) => s.id);
      const sim = b.dataset.todas === 'sim';
      if (sim || confirm(`Recusar as ${lista.length} sugestões? O agente não sugere as mesmas de novo.`)) await decidir(id, lista, sim);
    }
  });

  todas();
  acoes.temIA().then((ia) => {
    st.ia = ia;
    main.querySelector('#aviso-ia').innerHTML = ia ? '' : `<div class="msg msg-info">${ia === false
      ? 'Briefing, Rider, Documentação e Check leem arquivos com o Claude e ainda esperam a chave dele. Os outros já funcionam.'
      : 'A leitura de arquivos está fora do ar agora. Os agentes que só calculam funcionam.'}</div>`;
    todas();
  });
}

// ---------- Janela "ler": o que o agente vai olhar ----------
const ANEXO_LEGIVEL = (a) => tipoLeitura(a.nome_arquivo, a.mime_type || '');

function janelaLeitura(id, dados) {
  const nomeItem = (i) => [i.item_nome, i.descritivo].filter(Boolean).join(' · ');
  const deDoc = dados.anexos.filter((a) => a.entidade === 'documento' && ANEXO_LEGIVEL(a));
  const fotos = new Map();
  for (const a of dados.anexos) if (a.entidade === 'planilha_item' && a.tipo === 'foto' && ANEXO_LEGIVEL(a) === 'imagem') fotos.set(a.entidade_id, [...(fotos.get(a.entidade_id) || []), a]);

  const arquivo = (varios, aceita, dica) => `<div class="campo"><label for="ag-arq">Arquivo</label><input type="file" id="ag-arq"${varios ? ' multiple' : ''} accept="${aceita}"><span class="dica">${dica}</span></div>`;
  const escolha = (rot, opcoes) => `<div class="campo"><label for="ag-alvo">${rot}</label><select id="ag-alvo">${opcoes.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select></div>`;
  const colar = (rot) => `<div class="campo"><label for="ag-texto">${rot}</label><textarea id="ag-texto" rows="7"></textarea></div>`;
  const DOCS = '.pdf,.jpg,.jpeg,.png,.webp,.txt';

  const F = {
    briefing: { titulo: 'Ler briefing', html: colar('Cole aqui o texto do cliente') + arquivo(true, DOCS, 'Ou envie PDF, foto ou texto. De Word, copie e cole.') },
    rider: { titulo: 'Ler rider', vazio: !dados.atracoes.length && `Cadastre a atração antes, no <a href="artistico.html?id=${dados.evento.id}">Artístico</a>.`,
      html: escolha('Atração', dados.atracoes.map((a) => [a.id, a.nome])) + arquivo(true, DOCS, 'PDF, foto ou texto, até 10 MB.') + colar('Ou cole o texto do rider') },
    documentacao: { titulo: 'Ler documento', vazio: !dados.documentos.length && `Este evento ainda não tem documentos. Abra a <a href="documentacao.html?id=${dados.evento.id}">Documentação</a>.`,
      html: escolha('Documento', dados.documentos.map((d) => [d.id, d.nome])) + '<div class="campo"><label for="ag-anexo">Arquivo já anexado</label><select id="ag-anexo"></select></div>'
        + arquivo(false, DOCS, 'Ou envie outro só para ler. Ele não fica guardado: para guardar, anexe na Documentação.') },
    check: { titulo: 'Conferir foto', vazio: !dados.itens.length && 'A planilha ainda não tem itens.',
      html: escolha('Item da planilha', [...dados.itens].sort((a, b) => fotos.has(b.id) - fotos.has(a.id)).map((i) => [i.id, `${nomeItem(i)}${fotos.has(i.id) ? ` (${fotos.get(i.id).length} foto${fotos.get(i.id).length > 1 ? 's' : ''})` : ''}`]))
        + '<div class="campo"><label for="ag-fase">Fase</label><select id="ag-fase"><option value="montagem">Montagem</option><option value="operacao">Operação</option><option value="desmontagem">Desmontagem</option></select></div>'
        + '<div class="muted" id="ag-fotos"></div>' + arquivo(true, 'image/*', 'Sem escolher aqui, vão as últimas fotos do item. As enviadas aqui não ficam guardadas.') },
  }[id];

  return abrirJanela({ titulo: F.titulo }, (corpo, fechar) => {
    if (F.vazio) { corpo.innerHTML = `<div class="msg msg-info" style="margin:0">${F.vazio}</div>`; return; }
    corpo.innerHTML = `<form class="ag-form">${F.html}<div class="msg msg-erro" role="alert" hidden></div>
      <div class="ag-fim"><button type="button" class="btn btn-ghost" data-cancelar>Cancelar</button><button type="submit" class="btn btn-primary">Ler com o Claude</button></div></form>`;
    const $ = (s) => corpo.querySelector(s);
    const erro = (t) => { const m = $('.msg-erro'); m.textContent = t; m.hidden = false; };
    const alvo = $('#ag-alvo');
    const aoTrocar = () => {
      if (id === 'documentacao') {
        const l = deDoc.filter((a) => a.entidade_id === Number(alvo.value)).reverse();
        $('#ag-anexo').innerHTML = l.map((a) => `<option value="${a.id}">${esc(a.nome_arquivo)}</option>`).join('') || '<option value="">nenhum arquivo que dê para ler</option>';
      }
      if (id === 'check') { const n = fotos.get(Number(alvo.value))?.length || 0; $('#ag-fotos').textContent = n ? `Este item tem ${n} foto${n > 1 ? 's' : ''} anexada${n > 1 ? 's' : ''}.` : 'Este item ainda não tem fotos anexadas: envie abaixo.'; }
    };
    alvo?.addEventListener('change', aoTrocar);
    if (id === 'documentacao') { const com = dados.documentos.find((d) => deDoc.some((a) => a.entidade_id === d.id)); if (com) alvo.value = com.id; }
    aoTrocar();
    $('[data-cancelar]').addEventListener('click', () => fechar());
    $('form').addEventListener('submit', (e) => {
      e.preventDefault();
      const arquivos = [...($('#ag-arq')?.files || [])];
      const ruim = arquivos.find((a) => !tipoLeitura(a.name, a.type));
      if (ruim) { erro(`${ruim.name}: só dá para ler PDF, foto ou texto. De Word, copie e cole o texto.`); return; }
      if (arquivos.length > 8) { erro('No máximo 8 arquivos por vez.'); return; }
      const p = { alvo_id: Number(alvo?.value) || null, texto: $('#ag-texto')?.value.trim() || '', arquivos, anexos: [] };
      if (!arquivos.length && id === 'documentacao') p.anexos = deDoc.filter((a) => a.id === Number($('#ag-anexo').value));
      if (id === 'check') {
        p.fase = $('#ag-fase').value;
        if (!arquivos.length) p.anexos = (fotos.get(p.alvo_id) || []).slice(-6);
        p.id_foto = arquivos.length ? `envio-${Date.now()}` : p.anexos.map((a) => a.id).join('-');
      }
      if (!p.texto && !arquivos.length && !p.anexos.length) { erro(id === 'check' ? 'Escolha uma foto.' : 'Envie um arquivo ou cole o texto.'); return; }
      fechar(p);
    });
  });
}
