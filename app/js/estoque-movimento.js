// Janela "Registrar movimento" (item avulso, fora da lista de frete): saída, retorno, manutenção, volta da
// manutenção, perda, entrada (compra), transferência e ajuste de contagem.
import { esc, numBr, lerNumero } from './util.js';
import { abrirJanela } from './janela.js';
import { TIPO_MOV } from './estoque-regras.js';
import { gravarMovimentos } from './estoque-dados.js';

const ORDEM = ['saida', 'retorno', 'manutencao', 'retorno_manutencao', 'perda', 'entrada', 'transferencia', 'ajuste'];
const BOTAO = { saida: 'Registrar saída', retorno: 'Registrar retorno', manutencao: 'Mandar para manutenção',
  retorno_manutencao: 'Registrar volta', perda: 'Registrar perda', entrada: 'Registrar entrada', transferencia: 'Transferir',
  ajuste: 'Ajustar contagem' };

/** 'AAAA-MM-DDTHH:MM' de agora, no horário local (para <input type="datetime-local">). */
export function agoraLocal() {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}
/** Valor do datetime-local → ISO com fuso (o banco guarda timestamptz). */
export const paraIso = (v) => (v ? new Date(v).toISOString() : null);

/**
 * Abre a janela. base = carregarBase(); opcoes = { tipo, itemId, eventoId }.
 * Devolve true se registrou.
 */
