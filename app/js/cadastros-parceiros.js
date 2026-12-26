// Cadastros · Fornecedores e Hotéis (migration 35): lista, busca, filtros, novo, editar, desativar/reativar (sem acesso direto ao banco).
// Todos veem nome e contato. CNPJ/CPF, PIX e banco: só gestor e planejamento. Produtores cadastram e editam; freelancer só consulta. Ninguém apaga: gestor e planejamento desativam.
import { esc } from './util.js';
import { abrirJanela } from './janela.js';
import { pode } from './permissoes.js';

export const ABAS_CADASTROS = [['catalogo', 'Catálogo de itens'], ['fornecedores', 'Fornecedores'], ['hoteis', 'Hotéis'], ['usuarios', 'Usuários']];

/** Abas da tela Cadastros (Usuários ainda em breve). */
export function htmlAbasCadastros(ativa) {
  return `<nav class="abas" aria-label="Cadastros">${ABAS_CADASTROS.map(([k, n]) => (k === 'usuarios'
    ? `<span class="item-off" aria-disabled="true" title="${n}: em breve">${n}<span class="breve">em breve</span></span>`
    : `<a href="cadastros.html${k === 'catalogo' ? '' : `?aba=${k}`}"${k === ativa ? ' class="on" aria-current="page"' : ''}>${n}</a>`)).join('')}</nav>`;
}

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const linhas = (...xs) => xs.filter(Boolean).map((x) => `<div>${x}</div>`).join('') || '<span class="muted">—</span>';
const link = (tipo, v) => (v ? `<a href="${tipo}:${esc(tipo === 'tel' ? v.replace(/[^\d+]/g, '') : v)}">${esc(v)}</a>` : '');

