// Bloco de anexos (lista + enviar), usado no Detalhe do item e na Documentação.
import { esc, quandoFoi, quandoCompleto } from './util.js';
import { TIPO_ANEXO, tamanhoBr, validarArquivo } from './anexos-nome.js';
import { listarAnexos, enviarAnexo, abrirAnexo, apagarAnexo } from './anexos.js';

const textoErro = (e) => e?.message || String(e || 'erro desconhecido');

/**
 * Monta o bloco dentro de `el`.
 * ctx: { eventoId, entidade, entidadeId, tipoPadrao?, usuarios?: [{id, nome}], aoMudar?(lista) }
 *      + tipos?: [tipo] (só estes para enviar) · podeApagar?(anexo) (padrão: todos)
 * Devolve { escolherArquivo(tipo?) } para abrir a escolha de arquivo de fora (ex.: "Subir contrato assinado").
 */
export async function montarAnexos(el, ctx) {
  let lista = [];
  const podeApagar = ctx.podeApagar || (() => true);
  let msg = null;            // [texto, 'erro' | 'ok']
  let enviando = '';
  const nomeDe = (id) => ctx.usuarios?.find((u) => u.id === id)?.nome || '';

  el.innerHTML = `<div class="anexos">
    <div class="anexos-envio">
      <select data-tipo aria-label="Tipo do arquivo">${Object.entries(TIPO_ANEXO).filter(([v]) => !ctx.tipos || ctx.tipos.includes(v)).map(([v, n]) => `<option value="${v}"${v === (ctx.tipoPadrao || 'outro') ? ' selected' : ''}>${n}</option>`).join('')}</select>
      <button type="button" class="btn btn-ghost btn-sm" data-escolher>+ Arquivo</button>
      <input type="file" multiple hidden data-arquivo>
      <span class="anexos-dica">ou solte os arquivos aqui · até 25 MB</span>
    </div>
    <div data-msg></div>
    <div data-lista><div class="vazio">Carregando…</div></div>
  </div>`;
  const caixa = el.querySelector('.anexos');
  const selTipo = el.querySelector('[data-tipo]');
  const input = el.querySelector('[data-arquivo]');

  function desenhar() {
    el.querySelector('[data-msg]').innerHTML = enviando ? `<div class="msg msg-info" role="status">${esc(enviando)}</div>`
      : msg ? `<div class="msg msg-${msg[1]}" role="${msg[1] === 'erro' ? 'alert' : 'status'}">${esc(msg[0])}</div>` : '';
    el.querySelector('[data-lista]').innerHTML = lista.length ? `<ul class="anexos-lista">${lista.map((a) => `<li data-id="${a.id}">
        <button type="button" class="anexo-nome" data-abrir title="Abrir ${esc(a.nome_arquivo)}">${esc(a.nome_arquivo)}</button>
        <span class="tag${a.tipo === 'contrato' ? ' ok' : ''}">${TIPO_ANEXO[a.tipo] || 'Outro'}</span>
        <span class="anexo-info" title="${esc(quandoCompleto(a.enviado_em))}">${a.tamanho_bytes ? `${tamanhoBr(a.tamanho_bytes)} · ` : ''}${esc(quandoFoi(a.enviado_em))}${nomeDe(a.enviado_por) ? ` · ${esc(nomeDe(a.enviado_por))}` : ''}</span>
        ${podeApagar(a) ? `<button type="button" class="btn-x" data-apagar title="Apagar arquivo" aria-label="Apagar ${esc(a.nome_arquivo)}">×</button>` : ''}
      </li>`).join('')}</ul>`
      : `<div class="vazio">Nenhum arquivo ainda. ${ctx.tipos?.join() === 'foto' ? 'As fotos ficam aqui.' : 'Contratos, orçamentos e fotos ficam aqui.'}</div>`;
  }

  async function recarregar() {
    lista = await listarAnexos(ctx.eventoId, ctx.entidade, [ctx.entidadeId]);
    desenhar();
    ctx.aoMudar?.(lista);
  }

  async function enviar(arquivos) {
    arquivos = [...arquivos];
    if (!arquivos.length) return;
    const erros = arquivos.map(validarArquivo).filter(Boolean);
    const bons = arquivos.filter((a) => !validarArquivo(a));
    let n = 0;
    for (const arquivo of bons) {
      enviando = bons.length > 1 ? `Enviando ${++n} de ${bons.length}…` : `Enviando ${arquivo.name}…`;
      desenhar();
      try { await enviarAnexo({ eventoId: ctx.eventoId, entidade: ctx.entidade, entidadeId: ctx.entidadeId, arquivo, tipo: selTipo.value }); }
      catch (e) { console.error(e); erros.push(`${arquivo.name}: não foi possível enviar. ${textoErro(e)}`); }
    }
    enviando = '';
    msg = erros.length ? [erros.join(' '), 'erro'] : bons.length ? [bons.length === 1 ? 'Arquivo enviado.' : `${bons.length} arquivos enviados.`, 'ok'] : null;
    await recarregar().catch((e) => { msg = [`Não foi possível atualizar a lista. ${textoErro(e)}`, 'erro']; desenhar(); });
  }

  function escolherArquivo(tipo) {
    if (tipo && TIPO_ANEXO[tipo]) selTipo.value = tipo;
    input.click();
  }

  el.querySelector('[data-escolher]').addEventListener('click', () => escolherArquivo());
  input.addEventListener('change', () => { const f = input.files; enviar(f).finally(() => { input.value = ''; }); });
  caixa.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); caixa.classList.add('soltar'); } });
  caixa.addEventListener('dragleave', (e) => { if (!caixa.contains(e.relatedTarget)) caixa.classList.remove('soltar'); });
  caixa.addEventListener('drop', (e) => { e.preventDefault(); caixa.classList.remove('soltar'); enviar(e.dataTransfer.files); });
  caixa.addEventListener('click', async (e) => {
    const li = e.target.closest('li[data-id]'); if (!li) return;
    const a = lista.find((x) => String(x.id) === li.dataset.id); if (!a) return;
    if (e.target.closest('[data-abrir]')) {
      abrirAnexo(a).catch((err) => { console.error(err); msg = [`Não foi possível abrir o arquivo. ${textoErro(err)}`, 'erro']; desenhar(); });
    } else if (e.target.closest('[data-apagar]')) {
      if (!confirm(`Apagar ${a.nome_arquivo}?`)) return;
      try { await apagarAnexo(a); msg = ['Arquivo apagado.', 'ok']; } catch (err) { console.error(err); msg = [`Não foi possível apagar. ${textoErro(err)}`, 'erro']; }
      await recarregar().catch(() => desenhar());
    }
  });

  try { await recarregar(); } catch (e) {
    console.error(e);
    el.querySelector('[data-lista]').innerHTML = `<div class="msg msg-erro">Não foi possível carregar os anexos. ${esc(textoErro(e))}</div>`;
  }
  return { escolherArquivo };
}
