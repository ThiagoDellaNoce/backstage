// Controle geral → Bugs: erros que aconteceram no sistema, agrupados (migration 33).
// Vêm do app (js/captura-bugs.js) e do servidor (agente "Vigia de bugs", que lê os logs do Supabase e avisa o Della no Claude).
// Só o planejamento vê. Resolver / Ignorar / Reabrir passam por fn_bug_status().
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { esc, quandoFoi, quandoCompleto } from './util.js';

const usuario = await exigirLogin();
const main = montarLayout(usuario, 'bugs');
const ok = (r) => { if (r.error) throw r.error; return r.data; };

const ORIGEM = { app: 'App', banco: 'Banco', funcao: 'Função', login: 'Login' };
const SITUACAO = { aberto: 'Abertos', resolvido: 'Resolvidos', ignorado: 'Ignorados', todos: 'Todos' };

let bugs = [];
let nomes = new Map();
let filtro = { situacao: 'aberto', origem: '', busca: '' };
let aviso = null;
const abertos = new Set();   // detalhes expandidos (continuam abertos ao redesenhar)

async function carregar() {
  const [b, u] = await Promise.all([
    supabase.from('bugs').select('*').order('ultimo_em', { ascending: false }).limit(500),
    supabase.from('usuarios').select('id, nome'),
  ]);
  bugs = ok(b);
  nomes = new Map(ok(u).map((x) => [x.id, x.nome]));
}

const diasAtras = (n) => Date.now() - n * 864e5;
const reap = (n) => (n === 0 ? 'nenhum reapareceu' : n === 1 ? '1 reapareceu' : `${n} reapareceram`);

function kpis() {
  const ab = bugs.filter((b) => b.status === 'aberto');
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const novosHoje = bugs.filter((b) => new Date(b.primeiro_em) >= hoje).length;
  const semana = bugs.filter((b) => new Date(b.ultimo_em) >= diasAtras(7)).reduce((s, b) => s + b.ocorrencias, 0);
  const resolv = bugs.filter((b) => b.status === 'resolvido' && b.decidido_em && new Date(b.decidido_em) >= diasAtras(30)).length;
  const k = (t, v, s) => `<div class="box kpi"><span class="muted">${t}</span><b>${v}</b><span class="muted">${s}</span></div>`;
  return `<div class="kpis">
    ${k('Abertos', ab.length, ab.length ? reap(ab.filter((b) => b.reapareceu).length) : 'nenhum erro pendente')}
    ${k('Novos hoje', novosHoje, 'erros que apareceram hoje')}
    ${k('Ocorrências', semana, 'nos últimos 7 dias')}
    ${k('Resolvidos', resolv, 'nos últimos 30 dias')}
  </div>`;
}

function visiveis() {
  const q = filtro.busca.toLowerCase();
  return bugs.filter((b) => (filtro.situacao === 'todos' || b.status === filtro.situacao)
    && (!filtro.origem || b.origem === filtro.origem)
    && (!q || `${b.mensagem} ${b.pagina || ''} ${b.detalhe || ''}`.toLowerCase().includes(q)));
}

function detalheBonito(txt) {
  if (!txt) return '';
  try { return JSON.stringify(JSON.parse(txt), null, 2); } catch { return txt; }
}

function cartao(b) {
  const tagSit = b.status === 'resolvido' ? '<span class="tag ok">Resolvido</span>'
    : b.status === 'ignorado' ? '<span class="tag">Ignorado</span>' : '<span class="tag bad">Aberto</span>';
  const novo = b.status === 'aberto' && new Date(b.primeiro_em) >= diasAtras(1) ? '<span class="tag warn">Novo</span>' : '';
  const voltou = b.reapareceu ? '<span class="tag warn" title="Já tinha sido resolvido e voltou a acontecer">Reapareceu</span>' : '';
  const pessoas = b.pessoas.map((id) => nomes.get(id) || 'alguém').join(', ');
  const acoes = b.status === 'aberto'
    ? '<button type="button" class="btn btn-sm btn-primary" data-status="resolvido">Resolvido</button> <button type="button" class="btn btn-sm btn-ghost" data-status="ignorado">Ignorar</button>'
    : '<button type="button" class="btn btn-sm btn-ghost" data-status="aberto">Reabrir</button>';
  const ctx = Object.entries(b.contexto || {}).filter(([, v]) => v != null && v !== '');
  return `<article class="box bug${b.status === 'aberto' ? ' bug-aberto' : ''}" data-id="${b.id}">
    <div class="bug-topo">
      <span class="tag info">${esc(ORIGEM[b.origem] || b.origem)}</span>${tagSit}${novo}${voltou}
      <span class="bug-vezes" title="Ocorrências">${b.ocorrencias}×</span>
    </div>
    <div class="bug-msg">${esc(b.mensagem)}</div>
    <div class="muted bug-meta">
      ${b.pagina ? `<span>Tela: <code>${esc(b.pagina)}</code></span>` : ''}
      <span title="${esc(quandoCompleto(b.ultimo_em))}">Último: ${esc(quandoFoi(b.ultimo_em))}</span>
      <span title="${esc(quandoCompleto(b.primeiro_em))}">Primeiro: ${esc(quandoFoi(b.primeiro_em))}</span>
      ${pessoas ? `<span>Com: ${esc(pessoas)}</span>` : ''}
    </div>
    ${b.nota || b.decidido_em ? `<div class="muted bug-nota">${b.decidido_em ? `${b.status === 'aberto' ? 'Reaberto' : SITUACAO[b.status].replace(/s$/, '')} por ${esc(nomes.get(b.decidido_por) || '—')} em ${esc(quandoCompleto(b.decidido_em))}` : ''}${b.nota ? ` · ${esc(b.nota)}` : ''}</div>` : ''}
    <details${abertos.has(b.id) ? ' open' : ''}><summary>Detalhes técnicos</summary>
      ${b.detalhe ? `<pre class="bug-pre">${esc(detalheBonito(b.detalhe))}</pre>` : '<div class="muted">Sem detalhes.</div>'}
      ${ctx.length ? `<div class="muted bug-ctx">${ctx.map(([k, v]) => `<span><b>${esc(k)}:</b> ${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</span>`).join('')}</div>` : ''}
    </details>
    <div class="bug-acoes">${acoes}</div>
  </article>`;
}

