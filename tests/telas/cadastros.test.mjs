// Uso dos Cadastros: Catálogo de itens, Fornecedores e Hotéis.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const nos = (url) => (nome, passo, opcoes = {}) => test(`${url.split('=')[1] || 'catálogo'}: ${nome}`, async () => {
  const tela = await app.abrir(url, opcoes);
  const { pagina } = tela;
  const perguntas = [];
  pagina.on('dialog', (d) => { perguntas.push(d.message()); d.accept(); });
  const linhas = pagina.locator('tbody tr:not(.cat)');
  const linha = (texto) => linhas.filter({ hasText: texto });
  const nomes = () => linhas.locator('td:first-child b').allInnerTexts();
  const janela = pagina.locator('dialog.janela');
  const aviso = (texto) => pagina.getByRole('status').getByText(texto).waitFor();
  const gravou = async () => (await tela.gravacoes()).map((g) => ({ [g.escrita]: g.tab, ...g.payload })).filter((g) => !g.undefined);
  const mostrar = (quais) => pagina.getByLabel('Mostrar').selectOption({ label: quais });
  try {
    await passo({ ...tela, linhas, linha, nomes, janela, aviso, gravou, mostrar, perguntas });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});
const noCatalogo = nos('cadastros.html'), nosFornecedores = nos('cadastros.html?aba=fornecedores'), nosHoteis = nos('cadastros.html?aba=hoteis');
const ESTRUTURA = ['Piso e fechamentos', 'Gradil e tendas', 'Banheiros químicos', 'Ambulância'];

// ---------- catálogo ----------
noCatalogo('busca sem acento e categoria filtram a lista', async ({ pagina, nomes, linha }) => {
  await pagina.getByText('29 itens', { exact: true }).waitFor();
  assert.match((await linha('Ambulância').innerText()).replace(/\u00a0/g, ' '), /Preço fechado: R\$ 1\.800,00 \/ UND · Corrida das Luzes/);
  await pagina.getByLabel('Buscar item').pressSequentially('ambulancia');
  assert.deepEqual(await nomes(), ['Ambulância']);
  await pagina.getByText('1 item', { exact: true }).waitFor();
  await pagina.getByLabel('Buscar item').fill('');
  await pagina.getByRole('button', { name: 'Estrutura geral', exact: true }).click();
  assert.deepEqual(await nomes(), ESTRUTURA);
  await pagina.getByLabel('Buscar item').fill('gerador');
  await pagina.getByText('Nenhum item encontrado.').waitFor();
  await pagina.getByRole('button', { name: 'Todas', exact: true }).click();
  assert.deepEqual(await nomes(), ['Gerador']);
});

noCatalogo('novo item aproveita a busca e a categoria escolhida', async ({ pagina, janela, linha, aviso, gravou }) => {
  await pagina.getByRole('button', { name: 'Técnica', exact: true }).click();
  await pagina.getByLabel('Buscar item').fill('Laser');
  await pagina.getByRole('button', { name: '+ Novo item' }).click();
  assert.equal(await janela.getByLabel('Nome do item').inputValue(), 'Laser');
  await janela.getByLabel('Unidade').fill('');
  await janela.getByRole('button', { name: 'Cadastrar' }).click();
  await janela.getByText('Informe a unidade.').waitFor();
  await janela.getByLabel('Unidade').fill('Diária');
  await janela.getByRole('button', { name: 'Cadastrar' }).click();
  await aviso('"Laser" cadastrado no catálogo.');
  assert.equal(await linha('Laser').count(), 1);
  assert.deepEqual(await gravou(), [{ insert: 'catalogo_itens', nome: 'Laser', categoria_id: 4, unidade: 'Diária', tipo_memoria: 'nenhuma', empresa_id: 1 }]);
});

noCatalogo('editar, tirar do catálogo e voltar', async ({ pagina, janela, linha, aviso, mostrar, nomes, perguntas, gravou }) => {
  await linha('Container').getByRole('button', { name: 'Editar' }).click();
  await janela.getByLabel('Nome do item').fill('Container 20 pés');
  await janela.getByRole('button', { name: 'Salvar' }).click();
  await aviso('"Container 20 pés" salvo.');
  await linha('Container 20 pés').getByRole('button', { name: 'Editar' }).click();
  await janela.getByRole('button', { name: 'Tirar do catálogo' }).click();
  await aviso('"Container 20 pés" saiu do catálogo');
  assert.match(perguntas[0], /^Tirar "Container 20 pés" do catálogo\?/);
  assert.equal(await linha('Container').count(), 0);
  await mostrar('Fora do catálogo');
  assert.deepEqual(await nomes(), ['Container 20 pés']);
  await linha('Container').getByRole('button', { name: 'Voltar ao catálogo' }).click();
  await aviso('"Container 20 pés" voltou ao catálogo.');
  await mostrar('Todos');
  assert.equal((await nomes()).length, 29);
  assert.deepEqual((await gravou()).map((g) => g.nome ?? g.ativo), ['Container 20 pés', false, true]);
});

