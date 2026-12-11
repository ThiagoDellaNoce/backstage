// Controle geral → Novos usuários: pedidos de acesso (login do Google da EXP sem cadastro) e usuários com acesso.
// Só o planejamento vê; aceitar, recusar e revogar passam pelas funções do banco (migration 24).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { esc, PAPEL } from './util.js';

const usuario = await exigirLogin();
const main = montarLayout(usuario, 'novos-usuarios');
const ok = (r) => { if (r.error) throw r.error; return r.data; };
const quando = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const PAPEIS = Object.entries(PAPEL);

let dados = null;
let aviso = null;

async function carregar() {
  const [ped, usu, acs] = await Promise.all([
    supabase.from('acesso_pedidos').select('*').order('pedido_em', { ascending: false }),
    supabase.from('usuarios').select('id, nome, email, papel, ativo, criado_em').order('nome'),
    supabase.from('usuario_acessos').select('usuario_id, ultimo_acesso, acessos'),
  ]);
  const ac = acs.error ? [] : acs.data;   // sem a migration 25: sem último acesso
  return { pedidos: ok(ped), usuarios: ok(usu), acessos: new Map(ac.map((a) => [a.usuario_id, a])) };
}

// "hoje 14:20", "ontem 09:10", "há 5 dias" (data e hora completas no title)
function acessoDe(id) {
  const a = dados.acessos.get(id);
  if (!a) return '<span class="muted">nunca registrado</span>';
  const d = new Date(a.ultimo_acesso), h = new Date(); h.setHours(0, 0, 0, 0);
  const dia = Math.round((h - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const txt = dia <= 0 ? `hoje ${hora}` : dia === 1 ? `ontem ${hora}` : dia < 30 ? `há ${dia} dias` : d.toLocaleDateString('pt-BR');
  return `<span title="${quando(a.ultimo_acesso)} · ${a.acessos} acesso(s) registrados"${dia >= 30 ? ' class="txt-warn"' : ''}>${txt}</span>`;
}

const nomeDe = (id) => dados.usuarios.find((u) => u.id === id)?.nome || '—';
const selPapel = (id, atual = '', extra = '') => `<select data-papel="${id}" aria-label="Papel"${extra}>
  ${atual ? '' : '<option value="">Escolha o papel…</option>'}${PAPEIS.map(([v, n]) => `<option value="${v}"${v === atual ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;

function desenhar() {
  const pend = dados.pedidos.filter((p) => p.status === 'pendente');
  const recus = dados.pedidos.filter((p) => p.status === 'recusado');
  const ativos = dados.usuarios.filter((u) => u.ativo);
  const revog = dados.usuarios.filter((u) => !u.ativo);
  const caixa = (titulo, n, corpo, vazio) => `<section class="box nu-box"><h2>${titulo} <span class="muted">(${n})</span></h2>
    ${n ? corpo : `<div class="muted">${vazio}</div>`}</section>`;

  main.innerHTML = `
    <div class="cabecalho">
      <div><h1>Novos usuários</h1><div class="muted">Quem entra com o Google da EXP e ainda não tem acesso aparece aqui. Escolha o papel e aceite, ou recuse. Só o planejamento vê esta tela.</div></div>
    </div>
    ${aviso ? `<div class="msg msg-${aviso[1]}" role="status">${esc(aviso[0])}</div>` : ''}
    ${caixa('Esperando liberação', pend.length, `<table class="nu-tabela cartoes-movel"><thead><tr><th>Nome</th><th>E-mail</th><th>Pediu em</th><th>Último login</th><th>Papel</th><th></th></tr></thead><tbody>
      ${pend.map((p) => `<tr data-id="${p.id}">
        <td><input data-nome value="${esc(p.nome || '')}" placeholder="${esc(p.email.split('@')[0])}" aria-label="Nome"></td>
        <td>${esc(p.email)}</td><td>${quando(p.pedido_em)}</td>
        <td>${quando(p.ultimo_login)}${p.tentativas > 1 ? ` <span class="muted">· ${p.tentativas} tentativas</span>` : ''}</td>
        <td>${selPapel(p.id)}</td>
        <td class="nu-acoes"><button type="button" class="btn btn-primary" data-aceitar>Aceitar</button> <button type="button" class="btn" data-recusar>Recusar</button></td></tr>`).join('')}
      </tbody></table>`, 'Nenhum pedido esperando.')}
    ${caixa('Usuários com acesso', ativos.length, `<table class="nu-tabela cartoes-movel"><thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Último acesso</th><th>Desde</th><th></th></tr></thead><tbody>
      ${ativos.map((u) => `<tr data-id="${u.id}">
        <td><b>${esc(u.nome)}</b>${u.id === usuario.id ? ' <span class="muted">(você)</span>' : ''}</td><td>${esc(u.email)}</td>
        <td>${u.id === usuario.id ? esc(PAPEL[u.papel] || u.papel) : selPapel(u.id, u.papel, ' data-trocar')}</td>
        <td>${acessoDe(u.id)}</td>
        <td>${quando(u.criado_em)}</td>
        <td class="nu-acoes">${u.id === usuario.id ? '' : '<button type="button" class="btn nu-revogar" data-revogar>Revogar acesso</button>'}</td></tr>`).join('')}
      </tbody></table>`, 'Ninguém.')}
    ${caixa('Acesso revogado', revog.length, `<table class="nu-tabela cartoes-movel"><thead><tr><th>Nome</th><th>E-mail</th><th>Último acesso</th><th>Papel ao voltar</th><th></th></tr></thead><tbody>
      ${revog.map((u) => `<tr data-id="${u.id}"><td>${esc(u.nome)}</td><td>${esc(u.email)}</td><td>${acessoDe(u.id)}</td><td>${selPapel(u.id, u.papel)}</td>
        <td class="nu-acoes"><button type="button" class="btn" data-aceitar>Devolver acesso</button></td></tr>`).join('')}
      </tbody></table>`, 'Ninguém com acesso revogado.')}
    ${caixa('Recusados', recus.length, `<table class="nu-tabela cartoes-movel"><thead><tr><th>Nome</th><th>E-mail</th><th>Recusado em</th><th>Papel</th><th></th></tr></thead><tbody>
      ${recus.map((p) => `<tr data-id="${p.id}"><td>${esc(p.nome || '—')}</td><td>${esc(p.email)}</td>
        <td>${quando(p.decidido_em)} <span class="muted">por ${esc(nomeDe(p.decidido_por))}</span>${p.ultimo_login > p.decidido_em ? ` <span class="txt-warn">· tentou de novo em ${quando(p.ultimo_login)}</span>` : ''}</td>
        <td>${selPapel(p.id)}</td>
        <td class="nu-acoes"><button type="button" class="btn" data-aceitar>Aceitar</button></td></tr>`).join('')}
      </tbody></table>`, 'Ninguém recusado.')}
    <div class="muted" style="font-size:13px">Revogar não apaga nada: a pessoa só deixa de entrar e o que ela fez continua no sistema e no Histórico. Tudo o que muda aqui fica registrado no Histórico.</div>`;
}

async function agir(botao, fn, texto) {
  botao.disabled = true;
  try { await fn(); aviso = [texto, 'ok']; } catch (e) { console.error(e); aviso = [`Não foi possível: ${e.message || e}`, 'erro']; }
  dados = await carregar();
  desenhar();
  // selo do menu acompanha os pedidos pendentes
  const n = dados.pedidos.filter((p) => p.status === 'pendente').length;
  const link = document.querySelector('.side a[href="novos-usuarios.html"]');
  link?.querySelector('.conta')?.remove();
  if (link && n) link.insertAdjacentHTML('beforeend', `<span class="conta" title="${n} pedido(s) de acesso">${n}</span>`);
}

main.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const tr = b.closest('tr'); const id = tr?.dataset.id; if (!id) return;
  const papel = tr.querySelector('[data-papel]')?.value;
  const nome = tr.querySelector('[data-nome]')?.value.trim() || null;
  const quem = nome || tr.children[0].textContent.trim();
  if (b.hasAttribute('data-aceitar')) {
    if (!papel) { aviso = ['Escolha o papel antes de aceitar.', 'erro']; desenhar(); return; }
    agir(b, async () => ok(await supabase.rpc('fn_aceitar_acesso', { p_usuario: id, p_papel: papel, p_nome: nome })),
      `${quem}: acesso liberado como ${PAPEL[papel]}. Na próxima vez que entrar, já usa o Backstage.`);
  } else if (b.hasAttribute('data-recusar')) {
    if (!confirm(`Recusar o acesso de ${quem}?`)) return;
    agir(b, async () => ok(await supabase.rpc('fn_recusar_acesso', { p_usuario: id })), `${quem}: acesso recusado.`);
  } else if (b.hasAttribute('data-revogar')) {
    if (!confirm(`Revogar o acesso de ${quem}?\n\nA pessoa deixa de entrar no Backstage. Nada do que ela fez é apagado e o acesso pode ser devolvido depois.`)) return;
    agir(b, async () => ok(await supabase.rpc('fn_revogar_acesso', { p_usuario: id })), `${quem}: acesso revogado.`);
  }
});

main.addEventListener('change', (e) => {
  const s = e.target.closest('[data-trocar]'); if (!s) return;
  const tr = s.closest('tr'); const quem = tr.children[0].querySelector('b').textContent;
  agir(s, async () => ok(await supabase.rpc('fn_aceitar_acesso', { p_usuario: tr.dataset.id, p_papel: s.value, p_nome: null })),
    `${quem}: papel trocado para ${PAPEL[s.value]}.`);
});

if (usuario.papel !== 'planejamento') {
  main.innerHTML = '<div class="msg msg-info">Novos usuários é só para o planejamento. <a href="painel.html">Voltar para o Painel</a></div>';
} else {
  try {
    dados = await carregar();
    desenhar();
  } catch (e) {
    console.error(e);
    main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar os usuários. Se a migration 24 ainda não foi rodada no Supabase, rode e recarregue.</div>';
  }
}
