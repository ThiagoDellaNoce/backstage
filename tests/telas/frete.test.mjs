// Uso da Lista de frete (UC41): montar, ordenar, agrupar, copiar, registrar saída e retorno.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const naLista = (nome, passo, { id = 25, ancora = '', ...opcoes } = {}) => test(nome, async () => {
  const tela = await app.abrir(`frete.html?id=${id}${ancora}`, opcoes);
  const { pagina } = tela;
  const linhas = pagina.locator('table.frete tr[data-id]');
  const linha = (id_) => pagina.locator(`table.frete tr[data-id="${id_}"]`);
  const novas = pagina.getByLabel('Adicionar item');
  /** Ids na ordem da tela, com o nome do grupo antes: ['Produção', 1, 2, 'Bar', 5] */
  const ordem = () => pagina.locator('table.frete tbody tr').evaluateAll((trs) => trs.filter((t) => !t.classList.contains('frete-add')).map((t) => (t.dataset.id ? Number(t.dataset.id) : t.querySelector('b').textContent)));
  const kpi = async (titulo) => (await pagina.locator('.kpi').filter({ hasText: titulo }).innerText()).split('\n').filter(Boolean).slice(1);
  const janela = pagina.locator('dialog.janela');
  const falhar = (t) => pagina.evaluate((x) => localStorage.setItem('__quebrar', x), t);
  const gravou = async () => (await tela.gravacoes()).map((g) => [g.escrita, g.tab.replace('frete_', ''), g.payload]);
  const grupo = (texto) => pagina.locator('tr.frete-grupo').filter({ hasText: texto });
  try {
    await passo({ ...tela, linhas, linha, novas, ordem, kpi, janela, falhar, gravou, grupo });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});
const INTEIRA = ['Produção', 1, 2, 3, 4, 'Bar', 5, 6, 7];

// ---------- montar ----------
naLista('adicionar: do estoque entra reservado no grupo; nome que não existe entra como avulso', async ({ pagina, novas, ordem, kpi, gravou }) => {
  await novas.nth(1).fill('fita GAFFER');
  await pagina.getByLabel('Quantidade do novo item').nth(1).fill('3');
  await novas.nth(1).press('Enter');
  await pagina.getByText('Fita gaffer reservado.').waitFor();
  await novas.first().fill('Gelo');
  await novas.first().press('Enter');
  await pagina.getByText('Gelo entrou como avulso.').waitFor();
  assert.deepEqual(await gravou(), [
    ['insert', 'itens', { evento_id: 25, grupo_id: 2, ordem: 8, quantidade: 3, estoque_item_id: 4, deposito_id: 2 }],
    ['insert', 'itens', { evento_id: 25, grupo_id: 1, ordem: 5, quantidade: 1, nome: 'Gelo' }]]);
  assert.equal((await ordem()).length, INTEIRA.length + 2);
  assert.deepEqual(await kpi('Itens na lista'), ['9', '2 grupos']);
  assert.equal(await novas.first().inputValue(), '');
  assert.equal(await novas.first().evaluate((x) => x === document.activeElement), true);   // pronto para o próximo
});

naLista('adicionar: quantidade precisa ser maior que zero', async ({ pagina, novas, gravou }) => {
  const qtd = pagina.getByLabel('Quantidade do novo item').first();
  await qtd.fill('0');
  await qtd.press('Enter');
  assert.equal(await novas.first().evaluate((x) => x === document.activeElement), true);
  await novas.first().fill('Gelo');
  await novas.first().press('Enter');
  await pagina.getByText('Quantidade maior que zero.').waitFor();
  assert.deepEqual(await gravou(), []);
});

naLista('botões + Do estoque, + Item avulso e + Grupo', async ({ pagina, novas, janela, grupo, gravou }) => {
  await pagina.getByRole('button', { name: 'Só avulsos' }).click();
  assert.equal(await novas.count(), 0);
  await pagina.getByRole('button', { name: '+ Do estoque' }).click();
  assert.equal(await novas.first().evaluate((x) => x === document.activeElement), true);
  await pagina.getByRole('button', { name: '+ Item avulso' }).click();
  await janela.getByRole('textbox').fill('Água');
  await janela.getByRole('textbox').press('Enter');
  await pagina.getByText('Água entrou como avulso.').waitFor();
  await grupo('Sem grupo').waitFor();
  await pagina.getByRole('button', { name: '+ Grupo' }).click();
  await janela.getByRole('button', { name: 'OK' }).click();   // vazio não passa
  await janela.getByLabel('Nome do grupo').fill('Limpeza');
  await janela.getByRole('button', { name: 'OK' }).click();
  await pagina.getByText('Grupo criado.').waitFor();
  assert.deepEqual(await gravou(), [['insert', 'itens', { evento_id: 25, grupo_id: null, ordem: 1, quantidade: 1, nome: 'Água' }], ['insert', 'grupos', { evento_id: 25, nome: 'Limpeza', ordem: 3 }]]);
});

