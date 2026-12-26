// Cronograma: setores × dias (D-x) × períodos (manhã, tarde, noite) com as fases M/O/D. Sem acesso ao banco.
import { esc, hoje, diasEntre, somarDias, dx, numBr, dataCurta } from './util.js';
import { htmlAbas } from './layout.js';
import { abrirJanela } from './janela.js';
import { MEMORIAS_CONFIG } from './memoria-config.js';

const PERIODOS = ['manha', 'tarde', 'noite'];
const PER_CURTO = { manha: 'ma', tarde: 'ta', noite: 'no' };
const FASES = ['montagem', 'operacao', 'desmontagem'];
const LETRA = { montagem: 'M', operacao: 'O', desmontagem: 'D' };
const MARCO = { documento: '◆', passagem_som: '♪', show: '★' };
const MARCO_TXT = { documento: 'Prazo de documento', passagem_som: 'Passagem de som', show: 'Show' };
const proxFase = (f) => (f == null ? 'montagem' : f === 'desmontagem' ? null : FASES[FASES.indexOf(f) + 1]);
const chaveM = (linha, dia, per) => `${linha}|${dia}|${per}`;

/** Resumo de uma linha de memória para o cronograma (ex.: "Tenda · Entrada principal · 3 un."). */
export function resumoMemoria(tipo, l) {
  const cfg = MEMORIAS_CONFIG[tipo];
  if (!cfg) return `Linha ${l.id}`;
  const rotulo = (campo) => {
    const c = cfg.colunas.find((x) => x.campo === campo);
    const lista = c?.tipo === 'item' ? cfg.itens : c?.opcoes;
    const o = lista?.find((x) => x.v === l[campo]);
    return o ? o.n : l[campo];
  };
  const partes = [rotulo(cfg.chave || 'item'), l.posicionamento, cfg.chave !== 'local' ? l.local : null, l.descricao, l.codigo]
    .filter((x) => x != null && String(x).trim() !== '');
  if (l.quantidade != null && Number(l.quantidade) !== 1) partes.push(`${numBr(l.quantidade)} un.`);
  return [...new Set(partes)].join(' · ') || `Linha ${l.id}`;
}

/** Período do dia de um horário (marcos com hora). */
const periodoDe = (iso) => { const h = new Date(iso).getHours(); return h < 12 ? 'manha' : h < 18 ? 'tarde' : 'noite'; };

/**
 * @param dados { evento, abas, setores, linhas (com marcacoes), planilha (itens), marcos, podeEstrutura(item) }
 * @param acoes { marcar(lista), novoSetor(nome), renomearSetor(id, nome), apagarSetor(id), ordenarSetores(ids),
 *                novaLinha(campos), apagarLinha(id), linhasMemoria(tipo, itemId),
 *                tarefasAtividades(), criarTarefa(linhaId, resp), trocarResponsavel(linhaId, resp), renomearLinha(linhaId, titulo) }
 * Atividade avulsa → tarefa (migration 38): dados.tarefas [{id, cronograma_linha_id, status, responsavel_id, prazo}], dados.equipe [{id, nome}]
 */