const ORDEM_NOVA = ['Ambulância', 'Piso e fechamentos', 'Gradil e tendas', 'Banheiros químicos'];
const ordemGravada = async (gravacoes) => (await gravacoes()).map((g) => g.payload.ordem).sort((a, b) => a - b);

noCatalogo('arrastar pela alça muda a ordem dentro da categoria', async ({ pagina, linha, nomes, gravacoes }) => {
  await linha('Ambulância').locator('.alca').dragTo(linha('Piso e fechamentos'), { targetPosition: { x: 30, y: 3 } });
  await pagina.waitForFunction(() => JSON.parse(sessionStorage.getItem('__gravacoes') || '[]').length === 4);
  assert.deepEqual((await nomes()).slice(0, 4), ORDEM_NOVA);
  assert.deepEqual(await ordemGravada(gravacoes), [10, 20, 30, 40]);
});

noCatalogo('arrastar para outra categoria não muda nada', async ({ linha, nomes, gravacoes }) => {
  await linha('Ambulância').locator('.alca').dragTo(linha('Container'));
  assert.deepEqual((await nomes()).slice(0, 6), [...ESTRUTURA, 'Barricadas', 'Container']);
  assert.ok((await ordemGravada(gravacoes)).length <= 4);
});

noCatalogo('com busca, não deixa mudar a ordem', async ({ pagina, linha, aviso, gravacoes }) => {
  await pagina.getByLabel('Buscar item').fill('e');
  await linha('Piso e fechamentos').locator('.alca').dragTo(linha('Gradil e tendas'));
  await aviso('Para mudar a ordem, limpe a busca');
  assert.equal((await gravacoes()).length, 0);
});

noCatalogo('no celular, a ordem muda com o dedo', async ({ pagina, linha, nomes, gravacoes }) => {
  await linha('Ambulância').scrollIntoViewIfNeeded();
  const de = await linha('Ambulância').locator('.alca').boundingBox(), ate = await linha('Piso e fechamentos').boundingBox();
  const cdp = await pagina.context().newCDPSession(pagina);
  const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const x = de.x + de.width / 2;
  await toque('touchStart', x, de.y + de.height / 2);
  for (const parte of [0.3, 0.6, 0.9, 1, 1]) await toque('touchMove', x, de.y + (ate.y + 4 - de.y) * parte);
  await toque('touchEnd');
  await pagina.waitForFunction(() => JSON.parse(sessionStorage.getItem('__gravacoes') || '[]').length === 4);
  assert.deepEqual((await nomes()).slice(0, 4), ORDEM_NOVA);
  assert.equal((await gravacoes()).length, 4);
}, { tamanho: 'celular' });

noCatalogo('produtor consulta, com valores, sem editar nem ordenar', async ({ pagina, linhas }) => {
  assert.equal(await linhas.count(), 29);
  assert.equal(await pagina.getByRole('button', { name: /Editar|Novo item/ }).count(), 0);
  assert.equal(await pagina.locator('.alca').count(), 0);
  await pagina.getByText('Só gestor e planejamento cadastram e editam itens.').waitFor();
}, { tipo: 'produtor' });

noCatalogo('freelancer não vê nenhum valor', async ({ pagina, linhas }) => {
  assert.equal(await linhas.count(), 29);
  assert.equal(await pagina.getByText(/R\$|Último valor/).filter({ visible: true }).count(), 0);
}, { tipo: 'freelancer' });

noCatalogo('se o banco falhar, avisa', async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar os cadastros.').waitFor();
}, { quebrar: 'categorias' });

// ---------- fornecedores ----------
nosFornecedores('busca, categoria e onde é usado', async ({ pagina, nomes, linha }) => {
  assert.equal((await nomes()).length, 7);
  assert.match(await linha('Estrutura Forte').innerText(), /\d+ ite(m|ns) · \d+ evento/);
  assert.equal(await linha('Estrutura Forte').getByRole('link').getAttribute('href'), 'tel:34900000000');
  await pagina.getByRole('button', { name: 'Cenografia', exact: true }).click();
  assert.deepEqual(await nomes(), ['Ateliê Cenário', 'Gráfica Traço']);
  await pagina.getByLabel('Buscar fornecedor').pressSequentially('atelie');
  assert.deepEqual(await nomes(), ['Ateliê Cenário']);
  await pagina.getByText('1 fornecedor', { exact: true }).waitFor();
  await pagina.getByLabel('Buscar fornecedor').fill('xyz');
  await pagina.getByText('Nenhum fornecedor com esses filtros.').waitFor();
});