naLista('lista vazia', async ({ pagina, novas, kpi }) => {
  await pagina.getByText('Lista vazia: adicione itens do estoque ou avulsos.').waitFor();
  assert.equal(await novas.count(), 1);
  assert.deepEqual(await kpi('Itens na lista'), ['0', '0 grupos']);
  for (const nome of ['Imagem p/ celular', 'Registrar saída', 'Registrar retorno']) assert.equal(await pagina.getByRole('button', { name: nome }).isDisabled(), true);
}, { id: 26 });

naLista('editar na linha: quantidade, depósito, separado, observação e nome do avulso', async ({ pagina, linha, gravou }) => {
  await linha(2).getByLabel('Quantidade').fill('30');
  await linha(2).getByLabel('Quantidade').press('Tab');
  await linha(2).getByText('só 23 disponível').waitFor();
  await linha(4).getByLabel('Separado').click();
  await pagina.getByText('Separando no depósito · 4 de 6').waitFor();
  await linha(4).getByLabel('Observação').fill(' com tripé ');
  await linha(4).getByLabel('Observação').blur();
  await linha(7).getByLabel('Nome do item avulso').fill('Copos');
  await linha(7).getByLabel('Nome do item avulso').blur();
  await linha(1).getByLabel('Sai de').selectOption({ index: 0 });
  await pagina.waitForFunction(() => JSON.parse(sessionStorage.getItem('__gravacoes')).length === 5);
  assert.deepEqual((await gravou()).map((g) => g[2]), [{ quantidade: 30 }, { separado: true }, { observacao: 'com tripé' }, { nome: 'Copos' }, { deposito_id: 1 }]);
}, { mais: { v_estoque_deposito: [{ item_id: 8, deposito_id: 1, guardado: true, qtd: 5, reservado: 0, disponivel: 5 }] } });

naLista('editar na linha: valores que não valem não são gravados', async ({ pagina, linha, gravou }) => {
  await linha(2).getByLabel('Quantidade').fill('0');
  await linha(2).getByLabel('Quantidade').blur();
  await pagina.getByText('Quantidade maior que zero.').waitFor();
  await linha(7).getByLabel('Nome do item avulso').fill(' ');
  await linha(7).getByLabel('Nome do item avulso').blur();
  await pagina.getByText('O item avulso precisa de nome.').waitFor();
  assert.deepEqual(await gravou(), []);
});

naLista('tirar da lista, e erro do banco aparece no alto', async ({ pagina, linha, ordem, falhar }) => {
  await falhar('frete_itens');
  await linha(7).getByRole('button', { name: 'Tirar da lista' }).click();
  await pagina.getByText('falha de teste').waitFor();
  await falhar('nenhuma');
  await linha(7).getByRole('button', { name: 'Tirar da lista' }).click();
  await pagina.getByText('Copos descartáveis (caixa) saiu da lista.').waitFor();
  assert.deepEqual(await ordem(), INTEIRA.slice(0, -1));
}, { quebrar: 'nenhuma' });

naLista('filtros', async ({ pagina, ordem, novas }) => {
  for (const [filtro, esperado] of [['Só avulsos', ['Produção', 'Bar', 7]], ['Falta separar', ['Produção', 4, 'Bar', 5, 6, 7]], ['Só do estoque', INTEIRA.slice(0, -1)], ['Mostrar tudo', INTEIRA]]) {
    await pagina.getByRole('button', { name: filtro }).click();
    assert.deepEqual(await ordem(), esperado, filtro);
  }
  assert.equal(await novas.count(), 2);
});

