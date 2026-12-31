// Uso do Adicionar itens (UC20): marcar itens do catálogo e levar para a planilha do evento.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const noCatalogo = (nome, passo, { url = 'adicionar-itens.html?id=26', ...opcoes } = {}) => test(nome, async () => {
  const tela = await app.abrir(url, opcoes);
  const { pagina } = tela;
  const caixas = pagina.locator('.cat-lista input[type=checkbox]');
  const item = (texto) => pagina.locator('.cat-lista label').filter({ hasText: texto });
  const nomes = () => pagina.locator('.cat-lista label .nome > span').allInnerTexts();
  const botao = pagina.locator('.rodape-fixo button');
  try {
    await passo({ ...tela, caixas, item, nomes, botao, janela: pagina.locator('dialog.janela') });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

noCatalogo('marcar e adicionar: sem memória entra com 1; o que já está na planilha fica travado', async ({ pagina, item, botao, gravacoes }) => {
  assert.equal(await botao.isDisabled(), true);
  assert.equal(await item('Gerador').getByRole('checkbox').isDisabled(), true);
  assert.match(await item('Gerador').innerText(), /Já na planilha/);
  assert.match(await item('Piso e fechamentos').innerText(), /M² · memória: Piso e fechamentos[\s\S]*Calcula/);
  await item('Ambulância').click();
  await item('Piso e fechamentos').click();
  await item('Container').click();
  await item('Container').click();
  await pagina.getByText('2 selecionados').waitFor();
  assert.equal(await botao.innerText(), 'Adicionar 2');
  await botao.click();
  await pagina.waitForURL(/planilha\.html\?id=26$/);
  await pagina.getByText('2 itens adicionados à planilha.').waitFor();
  assert.deepEqual((await gravacoes()).map((g) => [g.escrita, g.tab, g.payload]), [['insert', 'planilha_itens',
    [{ evento_id: 26, catalogo_item_id: 4, quantidade: 1 }, { evento_id: 26, catalogo_item_id: 1, quantidade: 0 }]]]);
});

noCatalogo('item tirado da planilha volta em vez de duplicar', async ({ pagina, item, botao, gravacoes }) => {
  await item('Rádios').click();
  await botao.click();
  await pagina.waitForURL(/planilha\.html\?id=26$/);
  assert.deepEqual((await gravacoes()).map((g) => [g.escrita, g.payload]), [['update', { arquivado: false }]]);
}, { mais: { planilha_itens: [{ id: 950, evento_id: 26, catalogo_item_id: 21, arquivado: true, situacao: 'sem_valor', quantidade: 1, frequencia: 1 }] } });

noCatalogo('busca e categoria; a seleção continua', async ({ pagina, nomes, item, botao }) => {
  await item('Ambulância').click();
  await pagina.getByLabel('Buscar item').pressSequentially('FORRACAO');
  assert.deepEqual(await nomes(), ['Forração']);
  await pagina.getByLabel('Buscar item').fill('');
  await pagina.getByRole('button', { name: 'Estrutura eventual', exact: true }).click();
  assert.deepEqual(await nomes(), ['Barricadas', 'Container']);
  await pagina.getByLabel('Buscar item').fill('xyz');
  await pagina.getByText('Nenhum item encontrado.').waitFor();
  assert.equal(await botao.innerText(), 'Adicionar 1');
});

noCatalogo('usar os itens de outro evento marca só o que falta e está na lista (custo de artista fica no Artístico)', async ({ pagina, botao, caixas }) => {
  const outro = pagina.getByLabel('Usar itens de outro evento');
  await outro.selectOption({ label: 'Festival Horizonte' });
  await pagina.getByText('itens marcados a partir desse evento.').waitFor();
  const n = Number((await botao.innerText()).replace(/\D/g, ''));
  assert.ok(n > 10, String(n));
  assert.equal(await caixas.evaluateAll((l) => l.filter((c) => c.checked && !c.disabled).length), n);
  assert.equal(await outro.inputValue(), '');
  await outro.selectOption({ label: 'Feira Sabores do Sul' });
  await pagina.getByText('Esse evento não tem itens novos para este.').waitFor();
});

noCatalogo('cadastrar um item novo já marca e mostra', async ({ pagina, janela, nomes, botao }) => {
  await pagina.getByRole('button', { name: 'Técnica', exact: true }).click();
  await pagina.getByLabel('Buscar item').fill('Laser');
  await pagina.getByRole('button', { name: '+ Cadastrar novo item no catálogo' }).click();
  await janela.getByLabel('Memória de cálculo').selectOption('painel_led');
  await janela.getByText(/dessa memória/).waitFor();
  await janela.getByRole('button', { name: 'Cadastrar' }).click();
  await pagina.getByText('1 selecionado', { exact: true }).waitFor();
  assert.deepEqual(await nomes(), ['Laser']);
  assert.equal(await pagina.getByLabel('Buscar item').inputValue(), 'Laser');
  assert.equal(await botao.innerText(), 'Adicionar 1');
});

noCatalogo('se o banco recusar, avisa e mantém a seleção', async ({ pagina, item, botao }) => {
  await item('Ambulância').click();
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'planilha_itens'));
  await botao.click();
  await pagina.getByRole('alert').getByText('Não foi possível adicionar os itens. falha de teste').waitFor();
  assert.equal(await botao.innerText(), 'Adicionar 1');
  assert.equal(await botao.isEnabled(), true);
}, { quebrar: 'nenhuma' });

noCatalogo('produtor adiciona, mas não cadastra no catálogo', async ({ pagina, item, botao }) => {
  await item('Ambulância').click();
  assert.equal(await botao.isEnabled(), true);
  await pagina.getByText('Peça ao gestor ou ao planejamento para cadastrar no catálogo.').waitFor();
}, { tipo: 'produtor' });

noCatalogo('freelancer não entra', async ({ pagina, caixas }) => {
  await pagina.getByText('Adicionar itens é só para produtores e gestão.').waitFor();
  assert.equal(await caixas.count(), 0);
}, { tipo: 'freelancer' });

noCatalogo('evento que não existe', async ({ pagina }) => {
  await pagina.getByText('Evento não encontrado, ou você não está na equipe dele.').waitFor();
}, { url: 'adicionar-itens.html?id=999' });

noCatalogo('se o banco falhar, avisa', async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar o catálogo.').waitFor();
}, { quebrar: 'categorias' });
