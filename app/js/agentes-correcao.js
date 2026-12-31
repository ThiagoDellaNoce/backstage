// Janela "Corrigir": muda quantidade, medida ou texto de uma sugestão antes de aprovar (aba Agentes e Sugestões dos agentes).
import { esc, lerNumero, numBr } from './util.js';
import { abrirJanela } from './janela.js';
import { camposDaCorrecao } from './agentes-comum.js';

/**
 * @param s sugestão pendente
 * @param salvar async (mudancas) => sugestão nova; se falhar, o erro aparece na janela
 * @returns o que `salvar` devolveu, ou undefined (cancelou ou não mudou nada)
 */
export function janelaCorrecao(s, salvar) {
  const campos = camposDaCorrecao(s);
  return abrirJanela({ titulo: 'Corrigir sugestão' }, (corpo, fechar) => {
    corpo.innerHTML = `<form class="ag-form">
      <div><b>${esc(s.titulo)}</b>${s.motivo ? `<div class="muted">${esc(s.motivo)}</div>` : ''}</div>
      ${campos.map((c) => `<div class="campo"><label for="co-${c.campo}">${esc(c.rotulo)}</label>
        <input id="co-${c.campo}" type="text" ${c.tipo === 'num' ? 'inputmode="decimal"' : 'maxlength="500"'} value="${esc(c.tipo === 'num' ? numBr(c.valor) : c.valor)}"></div>`).join('')}
      <div class="msg msg-erro" role="alert" hidden></div>
      <div class="ag-fim"><button type="button" class="btn btn-ghost" data-cancelar>Cancelar</button><button type="submit" class="btn btn-primary">Salvar</button></div></form>`;
    const caixaErro = corpo.querySelector('.msg-erro'), botao = corpo.querySelector('[type=submit]');
    const erro = (t) => { caixaErro.textContent = t; caixaErro.hidden = !t; };
    corpo.querySelector('[data-cancelar]').addEventListener('click', () => fechar());
    corpo.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const mudancas = {};
      for (const c of campos) {
        const texto = corpo.querySelector(`#co-${c.campo}`).value.trim();
        if (texto === String(c.tipo === 'num' ? numBr(c.valor) : c.valor).trim()) continue;
        const v = c.tipo === 'num' ? (texto ? lerNumero(texto) : null) : texto;
        const podeVazio = c.campo === 'quantidade' && s.acao === 'item_criar' && !s.dados.medidas;   // sem quantidade: vale o padrão da planilha
        if (c.tipo === 'num' && !(v > 0) && !(v === null && !texto && podeVazio)) { erro(`${c.rotulo.replace(/ \(.*/, '')}: use um número maior que zero.`); return; }
        mudancas[c.campo] = v;
      }
      if (!Object.keys(mudancas).length) { fechar(); return; }
      erro(''); botao.disabled = true;
      try { fechar(await salvar(mudancas)); } catch (x) {
        console.error(x);
        erro(x?.message || 'Não foi possível salvar a correção. Tente de novo.'); botao.disabled = false;
      }
    });
  });
}
