// Aba Agentes: desenho (sem acesso ao banco). Uma caixa por agente, na ordem da vida do evento;
// dentro dela, o que ele achou e as sugestões esperando aprovação.
import { esc, brl, numBr, quandoFoi, quandoCompleto } from './util.js';
import { htmlAbas } from './layout.js';
import { abrirJanela } from './janela.js';
import { AGENTES, ACOES, camposDaCorrecao, oQueFaz, textoCorrigido, textoPerguntas } from './agentes-comum.js';
import { janelaCorrecao } from './agentes-correcao.js';
import { lerResposta, montarPedido } from './agentes-leitor.js';

/** ia = lê arquivo com o Claude da assinatura (copiar e colar) · sozinho = roda no banco quando a data muda · senão, regra fixa */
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
  return `${s.resumo ? `<p style="margin:0">${esc(s.resumo)}</p>` : ''}${linhas('Sem item no catálogo', s.sem_catalogo)}${linhas('Perguntas para responder', s.duvidas)}${s.duvidas?.length
    ? `<div class="ag-copiar"><button type="button" class="btn btn-ghost btn-sm" data-perguntas>Copiar perguntas</button>
      <textarea rows="6" readonly hidden aria-label="Perguntas para copiar"></textarea></div>` : ''}`;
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

/** Copia no próprio clique. Se o navegador não deixar, mostra o texto selecionado em `campo`. */
async function copiarTexto(texto, botao, campo) {
  try { await navigator.clipboard.writeText(texto); botao.textContent = '✓ Copiado'; return true; } catch {
    campo.value = texto; campo.hidden = false; campo.focus(); campo.select();
    return false;
  }
}

export function htmlSugestao(s) {
  const corrigido = textoCorrigido(s);
  return `<li class="ag-sug" data-id="${s.id}">
    <div class="ag-texto"><b>${esc(s.titulo)}</b>${s.motivo ? `<span class="muted">${esc(s.motivo)}</span>` : ''}
      ${corrigido ? `<span><span class="tag ok">Corrigido: ${esc(corrigido)}</span></span>` : ''}
      <span class="muted">Ao aprovar: ${esc(oQueFaz(s))}.</span></div>
    <div class="ag-botoes"><button type="button" class="btn btn-primary btn-sm" data-sim="${s.id}">✓ Aprovar</button>
      ${camposDaCorrecao(s).length ? `<button type="button" class="btn btn-ghost btn-sm" data-corrigir="${s.id}">Corrigir</button>` : ''}
      <button type="button" class="btn btn-ghost btn-sm" data-nao="${s.id}">Recusar</button></div></li>`;
}

export function desenharAgentes(main, dados, acoes) {
  const { evento } = dados;
  const st = { rodando: null, msg: {} };

  main.innerHTML = `
    <div class="cabecalho"><div>
      <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
      <h1>Agentes</h1>
      <div class="muted">Eles leem, calculam e sugerem. Nada muda no evento até alguém aprovar.</div>
    </div></div>
    ${htmlAbas(evento, dados.abas, 'agentes')}
    ${CAIXAS.map((c) => `<section class="box ag-caixa" data-agente="${c.id}" aria-label="${AGENTES[c.id]}"></section>`).join('')}`;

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
          ${c.botao ? `<button type="button" class="btn btn-ghost btn-sm" ${c.ia ? 'data-ler' : 'data-rodar'}="${c.id}"${st.rodando ? ' disabled' : ''}>${rodando ? 'Rodando…' : c.botao}</button>` : ''}
          ${ult ? `<span class="muted" title="${esc(quandoCompleto(ult.criado_em))}">Rodou ${esc(quandoFoi(ult.criado_em))}</span>` : ''}
        </div></div>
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
      const pedido = await janelaLeitura(id, dados, acoes);
      if (pedido) await executar(id, () => acoes.ler(id, pedido.ctx, pedido.colado));
    } else if ('perguntas' in b.dataset) await copiarTexto(textoPerguntas(evento.nome, dados.ultimas[id].saida.duvidas), b, b.nextElementSibling);
    else if (b.dataset.corrigir) {
      const s = dados.sugestoes.find((x) => x.id === Number(b.dataset.corrigir));
      const nova = await janelaCorrecao(s, (mudancas) => acoes.corrigir(s.id, mudancas));
      if (nova) { s.dados = nova.dados; caixa(CAIXAS.find((c) => c.id === id)); }
    } else if (b.dataset.sim || b.dataset.nao) await decidir(id, [Number(b.dataset.sim || b.dataset.nao)], !!b.dataset.sim);
    else if (b.dataset.todas) {
      const lista = dados.sugestoes.filter((s) => s.agente === id).map((s) => s.id);
      const sim = b.dataset.todas === 'sim';
      if (sim || confirm(`Recusar as ${lista.length} sugestões? O agente não sugere as mesmas de novo.`)) await decidir(id, lista, sim);
    }
  });

  todas();
}

