// Uso da Planilha de trabalho (UC21): o que a pessoa faz na tela e o que é gravado.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

/** Abre a Planilha, roda o passo e confere que nada quebrou. */
const naPlanilha = (nome, opcoes, passo) => test(nome, async () => {
  const tela = await app.abrir('planilha.html?id=25', opcoes);
  const linha = (item) => tela.pagina.locator('table.planilha tr[data-id]', { has: tela.pagina.getByText(item, { exact: true }) }).first();
  const gravou = async () => (await tela.gravacoes()).filter((g) => g.tab === 'planilha_itens').map(({ escrita, payload }) => ({ escrita, payload }));
  try {
    await passo({ ...tela, linha, gravou });
    assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

naPlanilha('mudar a quantidade grava só a quantidade', {}, async ({ linha, gravou, pagina }) => {
  const campo = linha('Ambulância').locator('[data-campo="quantidade"]');
  await campo.fill('1.234,5');
  await campo.press('Enter');
  await pagina.waitForFunction(() => window.__falso.consultas.some((c) => c.escrita));
  assert.deepEqual((await gravou())[0], { escrita: 'update', payload: { quantidade: 1234.5 } });
});

naPlanilha('texto no lugar de número avisa e não grava', {}, async ({ linha, gravou, pagina }) => {
  const campo = linha('Ambulância').locator('[data-campo="quantidade"]');
  await campo.fill('abc');
  await campo.press('Enter');
  await pagina.getByText('Use só números').waitFor();
  assert.deepEqual(await gravou(), []);
});

naPlanilha('buscar mostra só os itens com o nome, sem ligar para acento', {}, async ({ pagina }) => {
  await pagina.getByRole('searchbox').fill('ambulancia');
  const nomes = await pagina.locator('table.planilha tr[data-id]').count();
  assert.equal(nomes, await pagina.locator('table.planilha tr[data-id]', { hasText: 'Ambulância' }).count());
  assert.ok(nomes > 0);
});

naPlanilha('selecionar uma linha mostra a soma dela', {}, async ({ linha, pagina }) => {
  const total = (await linha('Gerador').locator('[data-total] b').innerText()).trim();
  await linha('Gerador').getByRole('checkbox').check();
  const soma = await pagina.locator('#soma-sel').innerText();
  assert.match(soma, /1 selecionado/);
  assert.ok(soma.includes(total), `${soma} deveria ter ${total}`);
});

naPlanilha('recolher a categoria esconde os itens dela', {}, async ({ linha, pagina }) => {
  await pagina.locator('tr.cat').filter({ hasText: 'Estrutura geral' }).locator('td').first().click({ position: { x: 200, y: 10 } });
  assert.equal(await linha('Ambulância').isVisible(), false);
});

naPlanilha('duplicar cria outra linha do mesmo item, com o descritivo novo', {}, async ({ linha, gravou, pagina }) => {
  await linha('Gerador').getByRole('button', { name: 'Duplicar Gerador' }).click();
  await pagina.getByLabel('Descritivo da nova linha').fill('2ª parcela');
  await pagina.getByRole('button', { name: 'Duplicar', exact: true }).click();
  await pagina.waitForFunction(() => window.__falso.consultas.some((c) => c.escrita === 'insert'));
  const nova = (await gravou()).find((g) => g.escrita === 'insert').payload;
  assert.equal(nova.descritivo, '2ª parcela');
  assert.equal(nova.evento_id, 25);
  await pagina.getByText('(2ª parcela) criada').waitFor();
  assert.equal(await pagina.locator('tr.destaque [data-campo="descritivo"]').inputValue(), '2ª parcela');
});

naPlanilha('tirar um item pede confirmação e arquiva, sem apagar', {}, async ({ linha, gravou, pagina }) => {
  pagina.on('dialog', (d) => d.accept());
  await linha('Ambulância').getByRole('button', { name: 'Tirar Ambulância da planilha' }).click();
  await pagina.getByText('saiu da planilha').waitFor();
  assert.deepEqual(await gravou(), [{ escrita: 'update', payload: { arquivado: true } }]);
});

naPlanilha('desistir de tirar o item não grava nada', {}, async ({ linha, gravou, pagina }) => {
  pagina.on('dialog', (d) => d.dismiss());
  await linha('Ambulância').getByRole('button', { name: 'Tirar Ambulância da planilha' }).click();
  assert.ok(await linha('Ambulância').isVisible());
  assert.deepEqual(await gravou(), []);
});

naPlanilha('gestão aprova um item orçado', { tipo: 'gestor' }, async ({ gravou, pagina }) => {
  await pagina.getByRole('button', { name: '✓ Aprovar' }).first().click();
  await pagina.waitForFunction(() => window.__falso.consultas.some((c) => c.escrita));
  assert.deepEqual((await gravou())[0], { escrita: 'update', payload: { situacao: 'aprovado' } });
});

naPlanilha('produtor não aprova', { tipo: 'produtor' }, async ({ pagina }) => {
  assert.equal(await pagina.getByRole('button', { name: '✓ Aprovar' }).count(), 0);
});

naPlanilha('freelancer não muda quantidade nem duplica', { tipo: 'freelancer' }, async ({ linha }) => {
  assert.equal(await linha('Ambulância').locator('input[data-campo="quantidade"]').count(), 0);
  assert.equal(await linha('Ambulância').getByRole('button', { name: /^Duplicar/ }).isVisible(), false);
});

// ---------- filtros ----------
const nomesNaTela = (pagina) => pagina.locator('table.planilha tr[data-id]:visible').evaluateAll((l) => l.map((tr) => tr.querySelector('b').textContent));

naPlanilha('filtrar por categoria e por várias situações, e limpar', {}, async ({ pagina }) => {
  const total = (await nomesNaTela(pagina)).length;
  await pagina.getByLabel('Categoria', { exact: true }).selectOption({ label: 'Técnica (3)' });
  assert.deepEqual(await nomesNaTela(pagina), ['Som e Luz Palco', 'Painel de LED', 'Gerador']);
  await pagina.getByText('3 de 38 itens').waitFor();
  await pagina.getByText('TOTAL (filtrado)').waitFor();
  await pagina.getByLabel('Categoria', { exact: true }).selectOption('');
  await pagina.getByRole('button', { name: /^Situação: todas/ }).click();
  const menu = pagina.getByRole('group', { name: 'Situação' });
  await menu.getByLabel(/^Sem valor/).check();
  await menu.getByLabel(/^Pagamento solicitado/).check();
  await pagina.getByRole('button', { name: /^Situação: Sem valor \+1/ }).waitFor();
  assert.deepEqual(await nomesNaTela(pagina), ['Mesas e cadeiras', 'Gerador']);
  await pagina.keyboard.press('Escape');
  assert.equal(await menu.isVisible(), false);
  await pagina.getByRole('button', { name: 'Limpar filtros' }).click();
  assert.equal((await nomesNaTela(pagina)).length, total);
});
naPlanilha('clicar fora fecha o menu de situação; filtro sem resultado avisa', {}, async ({ pagina }) => {
  await pagina.getByRole('button', { name: /^Situação: todas/ }).click();
  await pagina.getByRole('heading', { level: 1 }).click();
  assert.equal(await pagina.getByRole('group', { name: 'Situação' }).isVisible(), false);
  await pagina.getByRole('searchbox').fill('não existe');
  await pagina.getByText('Nenhum item com esses filtros.').waitFor();
});

// ---------- seleção ----------
naPlanilha('Shift seleciona o intervalo; a categoria seleciona todos; cancelado não soma', {}, async ({ pagina, linha }) => {
  const soma = pagina.locator('#soma-sel');
  await linha('Som e Luz Palco').getByRole('checkbox').click();
  await linha('Gerador').getByRole('checkbox').click({ modifiers: ['Shift'] });
  assert.match(await soma.innerText(), /3 selecionados\s+R\$\s44\.900,00/);
  const tecnica = pagina.getByRole('checkbox', { name: 'Selecionar os itens de Técnica' });
  assert.equal(await tecnica.isChecked(), true);
  await linha('Gerador').getByRole('checkbox').click();
  assert.equal(await tecnica.evaluate((c) => c.indeterminate), true);
  await soma.getByRole('button', { name: 'Limpar' }).click();
  assert.equal(await soma.isVisible(), false);
  await pagina.getByRole('checkbox', { name: 'Selecionar os itens de Extras' }).click();
  assert.match(await soma.innerText(), /1 selecionado\s+R\$\s0,00\s+· 1 cancelado/);
});

// ---------- edição ----------
naPlanilha('Enter desce para a mesma coluna da próxima linha editável', {}, async ({ pagina, linha }) => {
  await linha('Ambulância').getByLabel('valor_unitario').press('Enter');
  assert.equal(await pagina.evaluate(() => document.activeElement.closest('tr').querySelector('b').textContent + document.activeElement.dataset.campo), 'Barricadasvalor_unitario');
});
naPlanilha('mudar o valor refaz o total da linha, da categoria e do evento', {}, async ({ pagina, linha, gravou }) => {
  const campo = linha('Ambulância').getByLabel('valor_unitario');
  await campo.fill('1.000');
  await campo.press('Tab');
  await linha('Ambulância').getByText('R$ 2.000,00').waitFor();
  assert.deepEqual(await gravou(), [{ escrita: 'update', payload: { valor_unitario: 1000 } }]);
  assert.match(await pagina.locator('tr.cat').first().innerText(), /R\$\s36\.430,00/);
  assert.match(await pagina.locator('#total').innerText(), /R\$\s225\.554,00/);
  await pagina.locator('.ultima-geral').getByText(/^hoje \d/).waitFor();
});
naPlanilha('item sem valor que ganha valor vira Estimado', { mais: { ...Object.fromEntries(['planilha_itens', 'v_planilha'].map((t) => [t, [{ id: 950, evento_id: 25, catalogo_item_id: 4, tipo_memoria: 'nenhuma', categoria_id: 1, categoria_nome: 'Estrutura geral', categoria_ordem: 1,
  ordem: 0, item_nome: 'Placa', quantidade: 2, quantidade_final: 2, frequencia: 1, valor_unitario: null, valor_total: null, unidade: 'UND', situacao: 'sem_valor', status_producao: 'pendente' }]])) } }, async ({ linha, gravou }) => {
  await linha('Placa').getByLabel('valor_unitario').fill('5');
  await linha('Placa').getByLabel('valor_unitario').press('Enter');
  await linha('Placa').getByText('Negociar', { exact: true }).waitFor();
  assert.deepEqual((await gravou()).map((g) => g.payload), [{ valor_unitario: 5 }, { situacao: 'estimado' }]);
});
naPlanilha('situação, produção, responsável, descritivo e fornecedor gravam na hora', {}, async ({ pagina, linha, gravou }) => {
  const l = linha('Ambulância');
  await l.getByLabel('Responsável').selectOption('');
  await l.getByLabel('Produção').selectOption('em_andamento');
  await l.getByLabel('Descritivo').fill(' UTI 24h ');
  await l.getByLabel('Fornecedor', { exact: true }).fill('Vida');
  await l.getByLabel('Fornecedor', { exact: true }).press('Tab');
  await l.getByLabel('Situação').selectOption('orcado');
  await l.getByRole('button', { name: '✓ Aprovar' }).waitFor();
  assert.deepEqual((await gravou()).map((g) => g.payload), [{ responsavel_id: null }, { status_producao: 'em_andamento' }, { descritivo: 'UTI 24h' }, { fornecedor_nome: 'Vida' }, { situacao: 'orcado' }]);
  assert.equal(await pagina.locator('#lista-fornecedores option').count(), 7);
});
naPlanilha('valores errados avisam e o campo volta', {}, async ({ pagina, linha, gravou }) => {
  for (const [campo, valor, aviso] of [['frequencia', '0', 'A frequência precisa ser maior que zero.'], ['valor_unitario', '-2', 'O valor não pode ser negativo.']]) {
    await linha('Ambulância').getByLabel(campo).fill(valor);
    await linha('Ambulância').getByLabel(campo).press('Tab');
    await pagina.getByText(aviso).waitFor();
  }
  assert.equal(await linha('Ambulância').getByLabel('valor_unitario').inputValue(), '750,00');
  assert.equal(await linha('Ambulância').getByLabel('frequencia').inputValue(), '1');
  assert.deepEqual(await gravou(), []);
});
test('se o banco recusa, avisa e o campo volta', async () => {
  const { pagina, fechar } = await app.abrir('planilha.html?id=25', { quebrar: 'nenhuma' });
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'planilha_itens'));
  const campo = pagina.locator('tr[data-id="93"]').getByLabel('valor_unitario');
  await campo.fill('9');
  await campo.press('Tab');
  await pagina.getByText('Não foi possível salvar Ambulância. falha de teste').waitFor();
  assert.equal(await campo.inputValue(), '750,00');
  await fechar();
});

// ---------- o que cada linha mostra ----------
naPlanilha('memória, Mão de obra, contrato e custo do artista levam ao lugar certo', {}, async ({ pagina, linha }) => {
  const destino = (l, nome) => l.getByRole('link', { name: nome }).getAttribute('href');
  assert.equal(await destino(linha('Piso e fechamentos'), '▸ Piso e fechamentos'), 'memoria.html?id=25&tipo=piso_fechamento&item=90');
  await linha('Piso e fechamentos').getByText('📄 Contrato anexado').waitFor();
  assert.equal(await destino(linha('Som e Luz Palco'), 'Subir assinado'), 'item.html?id=25&item=98#anexos');
  assert.equal(await destino(linha('Carregadores'), '▸ Mão de obra'), 'mao-de-obra.html?id=25');
  assert.equal(await linha('Carregadores').getByTitle('Vem da aba Mão de obra (soma dos dias)').count(), 2);
  assert.equal(await destino(linha('Cachê'), '♪ Artístico ↗'), 'artistico.html?id=25&at=1');
  assert.equal(await linha('Cachê').locator('input:not([type=checkbox]), select').count(), 0);
  assert.equal(await pagina.locator('tr[data-id="90"] td[data-total]').getAttribute('title').then((t) => t.replace(/\s/g, ' ')), 'Estimado: R$ 20.350,00');
});
naPlanilha('produtor não mexe no valor de item aprovado', { tipo: 'produtor' }, async ({ linha }) => {
  assert.equal(await linha('Container').getByTitle('Item aprovado: só gestor e planejamento alteram').count(), 4);   // qtd, freq., valor e situação
  assert.equal(await linha('Container').getByLabel('Situação').isDisabled(), true);
  assert.equal(await linha('Container').getByRole('button', { name: /^Tirar/ }).count(), 0);
});

// ---------- ações ----------
naPlanilha('levantar um ponto de atenção pelo item', {}, async ({ pagina, linha, gravacoes }) => {
  await linha('Ambulância').getByRole('button', { name: 'Ponto de atenção em Ambulância' }).click();
  await pagina.getByLabel('Mensagem').fill('Sem confirmação');
  await pagina.getByRole('button', { name: 'Levantar ponto', exact: true }).click();
  await pagina.getByText('Ponto de atenção levantado em "Ambulância" (prioridade 50).').waitFor();
  assert.equal((await linha('Ambulância').getByRole('button', { name: 'Ponto de atenção em Ambulância' }).innerText()).replace(/\s/g, ''), '☠1');
  assert.deepEqual((await gravacoes())[0].payload, { evento_id: 25, planilha_item_id: 93, mensagem: 'Sem confirmação', prioridade: 50 });
});
naPlanilha('Enter na janela de duplicar cria uma cópia só e não reabre a janela', {}, async ({ pagina, linha, gravou }) => {
  await linha('Gerador').getByRole('button', { name: 'Duplicar Gerador' }).click();
  await pagina.getByLabel('Descritivo da nova linha').fill('2ª parcela');
  await pagina.keyboard.press('Enter');
  await pagina.waitForFunction(() => window.__falso.consultas.some((c) => c.tab === 'planilha_itens' && c.escrita === 'insert'));
  await pagina.waitForTimeout(200);
  assert.equal(await pagina.getByRole('dialog').count(), 0);
  assert.equal((await gravou()).filter((g) => g.escrita === 'insert').length, 1);
});

naPlanilha('duplicar item com memória não copia a quantidade; sem copiar, só o básico', {}, async ({ pagina, linha, gravou }) => {
  const nova = async () => { await pagina.waitForFunction(() => document.querySelector('tr.destaque')); return (await gravou()).filter((g) => g.escrita === 'insert').at(-1).payload; };
  await linha('Barricadas').getByRole('button', { name: 'Duplicar Barricadas' }).click();
  await pagina.getByLabel('Descritivo desta linha').fill('1ª');
  await pagina.getByLabel('Descritivo da nova linha').fill('2ª');
  await pagina.getByRole('button', { name: 'Duplicar', exact: true }).click();
  const n = await nova();
  assert.deepEqual([n.quantidade, n.valor_unitario, n.ordem, n.descritivo, n.fornecedor_nome], [0, 250, 5, '2ª', 'Estrutura Forte']);
  assert.deepEqual((await gravou())[0].payload, { descritivo: '1ª' });
  await linha('Internet').getByRole('button', { name: 'Duplicar Internet' }).click();
  await pagina.getByLabel(/Copiar fornecedor/).uncheck();
  await pagina.getByRole('button', { name: 'Duplicar', exact: true }).click();
  await pagina.getByText('Nova linha de "Internet" criada logo abaixo.').waitFor();
  assert.deepEqual(Object.keys(await nova()).sort(), ['catalogo_item_id', 'descritivo', 'evento_id', 'ordem', 'quantidade', 'unidade']);
});

/** Arrasta a linha `de` pela alça até passar da metade da linha `ate`. */
async function arrastar(pagina, de, ate) {
  await ate.evaluate((e) => e.scrollIntoView({ block: 'center' }));   // as duas linhas à vista, seja qual for a altura delas neste computador
  await de.hover();
  const a = await de.locator('.alca').boundingBox(), b = await ate.boundingBox();
  await pagina.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await pagina.mouse.down();
  await pagina.mouse.move(a.x + 10, a.y + 20, { steps: 3 });
  await pagina.mouse.move(b.x + 60, b.y + b.height - 6, { steps: 8 });
  await pagina.mouse.up();
}
naPlanilha('arrastar pela alça muda a ordem dentro da categoria e grava', {}, async ({ pagina, linha, gravou }) => {
  await arrastar(pagina, linha('Som e Luz Palco'), linha('Painel de LED'));
  await pagina.waitForFunction(() => window.__falso.consultas.filter((c) => c.escrita).length === 3);
  assert.deepEqual((await nomesNaTela(pagina)).slice(8, 11), ['Painel de LED', 'Som e Luz Palco', 'Gerador']);
  assert.deepEqual((await gravou()).map((g) => g.payload), [{ ordem: 10 }, { ordem: 20 }, { ordem: 30 }]);
});
naPlanilha('com busca ligada, não deixa mudar a ordem', {}, async ({ pagina, linha, gravou }) => {
  await pagina.getByRole('searchbox').fill('e');
  await arrastar(pagina, linha('Som e Luz Palco'), linha('Painel de LED'));
  await pagina.getByText('Para mudar a ordem, tire o filtro de situação').waitFor();
  assert.deepEqual(await gravou(), []);
});

// ---------- começo ----------
naPlanilha('planilha vazia convida a adicionar', { vazias: ['v_planilha'] }, async ({ pagina }) => {
  assert.equal(await pagina.getByRole('link', { name: '+ Adicionar itens do catálogo' }).getAttribute('href'), 'adicionar-itens.html?id=25');
});
naPlanilha('mostra o aviso que veio da tela anterior', {}, async ({ pagina }) => {
  await pagina.evaluate(() => sessionStorage.setItem('backstage-aviso', 'Item tirado da planilha.'));
  await pagina.reload();
  await pagina.getByText('Item tirado da planilha.').waitFor();
});
test('erro ao carregar avisa', async () => {
  const { pagina, fechar } = await app.abrir('planilha.html?id=25', { quebrar: 'v_planilha' });
  await pagina.getByText('Não foi possível carregar a planilha. Recarregue a página em instantes.').waitFor();
  await fechar();
});