// ---------- grupos e ordem ----------
naLista('grupos: subir, renomear e apagar', async ({ pagina, grupo, ordem, janela, gravou }) => {
  assert.equal(await grupo('Produção').getByRole('button', { name: 'Subir grupo' }).isDisabled(), true);
  assert.equal(await grupo('Bar').getByRole('button', { name: 'Descer grupo' }).isDisabled(), true);
  await grupo('Bar').getByRole('button', { name: 'Subir grupo' }).click();
  await pagina.waitForFunction(() => document.querySelector('tr.frete-grupo b').textContent === 'Bar');
  assert.deepEqual(await ordem(), ['Bar', 5, 6, 7, 'Produção', 1, 2, 3, 4]);
  await grupo('Bar').getByRole('button', { name: 'Renomear grupo' }).click();
  assert.equal(await janela.getByLabel('Nome do grupo').inputValue(), 'Bar');
  await janela.getByLabel('Nome do grupo').fill('Bar 1');
  await janela.getByRole('button', { name: 'OK' }).click();
  await grupo('Bar 1').getByRole('button', { name: 'Apagar grupo' }).click();
  await janela.getByText('Apagar o grupo Bar 1? Os itens dele continuam na lista, sem grupo.').waitFor();
  await janela.getByRole('button', { name: 'Apagar grupo' }).click();
  await pagina.getByText('Grupo apagado.').waitFor();
  assert.deepEqual(await ordem(), ['Sem grupo', 5, 6, 7, 'Produção', 1, 2, 3, 4]);
  assert.deepEqual(await gravou(), [['update', 'grupos', { ordem: 1 }], ['update', 'grupos', { ordem: 2 }], ['update', 'grupos', { nome: 'Bar 1' }], ['delete', 'grupos', null]]);
});

const arrastado = (pagina, n) => pagina.waitForFunction((x) => JSON.parse(sessionStorage.getItem('__gravacoes') || '[]').length >= x, n);
/** Arrasta devagar, como uma pessoa, passando pelas linhas do caminho. */
async function levar(pagina, alca, destino) {
  await destino.scrollIntoViewIfNeeded();
  const de = await alca.boundingBox(), ate = await destino.boundingBox();
  const x = de.x + 4, y = de.y + 6, dy = ate.y + ate.height / 2 - y;
  await pagina.mouse.move(x, y);
  await pagina.mouse.down();
  for (let i = 1; i <= 10; i++) { await pagina.mouse.move(x + i, y + (dy * i) / 10); await pagina.waitForTimeout(20); }
  await pagina.mouse.up();
}
naLista('arrastar pela alça: dentro do grupo e para outro grupo', async ({ pagina, linha, ordem, gravou }) => {
  await linha(3).hover();
  await linha(3).locator('.alca').dragTo(linha(1), { targetPosition: { x: 30, y: 3 } });
  await arrastado(pagina, 3);
  assert.deepEqual(await ordem(), ['Produção', 3, 1, 2, 4, 'Bar', 5, 6, 7]);
  assert.deepEqual((await gravou()).slice(0, 3).map((g) => g[2]), [{ grupo_id: 1, ordem: 1 }, { grupo_id: 1, ordem: 2 }, { grupo_id: 1, ordem: 3 }]);
  await pagina.waitForTimeout(300);
  await levar(pagina, linha(1).locator('.alca'), linha(6));
  await pagina.waitForFunction(() => JSON.parse(sessionStorage.getItem('__gravacoes')).some((g) => g.payload.grupo_id === 2 && g.payload.ordem) && !document.querySelector('tr.arrastando'));
  await pagina.waitForTimeout(300);
  const depois = await ordem();
  assert.deepEqual(depois.slice(0, 5), ['Produção', 3, 2, 4, 'Bar']);   // o 1 foi para o Bar
  assert.ok(depois.slice(5).includes(1), String(depois));
});

naLista('com filtro, não deixa mudar a ordem', async ({ pagina, linha, gravou }) => {
  await pagina.getByRole('button', { name: 'Só do estoque' }).click();
  await linha(3).locator('.alca').dragTo(linha(1), { targetPosition: { x: 30, y: 3 } });
  assert.deepEqual(await gravou(), []);
});