/** Mensagem amigável para os erros mais comuns do banco. */
function textoErro(e, oque) {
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

// ------------------------------------------------------------------ telas
function cabecalho(admin, botao) {
  return `<div class="cabecalho">
      <div><h1>Cadastros</h1><div class="muted">Dados da empresa usados em todos os eventos.</div></div>
      ${admin ? `<button type="button" class="btn btn-primary" id="novo">${botao}</button>` : ''}
    </div>`;
}

/**
 * Aba Fornecedores.
 * @param dados { categorias, fornecedores: [{..., categorias: [id]}], uso: Map(id → {itens, eventos}) }
 * @param banco { salvarFornecedor, ativoFornecedor, ligados: async (id) => n }
 */
export function desenharFornecedores(main, usuario, dados, banco) {
  const editar = pode('parceiro.editar'), admin = !!usuario.admin;   // editar: produtores também · admin: ver dados, desativar
  const filtro = { q: '', cat: '', ver: 'ativos' };
  const nomeCat = new Map(dados.categorias.map((c) => [c.id, c.nome]));
  main.innerHTML = `${cabecalho(editar, '+ Novo fornecedor')}
    ${htmlAbasCadastros('fornecedores')}
    <div id="aviso" class="msg" role="status" hidden></div>
    <div class="filtros">
      <input id="busca" type="search" placeholder="Buscar: nome, cidade, contato…" aria-label="Buscar fornecedor">
      <select id="ver" aria-label="Mostrar"><option value="ativos">Ativos</option><option value="inativos">Desativados</option><option value="todos">Todos</option></select>
    </div>
    <div class="chips" id="cats"></div>
    <section class="box" style="padding:8px"><div class="tw" id="lista"></div></section>
    <div class="muted" style="font-size:12px;line-height:1.6">
      Nome igual ao digitado na planilha (sem diferenciar maiúsculas) liga o item ao cadastro sozinho; sem cadastro, a planilha mostra ⚠.
      Desativar tira das sugestões, mas o fornecedor continua ligado aos itens onde já está.${editar ? '' : '<br>Só produtores e gestão cadastram e editam.'}
    </div>`;
  const $ = (s) => main.querySelector(s);
  const aviso = $('#aviso');
  const mostrar = (t, tipo = 'info') => { aviso.className = `msg msg-${tipo}`; aviso.textContent = t; aviso.hidden = false; };

  function desenharCats() {
    $('#cats').innerHTML = `<button type="button" class="chip" data-cat="" aria-pressed="${!filtro.cat}">Todas</button>` +
      dados.categorias.map((c) => `<button type="button" class="chip" data-cat="${c.id}" aria-pressed="${String(filtro.cat) === String(c.id)}">${esc(c.nome)}</button>`).join('');
  }
  function desenharLista() {
    const t = semAcento(filtro.q.trim());
    const lista = dados.fornecedores.filter((f) => (filtro.ver === 'todos' || (filtro.ver === 'ativos' ? f.ativo : !f.ativo))
      && (!filtro.cat || f.categorias.includes(Number(filtro.cat)))
      && (!t || semAcento([f.nome, f.cidade, f.contato, f.cnpj, f.email, f.telefone].join(' ')).includes(t)))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    $('#lista').innerHTML = lista.length ? `<table class="cartoes-movel tab-cad">
      <thead><tr><th>Fornecedor</th><th>Categorias</th><th>Contato</th><th data-pode="parceiro.dados">CNPJ / CPF</th><th data-pode="parceiro.dados">PIX</th><th>Usado em</th><th></th></tr></thead>
      <tbody>${lista.map((f) => {
        const u = dados.uso.get(f.id);
        return `<tr data-id="${f.id}"${f.ativo ? '' : ' class="fora"'}>
          <td><b>${esc(f.nome)}</b>${f.ativo ? '' : ' <span class="tag">Desativado</span>'}${f.cidade ? `<div class="muted">${esc(f.cidade)}</div>` : ''}</td>
          <td>${f.categorias.length ? f.categorias.map((c) => `<span class="tag">${esc(nomeCat.get(c) || '?')}</span>`).join(' ') : '<span class="muted">—</span>'}</td>
          <td class="cad-contato">${linhas(esc(f.contato || ''), link('tel', f.telefone), link('mailto', f.email))}</td>
          <td data-pode="parceiro.dados">${esc(f.cnpj || '—')}</td>
          <td data-pode="parceiro.dados">${esc(f.pix || '—')}</td>
          <td>${u ? `${plural(u.itens, 'item', 'itens')} · ${plural(u.eventos, 'evento', 'eventos')}` : '<span class="muted">nenhum</span>'}</td>
          <td style="text-align:right;white-space:nowrap">${editar && (admin || f.ativo) ? (f.ativo ? `<button type="button" class="btn-link" data-editar="${f.id}">✎ Editar</button>`
            : `<button type="button" class="btn-link" data-editar="${f.id}">Ver</button> · <button type="button" class="btn-link" data-reativar="${f.id}">Reativar</button>`)
            : `<button type="button" class="btn-link" data-editar="${f.id}">Ver</button>`}</td>
        </tr>`;
      }).join('')}</tbody></table>
      <div class="muted" style="font-size:12px;padding:8px">${plural(lista.length, 'fornecedor', 'fornecedores')}</div>`
      : `<div class="vazio" style="padding:12px">${dados.fornecedores.length ? 'Nenhum fornecedor com esses filtros.' : 'Nenhum fornecedor cadastrado ainda.'}</div>`;
  }

  const ctx = (f) => ({ admin: editar && (admin || !f || f.ativo), categorias: dados.categorias, salvar: banco.salvarFornecedor, desativar: (id) => banco.ativoFornecedor(id, false) });
  async function abrir(f) {
    const r = await janelaFornecedor(f, { ...ctx(f), nomePadrao: filtro.q.trim() });
    if (!r) return;
    if (r.desativado) { f.ativo = false; mostrar(`"${f.nome}" desativado.`); }
    else {
      const i = dados.fornecedores.findIndex((x) => x.id === r.fornecedor.id);
      if (i >= 0) dados.fornecedores[i] = r.fornecedor; else dados.fornecedores.push(r.fornecedor);
      const n = await banco.ligados(r.fornecedor.id).catch(() => 0);
      if (n) dados.uso.set(r.fornecedor.id, { ...(dados.uso.get(r.fornecedor.id) || { eventos: 1 }), itens: n });
      mostrar(`"${r.fornecedor.nome}" ${f ? 'salvo' : 'cadastrado'}.${n && !f ? ` ${plural(n, 'item da planilha foi ligado', 'itens da planilha foram ligados')} a ele.` : ''}`);
    }
    desenharLista();
  }

  $('#cats').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; filtro.cat = b.dataset.cat; desenharCats(); desenharLista(); });
  $('#busca').addEventListener('input', (e) => { filtro.q = e.target.value; desenharLista(); });
  $('#ver').addEventListener('change', (e) => { filtro.ver = e.target.value; desenharLista(); });
  $('#novo')?.addEventListener('click', () => abrir(null));
  $('#lista').addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-editar]'), re = e.target.closest('[data-reativar]');
    if (ed) abrir(dados.fornecedores.find((x) => x.id === Number(ed.dataset.editar)));
    else if (re) {
      const f = dados.fornecedores.find((x) => x.id === Number(re.dataset.reativar));
      try { await banco.ativoFornecedor(f.id, true); f.ativo = true; mostrar(`"${f.nome}" reativado.`); desenharLista(); }
      catch (err) { console.error(err); mostrar(textoErro(err, 'um fornecedor'), 'erro'); }
    }
  });
  desenharCats(); desenharLista();
}

/**
 * Aba Hotéis.
 * @param dados { hoteis, uso: Map(id → {hospedagens, eventos}) }
 * @param banco { salvarHotel, ativoHotel }
 */