function desenhar() {
  const lista = visiveis();
  const conta = (s) => (s === 'todos' ? bugs.length : bugs.filter((b) => b.status === s).length);
  main.innerHTML = `
    <div class="cabecalho">
      <div><h1>Bugs</h1><div class="muted">Erros que aconteceram no Backstage, no app e no servidor. O mesmo erro na mesma tela aparece uma vez só, com o número de vezes. O agente Vigia de bugs avisa no Claude quando surge um novo. Só o planejamento vê esta tela.</div></div>
    </div>
    ${aviso ? `<div class="msg msg-${aviso[1]}" role="status">${esc(aviso[0])}</div>` : ''}
    ${kpis()}
    <div class="chips bug-chips" role="group" aria-label="Situação">
      ${Object.entries(SITUACAO).map(([v, n]) => `<button type="button" class="chip" data-sit="${v}" aria-pressed="${filtro.situacao === v}">${n} (${conta(v)})</button>`).join('')}
    </div>
    <div class="filtros bug-filtros">
      <input type="search" data-busca placeholder="Buscar na mensagem, tela ou detalhes" value="${esc(filtro.busca)}" aria-label="Buscar">
      <select data-origem aria-label="Origem"><option value="">Todas as origens</option>${Object.entries(ORIGEM).map(([v, n]) => `<option value="${v}"${filtro.origem === v ? ' selected' : ''}>${n}</option>`).join('')}</select>
    </div>
    <div class="bug-lista">
      ${lista.length ? lista.map(cartao).join('') : `<div class="box muted">${filtro.situacao === 'aberto' && !filtro.busca && !filtro.origem ? 'Nenhum bug aberto. 🎉' : 'Nada com esses filtros.'}</div>`}
    </div>`;
}

main.addEventListener('click', async (e) => {
  const chip = e.target.closest('[data-sit]');
  if (chip) { filtro.situacao = chip.dataset.sit; aviso = null; desenhar(); return; }
  const b = e.target.closest('[data-status]'); if (!b) return;
  const card = b.closest('[data-id]'); const id = Number(card.dataset.id);
  const status = b.dataset.status;
  const pergunta = { resolvido: 'O que foi feito? (opcional)', ignorado: 'Por que ignorar? (opcional; o erro continua sendo contado, sem aviso)', aberto: 'Por que reabrir? (opcional)' }[status];
  const nota = prompt(pergunta, '');
  if (nota === null) return;
  b.disabled = true;
  try {
    ok(await supabase.rpc('fn_bug_status', { p_id: id, p_status: status, p_nota: nota || null }));
    aviso = [{ resolvido: 'Bug marcado como resolvido. Se acontecer de novo, ele volta como "Reapareceu".', ignorado: 'Bug ignorado.', aberto: 'Bug reaberto.' }[status], 'info'];
    await carregar();
  } catch (err) {
    aviso = [`Não foi possível: ${err.message || err}`, 'erro'];
  }
  desenhar();
  const n = bugs.filter((x) => x.status === 'aberto').length;
  const link = document.querySelector('.side a[href="bugs.html"]');
  link?.querySelector('.conta')?.remove();
  if (link && n) link.insertAdjacentHTML('beforeend', `<span class="conta" title="${n} bug(s) aberto(s)">${n}</span>`);
});

main.addEventListener('toggle', (e) => {
  const card = e.target.closest?.('[data-id]'); if (!card || e.target.tagName !== 'DETAILS') return;
  const id = Number(card.dataset.id);
  if (e.target.open) abertos.add(id); else abertos.delete(id);
}, true);

main.addEventListener('input', (e) => {
  if (!e.target.matches('[data-busca]')) return;
  filtro.busca = e.target.value;
  const pos = e.target.selectionStart;
  desenhar();
  const campo = main.querySelector('[data-busca]'); campo.focus(); campo.setSelectionRange(pos, pos);
});
main.addEventListener('change', (e) => {
  if (e.target.matches('[data-origem]')) { filtro.origem = e.target.value; desenhar(); }
});

if (usuario.papel !== 'planejamento') {
  main.innerHTML = '<div class="msg msg-info">Bugs é só para o planejamento. <a href="painel.html">Voltar para o Painel</a></div>';
} else {
  try {
    await carregar();
    desenhar();
  } catch (e) {
    console.error(e);
    main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar os bugs. Se a migration 33 ainda não foi rodada no Supabase, rode e recarregue.</div>';
  }
}