naLista('no celular, arrastar com o dedo', async ({ pagina, linha, ordem }) => {
  const alca = linha(2).locator('.alca');
  await alca.scrollIntoViewIfNeeded();
  const de = await alca.boundingBox(), ate = await linha(1).boundingBox();
  const cdp = await pagina.context().newCDPSession(pagina);
  const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const x = de.x + de.width / 2, y = de.y + de.height / 2;
  await toque('touchStart', x, y);
  for (const parte of [0.3, 0.6, 0.9, 1, 1]) await toque('touchMove', x, y + (ate.y + 4 - y) * parte);
  await toque('touchEnd');
  await arrastado(pagina, 2);
  assert.deepEqual((await ordem()).slice(0, 4), ['Produção', 2, 1, 3]);
}, { tamanho: 'celular' });

// ---------- copiar ----------
naLista('copiar de outro evento: aproveita o grupo de mesmo nome', async ({ pagina, janela, gravou }) => {
  await pagina.getByRole('button', { name: 'Copiar de outro evento' }).click();
  const opcoes = janela.getByLabel('Evento').locator('option');
  await opcoes.first().waitFor({ state: 'attached' });
  assert.deepEqual(await opcoes.allInnerTexts(), ['Festival Horizonte · 13/12 · 7 itens', 'Corrida das Luzes · 21/11 · 2 itens']);
  await janela.getByRole('button', { name: 'Copiar' }).click();
  await pagina.getByText('7 itens copiados.').waitFor();
  const g = await gravou();
  assert.deepEqual(g[0], ['insert', 'grupos', { evento_id: 26, nome: 'Produção', ordem: 6 }]);
  assert.equal(g.length, 2);
  assert.deepEqual(g[1][2][0], { evento_id: 26, grupo_id: 900000, ordem: 1001, estoque_item_id: 8, nome: null, quantidade: 12, deposito_id: 2, observacao: null });
  assert.equal(g[1][2][4].grupo_id, 60);
}, { id: 26, mais: { frete_grupos: [{ id: 60, evento_id: 26, nome: 'BAR', ordem: 5 }] } });

naLista('sem outra lista para copiar', async ({ pagina, janela }) => {
  await pagina.getByRole('button', { name: 'Copiar de outro evento' }).click();
  await janela.getByText('Nenhum outro evento com lista de frete.').waitFor();
  assert.equal(await janela.getByRole('button', { name: 'Copiar' }).isDisabled(), true);
}, { vazias: ['frete_itens'] });

// ---------- saída e retorno ----------
naLista('registrar saída: marca o que há no depósito e grava um movimento por item', async ({ pagina, janela, gravou, falhar }) => {
  await pagina.getByRole('button', { name: 'Registrar saída' }).click();
  await janela.getByRole('button', { name: 'Registrar saída · 6 itens, 64 peças' }).waitFor();
  await janela.getByText('1 item avulso (bebidas, copos, compras) não entra aqui').waitFor();
  assert.equal(await janela.getByLabel('Volta prevista').inputValue(), '2026-12-13');
  const item = (nome) => janela.locator('tbody tr').filter({ hasText: nome });
  for (const nome of ['Extensão', 'Cone', 'Refletor', 'Caixa']) await item(nome).getByRole('checkbox').uncheck();
  await item('Rádio HT').getByLabel('Quantidade que saiu').fill('13');
  await janela.getByRole('button', { name: /2 itens, 23 peças/ }).click();
  await janela.getByText('"Rádio HT": no máximo 12').waitFor();
  await item('Rádio HT').getByLabel('Quantidade que saiu').fill('5');
  await janela.getByLabel('Responsável (quem levou)').fill('João');
  await janela.getByLabel('Transporte').fill('Caminhão');
  const registrar = janela.getByRole('button', { name: /2 itens, 15 peças/ });
  await falhar('estoque_movimentos');
  await registrar.click();
  await janela.getByText('falha de teste').waitFor();
  await falhar('nenhuma');
  await registrar.click();
  await pagina.getByText('Saída registrada: 2 itens, 15 peças.').waitFor();
  const movimentos = (await gravou()).at(-1)[2];
  assert.equal(movimentos.length, 2);
  const { data, ...primeiro } = movimentos[0];
  assert.match(data, /^2026-12-01T13:00/);
  assert.deepEqual(primeiro, { tipo: 'saida', estoque_item_id: 8, de_deposito_id: 2, evento_id: 25, frete_item_id: 1, quantidade: 5, responsavel: 'João', transporte: 'Caminhão', volta_prevista: '2026-12-13' });
}, { quebrar: 'nenhuma' });

