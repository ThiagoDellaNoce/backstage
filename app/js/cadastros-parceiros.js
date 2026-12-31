// Janelas de fornecedor e hotel (migration 35), usadas em Cadastros e no Detalhe do item. Quem grava é o `ctx` de cada tela.
// Todos veem nome e contato. CNPJ/CPF, PIX e banco: só gestor e planejamento. Produtores cadastram e editam; freelancer só consulta. Ninguém apaga: gestor e planejamento desativam.
import { esc } from './util.js';
import { abrirJanela } from './janela.js';
import { pode } from './permissoes.js';

/** Mensagem amigável para os erros mais comuns do banco. */
export function textoErro(e, oque) {
  if (e?.code === '23505') return `Já existe ${oque} com esse nome${oque === 'um hotel' ? ' nessa cidade' : ''}.`;
  if (e?.code === '42501' || /row-level security/i.test(e?.message || '')) return 'Você não tem permissão para isso.';
  return e?.message || 'Não foi possível salvar.';
}

// ------------------------------------------------------------------ janelas
const campo = (id, rot, v, extra = {}) => `<div class="campo${extra.largo ? ' largo' : ''}"${extra.pode ? ` data-pode="${extra.pode}"` : ''}><label for="${id}">${rot}${extra.obrig ? ' *' : ''}</label>
  ${extra.area ? `<textarea id="${id}" name="${extra.n}" rows="3"${extra.ro ? ' readonly' : ''} placeholder="${esc(extra.ph || '')}">${esc(v ?? '')}</textarea>`
    : `<input id="${id}" name="${extra.n}" value="${esc(v ?? '')}"${extra.tipo ? ` type="${extra.tipo}"` : ''}${extra.ro ? ' readonly' : ''} placeholder="${esc(extra.ph || '')}" autocomplete="off">`}
  ${extra.dica ? `<span class="dica">${extra.dica}</span>` : ''}</div>`;

/**
 * Janela de fornecedor. Devolve { fornecedor } (salvo), { desativado: true } ou null.
 * @param f   fornecedor ({..., categorias: [id]}) ou null para novo
 * @param ctx { admin (pode editar), categorias: [{id, nome}], nomePadrao, categoriasPadrao: [id], salvar: async (campos, categorias, id?) => fornecedor, desativar: async (id) => void }
 */
export function janelaFornecedor(f, ctx) {
  const editar = !!f, ro = !ctx.admin;
  const titulo = ro ? 'Fornecedor' : editar ? 'Editar fornecedor' : 'Novo fornecedor';
  return abrirJanela({
    titulo,
    rodape: ro ? '<button type="button" class="btn btn-ghost" data-nao>Fechar</button>'
      : `${editar && f.ativo ? '<button type="button" class="btn btn-ghost" data-pode="parceiro.dados" data-desativar style="margin-right:auto;color:var(--danger)">Desativar</button>' : ''}<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${editar ? 'Salvar' : 'Cadastrar'}</button>`,
  }, (corpo, fechar, dlg) => {
    const cats = new Set(editar ? f.categorias : (ctx.categoriasPadrao || []));
    const o = (k) => (editar ? f[k] : '');
    corpo.innerHTML = `${editar ? '' : '<p class="muted" style="margin-top:0">Se a planilha de algum evento já tem esse nome digitado, os itens são ligados ao cadastro sozinhos.</p>'}
      ${editar && !f.ativo ? '<div class="msg msg-info" style="margin:0 0 12px">Desativado: não aparece nas sugestões da planilha. Continua ligado aos itens onde já estava.</div>' : ''}
      <div class="form-grid">
        ${campo('f-nome', 'Nome', editar ? f.nome : ctx.nomePadrao, { n: 'nome', largo: true, obrig: true, ro, ph: 'Como aparece na planilha. Ex.: BL Estruturas',
          dica: editar && !ro ? 'Trocar o nome liga também os itens da planilha digitados com o nome novo.' : '' })}
        ${campo('f-doc', 'CNPJ ou CPF', o('cnpj'), { n: 'cnpj', ro, pode: 'parceiro.dados', ph: '00.000.000/0000-00' })}
        ${campo('f-cidade', 'Cidade', o('cidade'), { n: 'cidade', ro, ph: 'Ex.: Uberaba' })}
        ${campo('f-contato', 'Contato', o('contato'), { n: 'contato', ro, ph: 'Pessoa de contato' })}
        ${campo('f-tel', 'Telefone', o('telefone'), { n: 'telefone', ro, tipo: 'tel', ph: '(34) 9 0000-0000' })}
        ${campo('f-email', 'E-mail', o('email'), { n: 'email', ro, tipo: 'email', ph: 'nome@empresa.com.br' })}
        ${campo('f-pix', 'PIX', o('pix'), { n: 'pix', ro, pode: 'parceiro.dados', ph: 'Chave PIX' })}
        <div class="campo largo"><span class="rotulo-campo">Categorias que atende</span>
          <div class="chips" id="f-cats">${ctx.categorias.map((c) => `<button type="button" class="chip" data-cat="${c.id}" aria-pressed="${cats.has(c.id)}"${ro ? ' disabled' : ''}>${esc(c.nome)}</button>`).join('')}</div>
          <span class="dica">Categorias do catálogo. Pode marcar várias.</span></div>
        ${campo('f-banco', 'Dados bancários', o('dados_bancarios'), { n: 'dados_bancarios', pode: 'parceiro.dados', largo: true, area: true, ro, ph: 'Banco, agência, conta, titular' })}
        ${campo('f-obs', 'Observações', o('observacao'), { n: 'observacao', largo: true, area: true, ro })}
      </div><div class="msg msg-erro" id="f-erro" role="alert" hidden></div>`;
    const err = corpo.querySelector('#f-erro');
    const falha = (t) => { err.textContent = t; err.hidden = false; };
    dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
    if (ro) return;
    corpo.querySelector('#f-cats').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      const id = Number(b.dataset.cat);
      if (cats.has(id)) cats.delete(id); else cats.add(id);
      b.setAttribute('aria-pressed', String(cats.has(id)));
    });
    dlg.querySelector('[data-desativar]')?.addEventListener('click', async () => {
      if (!confirm(`Desativar "${f.nome}"?\n\nEle some das sugestões da planilha, mas continua ligado aos itens onde já está. Dá para reativar depois.`)) return;
      try { await ctx.desativar(f.id); fechar({ desativado: true }); } catch (e) { console.error(e); falha(textoErro(e, 'um fornecedor')); }
    });
    dlg.querySelector('[data-sim]').addEventListener('click', async (ev) => {
      const v = (n) => corpo.querySelector(`[name="${n}"]`).value.trim() || null;
      if (!v('nome')) return falha('Dê um nome ao fornecedor.');
      const campos = { nome: v('nome'), cnpj: v('cnpj'), cidade: v('cidade'), contato: v('contato'), telefone: v('telefone'), email: v('email'),
        pix: v('pix'), dados_bancarios: v('dados_bancarios'), observacao: v('observacao') };
      if (!pode('parceiro.dados')) for (const k of ['cnpj', 'pix', 'dados_bancarios']) delete campos[k];   // quem não vê não grava
      const b = ev.currentTarget; b.disabled = true; err.hidden = true;
      try { fechar({ fornecedor: await ctx.salvar(campos, [...cats], editar ? f.id : null) }); }
      catch (e) { console.error(e); b.disabled = false; falha(textoErro(e, 'um fornecedor')); }
    });
  });
}

