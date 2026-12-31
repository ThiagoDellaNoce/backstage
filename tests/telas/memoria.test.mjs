// Uso das memórias de cálculo (uma tela só para as 10): editar, incluir, colar do Excel, teclado, setor, apagar e travas.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const limpo = (t) => t.replace(/\u00a0/g, ' ');
const naMemoria = (nome, tipo, passo, opcoes = {}) => test(nome, async () => {
  const tela = await app.abrir(`memoria.html?id=${opcoes.evento || 25}&tipo=${tipo}${opcoes.item ? `&item=${opcoes.item}` : ''}`, opcoes);
  const { pagina } = tela;
  const perguntas = [], resposta = { valor: true };   // true aceita, false cancela, texto responde o prompt
  pagina.on('dialog', (d) => { perguntas.push(d.message()); if (resposta.valor === false) d.dismiss(); else d.accept(typeof resposta.valor === 'string' ? resposta.valor : undefined); });
  const linhas = pagina.locator('table.memoria tr[data-id]');
  const cel = (i, campo) => linhas.nth(i).locator(`[data-campo="${campo}"]`);
  const nova = pagina.locator('#nova-item');
  const mudar = async (alvo, valor) => { await alvo.fill(String(valor)); await alvo.blur(); };
  const gravou = async (n) => {
    if (n) await pagina.waitForFunction((n) => JSON.parse(sessionStorage.getItem('__gravacoes') || '[]').filter((g) => g.escrita).length >= n, n);
    return (await tela.gravacoes()).filter((g) => g.escrita).map((g) => [g.escrita, g.tab, g.payload]);
  };
  const colar = (alvo, texto) => alvo.evaluate((el, texto) => {
    const dt = new DataTransfer();
    dt.setData('text', texto);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, texto);
  const aviso = (texto) => pagina.getByRole('status').getByText(texto).waitFor();
  const focado = () => pagina.evaluate(() => [document.activeElement.closest('tr')?.dataset.id, document.activeElement.dataset.campo || document.activeElement.id]);
  const resultado = async () => limpo(await pagina.locator('.res .destaque').innerText());
  try {
    await passo({ ...tela, linhas, cel, nova, mudar, gravou, colar, aviso, focado, resultado, perguntas, resposta });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

naMemoria('mudar a largura leva a área sugerida junto', 'piso_fechamento', async ({ cel, mudar, gravou, linhas }) => {
  await mudar(cel(0, 'largura'), '14,5');
  assert.deepEqual(await gravou(1), [['update', 'mem_piso_fechamento', { largura: 14.5, area_m2: 145 }]]);
  assert.equal(await cel(0, 'area_m2').inputValue(), '145');
  assert.equal(await linhas.nth(2).locator('td.bloq').count(), 1);   // fechamento não tem área
});

naMemoria('área ajustada à mão não é trocada; mesmo valor não grava', 'piso_fechamento', async ({ cel, mudar, gravou }) => {
  await mudar(cel(0, 'area_m2'), '130');
  await mudar(cel(0, 'comprimento'), '11');
  await mudar(cel(0, 'comprimento'), '11,00');
  assert.deepEqual((await gravou(2)).map((g) => g[2]), [{ area_m2: 130 }, { comprimento: 11 }]);
});

naMemoria('trocar o item bloqueia as medidas que não valem', 'piso_fechamento', async ({ linhas, cel, gravou }) => {
  await cel(1, 'item').selectOption('fechamento');
  assert.deepEqual(await gravou(1), [['update', 'mem_piso_fechamento', { item: 'fechamento', area_m2: null }]]);
  await linhas.nth(1).locator('[data-campo="metragem_linear"]').waitFor();
  assert.equal(await linhas.nth(1).locator('[data-campo="area_m2"]').count(), 0);
});

naMemoria('recusa texto, negativo e quebrado onde é inteiro, e devolve o valor', 'banheiro', async ({ cel, mudar, aviso, gravou }) => {
  await mudar(cel(0, 'valor_unit_normal'), 'abc');
  await aviso('Unit. normal: use só números (ex.: 1.234,50).');
  assert.equal(await cel(0, 'valor_unit_normal').inputValue(), '95,00');
  await mudar(cel(0, 'quantidade'), '-1');
  await aviso('Qtd normal: não pode ser negativo.');
  await mudar(cel(0, 'quantidade'), '2,5');
  await aviso('Qtd normal: use número inteiro.');
  assert.equal(await cel(0, 'quantidade').inputValue(), '40');
  assert.deepEqual(await gravou(), []);
});

naMemoria('nome obrigatório não fica vazio', 'cenografia', async ({ cel, mudar, aviso }) => {
  await mudar(cel(0, 'item'), ' ');
  await aviso('Item: não pode ficar vazio.');
  assert.equal(await cel(0, 'item').inputValue(), 'Backdrop');
});

naMemoria('incluir pela última linha: lista cria e leva ao campo seguinte', 'gradil_tenda', async ({ nova, linhas, cel, gravou, focado }) => {
  await nova.selectOption('gradil');
  assert.deepEqual(await gravou(1), [['insert', 'mem_gradil_tenda', { quantidade: 1, item: 'gradil', comprimento: null, largura: null, altura: null, valor_manual: null, estilo: 'gradil', ordem: 4, evento_id: 25, planilha_item_id: 91 }]]);
  assert.equal(await linhas.count(), 4);
  assert.equal(await cel(3, 'estilo').inputValue(), 'gradil');
  assert.equal((await focado())[1], 'setor_id');
  assert.equal(await nova.inputValue(), '');
});

naMemoria('incluir por texto com Enter, escapando o que foi digitado', 'mobilia', async ({ nova, cel, linhas }) => {
  await nova.fill('Mesa <b>alta</b>');
  await nova.press('Enter');
  await linhas.nth(3).waitFor();
  assert.equal(await cel(3, 'item').inputValue(), 'Mesa <b>alta</b>');
  assert.equal(await cel(3, 'quantidade').inputValue(), '1');
});

naMemoria('+ Nova linha leva para a última linha', 'mobilia', async ({ pagina, focado }) => {
  await pagina.getByRole('button', { name: '+ Nova linha' }).click();
  assert.equal((await focado())[1], 'nova-item');
});

naMemoria('Enter desce na mesma coluna, pula célula bloqueada e termina na linha nova', 'piso_fechamento', async ({ cel, focado, pagina }) => {
  await cel(0, 'area_m2').focus();
  await pagina.keyboard.press('Enter');
  assert.deepEqual(await focado(), ['2', 'area_m2']);
  await pagina.keyboard.press('Enter');
  assert.deepEqual(await focado(), [undefined, 'nova-item']);
});

naMemoria('ao gravar com Enter, o foco fica na linha de baixo', 'banheiro', async ({ cel, focado, pagina, gravou }) => {
  await cel(0, 'quantidade').focus();
  await pagina.keyboard.type('41');
  await pagina.keyboard.press('Enter');
  assert.deepEqual(await gravou(1), [['update', 'mem_banheiro', { quantidade: 41 }]]);
  assert.deepEqual(await focado(), ['2', 'quantidade']);
});

naMemoria('colar do Excel atualiza as linhas, inclui as novas e conta o que não entrou', 'mobilia', async ({ cel, colar, aviso, linhas, gravou }) => {
  await colar(cel(2, 'item'), 'Puff grande\tPalco\tLounge\t10\nTapete\tnenhures\t\t2\nVaso\tpista\tEntrada\t3\n');
  await aviso(/^3 linhas coladas\. Não entraram: linha 2: Setor "nenhures" não existe neste evento\.$/);
  assert.equal(await linhas.count(), 5);
  const g = await gravou(3);
  assert.deepEqual(g[0], ['update', 'mem_mobilia', { item: 'Puff grande', setor_id: 2, local: 'Lounge', quantidade: 10 }]);
  assert.deepEqual(g[2], ['insert', 'mem_mobilia', { quantidade: 3, item: 'Vaso', setor_id: 3, local: 'Entrada', ordem: 5, evento_id: 25, planilha_item_id: 104 }]);
});

naMemoria('colar fora da coluna que cria a linha avisa', 'mobilia', async ({ cel, colar, aviso, linhas }) => {
  await colar(cel(2, 'quantidade'), '4\n5');
  await aviso(/^1 linha colada\. Não entraram: linha 2: falta Item/);
  assert.equal(await linhas.count(), 3);
});

naMemoria('novo setor pela lista: cria, usa na linha e aparece nas outras', 'barricada', async ({ cel, aviso, gravou, resposta }) => {
  resposta.valor = 'Backstage';
  await cel(0, 'setor_id').selectOption('__novo');
  await aviso('Setor "Backstage" criado.');
  const g = await gravou(2);
  assert.deepEqual(g[0], ['insert', 'setores', { evento_id: 25, nome: 'Backstage' }]);
  assert.equal(await cel(0, 'setor_id').locator('option:checked').innerText(), 'Backstage');
  assert.equal(await cel(1, 'setor_id').getByRole('option', { name: 'Backstage' }).count(), 1);
});

naMemoria('desistir do novo setor volta ao que estava', 'barricada', async ({ cel, gravou, resposta }) => {
  resposta.valor = false;
  await cel(0, 'setor_id').selectOption('__novo');
  assert.equal(await cel(0, 'setor_id').inputValue(), '2');
  assert.deepEqual(await gravou(), []);
});

naMemoria('apagar pergunta antes e refaz os totais', 'barricada', async ({ linhas, resultado, perguntas, resposta }) => {
  assert.match(await resultado(), /48 peças/);
  resposta.valor = false;
  await linhas.nth(1).getByRole('button', { name: 'Apagar linha' }).click();
  assert.equal(await linhas.count(), 3);
  resposta.valor = true;
  await linhas.nth(1).getByRole('button', { name: 'Apagar linha' }).click();
  assert.equal(await linhas.count(), 2);
  assert.match(await resultado(), /44 peças/);
  assert.equal(perguntas[0], 'Apagar esta linha da memória?');
});

naMemoria('se o banco recusa, avisa e mostra o valor salvo', 'barricada', async ({ pagina, cel, mudar, aviso, nova }) => {
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'mem_barricada'));
  await mudar(cel(0, 'quantidade'), '50');
  await aviso('Não foi possível salvar. falha de teste');
  assert.equal(await cel(0, 'quantidade').inputValue(), '40');
  await nova.selectOption('reta');
  await aviso('Não foi possível incluir a linha. falha de teste');
  assert.equal(await nova.inputValue(), '');
}, { quebrar: 'nenhuma' });

naMemoria('valor total da lona: digitado vale no lugar do cálculo, apagar volta', 'gradil_tenda', async ({ cel, mudar, gravou }) => {
  await mudar(cel(2, 'valor_manual'), '2.500');
  await mudar(cel(2, 'valor_manual'), '');
  const g = (await gravou(1)).map((x) => x[2]);
  assert.deepEqual(g.at(-1), { valor_manual: null });
});

naMemoria('item sem valor que ganha valor vira Estimado', 'com_visual', async ({ gravou, resultado }) => {
  assert.deepEqual(await gravou(1), [['update', 'planilha_itens', { situacao: 'estimado' }]]);
  assert.match(await resultado(), /\(Estimado\)/);
}, { item: 395, mais: {
  v_planilha: [{ id: 395, evento_id: 25, item_nome: 'Placas', tipo_memoria: 'com_visual', situacao: 'sem_valor' }],
  mem_com_visual: [{ id: 50, evento_id: 25, planilha_item_id: 395, ordem: 0, item: 'Placa', largura: 1, altura: 1, m2: 1, valor_total: 90 }],
} });

naMemoria('dois itens com a mesma memória: a lista troca de item', 'com_visual', async ({ pagina, linhas }) => {
  await pagina.getByLabel('Item da planilha').selectOption({ label: 'Placas' });
  await pagina.waitForURL(/item=395$/);
  await pagina.getByText('Nenhuma linha ainda: comece pela linha de baixo (Item).').waitFor();
  assert.equal(await linhas.count(), 0);
}, { mais: { v_planilha: [{ id: 395, evento_id: 25, item_nome: 'Placas', tipo_memoria: 'com_visual', situacao: 'orcado' }] } });

naMemoria('sem o item na planilha, oferece adicionar', 'mobilia', async ({ pagina, gravou }) => {
  await pagina.getByRole('button', { name: '+ Adicionar “Mobília” à planilha' }).click();
  await pagina.waitForURL(/item=\d+$/);
  assert.deepEqual(await gravou(1), [['insert', 'planilha_itens', { evento_id: 26, catalogo_item_id: 15 }]]);
}, { evento: 26 });

naMemoria('memória que não existe avisa', 'qualquer', async ({ pagina }) => {
  await pagina.getByText('A tela da memória qualquer ainda não existe.').waitFor();
});

naMemoria('produtor só consulta a memória de item aprovado', 'piso_fechamento', async ({ pagina, cel, nova }) => {
  await pagina.getByText('Item aprovado: só gestor e planejamento alteram a memória.').waitFor();
  assert.equal(await cel(0, 'largura').isDisabled(), true);
  assert.equal(await nova.count(), 0);
  assert.equal(await pagina.getByRole('button', { name: '+ Nova linha' }).count(), 0);
}, { tipo: 'produtor' });

naMemoria('freelancer vê medidas, sem nenhum R$', 'gradil_tenda', async ({ pagina, cel }) => {
  assert.doesNotMatch(await pagina.locator('main').innerText(), /R\$/);
  assert.equal(await cel(0, 'valor_unitario').count(), 0);
}, { tipo: 'freelancer' });
