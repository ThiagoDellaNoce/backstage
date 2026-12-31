// Uso do Painel (UC02 e UC04): indicadores, frase do dia, Vigia, minhas tarefas, próximos eventos e pontos de atenção.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const noPainel = (nome, passo, { url = 'painel.html', ...opcoes } = {}) => test(nome, async () => {
  const tela = await app.abrir(url, opcoes);
  const { pagina } = tela;
  const mensagens = [];
  pagina.on('dialog', (d) => { mensagens.push(d.message()); d.accept(); });
  const secao = (titulo) => pagina.locator('main section').filter({ has: pagina.getByRole('heading', { name: titulo }) });
  const tarefas = secao('Minhas tarefas');
  const linhas = tarefas.locator('.tarefa');
  const filtro = (nome) => tarefas.getByRole('button', { name: nome });
  const kpi = (titulo) => pagina.locator('.kpi').filter({ hasText: titulo });
  const janela = pagina.locator('dialog.janela');
  try {
    await passo({ ...tela, secao, tarefas, linhas, filtro, kpi, janela, mensagens });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

// ---------- indicadores, eventos e pontos ----------
const DOC = { evento_id: 25, tipo_id: 2, status: 'pendente', atualizado_em: '2026-12-01T10:00:00-03:00' };
const MARCA = { evento_id: 26, setor: 'Palco', dia_relativo: -30, data: '2026-12-01', fase: 'montagem' };
noPainel('pontos de atenção: levantados, documentos e cronograma de hoje, do mais urgente ao menos', async ({ pagina, secao, kpi }) => {
  const linhas = await secao('Pontos de atenção').locator('.atencao > *').allInnerTexts();
  const textos = linhas.map((t) => t.replace(/\n+/g, ' | '));
  assert.match(textos[0], /^☠ 80 \| Gerador sem orçamento.* · Festival Horizonte$/);
  assert.match(textos[1], /^Indeferido \| .+ · Festival Horizonte$/);
  assert.match(textos[2], /^Atrasado \| .+ · prazo D-14 \(29\/11\)$/);
  assert.match(textos[3], /^Vence hoje \| /);
  assert.match(textos[4], /^Hoje \| Montagem: Piso, Tenda, Gradil \+1 · Réveillon da Praia · manhã, noite$/);
  assert.match(textos[5], /^Vence em 5d \| .+ · 06\/12$/);
  assert.equal(textos.length, 6);
  assert.match((await kpi('Pontos de atenção').innerText()).replace(/\n+/g, ' '), /6 1 ☠ prioridade alta · 2 atrasado\(s\) ou indeferido\(s\)/);
  await secao('Pontos de atenção').getByRole('link').click();
  await pagina.waitForURL(/pontos\.html\?id=25&item=100$/);
}, { mais: {
  documentos: [{ ...DOC, id: 701, status: 'indeferido', prazo_dia_relativo: -3 }, { ...DOC, id: 702, prazo_dia_relativo: -14 }, { ...DOC, id: 703, prazo_dia_relativo: -12 }, { ...DOC, id: 704, prazo_dia_relativo: -7 }],
  v_cronograma: [['Piso', 'manha'], ['Tenda', 'noite'], ['Gradil', 'noite'], ['Som', 'manha'], ['Piso', 'noite']].map(([titulo, periodo], i) => ({ ...MARCA, linha_id: 800 + i, titulo, periodo })),
} });

const EVENTO = { empresa_id: 1, local: null, cidade: null, publico_estimado: null, hora_inicio: null, hora_fim: null, contratante: null, criado_em: '2026-11-03T10:00:00-03:00' };
noPainel('eventos ativos, desta semana e próximos', async ({ pagina, kpi, secao }) => {
  assert.match(await kpi('Eventos ativos').innerText(), /5$/);
  assert.match((await kpi('Eventos esta semana').innerText()).replace(/\n+/g, ' '), /2 30\/11 a 06\/12 · (Congresso|Hoje), (Congresso|Hoje)/);
  const proximos = secao('Próximos eventos').locator('tbody tr');
  assert.deepEqual(await proximos.locator('td:first-child b').allInnerTexts(), ['Congresso', 'Hoje', 'Festival Horizonte', 'Réveillon da Praia', 'Feira Sabores do Sul']);
  assert.match(await proximos.first().innerText(), /29\/11 a 02\/12[\s\S]*Em andamento/);
  await proximos.nth(2).getByRole('link', { name: 'Entrar no evento →' }).click();
  await pagina.waitForURL(/\/evento\.html\?id=25$/);
}, { mais: { eventos: [
  { ...EVENTO, id: 91, nome: 'Congresso', data_evento: '2026-11-29', data_fim: '2026-12-02', status: 'operacao' },
  { ...EVENTO, id: 92, nome: 'Hoje', data_evento: '2026-12-01', data_fim: null, status: 'montagem' },
] } });

noPainel('sem eventos, cada um vê o que fazer', async ({ pagina }) => {
  await pagina.getByText('Nenhum evento por vir. Crie um em “+ Novo evento”.').waitFor();
  await pagina.getByText('Nada pedindo atenção agora.').waitFor();
  await pagina.getByText('tudo em dia').waitFor();
}, { vazias: ['eventos'] });

noPainel('sem eventos, o produtor', async ({ pagina }) => {
  await pagina.getByText('Você ainda não está na equipe de nenhum evento por vir.').waitFor();
}, { vazias: ['eventos'], tipo: 'produtor' });

// ---------- frase do dia ----------
noPainel('frases do dia: incluir, trocar e tirar do sorteio', async ({ pagina, janela, gravacoes }) => {
  await pagina.getByRole('heading', { name: 'Evento bom é evento com checklist.' }).waitFor();
  await pagina.getByRole('button', { name: '✎ Frases do dia' }).click();
  await janela.getByLabel('Nova frase').fill('Fita <gaffer> resolve.');
  await janela.getByLabel('Nova frase').press('Enter');
  await janela.getByText('2 ativa(s) de 2.').waitFor();
  await janela.getByLabel('Ativa').first().uncheck();
  await janela.getByText('1 ativa(s) de 2.').waitFor();
  await janela.getByRole('button', { name: 'Pronto' }).click();
  await pagina.getByRole('heading', { name: 'Fita <gaffer> resolve.' }).waitFor();
  assert.deepEqual((await gravacoes()).map((g) => [g.escrita, g.tab]), [['insert', 'frases_do_dia'], ['update', 'frases_do_dia']]);
});

noPainel('sem frase, cumprimenta pelo nome', async ({ pagina }) => {
  await pagina.getByRole('heading', { name: 'Olá, Della!' }).waitFor();
}, { vazias: ['frases_do_dia'] });

// ---------- Vigia ----------
noPainel('Vigia mostra o resumo guardado e olha de novo', async ({ secao }) => {
  const vigia = secao('Vigia');
  await vigia.getByText('1 ponto para olhar').waitFor();
  assert.equal(await vigia.getByRole('link', { name: '1 sugestão para aprovar →' }).getAttribute('href'), 'sugestoes.html');
  await vigia.getByRole('button', { name: 'Olhar de novo' }).click();
  await vigia.getByText('O Vigia ainda não está publicado no Supabase').waitFor();
  assert.equal(await vigia.getByRole('button', { name: '↻ Olhar de novo' }).isEnabled(), true);
});

noPainel('Vigia: na primeira visita do dia, olha sozinho', async ({ secao }) => {
  await secao('Vigia').getByText('O Vigia ainda não está publicado no Supabase').waitFor();
}, { vazias: ['agente_execucoes'] });

noPainel('Vigia: se nem os fatos vierem, avisa no cartão', async ({ secao }) => {
  await secao('Vigia').getByRole('button', { name: 'Olhar de novo' }).click();
  await secao('Vigia').getByText('Não foi possível olhar os eventos agora.').waitFor();
}, { quebrar: 'fn_vigia_fatos' });

noPainel('Vigia: sem a tabela dele, o cartão some e o resto continua', async ({ secao, linhas }) => {
  await linhas.first().waitFor();
  assert.equal(await secao('Vigia').count(), 0);
}, { quebrar: 'agente_execucoes' });

// ---------- minhas tarefas ----------
noPainel('minhas tarefas: filtros com a conta de cada um', async ({ filtro, linhas, tarefas }) => {
  await filtro('Abertas (5)').waitFor();
  assert.equal(await linhas.count(), 5);
  await filtro('Para hoje (1)').click();
  assert.equal(await linhas.count(), 1);
  await filtro('Que eu criei (5)').click();
  assert.equal(await linhas.count(), 5);
  await filtro('Atrasadas (0)').click();
  await tarefas.getByText('Nada atrasado.').waitFor();
  await filtro('Concluídas (0)').click();
  await tarefas.getByText('Nenhuma concluída nos últimos 30 dias.').waitFor();
});

noPainel('minhas tarefas: recolher um evento e todos; a escolha fica guardada', async ({ pagina, tarefas, linhas }) => {
  const total = await linhas.count(), gaveta = tarefas.locator('.grupo-gaveta');
  assert.equal(await gaveta.count(), 2);
  assert.match((await gaveta.first().innerText()).replace(/\s+/g, ' '), /Festival Horizonte · 13\/12 · D-12 · \d+ tarefas/);
  assert.equal(await gaveta.first().getAttribute('aria-expanded'), 'true');
  await gaveta.first().click();
  assert.equal(await gaveta.first().getAttribute('aria-expanded'), 'false');
  assert.ok(await linhas.count() < total);
  await pagina.reload();
  await gaveta.first().waitFor();
  assert.equal(await gaveta.first().getAttribute('aria-expanded'), 'false');
  await tarefas.getByRole('button', { name: 'Recolher todos' }).click();
  assert.equal(await linhas.count(), 0);
  await tarefas.getByRole('button', { name: 'Abrir todos' }).click();
  assert.equal(await linhas.count(), total);
}, { tipo: 'produtor' });

noPainel('minhas tarefas: concluir, abrir com Enter', async ({ pagina, linhas, filtro, gravacoes }) => {
  const total = await linhas.count();
  await linhas.filter({ hasText: 'Vistoria dos bombeiros' }).getByRole('button', { name: 'Concluir' }).click();
  await filtro(`Abertas (${total - 1})`).waitFor();
  assert.deepEqual((await gravacoes()).map((g) => [g.rpc, g.args.p_tarefa, g.args.p_acao]), [['fn_tarefa_responder', 71, 'concluir']]);
  await linhas.filter({ hasText: 'Negocie o item Ambulância' }).press('Enter');
  await pagina.getByRole('heading', { name: /Negocie o item Ambulância/ }).waitFor();
}, { tipo: 'produtor' });

noPainel('minhas tarefas: nova tarefa escolhe o evento, grava e abre', async ({ pagina, tarefas, janela, gravacoes }) => {
  await tarefas.getByRole('button', { name: '+ Nova tarefa' }).click();
  await janela.getByLabel(/^Título|^Tarefa|O que/).fill('Ligar para o hotel');
  await janela.getByLabel('Evento').selectOption({ label: 'Réveillon da Praia' });
  await janela.getByRole('button', { name: /Criar/ }).click();
  await pagina.getByRole('heading', { name: 'Ligar para o hotel' }).waitFor();
  const [g] = await gravacoes();
  assert.deepEqual([g.escrita, g.tab, g.payload.evento_id, g.payload.tipo], ['insert', 'tarefas', 26, 'manual']);
});

noPainel('minhas tarefas: se falhar, avisa só ali', async ({ pagina, tarefas }) => {
  await tarefas.getByText('falha de teste').waitFor();
  await pagina.getByRole('heading', { name: 'Próximos eventos' }).waitFor();
}, { quebrar: 'v_tarefas' });

noPainel('Minhas tarefas do menu leva até a lista', async ({ pagina, tarefas }) => {
  await pagina.waitForFunction(() => window.scrollY > 0);
  assert.ok((await tarefas.boundingBox()).y < 200);
}, { url: 'painel.html#tarefas', tamanho: 'celular' });

// ---------- quem vê o quê ----------
noPainel('produtor vê os indicadores, mas não o Vigia, as frases nem criar ou editar evento', async ({ pagina, secao, kpi }) => {
  assert.equal(await kpi('Eventos ativos').isVisible(), true);
  for (const x of [secao('Vigia'), pagina.getByText('✎ Frases do dia'), pagina.getByText('+ Novo evento'), pagina.getByText('✎ Editar'), pagina.getByText('☠')]) {
    assert.equal(await x.filter({ visible: true }).count(), 0);
  }
}, { tipo: 'produtor' });

noPainel('freelancer não vê indicadores nem cria tarefa', async ({ pagina, tarefas, kpi }) => {
  await tarefas.getByRole('heading').waitFor();
  assert.equal(await kpi('Eventos ativos').filter({ visible: true }).count(), 0);
  assert.equal(await pagina.getByText('+ Nova tarefa').filter({ visible: true }).count(), 0);
}, { tipo: 'freelancer' });

noPainel('se o banco falhar, avisa', async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar o painel.').waitFor();
}, { quebrar: 'eventos' });