/**
 * Janela de hotel. Devolve { hotel }, { desativado: true } ou null.
 * @param ctx { admin (pode editar), salvar: async (campos, id?) => hotel, desativar: async (id) => void }
 */
export function janelaHotel(h, ctx) {
  const editar = !!h, ro = !ctx.admin;
  return abrirJanela({
    titulo: ro ? 'Hotel' : editar ? 'Editar hotel' : 'Novo hotel',
    rodape: ro ? '<button type="button" class="btn btn-ghost" data-nao>Fechar</button>'
      : `${editar && h.ativo ? '<button type="button" class="btn btn-ghost" data-pode="parceiro.dados" data-desativar style="margin-right:auto;color:var(--danger)">Desativar</button>' : ''}<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${editar ? 'Salvar' : 'Cadastrar'}</button>`,
  }, (corpo, fechar, dlg) => {
    const o = (k) => (editar ? h[k] : '');
    corpo.innerHTML = `${editar && !h.ativo ? '<div class="msg msg-info" style="margin:0 0 12px">Desativado: não aparece na escolha de hotel do Artístico. As hospedagens que já usam continuam.</div>' : ''}
      <div class="form-grid">
        ${campo('h-nome', 'Nome', o('nome'), { n: 'nome', obrig: true, ro, ph: 'Ex.: Hotel Centro' })}
        ${campo('h-cidade', 'Cidade', o('cidade'), { n: 'cidade', ro, ph: 'Ex.: Uberaba' })}
        ${campo('h-end', 'Endereço', o('endereco'), { n: 'endereco', largo: true, ro, ph: 'Rua, número, bairro' })}
        ${campo('h-contato', 'Contato', o('contato'), { n: 'contato', ro, ph: 'Pessoa de contato (reservas)' })}
        ${campo('h-tel', 'Telefone', o('telefone'), { n: 'telefone', ro, tipo: 'tel', ph: '(34) 3000-0000' })}
        ${campo('h-email', 'E-mail', o('email'), { n: 'email', largo: true, ro, tipo: 'email', ph: 'reservas@hotel.com.br' })}
        ${campo('h-obs', 'Observações', o('observacao'), { n: 'observacao', largo: true, area: true, ro, ph: 'Ex.: estacionamento para van, café às 6h' })}
      </div><div class="msg msg-erro" id="h-erro" role="alert" hidden></div>`;
    const err = corpo.querySelector('#h-erro');
    const falha = (t) => { err.textContent = t; err.hidden = false; };
    dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
    if (ro) return;
    dlg.querySelector('[data-desativar]')?.addEventListener('click', async () => {
      if (!confirm(`Desativar "${h.nome}"?\n\nEle some da escolha de hotel no Artístico. As hospedagens que já usam continuam. Dá para reativar depois.`)) return;
      try { await ctx.desativar(h.id); fechar({ desativado: true }); } catch (e) { console.error(e); falha(textoErro(e, 'um hotel')); }
    });
    dlg.querySelector('[data-sim]').addEventListener('click', async (ev) => {
      const v = (n) => corpo.querySelector(`[name="${n}"]`).value.trim() || null;
      if (!v('nome')) return falha('Dê um nome ao hotel.');
      const campos = { nome: v('nome'), cidade: v('cidade'), endereco: v('endereco'), contato: v('contato'), telefone: v('telefone'), email: v('email'), observacao: v('observacao') };
      const b = ev.currentTarget; b.disabled = true; err.hidden = true;
      try { fechar({ hotel: await ctx.salvar(campos, editar ? h.id : null) }); }
      catch (e) { console.error(e); b.disabled = false; falha(textoErro(e, 'um hotel')); }
    });
  });
}
