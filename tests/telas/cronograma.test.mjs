// Uso do Cronograma (UC26 a UC29): marcar M/O/D, setores, estruturas, atividades com tarefa, linhas da memória e impressão.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const RAFAEL = '20000000-0000-4000-8000-000000000002', MARINA = '20000000-0000-4000-8000-000000000003';

/** Abre a tela, usa e confere que nada quebrou. `responder`: respostas às perguntas do navegador, em ordem. */
async function usar(opcoes, passos, { esperados = [], url = 'cronograma.html?id=25', responder = [] } = {}) {
  const t = await app.abrir(url, opcoes);
  const { pagina } = t, perguntas = [];
  pagina.on('dialog', async (d) => {
    perguntas.push(d.message());
    const r = responder.shift();
    if (r === false || r === undefined) await d.dismiss(); else await d.accept(r === true ? undefined : r);
  });
  /** Linha da grade que tem este nome (de estrutura, atividade, setor ou linha da memória). */
  const linha = (nome) => pagina.locator('table.crono tr').filter({ has: pagina.locator('b').filter({ hasText: new RegExp(`^(✓ )?${nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });
  const celula = (nome, dia, periodo) => linha(nome).locator(`td.c[data-dia="${dia}"][data-per="${periodo}"]`);
  const fases = (nome, dia) => linha(nome).locator(`td.c[data-dia="${dia}"]`).allTextContents();
  const gravou = async (...tabelas) => (await t.gravacoes()).filter((g) => g.rpc || tabelas.includes(g.tab)).map((g) => (g.rpc ? [g.rpc, g.args] : [g.escrita, g.payload]));
  const nomes = () => pagina.locator('tr.sec b').allTextContents();
  try {
    await passos({ ...t, linha, celula, fases, gravou, nomes, perguntas, janela: pagina.getByRole('dialog'), botao: (n, onde = pagina) => onde.getByRole('button', { name: n, exact: typeof n === 'string' }) });
    assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'algo vaza da tela');
    assert.deepEqual(t.erros.filter((e) => !esperados.some((x) => e.includes(x))), []);
  } finally { await t.fechar(); }
}

test('grade: dias do D-7 ao D+2, evento e hoje destacados, marcos e setores na ordem', () => usar({ mais: { v_cronograma_marcos: [
  { evento_id: 25, tipo: 'passagem_som', titulo: 'Coral', dia_relativo: -1, horario: '2026-12-12T15:00:00-03:00' }] } }, async ({ pagina, linha, nomes, fases }) => {
  const dias = await pagina.locator('tr.h1 th[colspan="3"]').allTextContents();
  assert.equal(dias.length, 10);
  assert.match(dias[0], /^D-7/); assert.match(dias[7], /^EVENTO/); assert.match(dias[9], /^D\+2/);
  assert.match(dias[7], /13\/12/);
  assert.deepEqual(await nomes(), ['Portaria', 'Palco', 'Pista', 'VIP', 'Bar']);
  assert.deepEqual(await fases('Gradil e tendas', -1), ['M', '', '']);
  assert.deepEqual(await fases('Gradil e tendas', 0), ['', 'O', 'O']);
  const marco = (dia, i) => linha('Marcos do evento').locator('td.c').nth((dia + 7) * 3 + i);
  assert.equal(await marco(-5, 0).textContent(), '◆');
  assert.equal(await marco(-5, 0).getAttribute('title'), 'Prazo de documento: AVCB · prazo');
  assert.equal(await marco(-1, 1).textContent(), '♪');
  assert.equal(await marco(-1, 1).getAttribute('title'), 'Passagem de som: Coral (15:00)');
  assert.equal(await marco(0, 2).textContent(), '★');
  await pagina.getByRole('button', { name: '◀ mostrar dia antes' }).click();
  await pagina.getByRole('button', { name: 'mostrar dia depois ▶' }).click();
  assert.equal(await pagina.locator('tr.h1 th[colspan="3"]').count(), 12);
}));

test('evento de dois dias: EVENTO 1 e 2; sem a tela Documentação o prazo não aparece', () => usar({ mais: { eventos: [
  { id: 60, empresa_id: 1, nome: 'Dois dias', data_evento: '2026-12-05', data_fim: '2026-12-06', status: 'planejamento' }],
  evento_modulos: [{ evento_id: 60, modulo: 'cronograma', ativo: true }], v_cronograma_marcos: [{ evento_id: 60, tipo: 'documento', titulo: 'X', dia_relativo: -9, horario: null }] } }, async ({ pagina, linha }) => {
  const dias = await pagina.locator('tr.h1 th[colspan="3"]').allTextContents();
  assert.match(dias[7], /^EVENTO 1/); assert.match(dias[8], /^EVENTO 2/); assert.match(dias.at(-1), /^D\+3/);
  assert.match(await pagina.locator('tr.h1 th.hoje').textContent(), /^D-4/);
  assert.equal(await linha('Marcos do evento').locator('.mk').count(), 0);
  await pagina.getByText('Ainda não há setores.').waitFor();
  await pagina.getByRole('button', { name: '+ Estrutura' }).click();
  await pagina.getByText('Crie um setor primeiro (“+ Setor”).').waitFor();
}, { url: 'cronograma.html?id=60' }));

test('clique passa por M, O, D e vazio; guarda o dia relativo', () => usar({}, async ({ celula, gravou, pagina }) => {
  const c = celula('Térmicas', -2, 'tarde');
  for (const letra of ['M', 'O', 'D', '']) {
    await c.click();
    await pagina.waitForFunction((n) => JSON.parse(sessionStorage.getItem('__gravacoes') || '[]').length >= n, ['M', 'O', 'D', ''].indexOf(letra) + 1);
    assert.equal(await c.textContent(), letra);
  }
  const base = { linha_id: 7, dia_relativo: -2, periodo: 'tarde' };
  assert.deepEqual(await gravou('cronograma_marcacoes'), [['insert', [{ ...base, fase: 'montagem' }]], ['insert', [{ ...base, fase: 'operacao' }]], ['insert', [{ ...base, fase: 'desmontagem' }]], ['delete', null]]);
}));

test('arrastar marca vários períodos da mesma linha com a fase do primeiro', () => usar({}, async ({ pagina, celula, gravou, fases }) => {
  await celula('Térmicas', -3, 'noite').scrollIntoViewIfNeeded();
  await celula('Térmicas', -3, 'noite').hover();
  await pagina.mouse.down();
  await celula('Térmicas', -2, 'manha').hover();
  await celula('Mesas e cadeiras', -2, 'manha').hover();   // outra linha: não marca
  await celula('Térmicas', -2, 'tarde').hover();
  assert.deepEqual([await fases('Térmicas', -3), await fases('Térmicas', -2)], [['', '', 'M'], ['M', 'M', '']]);   // mostra antes de soltar
  assert.deepEqual(await gravou('cronograma_marcacoes'), []);
  await pagina.mouse.up();
  await pagina.waitForFunction(() => sessionStorage.getItem('__gravacoes'));
  assert.deepEqual((await gravou('cronograma_marcacoes'))[0][1].map((m) => [m.linha_id, m.dia_relativo, m.periodo, m.fase]),
    [[7, -3, 'noite', 'montagem'], [7, -2, 'manha', 'montagem'], [7, -2, 'tarde', 'montagem']]);
  assert.deepEqual(await fases('Mesas e cadeiras', -2), ['', '', '']);
}));

test('no celular o toque marca', () => usar({ tipo: 'freelancer', tamanho: 'celular' }, async ({ pagina, celula, gravou }) => {
  await celula('Painel de LED', -2, 'manha').evaluate((c) => c.scrollIntoView({ block: 'center', inline: 'end' }));   // a 1ª coluna fica fixa por cima
  await celula('Térmicas', -2, 'manha').tap();
  await pagina.waitForFunction(() => sessionStorage.getItem('__gravacoes'));
  assert.equal(await celula('Térmicas', -2, 'manha').textContent(), 'M');
  assert.equal((await gravou('cronograma_marcacoes')).length, 1);
}));

test('erro ao marcar avisa e volta como estava', () => usar({}, async ({ pagina, celula }) => {
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'cronograma_marcacoes'));
  await celula('Térmicas', -2, 'tarde').click();
  await pagina.getByText('Não foi possível salvar a marcação. falha de teste').waitFor();
  assert.equal(await celula('Térmicas', -2, 'tarde').textContent(), '');
}, { esperados: ['falha de teste', 'console:'] }));

test('abrir as linhas da memória: marcar cria a linha filha uma vez só', () => usar({}, async ({ pagina, linha, celula, gravou, fases, botao }) => {
  await botao('▸', linha('Gradil e tendas')).click();
  const filha = 'Tenda · Bilheteria · 2 un.';
  await linha(filha).waitFor();
  await celula(filha, -1, 'manha').click();
  await pagina.waitForFunction(() => JSON.parse(sessionStorage.getItem('__gravacoes') || '[]').length >= 2);
  await celula(filha, -1, 'tarde').click();
  await pagina.waitForFunction(() => JSON.parse(sessionStorage.getItem('__gravacoes') || '[]').length >= 3);
  const [criada, m1, m2] = await gravou('cronograma_linhas', 'cronograma_marcacoes');
  assert.deepEqual(criada, ['insert', { evento_id: 25, setor_id: 1, planilha_item_id: 91, linha_pai_id: 1, memoria_tipo: 'gradil_tenda', memoria_id: 1, ordem: 0 }]);
  assert.equal(m1[1][0].linha_id, m2[1][0].linha_id);
  assert.deepEqual(await fases(filha, -1), ['M', 'M', '']);
  await botao('▾', linha('Gradil e tendas')).click();
  assert.equal(await linha(filha).count(), 0);
  await botao('Expandir tudo').click();
  await linha(filha).waitFor();
  await botao('Recolher tudo').click();
  assert.equal(await linha(filha).count(), 0);
}));

test('cliques rápidos numa linha da memória: uma linha só, e as fases chegam na ordem', () => usar({}, async ({ pagina, linha, celula, gravou, botao }) => {
  await botao('▸', linha('Gradil e tendas')).click();
  await celula('Tenda · Bilheteria · 2 un.', -1, 'manha').evaluate(async (c) => {
    for (const t of ['mousedown', 'mouseup', 'mousedown', 'mouseup']) { c.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true })); await 0; }   // sem esperar o banco
  });
  await pagina.waitForFunction(() => JSON.parse(sessionStorage.getItem('__gravacoes') || '[]').length >= 3);
  assert.deepEqual((await gravou('cronograma_linhas', 'cronograma_marcacoes')).map(([, x]) => (Array.isArray(x) ? x[0].fase : 'linha')), ['linha', 'montagem', 'operacao']);
  assert.equal(await celula('Tenda · Bilheteria · 2 un.', -1, 'manha').textContent(), 'O');
}));

test('apagar o setor filtrado volta a mostrar todos', () => usar({}, async ({ pagina, linha, nomes }) => {
  await pagina.getByLabel('Mostrar').selectOption({ label: 'Bar' });
  await linha('Bar').getByTitle('Apagar setor').click();
  await linha('Palco').waitFor();
  assert.equal((await nomes()).length, 4);
}, { responder: [true] }));

test('setores: criar, renomear, mover, filtrar e apagar', () => usar({}, async ({ pagina, linha, botao, nomes, gravou, perguntas }) => {
  await botao('+ Setor').click();
  await linha('Camarim').waitFor();
  assert.deepEqual((await gravou('setores'))[0], ['insert', { evento_id: 25, nome: 'Camarim', ordem: 6 }]);
  await linha('Portaria').getByTitle('Renomear setor').click();
  await linha('Entrada').waitFor();
  await botao('Mover setor para baixo', linha('Entrada')).click();
  await pagina.waitForFunction(() => document.querySelector('tr.sec b').textContent === 'Palco');
  assert.deepEqual(await nomes(), ['Palco', 'Entrada', 'Pista', 'VIP', 'Bar', 'Camarim']);
  assert.equal(await botao('Mover setor para cima', linha('Palco')).isDisabled(), true);
  assert.equal(await botao('Mover setor para baixo', linha('Camarim')).isDisabled(), true);
  assert.equal((await gravou('setores')).length, 2 + 6);
  await linha('Palco').getByTitle('Apagar setor').click();   // desiste
  await linha('Palco').getByTitle('Apagar setor').click();
  await pagina.waitForFunction(() => document.querySelectorAll('tr.sec').length === 5);
  assert.match(perguntas.at(-1), /^Apagar o setor "Palco"\?\n\nAs 3 linha\(s\) dele no cronograma também saem\./);
  assert.equal(await linha('Painel de LED').count(), 0);
  await pagina.getByLabel('Mostrar').selectOption({ label: 'Bar' });
  assert.deepEqual(await nomes(), ['Bar']);
}, { responder: ['Camarim', 'Entrada', false, true] }));

test('estrutura: só itens que entram no cronograma, no setor escolhido, sem repetir', () => usar({}, async ({ pagina, linha, botao, janela, gravou }) => {
  await linha('VIP').getByTitle('Adicionar estrutura neste setor').click();
  const itens = await janela.getByLabel('Item da planilha').locator('option').allTextContents();
  assert.ok(itens.includes('Container · Estrutura eventual'));
  assert.ok(!itens.some((x) => /Staff|Artístico/.test(x)));
  assert.equal(await janela.getByLabel('Setor').inputValue(), '4');
  await janela.getByLabel('Item da planilha').selectOption({ label: 'Container · Estrutura eventual' });
  await botao('Adicionar', janela).click();
  await linha('Container').waitFor();
  assert.deepEqual(await gravou('cronograma_linhas'), [['insert', { evento_id: 25, setor_id: 4, planilha_item_id: 95, ordem: 7 }]]);
  await linha('VIP').getByTitle('Adicionar estrutura neste setor').click();
  await janela.getByLabel('Item da planilha').selectOption({ label: 'Container · Estrutura eventual' });
  await botao('Adicionar', janela).click();
  await pagina.getByText('Esse item já está nesse setor.').waitFor();
  assert.equal((await gravou('cronograma_linhas')).length, 1);
}));

test('atividade avulsa: pede os três campos e vira tarefa de 2 dias', () => usar({ tipo: 'produtor', tamanho: 'celular' }, async ({ pagina, linha, botao, janela, gravou }) => {
  await botao('+ Atividade').click();
  await botao('Adicionar', janela).click();
  await janela.getByText('Preencha os três campos.').waitFor();
  assert.deepEqual(await janela.getByLabel('Responsável').locator('option').allTextContents(), ['Escolha…', 'Caio Mendes', 'Della', 'Júlia Rocha', 'Marina Costa', 'Rafael Lima']);
  await janela.getByLabel('Atividade').fill('Limpeza pré');
  await janela.getByLabel('Responsável').selectOption({ label: 'Marina Costa' });
  await botao('Adicionar', janela).click();
  await pagina.getByText('Atividade criada. Tarefa para Marina Costa, prazo em 2 dias.').waitFor();
  const [linhaNova, tarefa] = await gravou('cronograma_linhas');
  assert.deepEqual(linhaNova, ['insert', { evento_id: 25, setor_id: 1, titulo: 'Limpeza pré', ordem: 999 }]);
  assert.equal(tarefa[0], 'fn_atividade_tarefa'); assert.equal(tarefa[1].p_responsavel, MARINA);
  await linha('Limpeza pré').getByText('☐ Marina Costa · até 03/12').waitFor();
}));

const ATIVIDADES = { cronograma_linhas: [{ id: 30, evento_id: 25, setor_id: 5, titulo: 'Sem tarefa', ordem: 20 }, { id: 31, evento_id: 25, setor_id: 5, titulo: 'Já feita', ordem: 21 }]
  .map((l) => ({ planilha_item_id: null, memoria_tipo: null, memoria_id: null, linha_pai_id: null, ...l })),
  tarefas: [{ id: 990, evento_id: 25, cronograma_linha_id: 31, status: 'concluida', responsavel_id: RAFAEL, prazo: '2026-11-20', titulo: 'Já feita', tipo: 'manual' },
    { id: 991, evento_id: 25, cronograma_linha_id: 30, status: 'cancelada', responsavel_id: RAFAEL, prazo: '2026-11-20', titulo: 'Sem tarefa', tipo: 'manual' }] };

test('atividade: situação da tarefa, criar a que falta, renomear e trocar o responsável', () => usar({ mais: ATIVIDADES }, async ({ pagina, linha, botao, janela, gravou }) => {
  await linha('Já feita').getByText('✓ feita · Rafael Lima').waitFor();
  assert.match(await linha('Já feita').getAttribute('class'), /feita/);
  await botao('+ Criar tarefa', linha('Sem tarefa')).click();
  await janela.getByRole('heading', { name: 'Criar tarefa · Sem tarefa' }).waitFor();
  await botao('Criar tarefa', janela).click();
  await janela.getByText('Escolha o responsável.').waitFor();
  await janela.getByLabel('Responsável').selectOption({ label: 'Rafael Lima' });
  await botao('Criar tarefa', janela).click();
  await linha('Sem tarefa').getByText('☐ Rafael Lima · até 03/12').waitFor();
  await linha('Sem tarefa').getByTitle('Editar a atividade').click();
  await janela.getByText('Responsável da tarefa aberta (prazo 03/12).').waitFor();
  await janela.getByLabel('Atividade').fill('Nome novo');
  await janela.getByLabel('Responsável').selectOption({ label: 'Marina Costa' });
  await botao('Salvar', janela).click();
  await linha('Nome novo').getByText('☐ Marina Costa · até 03/12').waitFor();
  assert.deepEqual(await gravou('cronograma_linhas'), [['fn_atividade_tarefa', { p_linha: 30, p_responsavel: RAFAEL }], ['update', { titulo: 'Nome novo' }], ['fn_atividade_responsavel', { p_linha: 30, p_responsavel: MARINA }]]);
  await linha('Já feita').getByTitle('Editar a atividade').click();
  await janela.getByText('A tarefa desta atividade já foi concluída.').waitFor();
  await botao('Cancelar', janela).click();
  await linha('Vistoria dos bombeiros').getByTitle('Abrir a tarefa').click();
  await pagina.locator('dialog.gaveta').getByText('Vistoria dos bombeiros').first().waitFor();
}));

test('tirar uma linha: a pergunta diz o que se perde', () => usar({}, async ({ linha, botao, gravou, perguntas }) => {
  for (const nome of ['Vistoria dos bombeiros', 'Gradil e tendas']) {
    await linha(nome).hover();
    await botao('Tirar do cronograma', linha(nome)).click();
  }
  await linha('Gradil e tendas').waitFor({ state: 'detached' });
  assert.match(perguntas[0], /^Apagar a atividade “Vistoria dos bombeiros” do cronograma\? As marcações dela são apagadas e a tarefa aberta é cancelada\.$/);
  assert.match(perguntas[1], /o item continua na planilha/);
  assert.deepEqual(await gravou('cronograma_linhas'), [['delete', null], ['delete', null]]);
}, { responder: [true, true] }));

for (const tipo of ['produtor', 'freelancer']) {
  test(`${tipo}: monta o cronograma, mas não apaga linhas nem setores`, () => usar({ tipo }, async ({ linha, botao }) => {
    await linha('Palco').getByTitle('Renomear setor').waitFor();
    await linha('Gradil e tendas').hover();
    assert.equal(await botao('Tirar do cronograma').count(), 0);
    assert.equal(await linha('Palco').getByTitle('Apagar setor').isVisible(), false);
  }));
}

test('imprimir, evento que não existe e erro ao abrir', async () => {
  await usar({}, async ({ pagina, botao }) => {
    await pagina.evaluate(() => { window.print = () => { window.__imprimiu = true; }; });
    await botao('Imprimir').click();
    assert.equal(await pagina.evaluate(() => window.__imprimiu), true);
  });
  await usar({}, async ({ pagina }) => { await pagina.getByText('Evento não encontrado, ou você não está na equipe dele.').waitFor(); }, { url: 'cronograma.html?id=999' });
  await usar({ quebrar: 'setores' }, async ({ pagina }) => { await pagina.getByText('Não foi possível carregar o cronograma.').waitFor(); }, { esperados: ['falha de teste', 'console:'] });
});
