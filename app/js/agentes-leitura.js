// Janela "Ler briefing / rider / documento / foto" da aba Agentes: copiar o pedido, colar no Claude com o arquivo e trazer a resposta.
import { esc } from './util.js';
import { abrirJanela } from './janela.js';
import { lerResposta, montarPedido } from './agentes-leitor.js';

/** Copia no próprio clique. Se o navegador não deixar, mostra o texto selecionado em `campo`. */
export async function copiarTexto(texto, botao, campo) {
  try { await navigator.clipboard.writeText(texto); botao.textContent = '✓ Copiado'; return true; } catch {
    campo.value = texto; campo.hidden = false; campo.focus(); campo.select();
    return false;
  }
}

/**
 * @param dados { evento, atracoes, documentos, itens, anexos }
 * @param acoes { contexto(agente, alvoId, fase), abrirAnexo(anexo) }
 * @returns {{ ctx, colado }} já conferidos, ou undefined se a pessoa cancelou
 */
export function janelaLeitura(id, dados, acoes) {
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
