// Painel: seção "Minhas tarefas" (agrupada por evento, estilo Asana). Carrega e redesenha sozinha.
import { esc, hoje, dataCurta, faltam } from './util.js';
import { tarefasBanco, linhaTarefa, abrirTarefa, janelaTarefa, prazoInfo, ehMinha, podeResponder, textoErro, tituloCurto } from './tarefas-comum.js';

const FILTROS = [
  { id: 'abertas', nome: 'Abertas' },
  { id: 'atrasadas', nome: 'Atrasadas' },
  { id: 'hoje', nome: 'Para hoje' },
  { id: 'criei', nome: 'Que eu criei' },
  { id: 'concluidas', nome: 'Concluídas' },   // últimos 30 dias
];

/**
 * @param sec      <section> onde desenhar
 * @param ctx      { eventos: [{id,nome,data_evento,data_fim}], usuarios: [{id,nome}], aoContar?(abertas) }
 */
export async function montarMinhasTarefas(sec, u, ctx) {
  let tarefas = [];
  let filtro = 'abertas';
  const CHAVE = 'backstage-tarefas-recolhidas';
  const recolhidos = new Set((() => { try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch { return []; } })());
  const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify([...recolhidos])); } catch {} };
  const h = hoje();

  const grupos = {
    abertas: (t) => t.status === 'aberta' && ehMinha(t, u),
    atrasadas: (t) => t.status === 'aberta' && ehMinha(t, u) && prazoInfo(t, h).atrasada,
    hoje: (t) => t.status === 'aberta' && ehMinha(t, u) && t.prazo <= h,
    criei: (t) => t.status === 'aberta' && t.tipo === 'manual' && t.criado_por === u.id,
    concluidas: (t) => t.status !== 'aberta',
  };

  async function carregar() {
    try { tarefas = await tarefasBanco.minhas(u); desenhar(); }
    catch (e) {
      console.error(e);
      sec.innerHTML = `<h2>Minhas tarefas</h2><div class="msg msg-erro">${esc(textoErro(e))}</div>`;
    }
  }

  function desenhar() {
    const lista = tarefas.filter(grupos[filtro]).sort((a, b) =>
      filtro === 'concluidas' ? (b.concluida_em || '').localeCompare(a.concluida_em || '') : a.prazo.localeCompare(b.prazo) || a.id - b.id);
    // agrupa por evento, na ordem da data do evento; tarefas gerais no fim
    const porEv = new Map();
    for (const t of lista) {
      const k = t.evento_id || 0;
      if (!porEv.has(k)) porEv.set(k, { id: k, nome: t.evento_nome || 'Tarefas gerais', data: t.data_evento, data_fim: null, itens: [] });
      porEv.get(k).itens.push(t);
    }
    const evs = [...porEv.values()].sort((a, b) => (a.id === 0) - (b.id === 0) || (a.data || '').localeCompare(b.data || ''));
    const n = (id) => tarefas.filter(grupos[id]).length;

    sec.innerHTML = `
      <div class="cabecalho" style="align-items:center">
        <h2 style="margin:0">Minhas tarefas</h2>
        <div class="lado">
          <div class="chips">${FILTROS.map((f) => `<button type="button" class="chip" data-f="${f.id}" aria-pressed="${f.id === filtro}">${f.nome} (${n(f.id)})</button>`).join('')}</div>
          ${evs.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" data-todos>${evs.every((g) => recolhidos.has(g.id)) ? '▾ Abrir todos' : '▸ Recolher todos'}</button>` : ''}
          <button type="button" class="btn btn-primary btn-sm" data-nova data-pode="tarefa.criar">+ Nova tarefa</button>
        </div>
      </div>
      ${evs.length ? `<div class="tarefas-lista">${evs.map((g) => {
        const ev = ctx.eventos.find((e) => e.id === g.id);
        const f = ev ? faltam(ev, h).texto : '';
        const fechado = recolhidos.has(g.id);
        const atras = g.itens.filter((t) => prazoInfo(t, h).atrasada).length;
        return `<div class="tarefas-grupo${fechado ? ' recolhido' : ''}">
          <button type="button" class="grupo-gaveta" data-gaveta="${g.id}" aria-expanded="${!fechado}" title="${fechado ? 'Mostrar' : 'Recolher'} as tarefas deste evento">
            <span class="seta" aria-hidden="true">${fechado ? '▸' : '▾'}</span><b>${esc(g.nome)}</b>
            <span class="muted">${g.data ? `· ${dataCurta(g.data)}${f ? ` · ${f}` : ''} ` : ''}· ${g.itens.length} ${g.itens.length === 1 ? 'tarefa' : 'tarefas'}${atras ? ` · <span class="txt-bad">${atras} atrasada${atras > 1 ? 's' : ''}</span>` : ''}</span></button>
          ${g.id ? `<a href="tarefas.html?id=${g.id}" style="font-size:13px">Tarefas do evento →</a>` : ''}</div>
          ${fechado ? '' : g.itens.map((t) => linhaTarefa(t, u)).join('')}`;
      }).join('')}</div>`
        : `<div class="vazio">${{ abertas: 'Nenhuma tarefa aberta com você. 🎉', atrasadas: 'Nada atrasado.', hoje: 'Nada para hoje.', criei: 'Você não tem tarefas abertas que criou para outras pessoas.', concluidas: 'Nenhuma concluída nos últimos 30 dias.' }[filtro]}</div>`}
      <div class="muted" style="font-size:13px;margin-top:10px">Clique na tarefa para abrir. O círculo conclui na hora as tarefas gerais; as automáticas (da planilha) pedem a resposta.</div>`;
    ctx.aoContar?.(n('abertas'), n('atrasadas'), n('hoje'));
  }

  sec.addEventListener('click', async (e) => {
    const gv = e.target.closest('[data-gaveta]');
    if (gv) { const k = Number(gv.dataset.gaveta); recolhidos.has(k) ? recolhidos.delete(k) : recolhidos.add(k); guardar(); desenhar(); return; }
    if (e.target.closest('[data-todos]')) {
      const ids = [...new Set(tarefas.filter(grupos[filtro]).map((t) => t.evento_id || 0))];
      const todos = ids.every((k) => recolhidos.has(k));
      ids.forEach((k) => (todos ? recolhidos.delete(k) : recolhidos.add(k))); guardar(); desenhar(); return;
    }
    const f = e.target.closest('[data-f]');
    if (f) { filtro = f.dataset.f; desenhar(); return; }
    if (e.target.closest('[data-nova]')) {
      const r = await janelaTarefa({ eventos: ctx.eventos, usuarios: ctx.usuarios, eu: u });
      if (!r) return;
      try { const id = await tarefasBanco.criar(r); await carregar(); abrirTarefa(id, u, { usuarios: ctx.usuarios, aoMudar: carregar }); }
      catch (err) { console.error(err); alert(`Não foi possível criar a tarefa. ${textoErro(err)}`); }
      return;
    }
    const linha = e.target.closest('[data-tarefa]');
    if (!linha) return;
    const id = Number(linha.dataset.tarefa);
    if (e.target.closest('[data-concluir]')) {
      const t = tarefas.find((x) => x.id === id);
      if (!t || !podeResponder(t, u)) return;
      e.target.disabled = true;
      try { await tarefasBanco.responder(id, 'concluir'); await carregar(); }
      catch (err) { console.error(err); alert(`Não foi possível concluir "${tituloCurto(t)}". ${textoErro(err)}`); e.target.disabled = false; }
      return;
    }
    abrirTarefa(id, u, { usuarios: ctx.usuarios, aoMudar: carregar });
  });
  sec.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-tarefa]')) { e.preventDefault(); e.target.click(); }
  });

  sec.innerHTML = '<h2>Minhas tarefas</h2><span class="sk sk-linha" style="height:28px;margin:14px 0"></span><span class="sk sk-linha" style="height:28px;margin:14px 0"></span><span class="sk sk-linha" style="height:28px;margin:14px 0"></span>';
  document.addEventListener('backstage:tarefa-criada', () => carregar());   // criada pelo botão flutuante
  await carregar();
}
