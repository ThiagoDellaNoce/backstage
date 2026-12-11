// Folha A4 "Controle de estoque" para o depósito: frete-folha.html?id= (pré-preenchida com a lista de frete) ou sem id (em branco).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { esc, numBr, dataCurta } from './util.js';
import { paginasFolha } from './estoque-regras.js';

await exigirLogin();
const id = Number(new URLSearchParams(location.search).get('id')) || null;
const el = document.getElementById('folhas');
const info = document.getElementById('info');

async function carregar() {
  if (!id) return { evento: null, grupos: [], linhas: [] };
  const [ev, g, l] = await Promise.all([
    supabase.from('eventos').select('id, nome, data_evento').eq('id', id).maybeSingle(),
    supabase.from('frete_grupos').select('*').eq('evento_id', id),
    supabase.from('v_frete_itens').select('id, grupo_id, ordem, item_nome, quantidade').eq('evento_id', id),
  ]);
  for (const r of [ev, g, l]) if (r.error) throw r.error;
  if (!ev.data) throw new Error('Evento não encontrado, ou você não está na equipe dele.');
  return { evento: ev.data, grupos: g.data, linhas: l.data };
}

function desenhar({ evento, grupos, linhas }) {
  const paginas = paginasFolha(grupos, linhas, evento);
  const agora = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const meta = evento
    ? `Evento: <b>${esc(evento.nome)}</b> · ${dataCurta(evento.data_evento)} · Lista de frete: ${linhas.length} ${linhas.length === 1 ? 'item' : 'itens'} · gerada em ${esc(agora)}`
    : '';
  el.innerHTML = paginas.map((p, k) => `<section class="folha">
    <div class="topo"><img src="img/frete/exp-logo.png" alt="EXP Produções"><h1>CONTROLE DE ESTOQUE</h1><img src="img/frete/exp-logo.png" alt=""></div>
    <p class="meta">${meta}</p>
    <table><colgroup><col class="c-n"><col class="c-p"><col class="c-e"><col class="c-q"><col class="c-r"><col class="c-d"><col class="c-s"></colgroup>
      <thead><tr><th>N.</th><th>PRODUTO / MATERIAL</th><th>EVENTOS / PROJETO</th><th>QUANTIDADE</th><th>RESPONSÁVEL</th><th>DATA</th><th>SAÍDA OU ENTRADA</th></tr></thead>
      <tbody>${p.map((r) => `<tr><td class="n">${r.n}</td><td class="p">${esc(r.produto)}</td><td>${esc(r.evento)}</td><td class="q">${r.qtd === '' ? '' : numBr(r.qtd)}</td><td></td><td></td><td></td></tr>`).join('')}</tbody></table>
    <div class="rodape"><span>backstage · Do check ao evento.</span><span>${paginas.length > 1 ? `Folha ${k + 1} de ${paginas.length}` : ''}</span></div>
  </section>`).join('');
  el.removeAttribute('aria-busy');
  document.title = evento ? `Folha de estoque · ${evento.nome}` : 'Folha de controle de estoque (em branco)';
  info.textContent = evento ? `${evento.nome}: ${linhas.length} itens da lista de frete, em ${paginas.length} folha${paginas.length === 1 ? '' : 's'}.` : 'Folha em branco (30 linhas).';
}

try { desenhar(await carregar()); } catch (e) { console.error(e); info.textContent = e.message || 'Não foi possível montar a folha.'; }
