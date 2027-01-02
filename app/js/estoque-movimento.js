// Janela "Registrar movimento" (item avulso, fora da lista de frete): saída, retorno, manutenção, volta da
// manutenção, perda, entrada (compra), transferência e ajuste de contagem.
import { esc, numBr } from './util.js';
import { abrirJanela } from './janela.js';
import { TIPO_MOV } from './estoque-regras.js';
import { gravarMovimentos } from './estoque-dados.js';
import { camposDoMovimento, lerMovimento, saldoDoItem, textoDoSaldo } from './estoque-movimento-campos.js';

const ORDEM = ['saida', 'retorno', 'manutencao', 'retorno_manutencao', 'perda', 'entrada', 'transferencia', 'ajuste'];
const BOTAO = { saida: 'Registrar saída', retorno: 'Registrar retorno', manutencao: 'Mandar para manutenção',
  retorno_manutencao: 'Registrar volta', perda: 'Registrar perda', entrada: 'Registrar entrada', transferencia: 'Transferir',
  ajuste: 'Ajustar contagem' };

const corpoDaJanela = (itens) => `
  <div class="chips" role="group" aria-label="Tipo de movimento">${ORDEM.map((t) =>
    `<button type="button" class="chip" data-tipo="${t}">${esc(TIPO_MOV[t].nome)}</button>`).join('')}</div>
  <div class="campo"><label for="m-item">Item</label>
    <select id="m-item"><option value="">Escolha o item…</option>${itens.map((i) =>
      `<option value="${i.id}">${esc(i.nome)}</option>`).join('')}</select>
    <span class="dica" id="m-disp"></span></div>
  <div class="form-grid" id="m-campos"></div>
  <div class="campo"><label for="m-obs">Observação</label><input id="m-obs" placeholder="Ex.: folha nº 12, tela trincada, nota fiscal…"></div>
  <div class="msg msg-info" id="m-aviso" hidden></div>
  <div class="msg msg-erro" id="m-erro" hidden></div>`;

/**
 * Abre a janela. base = carregarBase(); opcoes = { tipo, itemId, eventoId }.
 * Devolve true se registrou.
 */
export function abrirMovimento(base, usuario, opcoes = {}) {
  const st = { tipo: opcoes.tipo || 'saida', item: opcoes.itemId || null, confirmado: false };
  const itens = base.itens.filter((i) => i.situacao === 'ativo' || i.id === st.item);

  return abrirJanela({
    titulo: 'Registrar movimento',
    rodape: `<span class="muted" style="margin-right:auto">Lançado por ${esc(usuario.nome)}</span>
      <button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim></button>`,
  }, (corpo, fechar, d) => {
    d.classList.add('janela-larga');
    corpo.innerHTML = corpoDaJanela(itens);
    const $ = (s) => corpo.querySelector(s), btn = d.querySelector('[data-sim]');
    const erro = (m) => { $('#m-erro').textContent = m; $('#m-erro').hidden = false; };
    /** Volta o botão ao normal: o aviso de reserva precisa ser lido de novo. */
    const desconfirmar = () => { st.confirmado = false; btn.textContent = BOTAO[st.tipo]; $('#m-aviso').hidden = true; };
    let saldo;

    function desenhar() {
      saldo = saldoDoItem(base, st.item);
      corpo.querySelectorAll('[data-tipo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tipo === st.tipo)));
      $('#m-item').value = st.item ?? '';
      $('#m-disp').textContent = st.item ? textoDoSaldo(base, saldo) : '';
      $('#m-campos').innerHTML = camposDoMovimento(st.tipo, base, saldo, opcoes.eventoId);
      desconfirmar();
      $('#m-erro').hidden = true;
    }
    /** Passar do disponível (pegar o que está reservado para outro evento) só avisa: o segundo clique registra. */
    function faltaConfirmar({ tipo, quantidade, de_deposito_id: dep }) {
      const livre = saldo.disponivel(dep);
      if (tipo !== 'saida' || st.confirmado || quantidade <= livre || quantidade > saldo.no(dep)) return false;
      const nome = base.depositos.find((x) => x.id === dep)?.nome || '—';
      $('#m-aviso').textContent = `Só ${numBr(livre)} disponível em ${nome}: o resto está reservado para uma lista de frete. Clique de novo para registrar mesmo assim.`;
      $('#m-aviso').hidden = false; st.confirmado = true; btn.textContent = 'Registrar mesmo assim';
      return true;
    }

    d.querySelector('[data-nao]').addEventListener('click', () => fechar(false));
    corpo.querySelectorAll('[data-tipo]').forEach((b) => b.addEventListener('click', () => { st.tipo = b.dataset.tipo; desenhar(); }));
    $('#m-item').addEventListener('change', (e) => { st.item = Number(e.target.value) || null; desenhar(); });
    corpo.addEventListener('input', () => { if (st.confirmado) desconfirmar(); });
    btn.addEventListener('click', async () => {
      $('#m-erro').hidden = true;
      const lido = lerMovimento(st.tipo, st.item, (s) => $(s)?.value || '');
      if (lido.erro) return erro(lido.erro);
      if (faltaConfirmar(lido.movimento)) return;
      btn.disabled = true;
      try { await gravarMovimentos([lido.movimento]); fechar(true); } catch (e) { erro(e.message); btn.disabled = false; }
    });
    desenhar();
  });
}