export function abrirMovimento(base, usuario, opcoes = {}) {
  const st = { tipo: opcoes.tipo || 'saida', item: opcoes.itemId || null, confirmado: false };
  const deps = base.depositos;
  const depNome = (id) => deps.find((d) => d.id === id)?.nome || '—';
  const evNome = (id) => (id == null ? 'Sem evento (ou evento excluído)' : base.eventos.find((e) => e.id === id)?.nome || 'Evento');
  const eventosAbertos = base.eventos.filter((e) => !['encerrado', 'cancelado'].includes(e.status));
  const itens = base.itens.filter((i) => i.situacao === 'ativo' || i.id === st.item);

  return abrirJanela({
    titulo: 'Registrar movimento',
    rodape: `<span class="muted" style="margin-right:auto">Lançado por ${esc(usuario.nome)}</span>
      <button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim></button>`,
  }, (corpo, fechar, d) => {
    d.classList.add('janela-larga');
    corpo.innerHTML = `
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
    const $ = (s) => corpo.querySelector(s);
    const btn = d.querySelector('[data-sim]');
    d.querySelector('[data-nao]').addEventListener('click', () => fechar(false));

    const noDep = (depId) => Number(base.porDeposito.find((p) => p.item_id === st.item && p.deposito_id === depId)?.qtd) || 0;
    const dispDep = (depId) => Number(base.porDeposito.find((p) => p.item_id === st.item && p.deposito_id === depId)?.disponivel) || 0;
    const foraPor = () => base.lugares.filter((l) => l.item_id === st.item && l.lugar === 'evento' && Number(l.qtd) > 0);
    const emManut = () => Number(base.lugares.find((l) => l.item_id === st.item && l.lugar === 'manutencao')?.qtd) || 0;
    const depsAtivos = deps.filter((x) => x.ativo);
    const depsComItem = () => deps.filter((x) => noDep(x.id) > 0);

    const opt = (v, txt, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${esc(txt)}</option>`;
    const selDeps = (lista, rotulo) => lista.length ? lista.map((x) => opt(`d:${x.id}`, rotulo(x))).join('') : '<option value="">(nenhum)</option>';
    const disponiveis = (n) => `${numBr(n)} ${n === 1 ? 'disponível' : 'disponíveis'}`;
    const deDeposito = () => selDeps([...depsComItem()].sort((a, b) => dispDep(b.id) - dispDep(a.id)),
      (x) => `${x.nome} · ${disponiveis(dispDep(x.id))}${dispDep(x.id) !== noDep(x.id) ? ` (${numBr(noDep(x.id))} no depósito)` : ''}`);
    const paraDeposito = () => depsAtivos.map((x) => opt(`d:${x.id}`, x.nome)).join('');
    const deEvento = () => foraPor().map((l) => opt(`e:${l.evento_id ?? 0}`, `${evNome(l.evento_id)} · ${numBr(l.qtd)} fora`)).join('');
    const campo = (id, rotulo, html, largo) => `<div class="campo${largo ? ' largo' : ''}"><label for="${id}">${rotulo}</label>${html}</div>`;
    const select = (id, opcoesHtml) => `<select id="${id}">${opcoesHtml || '<option value="">(nada)</option>'}</select>`;
    const qtd = (rotulo = 'Quantidade', dica = '') => campo('m-qtd', rotulo, `<input id="m-qtd" inputmode="decimal" value="1">${dica ? `<span class="dica">${dica}</span>` : ''}`);
    const quem = (rotulo) => campo('m-resp', rotulo, '<input id="m-resp" placeholder="Nome de quem pegou ou entregou">');
    const quando = () => campo('m-data', 'Data e hora', `<input id="m-data" type="datetime-local" value="${agoraLocal()}">`);

    function campos() {
      const t = st.tipo;
      if (t === 'saida') return campo('m-de', 'Sai do depósito', select('m-de', deDeposito())) + qtd()
        + campo('m-ev', 'Evento (opcional)', select('m-ev', opt('', 'Sem evento') + eventosAbertos.map((e) => opt(`e:${e.id}`, e.nome, e.id === opcoes.eventoId)).join('')))
        + campo('m-volta', 'Volta prevista', '<input id="m-volta" type="date">') + quem('Responsável (quem levou)') + quando();
      if (t === 'retorno') return campo('m-de', 'Volta de', select('m-de', deEvento())) + campo('m-para', 'Volta para o depósito', select('m-para', paraDeposito()))
        + qtd() + quem('Responsável (quem devolveu)') + quando();
      if (t === 'manutencao') return campo('m-de', 'Sai de', select('m-de', deDeposito() + deEvento())) + qtd() + quem('Responsável') + quando();
      if (t === 'retorno_manutencao') return campo('m-para', 'Volta para o depósito', select('m-para', paraDeposito()))
        + qtd('Quantidade', `${numBr(emManut())} em manutenção`) + quem('Responsável') + quando();
      if (t === 'perda') return campo('m-de', 'Sai de', select('m-de', deDeposito() + deEvento() + (emManut() > 0 ? opt('m', `Em manutenção · ${numBr(emManut())}`) : '')))
        + qtd() + quem('Responsável') + quando();
      if (t === 'entrada') return campo('m-para', 'Para o depósito', select('m-para', paraDeposito())) + qtd() + quem('Quem recebeu') + quando();
      if (t === 'transferencia') return campo('m-de', 'Do depósito', select('m-de', deDeposito())) + campo('m-para', 'Para o depósito', select('m-para', paraDeposito()))
        + qtd() + quem('Quem levou') + quando();
      return campo('m-para', 'Depósito', select('m-para', paraDeposito())) + qtd('Quantidade (+ ou −)', 'Use − para tirar: −2 = sumiram 2 na contagem') + quando();
    }

    function desenhar() {
      corpo.querySelectorAll('[data-tipo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tipo === st.tipo)));
      $('#m-item').value = st.item ?? '';
      const disp = st.item ? deps.filter((x) => noDep(x.id) > 0).map((x) => `${x.nome} ${numBr(dispDep(x.id))}${dispDep(x.id) !== noDep(x.id) ? ` (${numBr(noDep(x.id) - dispDep(x.id))} reservada${noDep(x.id) - dispDep(x.id) === 1 ? '' : 's'})` : ''}`) : [];
      const fora = st.item ? foraPor().reduce((s, l) => s + Number(l.qtd), 0) : 0;
      $('#m-disp').textContent = st.item ? `Disponível agora: ${disp.join(' · ') || 'nada nos depósitos'}${fora ? ` · ${numBr(fora)} fora` : ''}${emManut() ? ` · ${numBr(emManut())} em manutenção` : ''}` : '';
      $('#m-campos').innerHTML = campos();
      btn.textContent = BOTAO[st.tipo];
      st.confirmado = false;
      $('#m-aviso').hidden = true; $('#m-erro').hidden = true;
    }

    corpo.querySelectorAll('[data-tipo]').forEach((b) => b.addEventListener('click', () => { st.tipo = b.dataset.tipo; desenhar(); }));
    $('#m-item').addEventListener('change', (e) => { st.item = Number(e.target.value) || null; desenhar(); });
    corpo.addEventListener('input', () => { if (st.confirmado) { st.confirmado = false; btn.textContent = BOTAO[st.tipo]; $('#m-aviso').hidden = true; } });

    const erro = (m) => { $('#m-erro').textContent = m; $('#m-erro').hidden = false; };
    const val = (s) => corpo.querySelector(s)?.value || '';
    const lugar = (v) => (v.startsWith('d:') ? { deposito: Number(v.slice(2)) } : v.startsWith('e:') ? { evento: Number(v.slice(2)) || null } : v === 'm' ? { manutencao: true } : null);

    btn.addEventListener('click', async () => {
      $('#m-erro').hidden = true;
      if (!st.item) return erro('Escolha o item.');
      const q = lerNumero(val('#m-qtd'));
      if (q == null || Number.isNaN(q) || (st.tipo === 'ajuste' ? q === 0 : q <= 0)) return erro(st.tipo === 'ajuste' ? 'Quantidade diferente de zero.' : 'Quantidade maior que zero.');
      const m = { tipo: st.tipo, estoque_item_id: st.item, quantidade: q, responsavel: val('#m-resp').trim() || null,
        data: paraIso(val('#m-data')), observacao: val('#m-obs').trim() || null };
      const de = lugar(val('#m-de')), para = lugar(val('#m-para'));
      if (['saida', 'retorno', 'manutencao', 'perda', 'transferencia'].includes(st.tipo) && !de) return erro('Não há de onde tirar: confira o item.');
      if (['retorno', 'retorno_manutencao', 'entrada', 'transferencia', 'ajuste'].includes(st.tipo) && !para) return erro('Escolha o depósito.');
      if (de?.deposito) { m.de_deposito_id = de.deposito; m.origem = 'deposito'; }
      if (de && 'evento' in de) { m.evento_id = de.evento; m.origem = 'evento'; }
      if (de?.manutencao) m.origem = 'manutencao';
      if (para?.deposito) m.para_deposito_id = para.deposito;
      if (st.tipo === 'saida') {
        const ev = lugar(val('#m-ev')); m.evento_id = ev?.evento ?? null; m.volta_prevista = val('#m-volta') || null;
        // passar do disponível (pegar o que está reservado para outro evento) só avisa
        if (q > dispDep(de.deposito) && q <= noDep(de.deposito) && !st.confirmado) {
          $('#m-aviso').textContent = `Só ${numBr(dispDep(de.deposito))} disponível em ${depNome(de.deposito)}: o resto está reservado para uma lista de frete. Clique de novo para registrar mesmo assim.`;
          $('#m-aviso').hidden = false; st.confirmado = true; btn.textContent = 'Registrar mesmo assim'; return;
        }
      }
      if (st.tipo === 'transferencia' && m.de_deposito_id === m.para_deposito_id) return erro('Escolha depósitos diferentes.');
      btn.disabled = true;
      try { await gravarMovimentos([m]); fechar(true); } catch (e) { erro(e.message); btn.disabled = false; }
    });
    desenhar();
  });
}