export function desenharHoteis(main, usuario, dados, banco) {
  const editar = pode('parceiro.editar'), admin = !!usuario.admin;   // editar: produtores também · admin: ver dados, desativar
  const filtro = { q: '', ver: 'ativos' };
  main.innerHTML = `${cabecalho(editar, '+ Novo hotel')}
    ${htmlAbasCadastros('hoteis')}
    <div id="aviso" class="msg" role="status" hidden></div>
    <div class="filtros">
      <input id="busca" type="search" placeholder="Buscar: nome, cidade, contato…" aria-label="Buscar hotel">
      <select id="ver" aria-label="Mostrar"><option value="ativos">Ativos</option><option value="inativos">Desativados</option><option value="todos">Todos</option></select>
    </div>
    <section class="box" style="padding:8px"><div class="tw" id="lista"></div></section>
    <div class="muted" style="font-size:12px;line-height:1.6">
      Os hotéis aparecem na hospedagem do Artístico. Desativar tira da escolha, mas as hospedagens que já usam continuam.${editar ? '' : '<br>Só produtores e gestão cadastram e editam.'}
    </div>`;
  const $ = (s) => main.querySelector(s);
  const aviso = $('#aviso');
  const mostrar = (t, tipo = 'info') => { aviso.className = `msg msg-${tipo}`; aviso.textContent = t; aviso.hidden = false; };

  function desenharLista() {
    const t = semAcento(filtro.q.trim());
    const lista = dados.hoteis.filter((h) => (filtro.ver === 'todos' || (filtro.ver === 'ativos' ? h.ativo : !h.ativo))
      && (!t || semAcento([h.nome, h.cidade, h.contato, h.endereco, h.email].join(' ')).includes(t)))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    $('#lista').innerHTML = lista.length ? `<table class="cartoes-movel tab-cad">
      <thead><tr><th>Hotel</th><th>Endereço</th><th>Contato</th><th>Observações</th><th>Usado em</th><th></th></tr></thead>
      <tbody>${lista.map((h) => {
        const u = dados.uso.get(h.id);
        return `<tr data-id="${h.id}"${h.ativo ? '' : ' class="fora"'}>
          <td><b>${esc(h.nome)}</b>${h.ativo ? '' : ' <span class="tag">Desativado</span>'}${h.cidade ? `<div class="muted">${esc(h.cidade)}</div>` : ''}</td>
          <td>${esc(h.endereco || '—')}</td>
          <td class="cad-contato">${linhas(esc(h.contato || ''), link('tel', h.telefone), link('mailto', h.email))}</td>
          <td class="cad-obs">${esc(h.observacao || '—')}</td>
          <td>${u ? `${plural(u.hospedagens, 'hospedagem', 'hospedagens')} · ${plural(u.eventos, 'evento', 'eventos')}` : '<span class="muted">nenhum</span>'}</td>
          <td style="text-align:right;white-space:nowrap">${editar && (admin || h.ativo) ? (h.ativo ? `<button type="button" class="btn-link" data-editar="${h.id}">✎ Editar</button>`
            : `<button type="button" class="btn-link" data-editar="${h.id}">Ver</button> · <button type="button" class="btn-link" data-reativar="${h.id}">Reativar</button>`)
            : `<button type="button" class="btn-link" data-editar="${h.id}">Ver</button>`}</td>
        </tr>`;
      }).join('')}</tbody></table>
      <div class="muted" style="font-size:12px;padding:8px">${plural(lista.length, 'hotel', 'hotéis')}</div>`
      : `<div class="vazio" style="padding:12px">${dados.hoteis.length ? 'Nenhum hotel com esses filtros.' : 'Nenhum hotel cadastrado ainda.'}</div>`;
  }

  async function abrir(h) {
    const r = await janelaHotel(h, { admin: editar && (admin || !h || h.ativo), salvar: banco.salvarHotel, desativar: (id) => banco.ativoHotel(id, false) });
    if (!r) return;
    if (r.desativado) { h.ativo = false; mostrar(`"${h.nome}" desativado.`); }
    else {
      const i = dados.hoteis.findIndex((x) => x.id === r.hotel.id);
      if (i >= 0) dados.hoteis[i] = r.hotel; else dados.hoteis.push(r.hotel);
      mostrar(`"${r.hotel.nome}" ${h ? 'salvo' : 'cadastrado'}.`);
    }
    desenharLista();
  }

  $('#busca').addEventListener('input', (e) => { filtro.q = e.target.value; desenharLista(); });
  $('#ver').addEventListener('change', (e) => { filtro.ver = e.target.value; desenharLista(); });
  $('#novo')?.addEventListener('click', () => abrir(null));
  $('#lista').addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-editar]'), re = e.target.closest('[data-reativar]');
    if (ed) abrir(dados.hoteis.find((x) => x.id === Number(ed.dataset.editar)));
    else if (re) {
      const h = dados.hoteis.find((x) => x.id === Number(re.dataset.reativar));
      try { await banco.ativoHotel(h.id, true); h.ativo = true; mostrar(`"${h.nome}" reativado.`); desenharLista(); }
      catch (err) { console.error(err); mostrar(textoErro(err, 'um hotel'), 'erro'); }
    }
  });
  desenharLista();
}