naLista('registrar retorno: volta, avaria e perda; o que falta continua fora', async ({ pagina, janela, gravou }) => {
  const item = (nome) => janela.locator('tbody tr').filter({ hasText: nome });   // a janela abre sozinha com #retorno
  await janela.getByRole('button', { name: 'Registrar retorno' }).click();
  await janela.getByText('Nada para registrar: preencha quanto voltou.').waitFor();
  await janela.getByRole('button', { name: 'Marcar tudo como voltou ok' }).click();
  await janela.getByText('Resumo: 26 voltam ao depósito · 0 para manutenção · 0 perda · 0 continuam fora.').waitFor();
  await item('Cone').getByLabel('ok').fill('19');
  await item('Cone').getByLabel('perda').fill('3');
  await janela.getByRole('button', { name: 'Registrar retorno' }).click();
  await janela.getByText('passa do que está fora (20)').waitFor();
  await item('Cone').getByLabel('ok').fill('10');
  await item('Cone').getByLabel('avaria').fill('1');
  await item('Cone').getByLabel('Volta para').selectOption({ label: 'Galpão Central' });
  await item('Cone').getByLabel('Observação').fill('quebrou');
  await janela.getByRole('button', { name: 'Registrar retorno' }).click();
  await pagina.getByText('Retorno registrado: 16 de volta ao depósito, 1 em manutenção, 3 perdidas; 6 continuam fora.').waitFor();
  const [[, , movimentos]] = await gravou();
  assert.deepEqual(movimentos.map((m) => [m.tipo, m.estoque_item_id, m.quantidade, m.para_deposito_id, m.observacao]), [
    ['retorno', 8, 6, 2, null], ['retorno', 2, 10, 1, 'quebrou'], ['manutencao', 2, 1, undefined, 'quebrou'], ['perda', 2, 3, undefined, 'quebrou']]);
}, { id: 24, ancora: '#retorno' });

naLista('depois de sair: etapa, contas e o que fica travado', async ({ pagina, linha, kpi }) => {
  assert.equal(await pagina.locator('.frete-etapas [aria-current=step]').innerText(), 'Saiu · 2 de 2');
  assert.deepEqual(await kpi('Saíram'), ['2 / 2', '26 peças fora']);
  assert.match(await linha(20).innerText(), /6 \/ 6[\s\S]*6 fora/);
  assert.equal(await linha(20).getByLabel('Sai de').isDisabled(), true);
  assert.equal(await linha(20).getByRole('button', { name: 'Tirar da lista' }).count(), 0);
  assert.equal(await pagina.getByRole('button', { name: 'Registrar saída' }).isDisabled(), true);
}, { id: 24 });

// ---------- imagem e permissões ----------
naLista('imagem para o celular abre com a lista e guarda as opções', async ({ pagina, janela, gravou }) => {
  await pagina.getByRole('button', { name: 'Imagem p/ celular' }).click();
  await janela.locator('canvas').waitFor();
  await janela.getByRole('checkbox').first().click();
  await janela.getByRole('button', { name: 'Fechar' }).first().click();
  await janela.waitFor({ state: 'detached' });
  await arrastado(pagina, 1);
  assert.deepEqual((await gravou())[0].slice(0, 2), ['insert', 'listas']);
});

naLista('tela desligada no checklist: avisa, mas a lista continua', async ({ pagina, linhas }) => {
  await pagina.getByText('A tela Lista de frete está desligada no checklist deste evento').waitFor();
  assert.equal(await linhas.count(), 7);
}, { vazias: ['evento_modulos'] });

naLista('produtor monta a lista, mas não apaga', async ({ pagina, linhas }) => {
  await linhas.first().waitFor();
  for (const nome of ['Tirar da lista', 'Apagar grupo']) assert.equal(await pagina.getByRole('button', { name: nome }).filter({ visible: true }).count(), 0);
  await pagina.getByRole('button', { name: '+ Grupo' }).waitFor();
}, { tipo: 'produtor' });

naLista('evento que não existe', async ({ pagina }) => {
  await pagina.getByText('Evento não encontrado, ou você não está na equipe dele.').waitFor();
}, { id: 999 });

naLista('se o banco falhar, avisa', async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar a lista de frete.').waitFor();
}, { quebrar: 'frete_grupos' });