nosFornecedores('novo fornecedor com categorias', async ({ pagina, janela, linha, aviso, gravacoes }) => {
  await pagina.getByLabel('Buscar fornecedor').fill('Tendas <Sul>');
  await pagina.getByRole('button', { name: '+ Novo fornecedor' }).click();
  assert.equal(await janela.getByLabel('Nome *').inputValue(), 'Tendas <Sul>');
  await janela.getByLabel('PIX').fill('pix@x.br');
  await janela.getByRole('button', { name: 'Estrutura geral' }).click();
  await janela.getByRole('button', { name: 'Cadastrar' }).click();
  await aviso('"Tendas <Sul>" cadastrado.');
  assert.match(await linha('Tendas <Sul>').innerText(), /Estrutura geral[\s\S]*pix@x\.br/);
  const g = await gravacoes();
  assert.deepEqual(g.map((x) => [x.escrita, x.tab]), [['insert', 'fornecedores'], ['insert', 'fornecedor_categorias']]);
  assert.equal(g[0].payload.empresa_id, 1);
});

nosFornecedores('editar, desativar e reativar', async ({ janela, linha, aviso, mostrar, nomes, perguntas }) => {
  await linha('Guarda Segura').getByRole('button', { name: 'Editar' }).click();
  await janela.getByLabel('Cidade').fill('Araxá');
  await janela.getByRole('button', { name: 'Salvar' }).click();
  await aviso('"Guarda Segura" salvo.');
  assert.match(await linha('Guarda Segura').innerText(), /Araxá/);
  await linha('Guarda Segura').getByRole('button', { name: 'Editar' }).click();
  await janela.getByRole('button', { name: 'Desativar' }).click();
  await aviso('"Guarda Segura" desativado.');
  assert.equal(perguntas.length, 1);
  assert.equal(await linha('Guarda Segura').count(), 0);
  await mostrar('Desativados');
  assert.deepEqual(await nomes(), ['Guarda Segura']);
  await linha('Guarda Segura').getByRole('button', { name: 'Ver' }).click();
  await janela.getByRole('button', { name: 'Cancelar' }).click();
  await linha('Guarda Segura').getByRole('button', { name: 'Reativar' }).click();
  await aviso('"Guarda Segura" reativado.');
  assert.equal(await linha('Guarda Segura').count(), 0);
});

nosFornecedores('produtor cadastra e edita, sem CNPJ nem PIX', async ({ pagina, janela, linha }) => {
  await pagina.getByRole('button', { name: '+ Novo fornecedor' }).waitFor();
  assert.equal(await pagina.getByText(/CNPJ|PIX/).filter({ visible: true }).count(), 0);
  await linha('Guarda Segura').getByRole('button', { name: 'Editar' }).click();
  assert.equal(await janela.getByRole('button', { name: 'Desativar' }).filter({ visible: true }).count(), 0);
}, { tipo: 'produtor' });

nosFornecedores('freelancer só consulta', async ({ pagina, janela, linha }) => {
  assert.equal(await pagina.getByRole('button', { name: /Novo fornecedor|Editar/ }).count(), 0);
  await pagina.getByText('Só produtores e gestão cadastram e editam.').waitFor();
  await linha('Guarda Segura').getByRole('button', { name: 'Ver' }).click();
  await janela.getByRole('button', { name: 'Fechar' }).last().click();
}, { tipo: 'freelancer' });

nosFornecedores('sem nenhum cadastro', async ({ pagina }) => {
  await pagina.getByText('Nenhum fornecedor cadastrado ainda.').waitFor();
}, { vazias: ['fornecedores'] });

// ---------- hotéis ----------
nosHoteis('busca e onde é usado', async ({ pagina, nomes }) => {
  assert.deepEqual(await nomes(), ['Hotel Central Park', 'Hotel Modelo', 'Pousada do Lago']);
  await pagina.getByText('3 hotéis', { exact: true }).waitFor();
  await pagina.getByText(/\d+ hospedage(m|ns) · 1 evento/).first().waitFor();
  await pagina.getByLabel('Buscar hotel').pressSequentially('uberlandia');
  assert.deepEqual(await nomes(), ['Hotel Central Park']);
});

nosHoteis('novo, editar, desativar e reativar', async ({ pagina, janela, linha, aviso, mostrar }) => {
  await pagina.getByRole('button', { name: '+ Novo hotel' }).click();
  await janela.getByRole('button', { name: 'Cadastrar' }).click();
  await janela.getByText('Dê um nome ao hotel.').waitFor();
  await janela.getByLabel('Nome *').fill('Hotel Novo');
  await janela.getByRole('button', { name: 'Cadastrar' }).click();
  await aviso('"Hotel Novo" cadastrado.');
  await linha('Hotel Novo').getByRole('button', { name: 'Editar' }).click();
  await janela.getByLabel('Observações').fill('Piscina');
  await janela.getByRole('button', { name: 'Salvar' }).click();
  await aviso('"Hotel Novo" salvo.');
  assert.match(await linha('Hotel Novo').innerText(), /Piscina/);
  await linha('Hotel Novo').getByRole('button', { name: 'Editar' }).click();
  await janela.getByRole('button', { name: 'Desativar' }).click();
  await aviso('"Hotel Novo" desativado.');
  await mostrar('Todos');
  await linha('Hotel Novo').getByText('Desativado').waitFor();
  await linha('Hotel Novo').getByRole('button', { name: 'Reativar' }).click();
  await aviso('"Hotel Novo" reativado.');
});