export function desenharCronograma(main, usuario, dados, acoes, h = hoje()) {
  const { evento } = dados;
  let setores = [...dados.setores].sort((a, b) => a.ordem - b.ordem || a.id - b.id);
  let linhas = dados.linhas.map((l) => ({ ...l }));
  const marcas = new Map();
  for (const l of linhas) for (const m of l.cronograma_marcacoes || []) marcas.set(chaveM(l.id, m.dia_relativo, m.periodo), m.fase);
  const itemPorId = Object.fromEntries(dados.planilha.map((i) => [i.id, i]));
  const abertos = new Set();
  const memCache = new Map(); // itemId → linhas da memória
  const filtro = { setor: '' };
  let tarefas = dados.tarefas || [];
  const nomeDe = (uid) => dados.usuarios?.find((u) => u.id === uid)?.nome || dados.equipe?.find((u) => u.id === uid)?.nome || '—';
  // a tarefa que aparece na atividade: a aberta; senão a última concluída
  const tarefaDa = (linhaId) => {
    const ts = tarefas.filter((t) => t.cronograma_linha_id === linhaId);
    return ts.find((t) => t.status === 'aberta') || ts.filter((t) => t.status === 'concluida').pop() || null;
  };

  // Dias mostrados: padrão D-7 … fim do evento + 2, estendendo para caber marcações e marcos
  const duracao = evento.data_fim ? Math.max(0, diasEntre(evento.data_evento, evento.data_fim)) : 0;
  const diasUsados = [...[...marcas.keys()].map((k) => Number(k.split('|')[1])), ...dados.marcos.map((m) => m.dia_relativo).filter((d) => d != null)];
  let dIni = Math.min(-7, ...diasUsados.filter((d) => d >= -60));
  let dFim = Math.max(duracao + 2, ...diasUsados.filter((d) => d <= 60));
  const hojeRel = diasEntre(evento.data_evento, h);

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
        <h1>${esc(evento.nome)}</h1>
      </div>
      <div class="lado sem-print">
        <button type="button" class="btn btn-ghost" id="imprimir">Imprimir</button>
        <button type="button" class="btn btn-ghost" id="add-setor">+ Setor</button>
        <button type="button" class="btn btn-ghost" id="add-ativ">+ Atividade</button>
        <button type="button" class="btn btn-primary" id="add-estr">+ Estrutura</button>
      </div>
    </div>
    <div id="aviso" class="msg sem-print" role="status" hidden></div>
    <div class="sem-print">${htmlAbas(evento, dados.abas, 'cronograma')}</div>
    <div class="crono-barra sem-print">
      <span><i class="sw M"></i>M · Montagem</span><span><i class="sw O"></i>O · Operação</span><span><i class="sw D"></i>D · Desmontagem</span>
      <span class="muted">Cada dia em 3 períodos: manhã · tarde · noite</span>
      <span class="espaco"></span>
      <label class="muted" for="f-setor">Mostrar</label>
      <select id="f-setor"><option value="">Todos os setores</option></select>
      <button type="button" class="btn btn-ghost btn-sm" id="expandir">Expandir tudo</button>
    </div>
    <section class="box crono-box"><div class="tw" id="grade"></div></section>
    <div class="regras sem-print">
      <div><b>Clique</b> numa célula para marcar: vazio → M → O → D → vazio. <b>Arraste</b> na linha para marcar vários períodos de uma vez.</div>
      <div><b>▸</b> abre as linhas da memória de cálculo do item, cada uma com seus próprios dias.</div>
      <div><b>Só estruturas:</b> itens de Staff ficam fora (vão para a futura aba Mão de obra). ◆ prazo de documento · ♪ passagem de som · ★ show.</div>
      <div>As marcações guardam o dia relativo (D-x): se a data do evento mudar, o cronograma acompanha.</div>
    </div>`;

  const grade = main.querySelector('#grade'), aviso = main.querySelector('#aviso');
  const mostrar = (t, tipo = 'info') => { aviso.className = `msg msg-${tipo} sem-print`; aviso.textContent = t; aviso.hidden = false; };
  const erro = (e, txt) => { console.error(e); mostrar(`${txt} ${e?.message || ''}`.trim(), 'erro'); };

  // ---------- Desenho ----------
  const dias = () => Array.from({ length: dFim - dIni + 1 }, (_, i) => dIni + i);
  const rotuloDia = (d) => (d >= 0 && d <= duracao ? (duracao ? `EVENTO ${d + 1}` : 'EVENTO') : dx(d));
  const semana = (d) => new Date(`${somarDias(evento.data_evento, d)}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  const classeDia = (d) => [d >= 0 && d <= duracao ? 'ev' : '', d === hojeRel ? 'hoje' : ''].join(' ');

  function celulas(linhaId, virtual) {
    return dias().map((d) => PERIODOS.map((p, i) => {
      const f = linhaId ? marcas.get(chaveM(linhaId, d, p)) : null;
      return `<td class="c ${classeDia(d)}${i === 2 ? ' e' : ''}${f ? ` ${LETRA[f]}` : ''}" data-dia="${d}" data-per="${p}"${virtual ? ` data-virtual="${virtual}"` : ''}>${f ? LETRA[f] : ''}</td>`;
    }).join('')).join('');
  }

  function linhaMarcos() {
    const porCel = new Map();
    for (const m of dados.marcos) {
      if (m.dia_relativo == null) continue;
      const p = m.horario ? periodoDe(m.horario) : 'manha';
      const k = `${m.dia_relativo}|${p}`;
      if (!porCel.has(k)) porCel.set(k, []);
      porCel.get(k).push(m);
    }
    return `<tr class="marcos"><td class="n"><div class="nn"><div><b>Marcos do evento</b><span>vêm de Artístico e Documentação</span></div></div></td>${
      dias().map((d) => PERIODOS.map((p, i) => {
        const ms = porCel.get(`${d}|${p}`) || [];
        const tip = ms.map((m) => `${MARCO_TXT[m.tipo] || m.tipo}: ${m.titulo}${m.horario ? ` (${new Date(m.horario).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})` : ''}`).join('\n');
        return `<td class="c ${classeDia(d)}${i === 2 ? ' e' : ''}${ms.length ? ' mk' : ''}"${tip ? ` title="${esc(tip)}"` : ''}>${[...new Set(ms.map((m) => MARCO[m.tipo] || '•'))].join('')}</td>`;
      }).join('')).join('')}</tr>`;
  }

  function resumoItem(it) {
    if (!it) return '';
    const p = [];
    if (Number(it.quantidade_final)) p.push(`${numBr(it.quantidade_final)} ${it.unidade || ''}`.trim());
    if (it.fornecedor_nome) p.push(it.fornecedor_nome);
    return p.join(' · ');
  }

  /** Situação da tarefa da atividade avulsa (embaixo do nome). */
  function htmlTarefa(l, t) {
    if (!t) return `atividade avulsa · <button type="button" class="btn-link sem-print" data-criar-tarefa="${l.id}">+ Criar tarefa</button>`;
    if (t.status === 'concluida') return `<button type="button" class="btn-link tar-ativ ok" data-tarefa="${t.id}" title="Abrir a tarefa">✓ feita · ${esc(nomeDe(t.responsavel_id))}</button>`;
    const atrasada = t.prazo < h;
    return `<button type="button" class="btn-link tar-ativ${atrasada ? ' atrasada' : ''}" data-tarefa="${t.id}" title="Abrir a tarefa">☐ ${esc(nomeDe(t.responsavel_id))} · até ${dataCurta(t.prazo)}${atrasada ? ' (atrasada)' : ''}</button>`;
  }

  function linhaHtml(l, setor) {
    const it = l.planilha_item_id ? itemPorId[l.planilha_item_id] : null;
    const temMem = it && it.tipo_memoria !== 'nenhuma' && MEMORIAS_CONFIG[it.tipo_memoria];
    const aberto = abertos.has(l.id);
    const nome = it ? `<a href="memoria.html?id=${evento.id}&tipo=${it.tipo_memoria}&item=${it.id}"${temMem ? '' : ' data-sem-mem'}>${esc(it.item_nome)}</a>` : esc(l.titulo || '');
    const t = it ? null : tarefaDa(l.id);
    const feita = t?.status === 'concluida';
    const titulo = it ? `<b>${it && !temMem ? esc(it.item_nome) : nome}</b>`
      : `<b><button type="button" class="btn-link ativ-nome" data-editar-ativ="${l.id}" title="Editar a atividade">${feita ? '✓ ' : ''}${nome}</button></b>`;
    const sub = it ? `<span>${esc(resumoItem(it))}</span>` : `<span>${htmlTarefa(l, t)}</span>`;
    let html = `<tr class="it${it ? '' : ' act'}${feita ? ' feita' : ''}" data-linha="${l.id}">
      <td class="n"><div class="nn">${temMem ? `<button type="button" class="ar" data-abrir="${l.id}" aria-expanded="${aberto}" title="Linhas da memória">${aberto ? '▾' : '▸'}</button>` : '<span class="ar"></span>'}
        <div>${titulo}${sub}</div>
        <button type="button" class="x-linha sem-print" data-pode="apagar" data-apagar="${l.id}" title="Tirar do cronograma" aria-label="Tirar do cronograma">×</button></div></td>
      ${celulas(l.id)}</tr>`;
    if (aberto && temMem) {
      const filhos = linhas.filter((f) => f.linha_pai_id === l.id);
      const mem = memCache.get(it.id);
      if (!mem) html += `<tr class="it l2"><td class="n"><div class="nn"><span class="muted">Carregando…</span></div></td><td colspan="${dias().length * 3}"></td></tr>`;
      else {
        // linhas da memória deste setor (ou sem setor); as que já têm linha no cronograma usam a dela
        const daqui = mem.filter((m) => m.setor_id == null || m.setor_id === setor.id || filhos.some((f) => f.memoria_id === m.id));
        if (!daqui.length) html += `<tr class="it l2"><td class="n"><div class="nn"><span class="muted">A memória não tem linhas para este setor.</span></div></td><td colspan="${dias().length * 3}"></td></tr>`;
        for (const m of daqui) {
          const f = filhos.find((x) => x.memoria_id === m.id);
          html += `<tr class="it l2"${f ? ` data-linha="${f.id}"` : ''}><td class="n"><div class="nn"><div><b>${esc(resumoMemoria(it.tipo_memoria, m))}</b></div></div></td>
            ${celulas(f?.id, f ? null : `${l.id}:${m.id}`)}</tr>`;
        }
      }
    }
    return html;
  }

  function desenhar() {
    const sel = main.querySelector('#f-setor');
    sel.innerHTML = '<option value="">Todos os setores</option>' + setores.map((s) => `<option value="${s.id}"${String(s.id) === filtro.setor ? ' selected' : ''}>${esc(s.nome)}</option>`).join('');
    const visiveis = setores.filter((s) => !filtro.setor || String(s.id) === filtro.setor);
    const cabeca = `<tr class="h1"><th class="n" rowspan="2">Setor / estrutura</th>${dias().map((d) =>
      `<th colspan="3" class="${classeDia(d)}">${rotuloDia(d)}<small>${semana(d)}</small></th>`).join('')}</tr>
      <tr class="h2">${dias().map((d) => PERIODOS.map((p, i) => `<th class="${classeDia(d)}${i === 2 ? ' e' : ''}">${PER_CURTO[p]}</th>`).join('')).join('')}</tr>`;
    const corpo = visiveis.map((s) => {
      const ls = linhas.filter((l) => l.setor_id === s.id && !l.linha_pai_id).sort((a, b) => a.ordem - b.ordem || a.id - b.id);
      const iS = setores.indexOf(s);
      return `<tr class="sec" data-setor="${s.id}"><td class="n"><div class="nn"><b>${esc(s.nome)}</b>
          <span class="cnt">${ls.length} ${ls.length === 1 ? 'linha' : 'linhas'}</span>
          <span class="mv sem-print">
            <button type="button" data-subir="${s.id}" aria-label="Mover setor para cima"${iS === 0 ? ' disabled' : ''}>↑</button>
            <button type="button" data-descer="${s.id}" aria-label="Mover setor para baixo"${iS === setores.length - 1 ? ' disabled' : ''}>↓</button>
            <button type="button" data-renomear="${s.id}" title="Renomear setor">✎</button>
            <button type="button" data-add-estr="${s.id}" title="Adicionar estrutura neste setor">+</button>
            <button type="button" data-pode="apagar" data-apagar-setor="${s.id}" title="Apagar setor">×</button></span></div></td>
        <td colspan="${dias().length * 3}"></td></tr>${ls.map((l) => linhaHtml(l, s)).join('')}`;
    }).join('');
    grade.innerHTML = `<div class="crono-dias sem-print"><button type="button" class="btn-link" id="mais-antes">◀ mostrar dia antes</button>
        <button type="button" class="btn-link" id="mais-depois">mostrar dia depois ▶</button></div>
      <table class="crono">${cabeca}${linhaMarcos()}${corpo || `<tr><td class="n vazio" colspan="${dias().length * 3 + 1}">${setores.length
        ? 'Nenhum setor com esse filtro.' : 'Ainda não há setores. Comece por “+ Setor” (ex.: Portaria, Palco, VIP) e depois “+ Estrutura”.'}</td></tr>`}</table>`;
  }

  // ---------- Marcar (clique e arraste) ----------
  let pintura = null; // { tr, fase, mudancas: Map }
  async function linhaDeVirtual(td) {
    const [paiId, memId] = td.dataset.virtual.split(':').map(Number);
    const pai = linhas.find((l) => l.id === paiId);
    const nova = await acoes.novaLinha({ setor_id: pai.setor_id, planilha_item_id: pai.planilha_item_id, linha_pai_id: pai.id,
      memoria_tipo: itemPorId[pai.planilha_item_id].tipo_memoria, memoria_id: memId, ordem: 0 });
    linhas.push({ ...nova, cronograma_marcacoes: [] });
    return nova.id;
  }
  function aplicar(td) {
    const k = `${td.dataset.dia}|${td.dataset.per}`;
    if (pintura.mudancas.has(k)) return;
    pintura.mudancas.set(k, pintura.fase);
    td.classList.remove('M', 'O', 'D');
    if (pintura.fase) td.classList.add(LETRA[pintura.fase]);
    td.textContent = pintura.fase ? LETRA[pintura.fase] : '';
  }
  grade.addEventListener('mousedown', (e) => {
    const td = e.target.closest('tr.it td.c');
    if (!td || e.button !== 0) return;
    e.preventDefault();
    const tr = td.closest('tr');
    const atual = tr.dataset.linha ? marcas.get(chaveM(Number(tr.dataset.linha), Number(td.dataset.dia), td.dataset.per)) : null;
    pintura = { tr, fase: proxFase(atual ?? null), mudancas: new Map() };
    aplicar(td);
  });
  grade.addEventListener('mouseover', (e) => {
    if (!pintura) return;
    const td = e.target.closest('td.c');
    if (td && td.closest('tr') === pintura.tr) aplicar(td);
  });
  document.addEventListener('mouseup', async () => {
    if (!pintura) return;
    const { tr, fase, mudancas } = pintura;
    pintura = null;
    try {
      let linhaId = tr.dataset.linha ? Number(tr.dataset.linha) : null;
      if (!linhaId) {
        if (!fase) return; // apagar em linha virtual: nada a fazer
        linhaId = await linhaDeVirtual(tr.querySelector('td.c[data-virtual]'));
      }
      const lista = [...mudancas.entries()].map(([k, f]) => { const [dia, periodo] = k.split('|'); return { linha_id: linhaId, dia_relativo: Number(dia), periodo, fase: f }; });
      await acoes.marcar(lista);
      for (const m of lista) {
        const k = chaveM(linhaId, m.dia_relativo, m.periodo);
        if (m.fase) marcas.set(k, m.fase); else marcas.delete(k);
      }
      aviso.hidden = true;
    } catch (err) { erro(err, 'Não foi possível salvar a marcação.'); }
    desenhar();
  });

  // ---------- Botões ----------
  async function escolherSetor(titulo, montarExtra, rotulo = 'Adicionar') {
    return abrirJanela({ titulo, rodape: `<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${rotulo}</button>` },
      (corpo, fechar, d) => {
        corpo.innerHTML = montarExtra();
        d.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
        d.querySelector('[data-sim]').addEventListener('click', () => {
          const v = Object.fromEntries([...corpo.querySelectorAll('[name]')].map((el) => [el.name, el.value.trim()]));
          if (Object.values(v).some((x) => !x)) { corpo.querySelector('.msg-erro').hidden = false; return; }
          fechar(v);
        });
        setTimeout(() => corpo.querySelector('[name]')?.focus());
      });
  }
  const selResp = (sel, dica = 'Só quem está na equipe do evento. Vira uma tarefa com prazo de 2 dias.') => `<div class="campo"><label for="j-resp">Responsável</label><select id="j-resp" name="responsavel">
      <option value="">Escolha…</option>${(dados.equipe || []).map((u) => `<option value="${u.id}"${u.id === sel ? ' selected' : ''}>${esc(u.nome)}</option>`).join('')}</select>
      <span class="dica">${dica}</span></div>`;
  const selSetor = (sel) => `<div class="campo"><label for="j-setor">Setor</label><select id="j-setor" name="setor">${setores.map((s) =>
    `<option value="${s.id}"${String(s.id) === String(sel ?? '') ? ' selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>`;

  async function adicionarEstrutura(setorId) {
    if (!setores.length) { mostrar('Crie um setor primeiro (“+ Setor”).', 'erro'); return; }
    const opcoes = dados.planilha.filter((i) => dados.podeEstrutura(i));
    if (!opcoes.length) { mostrar('A planilha ainda não tem estruturas. Adicione itens do catálogo primeiro.', 'erro'); return; }
    const v = await escolherSetor('Adicionar estrutura ao cronograma', () => `
      <div class="campo"><label for="j-item">Item da planilha</label><select id="j-item" name="item">${opcoes.map((i) =>
        `<option value="${i.id}">${esc(i.item_nome)} · ${esc(i.categoria_nome)}</option>`).join('')}</select>
        <span class="dica">Itens de Staff não entram (vão para Mão de obra).</span></div>
      ${selSetor(setorId)}<div class="msg msg-erro" hidden>Preencha os dois campos.</div>`);
    if (!v) return;
    const setor = Number(v.setor), item = Number(v.item);
    if (linhas.some((l) => l.setor_id === setor && l.planilha_item_id === item && !l.linha_pai_id)) { mostrar('Esse item já está nesse setor.', 'erro'); return; }
    try {
      const ordem = linhas.filter((l) => l.setor_id === setor).reduce((m, l) => Math.max(m, l.ordem || 0), 0) + 1;
      const nova = await acoes.novaLinha({ setor_id: setor, planilha_item_id: item, ordem });
      linhas.push({ ...nova, cronograma_marcacoes: [] });
      desenhar(); aviso.hidden = true;
    } catch (e) { erro(e, 'Não foi possível adicionar.'); }
  }

  main.querySelector('#add-estr').addEventListener('click', () => adicionarEstrutura(filtro.setor || setores[0]?.id));
  main.querySelector('#add-ativ').addEventListener('click', async () => {
    if (!setores.length) { mostrar('Crie um setor primeiro (“+ Setor”).', 'erro'); return; }
    const v = await escolherSetor('Nova atividade avulsa', () => `
      <div class="campo"><label for="j-tit">Atividade</label><input id="j-tit" name="titulo" placeholder="Ex.: Limpeza pré do espaço, Criação de material gráfico"></div>
      ${selSetor(filtro.setor || setores[0]?.id)}${selResp()}
      <div class="msg msg-erro" hidden>Preencha os três campos.</div>`);
    if (!v) return;
    let nova;
    try {
      nova = await acoes.novaLinha({ setor_id: Number(v.setor), titulo: v.titulo, ordem: 999 });
      linhas.push({ ...nova, cronograma_marcacoes: [] });
    } catch (e) { erro(e, 'Não foi possível criar a atividade.'); return; }
    try {
      await acoes.criarTarefa(nova.id, v.responsavel);
      tarefas = await acoes.tarefasAtividades();
      mostrar(`Atividade criada. Tarefa para ${nomeDe(v.responsavel)}, prazo em 2 dias.`, 'ok');
    } catch (e) { erro(e, 'A atividade foi criada, mas a tarefa não. Use “+ Criar tarefa” na linha.'); }
    desenhar();
  });
  main.querySelector('#add-setor').addEventListener('click', async () => {
    const nome = prompt('Nome do novo setor (ex.: Portaria, Palco, VIP):')?.trim();
    if (!nome) return;
    try { setores.push(await acoes.novoSetor(nome, setores.length + 1)); desenhar(); aviso.hidden = true; }
    catch (e) { erro(e, 'Não foi possível criar o setor.'); }
  });
  main.querySelector('#imprimir').addEventListener('click', () => window.print());
  main.querySelector('#f-setor').addEventListener('change', (e) => { filtro.setor = e.target.value; desenhar(); });
  main.querySelector('#expandir').addEventListener('click', async () => {
    const comMem = linhas.filter((l) => !l.linha_pai_id && itemPorId[l.planilha_item_id]?.tipo_memoria && MEMORIAS_CONFIG[itemPorId[l.planilha_item_id].tipo_memoria]);
    const fechar = comMem.length && comMem.every((l) => abertos.has(l.id));
    for (const l of comMem) fechar ? abertos.delete(l.id) : abertos.add(l.id);
    main.querySelector('#expandir').textContent = fechar ? 'Expandir tudo' : 'Recolher tudo';
    desenhar();
    if (!fechar) await Promise.all(comMem.map((l) => carregarMem(l)));
  });

  // ---------- Atividade avulsa → tarefa ----------
  async function recarregarTarefas() {
    try { tarefas = await acoes.tarefasAtividades(); desenhar(); } catch (e) { erro(e, 'Não foi possível atualizar as tarefas.'); }
  }
  async function criarTarefaDaLinha(linhaId) {
    const l = linhas.find((x) => x.id === linhaId);
    const v = await escolherSetor(`Criar tarefa · ${l?.titulo || 'atividade'}`, () => `${selResp()}<div class="msg msg-erro" hidden>Escolha o responsável.</div>`, 'Criar tarefa');
    if (!v) return;
    try {
      await acoes.criarTarefa(linhaId, v.responsavel);
      mostrar(`Tarefa criada para ${nomeDe(v.responsavel)}, prazo em 2 dias.`, 'ok');
      await recarregarTarefas();
    } catch (e) { erro(e, 'Não foi possível criar a tarefa.'); }
  }
  async function editarAtividade(linhaId) {
    const l = linhas.find((x) => x.id === linhaId);
    const t = tarefaDa(linhaId);
    const aberta = t?.status === 'aberta';
    const v = await escolherSetor('Editar atividade', () => `
      <div class="campo"><label for="j-tit">Atividade</label><input id="j-tit" name="titulo" value="${esc(l.titulo || '')}"></div>
      ${aberta ? selResp(t.responsavel_id, `Responsável da tarefa aberta (prazo ${dataCurta(t.prazo)}). Mudar o nome também muda o título da tarefa.`) : `<div class="muted">${t ? 'A tarefa desta atividade já foi concluída.' : 'Esta atividade ainda não tem tarefa (use “+ Criar tarefa”).'}</div>`}
      <div class="msg msg-erro" hidden>Preencha os campos.</div>`, 'Salvar');
    if (!v) return;
    try {
      if (v.titulo !== (l.titulo || '')) { await acoes.renomearLinha(linhaId, v.titulo); l.titulo = v.titulo; }
      if (aberta && v.responsavel !== t.responsavel_id) await acoes.trocarResponsavel(linhaId, v.responsavel);
      aviso.hidden = true;
      await recarregarTarefas();
    } catch (e) { erro(e, 'Não foi possível salvar a atividade.'); }
  }

  async function carregarMem(l) {
    const it = itemPorId[l.planilha_item_id];
    if (memCache.has(it.id)) return;
    try { memCache.set(it.id, await acoes.linhasMemoria(it.tipo_memoria, it.id)); desenhar(); }
    catch (e) { erro(e, 'Não foi possível ler a memória.'); }
  }

  grade.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const ds = b.dataset;
    if (b.id === 'mais-antes') { dIni--; desenhar(); return; }
    if (b.id === 'mais-depois') { dFim++; desenhar(); return; }
    if (ds.abrir) {
      const id = Number(ds.abrir);
      if (abertos.has(id)) abertos.delete(id); else abertos.add(id);
      desenhar();
      if (abertos.has(id)) await carregarMem(linhas.find((l) => l.id === id));
      return;
    }
    if (ds.addEstr) { adicionarEstrutura(Number(ds.addEstr)); return; }
    if (ds.tarefa) {
      const { abrirTarefa } = await import('./tarefas-comum.js');
      abrirTarefa(Number(ds.tarefa), usuario, { usuarios: dados.usuarios, aoMudar: recarregarTarefas });
      return;
    }
    if (ds.criarTarefa) { criarTarefaDaLinha(Number(ds.criarTarefa)); return; }
    if (ds.editarAtiv) { editarAtividade(Number(ds.editarAtiv)); return; }
    try {
      if (ds.apagar) {
        const id = Number(ds.apagar);
        const ativ = linhas.find((l) => l.id === id && !l.planilha_item_id);
        const comTarefa = ativ && tarefaDa(id)?.status === 'aberta';
        if (!confirm(ativ ? `Apagar a atividade “${ativ.titulo || ''}” do cronograma? As marcações dela são apagadas${comTarefa ? ' e a tarefa aberta é cancelada' : ''}.`
          : 'Tirar esta linha do cronograma? As marcações dela são apagadas (o item continua na planilha).')) return;
        await acoes.apagarLinha(id);
        linhas = linhas.filter((l) => l.id !== id && l.linha_pai_id !== id);
        tarefas = tarefas.filter((t) => t.cronograma_linha_id !== id);
      } else if (ds.subir || ds.descer) {
        const i = setores.findIndex((s) => s.id === Number(ds.subir || ds.descer));
        const j = ds.subir ? i - 1 : i + 1;
        [setores[i], setores[j]] = [setores[j], setores[i]];
        await acoes.ordenarSetores(setores.map((s) => s.id));
        setores.forEach((s, k) => { s.ordem = k + 1; });
      } else if (ds.renomear) {
        const s = setores.find((x) => x.id === Number(ds.renomear));
        const nome = prompt('Novo nome do setor:', s.nome)?.trim();
        if (!nome || nome === s.nome) return;
        await acoes.renomearSetor(s.id, nome); s.nome = nome;
      } else if (ds.apagarSetor) {
        const s = setores.find((x) => x.id === Number(ds.apagarSetor));
        const n = linhas.filter((l) => l.setor_id === s.id).length;
        if (!confirm(`Apagar o setor "${s.nome}"?${n ? `\n\nAs ${n} linha(s) dele no cronograma também saem. Nas memórias de cálculo, as linhas desse setor ficam sem setor (não são apagadas).` : ''}`)) return;
        await acoes.apagarSetor(s.id);
        setores = setores.filter((x) => x.id !== s.id);
        linhas = linhas.filter((l) => l.setor_id !== s.id);
      } else return;
      aviso.hidden = true;
      desenhar();
    } catch (err) { erro(err, 'Não foi possível concluir.'); }
  });

  desenhar();
  return { mostrar };
}
