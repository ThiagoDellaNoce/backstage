// Uso da aba Mão de obra (UC48): pessoas por dia, teclado, arrastar, fornecedor, unitário, responsável, dias à mostra e travas.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const naMaoDeObra = (nome, passo, opcoes = {}) => test(nome, async () => {
  const tela = await app.abrir(opcoes.url || 'mao-de-obra.html?id=25', opcoes);
  const { pagina } = tela;
  const perguntas = [];
  let resposta = true;
  pagina.on('dialog', (d) => { perguntas.push(d.message()); if (resposta) d.accept(); else d.dismiss(); });
  const quadro = (q) => pagina.getByRole('region', { name: q });
  const linha = (q, i = 0) => quadro(q).locator('tr[data-id]').nth(i);
  const celula = (q, dia, i = 0) => linha(q, i).locator(`[data-dia="${dia}"]`);
  const resumo = (q) => quadro(q).locator('[data-resumo]').innerText().then(limpo);
  const somaDoDia = (q, dia) => quadro(q).locator(`[data-soma="${dia}"]`).innerText();
  const geral = () => pagina.locator('#mo-geral').innerText().then(limpo);
  const digitar = async (alvo, valor) => { await alvo.fill(String(valor)); await alvo.blur(); };
  const gravou = async () => (await tela.gravacoes()).filter((g) => g.escrita).map((g) => [g.escrita, g.tab, g.payload]);
  const focado = () => pagina.evaluate(() => [document.activeElement.closest('tr')?.dataset.id, document.activeElement.dataset.dia]);
  try {
    await passo({ ...tela, quadro, linha, celula, resumo, somaDoDia, geral, digitar, gravou, focado, perguntas, recusar: () => { resposta = false; } });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});
const limpo = (t) => t.replace(/\u00a0/g, ' ');
const dia = (item, d, n) => ({ evento_id: 25, planilha_item_id: item, dia_relativo: d, quantidade: n });

naMaoDeObra('digitar pessoas grava o dia e refaz as contas da linha, do quadro e do evento', async ({ celula, linha, resumo, somaDoDia, geral, digitar, gravou }) => {
  assert.equal(await geral(), '178 diárias · R$ 35.180,00');
  await digitar(celula('Carregadores', 0, 1), 5);
  assert.equal(await linha('Carregadores', 1).locator('[data-diarias]').innerText(), '15');
  assert.equal(limpo(await linha('Carregadores', 1).locator('[data-final]').innerText()), 'R$ 2.475,00');
  assert.equal(await resumo('Carregadores'), '56 diárias · R$ 9.855,00');
  assert.equal(await somaDoDia('Carregadores', 0), '5');
  assert.equal(await geral(), '183 diárias · R$ 36.005,00');
  assert.deepEqual(await gravou(), [['insert', 'mao_obra_dias', [dia(301, 0, 5)]]]);
});

naMaoDeObra('apagar o número apaga o dia; repetir o mesmo número não grava', async ({ celula, resumo, digitar, gravou }) => {
  await digitar(celula('Carregadores', 1, 1), 4);
  await digitar(celula('Carregadores', 1, 1), '');
  assert.equal(await resumo('Carregadores'), '47 diárias · R$ 8.370,00');
  assert.deepEqual((await gravou()).map((g) => g.slice(0, 2)), [['delete', 'mao_obra_dias']]);
});

naMaoDeObra('só aceita número inteiro de pessoas', async ({ pagina, celula, digitar, gravou }) => {
  await digitar(celula('Carregadores', 1, 1), 'x7');
  await pagina.getByRole('status').getByText('Use só número inteiro de pessoas (ex.: 7).').waitFor();
  assert.equal(await celula('Carregadores', 1, 1).inputValue(), '4');
  assert.deepEqual(await gravou(), []);
});

naMaoDeObra('se o banco recusa o dia, o número antigo volta e a tela avisa', async ({ pagina, celula, resumo }) => {
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'mao_obra_dias'));
  await celula('Carregadores', 1, 1).fill('9');
  await celula('Carregadores', 1, 1).blur();
  await pagina.getByRole('status').getByText('Não foi possível salvar. falha de teste').waitFor();
  assert.equal(await celula('Carregadores', 1, 1).inputValue(), '4');
  assert.equal(await resumo('Carregadores'), '51 diárias · R$ 9.030,00');
}, { quebrar: 'nenhuma' });

naMaoDeObra('teclado: setas andam, Enter desce gravando e sai na última linha', async ({ pagina, celula, focado, gravou }) => {
  await celula('Carregadores', -2).focus();
  await pagina.keyboard.press('ArrowRight');
  assert.deepEqual(await focado(), ['300', '-1']);
  await pagina.keyboard.press('ArrowLeft');
  await pagina.keyboard.type('6');   // o foco seleciona o número: digitar troca
  await pagina.keyboard.press('Enter');
  assert.deepEqual(await focado(), ['301', '-2']);
  await pagina.keyboard.press('ArrowUp');
  assert.deepEqual(await focado(), ['300', '-2']);
  await pagina.keyboard.press('ArrowDown');
  await pagina.keyboard.press('Enter');
  assert.deepEqual(await focado(), [undefined, undefined]);
  assert.deepEqual(await gravou(), [['insert', 'mao_obra_dias', [dia(300, -2, 6)]]]);
});