// ---------- Janela "ler": copiar o pedido, colar no Claude com o arquivo e trazer a resposta ----------
function janelaLeitura(id, dados, acoes) {
  const nomeItem = (i) => [i.item_nome, i.descritivo].filter(Boolean).join(' · ');
  const anexosDe = (entidade, alvo) => dados.anexos.filter((a) => a.entidade === entidade && a.entidade_id === alvo && (entidade === 'documento' || a.tipo === 'foto'));
  const F = {
    briefing: { titulo: 'Ler briefing', material: 'o briefing do cliente (arquivo ou texto)' },
    rider: { titulo: 'Ler rider', material: 'o rider', rotulo: 'Atração', opcoes: dados.atracoes.map((a) => [a.id, a.nome]),
      vazio: `Cadastre a atração antes, no <a href="artistico.html?id=${dados.evento.id}">Artístico</a>.` },
    documentacao: { titulo: 'Ler documento', material: 'o arquivo do documento', rotulo: 'Documento', entidade: 'documento', opcoes: dados.documentos.map((d) => [d.id, d.nome]),
      vazio: `Este evento ainda não tem documentos. Abra a <a href="documentacao.html?id=${dados.evento.id}">Documentação</a>.` },
    check: { titulo: 'Conferir foto', material: 'as fotos da montagem', rotulo: 'Item da planilha', entidade: 'planilha_item', opcoes: dados.itens.map((i) => [i.id, nomeItem(i)]),
      vazio: 'A planilha ainda não tem itens.' },
  }[id];

  return abrirJanela({ titulo: F.titulo }, (corpo, fechar) => {
    if (F.opcoes && !F.opcoes.length) { corpo.innerHTML = `<div class="msg msg-info" style="margin:0">${F.vazio}</div>`; return; }
    corpo.innerHTML = `<form class="ag-form">
      ${F.opcoes ? `<div class="campo"><label for="ag-alvo">${F.rotulo}</label><select id="ag-alvo">${F.opcoes.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select></div>` : ''}
      ${id === 'check' ? '<div class="campo"><label for="ag-fase">Fase</label><select id="ag-fase"><option value="montagem">Montagem</option><option value="operacao">Operação</option><option value="desmontagem">Desmontagem</option></select></div>' : ''}
      <ol class="ag-passos">
        <li><b>Copie o pedido.</b> <button type="button" class="btn btn-ghost btn-sm" data-copiar disabled>Preparando…</button></li>
        <li><b>Cole no Claude</b> com ${F.material} e envie. <a href="https://claude.ai/new" target="_blank" rel="noopener">Abrir o Claude ↗</a><div class="ag-anexos"></div></li>
        <li><label for="ag-resposta"><b>Cole aqui a resposta.</b></label></li>
      </ol>
      <div class="campo"><textarea id="ag-pedido" rows="4" readonly hidden aria-label="Pedido para copiar"></textarea>
        <textarea id="ag-resposta" rows="5" placeholder="{ … }"></textarea>
        <span class="dica">Usa a sua conta do Claude, sem cobrança extra. O pedido não leva valores em R$.</span></div>
      <div class="msg msg-erro" role="alert" hidden></div>
      <div class="ag-fim"><button type="button" class="btn btn-ghost" data-cancelar>Cancelar</button><button type="submit" class="btn btn-primary">Ver sugestões</button></div></form>`;
    const $ = (s) => corpo.querySelector(s);
    const erro = (t) => { const m = $('.msg-erro'); m.textContent = t || ''; m.hidden = !t; };
    const alvo = $('#ag-alvo'), copiar = $('[data-copiar]');
    let ctx = null, vez = 0;

    // O contexto é lido antes do clique: o navegador só deixa copiar durante o próprio clique
    async function preparar() {
      const minha = ++vez, alvoId = Number(alvo?.value) || 0;
      ctx = null; copiar.disabled = true; copiar.textContent = 'Preparando…'; $('#ag-pedido').hidden = true; erro('');
      const l = F.entidade ? anexosDe(F.entidade, alvoId) : [];
      $('.ag-anexos').innerHTML = l.length ? `<span class="muted">Já anexado, é só baixar:</span> ${l.map((a) => `<button type="button" class="btn btn-ghost btn-sm" data-anexo="${a.id}">${esc(a.nome_arquivo)}</button>`).join(' ')}` : '';
      try {
        const c = await acoes.contexto(id, alvoId, $('#ag-fase')?.value);
        if (minha !== vez) return;   // trocou a escolha enquanto lia
        ctx = c; copiar.disabled = false; copiar.textContent = 'Copiar pedido';
      } catch (e) {
        if (minha !== vez) return;
        console.error(e); copiar.textContent = 'Copiar pedido'; erro('Não foi possível preparar o pedido. Feche e abra de novo.');
      }
    }
    alvo?.addEventListener('change', preparar);
    $('#ag-fase')?.addEventListener('change', preparar);
    preparar();

    corpo.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b === copiar) {
        const texto = montarPedido(id, ctx);
        if (!await copiarTexto(texto, copiar, $('#ag-pedido'))) erro('O navegador não deixou copiar sozinho: o pedido está selecionado abaixo, copie com Ctrl+C.');
      } else if (b.dataset.anexo) {
        acoes.abrirAnexo(dados.anexos.find((a) => a.id === Number(b.dataset.anexo))).catch((x) => { console.error(x); erro('Não foi possível abrir o arquivo.'); });
      } else if ('cancelar' in b.dataset) fechar();
    });
    $('form').addEventListener('submit', (e) => {
      e.preventDefault();
      const colado = $('#ag-resposta').value;
      if (!colado.trim()) { erro('Cole a resposta do Claude.'); return; }
      if (!ctx) { erro('Espere o pedido ficar pronto e tente de novo.'); return; }
      try { lerResposta(id, ctx, colado); } catch (x) { erro(x.message); return; }
      fechar({ ctx, colado });
    });
  });
}
