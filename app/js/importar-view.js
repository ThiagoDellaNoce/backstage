// Assistente "Importar planilha": 1 Arquivo · 2 Dados do evento · 3 Itens · 4 Telas e equipe · 5 Resumo.
// Não acessa o banco: recebe os cadastros em `dados`, lê o .xlsx no navegador e chama `importar(payload)` no fim.
import { esc, brl, numBr, PAPEL, SITUACAO, LIMITE_CONTRATO, horarioEvento } from './util.js';
import { validarDados, montarDados, montarChecklist } from './evento-form.js';
import { lerXlsx } from './xlsx-ler.js';
import { lerImportacao } from './importar-ler.js';
import { montarPlano, NOME_MEMORIA } from './importar-plano.js';

const PASSOS = ['Arquivo', 'Dados do evento', 'Itens', 'Telas e equipe', 'Resumo'];

/**
 * @param dados    { modulos, usuarios, parametros, modelos, categorias, catalogo, fornecedores }
 * @param importar async ({ evento, modulos, equipe, criarTarefas, payload }) => void
 */
export function desenharImportar(main, usuario, dados, importar) {
  const st = {
    passo: 0,
    arquivo: null, leitura: null, lendo: false, erroArquivo: '',
    evento: { nome: '', contratante: '', local: '', cidade: '', data_evento: '', data_fim: '', hora_inicio: '', hora_fim: '', publico_estimado: '', exige_contratos: false },
    criarTarefas: false, pularVazias: true,
    decisoes: {},
    modulos: new Set(), modulosTocados: false,
    equipe: [], equipeTocada: false,
    erros: {}, salvando: false, erroGeral: '',
  };
  const ctx = { ...dados, eu: usuario.id };
  const plano = () => montarPlano(st.leitura, ctx, st.evento, st.decisoes, { pularVazias: st.pularVazias });

  main.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center">
      <div><a href="eventos.html" class="muted">← Eventos</a><h1>Importar planilha</h1></div>
    </div>
    <ol class="passos"></ol>
    <section class="box" id="corpo"></section>
    <div id="erro-geral" class="msg msg-erro" role="alert" hidden></div>
    <div class="acoes">
      <button type="button" class="btn btn-ghost" id="voltar">← Voltar</button>
      <div class="dir">
        <a class="btn btn-ghost" href="eventos.html">Cancelar</a>
        <button type="button" class="btn btn-primary" id="avancar">Avançar →</button>
      </div>
    </div>`;
  const corpo = main.querySelector('#corpo');
  const btnVoltar = main.querySelector('#voltar'), btnAvancar = main.querySelector('#avancar');
  const erroGeral = main.querySelector('#erro-geral');

  // ---------- 1. Arquivo ----------
  function passoArquivo() {
    const l = st.leitura;
    corpo.innerHTML = `
      <p class="muted" style="margin-top:0">Escolha a planilha de planejamento do evento (.xlsx, no modelo da <b>MOLDE - PLANILHA DE PLANEJAMENTO</b>).
        Vem do Google Planilhas? Use <b>Arquivo → Fazer download → Microsoft Excel (.xlsx)</b>.
        A importação sempre cria um <b>evento novo</b>; nada é gravado antes do último passo.</p>
      <label class="soltar" id="soltar">
        <input type="file" id="arquivo" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
        <b>${st.lendo ? 'Lendo a planilha…' : st.arquivo ? esc(st.arquivo) : 'Toque para escolher o arquivo'}</b>
        <span class="muted">${st.arquivo && !st.lendo ? 'Toque para trocar' : 'ou arraste o .xlsx até aqui'}</span>
      </label>
      ${st.erroArquivo ? `<div class="msg msg-erro" role="alert" style="margin-top:12px">${esc(st.erroArquivo)}</div>` : ''}
      ${l ? htmlLeitura(l) : ''}`;
    const inp = corpo.querySelector('#arquivo');
    inp.addEventListener('change', () => inp.files[0] && ler(inp.files[0]));
    const zona = corpo.querySelector('#soltar');
    zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('sobre'); });
    zona.addEventListener('dragleave', () => zona.classList.remove('sobre'));
    zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('sobre'); if (e.dataTransfer.files[0]) ler(e.dataTransfer.files[0]); });
  }

  function htmlLeitura(l) {
    // conta só as linhas de memória que entram (as do molde sem medida ficam de fora)
    const porTipo = {};
    for (const m of montarPlano(l, ctx, {}, {}, {}).payload.memorias) porTipo[m.tipo] = (porTipo[m.tipo] || 0) + 1;
    const mem = Object.entries(porTipo).map(([t, n]) => [t, { linhas: { length: n } }]);
    const cr = l.cronograma;
    const dias = cr?.dias.map((d) => d.dia).filter((d) => d != null) || [];
    const dx = (n) => (n === 0 ? 'D0' : n > 0 ? `D+${n}` : `D${n}`);
    return `<h2 style="margin-top:18px">O que encontrei</h2>
      <ul class="lista-lida">
        <li><b>Planilha de trabalho</b> — ${l.planilha.aba ? `aba “${esc(l.planilha.aba)}”, ${l.planilha.linhas.length} linhas com item` : '<span class="erro-txt">não encontrada</span>'}</li>
        <li><b>Memórias</b> — ${mem.length ? mem.map(([t, m]) => `${esc(NOME_MEMORIA[t])} (${m.linhas.length})`).join(', ') : 'nenhuma aba com linhas preenchidas'}</li>
        <li><b>Cronograma</b> — ${cr ? `${cr.linhas.length} linhas${dias.length ? `, de ${dx(Math.min(...dias))} a ${dx(Math.max(...dias))}` : ''}` : 'não encontrado'}</li>
      </ul>
      ${l.avisos.length ? `<div class="msg msg-aviso">${l.avisos.map(esc).join('<br>')}</div>` : ''}`;
  }

  async function ler(arquivo) {
    st.arquivo = arquivo.name; st.erroArquivo = ''; st.leitura = null; st.lendo = true;
    desenhar();
    try {
      if (!/\.xlsx$/i.test(arquivo.name)) throw new Error('Use um arquivo .xlsx (no Excel: Salvar como → Pasta de Trabalho do Excel).');
      if (arquivo.size > 25 * 1024 * 1024) throw new Error('Arquivo grande demais (máximo 25 MB).');
      const leitura = lerImportacao(await lerXlsx(await arquivo.arrayBuffer()));
      if (!leitura.planilha.linhas.length) throw new Error('Não achei itens: a planilha precisa de uma aba com as colunas Item e Quantidade (ou Valor).');
      st.leitura = leitura;
      // sugestões para o evento (só preenche o que está vazio)
      const e = st.evento;
      if (!e.nome) e.nome = arquivo.name.replace(/\.xlsx$/i, '').replace(/^(MOLDE|PLANILHA)\s*[-–]\s*/i, '').trim();
      if (!e.data_evento && leitura.sugestao.data_evento) e.data_evento = leitura.sugestao.data_evento;
      if (!e.publico_estimado && leitura.sugestao.publico) e.publico_estimado = String(Math.round(leitura.sugestao.publico));
      st.decisoes = {}; st.modulosTocados = false; st.equipeTocada = false;
    } catch (err) {
      console.warn(err);
      st.erroArquivo = err.message || 'Não consegui ler o arquivo.';
    }
    st.lendo = false;
    desenhar();
  }

  // ---------- 2. Dados ----------
  function passoDados() {
    corpo.innerHTML = `<div id="dados"></div>
      <div class="form-grid" style="margin-top:14px">
        <div class="campo largo campo-check">
          <label for="c-tarefas"><input id="c-tarefas" type="checkbox"${st.criarTarefas ? ' checked' : ''}> Criar as tarefas automáticas dos itens</label>
          <span class="dica">Negociar → Aprovar → Contratar → Pagamento, conforme a situação de cada item. Desmarcado (evento passado, por exemplo), os itens entram sem tarefas; elas voltam a nascer quando a situação de um item mudar.</span>
        </div>
        <div class="campo largo campo-check">
          <label for="c-vazias"><input id="c-vazias" type="checkbox"${st.pularVazias ? ' checked' : ''}> Pular as linhas do molde que ninguém preencheu</label>
          <span class="dica">Linhas com status Pendente e sem valor, quantidade, fornecedor, descritivo nem responsável.</span>
        </div>
      </div>`;
    montarDados(corpo.querySelector('#dados'), st.evento, { parametros: dados.parametros, erros: st.erros, contratos: { editavel: true } });
    corpo.querySelector('#c-tarefas').addEventListener('change', (e) => { st.criarTarefas = e.target.checked; });
    corpo.querySelector('#c-vazias').addEventListener('change', (e) => { st.pularVazias = e.target.checked; });
  }

  // ---------- 3. Itens ----------
  const cats = [...dados.categorias].sort((a, b) => a.ordem - b.ordem);
  const opcoesCatalogo = (sel) => cats.map((c) => {
    const itens = dados.catalogo.filter((i) => i.categoria_id === c.id && i.ativo && !i.artistico).sort((a, b) => a.nome.localeCompare(b.nome));
    return itens.length ? `<optgroup label="${esc(c.nome)}">${itens.map((i) => `<option value="ligar:${i.id}"${sel === `ligar:${i.id}` ? ' selected' : ''}>${esc(i.nome)}</option>`).join('')}</optgroup>` : '';
  }).join('');
  const nomeUsuario = (id) => dados.usuarios.find((u) => u.id === id)?.nome || '';

  function passoItens() {
    const p = plano();
    const r = p.resumo;
    const pend = r.pendentes;
    const valorDe = (it) => {
      const sem = ['cancelado'].includes(it.situacao);
      return it.chave.startsWith('M:') ? 'pela memória' : sem ? '—' : brl.format(it.quantidade * it.frequencia * it.valor_unitario);
    };
    corpo.innerHTML = `
      <div class="kpis">
        <div class="box kpi"><span class="muted">Itens a criar</span><b>${r.itens}</b><span class="muted">de ${r.linhasLidas} linhas lidas</span></div>
        <div class="box kpi"><span class="muted">Fora do catálogo</span><b>${pend.length}</b><span class="muted">decida abaixo</span></div>
        <div class="box kpi"><span class="muted">Linhas puladas</span><b>${r.vazias + r.ignoradas}</b><span class="muted">${r.vazias} vazias do molde · ${r.ignoradas} ignoradas</span></div>
        <div class="box kpi"><span class="muted">Valor na planilha</span><b>${brl.format(r.valorPlanilha)}</b><span class="muted">soma da coluna Valor total, sem Não contratado</span></div>
      </div>

      ${pend.length ? `<h2 class="h2-imp">Fora do catálogo</h2>
        <p class="muted" style="margin-top:0">Estes nomes não existem no catálogo. Escolha para cada um: criar no catálogo (na categoria da planilha), ligar a um item que já existe ou ignorar as linhas.</p>
        <div class="tw"><table class="tab-pend cartoes-movel">
          <thead><tr><th>Item na planilha</th><th>Categoria</th><th class="num">Linhas</th><th>O que fazer</th></tr></thead>
          <tbody>${pend.map((x) => {
            const d = st.decisoes[x.chave] || { acao: 'criar' };
            const sel = d.acao === 'ligar' ? `ligar:${d.catalogo_item_id}` : d.acao;
            return `<tr><td data-rot="Item"><b>${esc(x.nome)}</b></td><td data-rot="Categoria">${esc(x.categoria)}</td><td data-rot="Linhas" class="num">${x.linhas}</td>
              <td data-rot="O que fazer"><select data-pend="${esc(x.chave)}" aria-label="O que fazer com ${esc(x.nome)}">
                <option value="criar"${sel === 'criar' ? ' selected' : ''}>Criar no catálogo (${esc(x.categoria)})</option>
                <option value="ignorar"${sel === 'ignorar' ? ' selected' : ''}>Ignorar a linha</option>
                <option disabled>── ou ligar a um item do catálogo ──</option>${opcoesCatalogo(sel)}
              </select></td></tr>`;
          }).join('')}</tbody>
        </table></div>` : ''}

      ${r.juntados.length ? `<h2 class="h2-imp">Memórias de cálculo</h2>
        <p class="muted" style="margin-top:0">As linhas de cada aba de memória entram no item do catálogo daquela memória. As linhas da planilha que puxam o total da aba viram esse item só, com o valor calculado pela memória (para não somar duas vezes).</p>
        <ul class="lista-lida">${r.juntados.map((j) => `<li><b>${esc(j.item)}</b> — ${j.linhasMemoria} linha(s) da aba “${esc(j.aba)}”${j.linhasPlanilha.length ? ` · junta: ${j.linhasPlanilha.map(esc).join(' + ')}` : ' · item criado para receber a memória'}</li>`).join('')}</ul>` : ''}

      <h2 class="h2-imp">Situação dos itens</h2>
      <div class="chips">${Object.entries(r.situacoes).map(([k, n]) => `<span class="tag">${SITUACAO[k]?.nome || k}: <b>${n}</b></span>`).join('')}</div>
      <p class="muted">CONTRATADO = Contratado (com Pagamento SOLICITADO = Pagamento solicitado; CONCLUIDO = Concluído) · CONTRATAR = Aprovado · ORÇADO e CONFIRMAR = Orçado · EM NEGOCIAÇÃO e PENDENTE = Estimado (Sem valor se não tem valor) · NÃO CONTRATADO = Cancelado.</p>

      ${r.respSemCadastro.length ? `<div class="msg msg-info">Responsáveis sem usuário no Backstage: <b>${r.respSemCadastro.map(esc).join(', ')}</b>. O item fica sem responsável e o nome vai para a observação.</div>` : ''}
      ${p.avisos.length ? `<div class="msg msg-aviso" style="margin-top:10px">${p.avisos.map(esc).join('<br>')}</div>` : ''}

      <details class="det-itens" style="margin-top:14px"><summary>Ver os ${r.itens} itens</summary>
        <div class="tw"><table class="cartoes-movel">
          <thead><tr><th>Linha</th><th>Item</th><th>Situação</th><th class="num">Qtd × diárias</th><th class="num">Valor</th><th>Fornecedor</th><th>Responsável</th></tr></thead>
          <tbody>${r.itensDetalhe.map((it) => `<tr>
            <td data-rot="Linha">${it._linha ?? '—'}</td>
            <td data-rot="Item"><b>${esc(it._nome)}</b>${it.descritivo ? `<br><span class="muted">${esc(it.descritivo)}</span>` : ''}</td>
            <td data-rot="Situação">${SITUACAO[it.situacao]?.nome || it.situacao}</td>
            <td data-rot="Qtd" class="num">${it.chave.startsWith('M:') ? 'memória' : `${numBr(it.quantidade)} × ${numBr(it.frequencia)}`}</td>
            <td data-rot="Valor" class="num">${valorDe(it)}</td>
            <td data-rot="Fornecedor">${esc(it.fornecedor_nome || '—')}</td>
            <td data-rot="Responsável">${esc(nomeUsuario(it.responsavel_id) || '—')}</td>
          </tr>`).join('')}</tbody>
        </table></div>
      </details>`;
    corpo.querySelectorAll('select[data-pend]').forEach((s) => s.addEventListener('change', () => {
      const v = s.value;
      st.decisoes[s.dataset.pend] = v.startsWith('ligar:') ? { acao: 'ligar', catalogo_item_id: Number(v.slice(6)) } : { acao: v };
      st.modulosTocados = false;
      passoItens();
    }));
  }

  // ---------- 4. Telas e equipe ----------
  const pessoa = (id) => dados.usuarios.find((u) => u.id === id);
  function passoTelas() {
    const p = plano();
    if (!st.modulosTocados) { st.modulos.clear(); p.modulos.forEach((m) => st.modulos.add(m)); }
    if (!st.equipeTocada) st.equipe = p.equipe.map((e) => ({ ...e }));
    corpo.innerHTML = `<div id="telas"></div><h2 style="margin-top:20px">Equipe</h2><div id="equipe"></div>`;
    montarChecklist(corpo.querySelector('#telas'), dados.modulos, st.modulos, {
      modelos: dados.modelos,
      texto: 'Já marquei as telas que a planilha usa (memórias com itens e o cronograma). Desligar depois só esconde, nada é apagado.',
      mudou: () => { st.modulosTocados = true; },
    });
    desenharEquipe();
  }
  function desenharEquipe() {
    const box = corpo.querySelector('#equipe');
    const naEquipe = new Set([usuario.id, ...st.equipe.map((e) => e.usuario_id)]);
    const livres = dados.usuarios.filter((u) => !naEquipe.has(u.id)).sort((a, b) => a.nome.localeCompare(b.nome));
    box.innerHTML = `<div class="muted" style="margin-bottom:8px">Já coloquei quem aparece como responsável na planilha. Quem está na equipe vê e edita o evento.</div>
      <div class="tw"><table><tbody>
        <tr><td><b>${esc(usuario.nome)}</b> <span class="muted">(você)</span></td><td>${PAPEL[usuario.papel]}</td><td></td></tr>
        ${st.equipe.map((e, i) => `<tr><td>${esc(pessoa(e.usuario_id)?.nome || '')}</td><td>${PAPEL[e.papel] || e.papel}</td>
          <td class="dir"><button type="button" class="btn-x" data-tirar="${i}" aria-label="Tirar da equipe">×</button></td></tr>`).join('')}
      </tbody></table></div>
      ${livres.length ? `<div class="linha-add" style="margin-top:10px"><select id="add-pessoa" aria-label="Adicionar pessoa"><option value="">Adicionar pessoa…</option>
        ${livres.map((u) => `<option value="${u.id}">${esc(u.nome)} · ${PAPEL[u.papel]}</option>`).join('')}</select></div>` : ''}`;
    box.querySelectorAll('[data-tirar]').forEach((b) => b.addEventListener('click', () => { st.equipe.splice(+b.dataset.tirar, 1); st.equipeTocada = true; desenharEquipe(); }));
    box.querySelector('#add-pessoa')?.addEventListener('change', (e) => {
      const u = pessoa(e.target.value);
      if (u) { st.equipe.push({ usuario_id: u.id, papel: u.papel }); st.equipeTocada = true; desenharEquipe(); }
    });
  }

  // ---------- 5. Resumo ----------
  function passoResumo() {
    const p = plano();
    const r = p.resumo;
    const e = st.evento;
    const f = (iso) => iso.split('-').reverse().join('/');
    const datas = e.data_fim && e.data_fim !== e.data_evento ? `${f(e.data_evento)} a ${f(e.data_fim)}` : f(e.data_evento);
    const telas = dados.modulos.filter((m) => m.sempre_ativo || st.modulos.has(m.codigo)).sort((a, b) => a.ordem - b.ordem).map((m) => m.nome);
    const novos = p.payload.catalogo.length;
    corpo.innerHTML = `
      <dl class="resumo form-grid">
        <div><dt>Evento (novo)</dt><dd><b>${esc(e.nome.trim())}</b></dd></div>
        <div><dt>Data</dt><dd>${datas}${horarioEvento(e) ? ` · ${horarioEvento(e)}` : ''}</dd></div>
        <div><dt>Arquivo</dt><dd>${esc(st.arquivo)}</dd></div>
        <div><dt>Contratos</dt><dd>${e.exige_contratos ? `Exige contrato acima de ${brl.format(LIMITE_CONTRATO)}` : 'Não exige'}</dd></div>
        <div><dt>Itens</dt><dd>${r.itens} itens${novos ? ` · ${novos} novo(s) no catálogo` : ''} · ${st.criarTarefas ? 'com tarefas automáticas' : 'sem tarefas'}</dd></div>
        <div><dt>Memórias e cronograma</dt><dd>${r.memoriaLinhas} linha(s) de memória · ${r.cronogramaLinhas} linha(s) no cronograma (${r.cronogramaDias} dia(s) marcados) · ${r.setores} setor(es)</dd></div>
        <div class="largo" style="grid-column:1/-1"><dt>Telas (${telas.length})</dt><dd>${telas.map((t) => `<span class="tag" style="margin:0 4px 4px 0">${esc(t)}</span>`).join('')}</dd></div>
        <div class="largo" style="grid-column:1/-1"><dt>Equipe</dt><dd>${[`${esc(usuario.nome)} (${PAPEL[usuario.papel]})`, ...st.equipe.map((x) => `${esc(pessoa(x.usuario_id)?.nome)} (${PAPEL[x.papel] || x.papel})`)].join(' · ')}</dd></div>
      </dl>
      <div class="muted">Tudo é gravado de uma vez: se algo der errado, nada fica pela metade. No cronograma, cada dia marcado vale manhã, tarde e noite; antes do dia 0 é Montagem, do dia 0 ao término é Operação e depois é Desmontagem.</div>`;
  }

  // ---------- Navegação ----------
  const PASSO_FN = [passoArquivo, passoDados, passoItens, passoTelas, passoResumo];
  function desenhar() {
    main.querySelector('.passos').innerHTML = PASSOS.map((p, i) =>
      `<li class="${i === st.passo ? 'on' : i < st.passo ? 'feito' : ''}"${i === st.passo ? ' aria-current="step"' : ''}>${p}</li>`).join('');
    btnVoltar.style.visibility = st.passo === 0 ? 'hidden' : 'visible';
    btnAvancar.textContent = st.passo === PASSOS.length - 1 ? (st.salvando ? 'Importando…' : 'Importar') : 'Avançar →';
    btnAvancar.disabled = st.salvando || (st.passo === 0 && !st.leitura);
    erroGeral.hidden = !st.erroGeral;
    erroGeral.textContent = st.erroGeral;
    PASSO_FN[st.passo]();
  }

  btnVoltar.addEventListener('click', () => { st.passo = Math.max(0, st.passo - 1); st.erroGeral = ''; desenhar(); window.scrollTo(0, 0); });
  btnAvancar.addEventListener('click', async () => {
    if (st.passo === 0 && !st.leitura) return;
    if (st.passo === 1) {
      st.erros = validarDados(st.evento);
      if (Object.keys(st.erros).length) { desenhar(); return; }
    }
    if (st.passo < PASSOS.length - 1) { st.passo++; desenhar(); window.scrollTo(0, 0); return; }

    st.salvando = true; st.erroGeral = ''; desenhar();
    const e = st.evento;
    const p = plano();
    try {
      await importar({
        evento: {
          nome: e.nome.trim(), contratante: e.contratante, local: e.local, cidade: e.cidade,
          data_evento: e.data_evento, data_fim: e.data_fim || '', hora_inicio: e.hora_inicio || '', hora_fim: e.hora_fim || '',
          publico_estimado: String(e.publico_estimado).replace(/\./g, ''), exige_contratos: !!e.exige_contratos,
        },
        modulos: [...st.modulos], equipe: st.equipe, criarTarefas: st.criarTarefas, payload: p.payload,
      });
    } catch (err) {
      console.error(err);
      st.salvando = false;
      st.erroGeral = `Não foi possível importar. Nada foi gravado. ${err?.message || ''}`.trim();
      desenhar();
    }
  });

  desenhar();
}