naMaoDeObra('arrastar a partir de um número repete nos outros dias, numa gravação só', async ({ pagina, celula, somaDoDia, gravou }) => {
  const meio = async (c) => { const b = await c.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await celula('Brigadistas', -1).scrollIntoViewIfNeeded();
  await pagina.mouse.move(...await meio(celula('Brigadistas', -1)));
  await pagina.mouse.down();
  await pagina.mouse.move(...await meio(celula('Brigadistas', -2)));
  await pagina.mouse.move(...await meio(celula('Brigadistas', -3)), { steps: 4 });
  assert.equal(await celula('Brigadistas', -3).inputValue(), '2');
  await pagina.mouse.up();
  await pagina.waitForFunction(() => sessionStorage.getItem('__gravacoes'));
  assert.equal(await somaDoDia('Brigadistas', -3), '2');
  assert.deepEqual(await gravou(), [['insert', 'mao_obra_dias', [dia(304, -2, 2), dia(304, -3, 2)]]]);
});

naMaoDeObra('novo fornecedor vira item da planilha; com dia e unitário passa a Estimado', async ({ pagina, quadro, linha, celula, resumo, digitar, gravou }) => {
  const novo = quadro('Limpeza').getByLabel('Novo fornecedor em Limpeza');
  await novo.fill('Brilho <Total>');
  await novo.press('Enter');
  await linha('Limpeza', 1).waitFor();
  assert.equal(await linha('Limpeza', 1).getByLabel('Fornecedor', { exact: true }).inputValue(), 'Brilho <Total>');
  assert.equal(await linha('Limpeza', 1).locator('[data-unit]').evaluate((e) => e === document.activeElement), true);
  assert.equal(await novo.inputValue(), '');
  const id = Number(await linha('Limpeza', 1).getAttribute('data-id'));
  await pagina.evaluate((id) => { window.__id = id; }, id);
  await digitar(linha('Limpeza', 1).locator('[data-unit]'), '180,5');
  assert.equal(await linha('Limpeza', 1).locator('[data-unit]').inputValue(), '180,50');
  await digitar(celula('Limpeza', 0, 1), 2);
  assert.equal(await resumo('Limpeza'), '33 diárias · R$ 5.011,00');
  const g = await gravou();
  assert.deepEqual(g.slice(0, 3), [
    ['insert', 'planilha_itens', { evento_id: 25, catalogo_item_id: 20, fornecedor_nome: 'Brilho <Total>', unidade: 'Diária', quantidade: 0, frequencia: 1, valor_unitario: 0 }],
    ['update', 'planilha_itens', { valor_unitario: 180.5 }],
    ['insert', 'mao_obra_dias', [dia(id, 0, 2)]],
  ]);
});

naMaoDeObra('item sem valor vira Estimado quando ganha valor', async ({ pagina, celula, digitar, gravou }) => {
  await digitar(celula('Limpeza', -3, 1), 2);
  await pagina.waitForFunction(() => JSON.parse(sessionStorage.getItem('__gravacoes')).filter((g) => g.escrita).length === 2);
  assert.deepEqual((await gravou())[1], ['update', 'planilha_itens', { situacao: 'estimado' }]);
}, { mais: { v_planilha: [{ id: 390, evento_id: 25, catalogo_item_id: 20, fornecedor_nome: null, quantidade: 3, frequencia: 2, valor_unitario: 100, situacao: 'sem_valor', ordem: 500 }] } });

naMaoDeObra('sem dias marcados vale o que foi digitado na planilha', async ({ linha }) => {
  const final = linha('Limpeza', 1).locator('[data-final] b');
  assert.equal(limpo(await final.innerText()), 'ⓘ R$ 600,00');
  assert.match(await final.getAttribute('title'), /^Digitado na planilha: 3 × 2\./);
}, { mais: { v_planilha: [{ id: 390, evento_id: 25, catalogo_item_id: 20, fornecedor_nome: null, quantidade: 3, frequencia: 2, valor_unitario: 100, situacao: 'estimado', ordem: 500 }] } });

naMaoDeObra('unitário e fornecedor: grava a mudança, recusa texto e valor negativo', async ({ pagina, linha, digitar, gravou }) => {
  const unit = linha('Carregadores', 1).locator('[data-unit]'), forn = linha('Carregadores', 1).getByLabel('Fornecedor', { exact: true });
  await digitar(unit, 'abc');
  await pagina.getByText('Use só números no valor (ex.: 180,00).').waitFor();
  assert.equal(await unit.inputValue(), '165,00');
  await digitar(unit, '-3');
  assert.equal(await unit.inputValue(), '165,00');
  await digitar(unit, '170');
  await digitar(forn, ' Carga Nova ');
  assert.equal(await forn.inputValue(), 'Carga Nova');
  await digitar(forn, 'Carga Nova');
  assert.deepEqual(await gravou(), [['update', 'planilha_itens', { valor_unitario: 170 }], ['update', 'planilha_itens', { fornecedor_nome: 'Carga Nova' }]]);
  assert.equal(await pagina.locator('#aviso').isVisible(), false);
});

naMaoDeObra('tirar pergunta antes, arquiva o item e tira a linha', async ({ quadro, linha, resumo, gravou, perguntas, recusar }) => {
  await linha('Barman', 1).hover();   // o × aparece ao passar o mouse
  await linha('Barman', 1).getByRole('button', { name: 'Tirar Equipe Extra' }).click();
  assert.match(perguntas[0], /^Tirar "Equipe Extra" de Barman\?/);
  assert.equal(await quadro('Barman').locator('tr[data-id]').count(), 1);
  assert.deepEqual(await gravou(), [['update', 'planilha_itens', { arquivado: true }]]);
  assert.equal(await resumo('Barman'), '20 diárias · R$ 4.600,00');
  recusar();
  await linha('Barman').hover();
  await linha('Barman').getByRole('button', { name: /^Tirar/ }).click();
  assert.equal((await gravou()).length, 1);
});

naMaoDeObra('responsável do quadro: escolher grava, Planejamento apaga', async ({ quadro, gravou }) => {
  const resp = quadro('Barman').getByLabel(/^Responsável por Barman/);
  assert.equal(await resp.inputValue(), '');
  await resp.selectOption({ label: 'Rafael Lima' });
  await resp.selectOption({ label: 'Planejamento' });
  const g = await gravou();
  assert.equal(g[0][2].quadro, 'barman');
  assert.deepEqual(g.map((x) => x.slice(0, 2)), [['insert', 'mao_obra_responsaveis'], ['delete', 'mao_obra_responsaveis']]);
});

naMaoDeObra('se o banco recusa o responsável, a escolha volta', async ({ pagina, quadro }) => {
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'mao_obra_responsaveis'));
  const resp = quadro('Barman').getByLabel(/^Responsável por Barman/);
  await resp.selectOption({ label: 'Rafael Lima' });
  await pagina.getByText('Não foi possível mudar o responsável. falha de teste').waitFor();
  assert.equal(await resp.inputValue(), '');
}, { quebrar: 'nenhuma' });

naMaoDeObra('mostrar mais dias antes e depois, nos cinco quadros', async ({ pagina }) => {
  const cabecalhos = () => pagina.locator('table.mo').first().locator('thead th').allInnerTexts().then((l) => l.slice(1).map((t) => t.split('\n')[0]));
  await pagina.getByRole('button', { name: /mostrar dia antes/ }).click();
  await pagina.getByRole('button', { name: /mostrar dia depois/ }).click();
  const l = await cabecalhos();
  assert.deepEqual([l[0], l.at(-1), l.length], ['D-8', 'D+4', 13]);
  assert.equal(await pagina.locator('table.mo thead').getByText('D-8').count(), 5);
});

naMaoDeObra('no celular os cinco quadros rolam juntos', async ({ pagina }) => {
  const posicoes = () => pagina.locator('.mo-quadro .tw').evaluateAll((l) => l.map((e) => Math.round(e.scrollLeft)));
  const cabe = await pagina.locator('.mo-quadro .tw').first().evaluate((e) => e.scrollWidth - e.clientWidth);
  if (cabe > 60) {
    await pagina.locator('.mo-quadro .tw').nth(1).evaluate((e) => { e.scrollLeft = 60; });
    await pagina.waitForFunction(() => [...document.querySelectorAll('.mo-quadro .tw')].every((e) => Math.abs(e.scrollLeft - 60) < 2));
  }
  assert.equal(new Set(await posicoes()).size, 1);
}, { url: 'mao-de-obra.html?id=25', mais: { mao_obra_dias: [{ id: 99, evento_id: 25, planilha_item_id: 305, dia_relativo: -40, quantidade: 1 }] } });

naMaoDeObra('produtor: item aprovado fica travado, sem Tirar', async ({ celula, linha }) => {
  assert.equal(await celula('Carregadores', 1).isDisabled(), true);
  assert.equal(await linha('Carregadores').locator('[data-tirar]').count(), 0);
  assert.equal(await celula('Carregadores', 1, 1).isDisabled(), false);
}, { tipo: 'produtor' });

naMaoDeObra('freelancer não vê nenhum valor em R$', async ({ pagina, geral }) => {
  assert.equal(await geral(), '178 diárias');
  assert.doesNotMatch(await pagina.locator('main').innerText(), /R\$/);
}, { tipo: 'freelancer' });
