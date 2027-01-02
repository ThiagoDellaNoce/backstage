// Uso da tela Eventos: buscar, filtrar, ver a situação dos documentos e excluir.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const nosEventos = (nome, passo, { url = 'eventos.html', ...opcoes } = {}) => test(nome, async () => {
  const tela = await app.abrir(url, opcoes);
  const { pagina } = tela;
  const cartoes = pagina.locator('.cards .card');
  const cartao = (texto) => cartoes.filter({ hasText: texto });
  const nomes = () => cartoes.locator('.topo b').allInnerTexts();
  const filtros = { busca: pagina.getByLabel('Buscar evento'), status: pagina.getByLabel('Status'), periodo: pagina.getByLabel('Período') };
  const ano = (n) => pagina.getByRole('button', { name: String(n), exact: true });
  try {
    await passo({ ...tela, cartoes, cartao, nomes, filtros, ano });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

nosEventos('abre só no ano atual, em ordem de data, com quando, onde e documentos', async ({ pagina, nomes, cartao, ano }) => {
  assert.deepEqual(await nomes(), ['Corrida das Luzes', 'Festival Horizonte', 'Réveillon da Praia']);
  assert.deepEqual(await pagina.getByRole('group', { name: 'Ano' }).getByRole('button').allInnerTexts(), ['2025', '2026', '2027']);
  assert.equal(await ano(2026).getAttribute('aria-pressed'), 'true');
  await pagina.getByText('3 eventos em 2026', { exact: true }).waitFor();
  const festival = await cartao('Festival Horizonte').innerText();
  assert.match(festival, /13\/12\/2026 · 16:00 às 02:00 \(dia seguinte\) · Arena Horizonte, Uberaba · D-12/);
  assert.match(festival, /3 docs pendentes/);
  assert.match(await cartao('Corrida das Luzes').innerText(), /Concluído há 10 dias/);
  assert.match(await cartao('Corrida das Luzes').getAttribute('class'), /apagado/);
  await cartao('Festival Horizonte').getByRole('link', { name: 'Abrir Festival Horizonte' }).click();
  await pagina.waitForURL(/evento\.html\?id=25$/);
});

nosEventos('cada ano mostra só os eventos dele, e a escolha fica ao voltar', async ({ pagina, nomes, filtros, ano }) => {
  await filtros.periodo.selectOption('mes');
  await ano(2025).click();
  assert.equal(await filtros.periodo.inputValue(), 'todos');   // trocar o ano mostra a lista inteira dele
  assert.deepEqual(await nomes(), ['Festa Antiga']);
  await pagina.getByText('1 evento em 2025', { exact: true }).waitFor();
  await pagina.getByRole('link', { name: 'Abrir Festa Antiga' }).click();
  await pagina.waitForURL(/evento\.html/);
  await pagina.goBack();
  await pagina.getByText('1 evento em 2025', { exact: true }).waitFor();
  await ano(2027).click();
  assert.deepEqual(await nomes(), ['Feira Sabores do Sul']);
  await filtros.busca.fill('festa antiga');
  await pagina.getByText('Nenhum evento de 2027 com esses filtros.').waitFor();
}, { mais: { eventos: [{ id: 90, nome: 'Festa Antiga', data_evento: '2025-05-10', data_fim: null, status: 'encerrado' }] } });

nosEventos('ano sem evento avisa; endereço com ano inválido abre no atual', async ({ pagina, ano }) => {
  assert.equal(await ano(2026).getAttribute('aria-pressed'), 'true');
  await ano(2025).click();
  await pagina.getByText('Nenhum evento em 2025. Escolha outro ano acima.').waitFor();
}, { url: 'eventos.html?ano=1999' });

nosEventos('busca sem acento, status e período filtram e ficam no endereço', async ({ pagina, nomes, filtros }) => {
  await filtros.busca.pressSequentially('REVEILLON');
  assert.deepEqual(await nomes(), ['Réveillon da Praia']);
  await pagina.getByText('1 evento em 2026', { exact: true }).waitFor();
  await filtros.busca.fill('');
  await filtros.status.selectOption('encerrado');
  assert.deepEqual(await nomes(), ['Corrida das Luzes']);
  await filtros.status.selectOption('');
  await filtros.periodo.selectOption('passados');
  assert.deepEqual(await nomes(), ['Corrida das Luzes']);
  await filtros.periodo.selectOption('mes');
  assert.deepEqual(await nomes(), ['Festival Horizonte', 'Réveillon da Praia']);
  await filtros.busca.fill('orla');
  await pagina.waitForURL(/eventos\.html\?q=orla&periodo=mes$/);
  await pagina.reload();
  await pagina.getByText('1 evento em 2026', { exact: true }).waitFor();
  assert.deepEqual(await nomes(), ['Réveillon da Praia']);
  await filtros.busca.fill('xyz');
  await pagina.getByText('Nenhum evento de 2026 com esses filtros.').waitFor();
});

nosEventos('excluir pede o nome do evento, apaga e tira o cartão', async ({ pagina, cartao, nomes, gravacoes }) => {
  await cartao('Réveillon da Praia').getByRole('button', { name: 'Excluir' }).click();
  await pagina.getByRole('button', { name: 'Cancelar' }).click();
  assert.equal((await nomes()).length, 3);
  await cartao('Réveillon da Praia').getByRole('button', { name: 'Excluir' }).click();
  await pagina.locator('.lista-apagar').getByText('1 documento', { exact: true }).waitFor();
  const excluir = pagina.getByRole('button', { name: 'Excluir definitivamente' });
  assert.equal(await excluir.isDisabled(), true);
  await pagina.getByLabel('Para confirmar, digite o nome do evento:').pressSequentially('réveillon da praia');
  await excluir.click();
  await pagina.getByRole('status').getByText('Evento “Réveillon da Praia” excluído.').waitFor();
  assert.deepEqual(await nomes(), ['Corrida das Luzes', 'Festival Horizonte']);
  await pagina.getByText('2 eventos em 2026', { exact: true }).waitFor();
  assert.deepEqual((await gravacoes()).map((g) => [g.escrita, g.tab]), [['delete', 'eventos']]);
});

nosEventos('sem permissão no banco, a exclusão avisa e nada some', async ({ pagina, cartao, nomes }) => {
  await cartao('Réveillon da Praia').getByRole('button', { name: 'Excluir' }).click();
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'eventos'));
  await pagina.getByLabel('Para confirmar, digite o nome do evento:').fill('Réveillon da Praia');
  await pagina.getByRole('button', { name: 'Excluir definitivamente' }).click();
  await pagina.getByRole('alert').getByText('Não foi possível excluir: falha de teste').waitFor();
  assert.equal((await nomes()).length, 3);
}, { quebrar: 'nenhuma' });

nosEventos('o aviso deixado por outra tela aparece uma vez', async ({ pagina }) => {
  await pagina.evaluate(() => sessionStorage.setItem('backstage-aviso', 'Evento “Novo <b>” criado.'));
  await pagina.reload();
  await pagina.getByRole('status').getByText('Evento “Novo <b>” criado.').waitFor();
  await pagina.reload();
  await pagina.locator('.card').first().waitFor();
  assert.equal(await pagina.getByText('criado.').count(), 0);
});

nosEventos('gestão vê Importar planilha, + Novo evento, Editar e Excluir', async ({ pagina }) => {
  await pagina.getByRole('link', { name: 'Importar planilha' }).waitFor();
  assert.equal(await pagina.getByRole('link', { name: '+ Novo evento' }).getAttribute('href'), 'novo-evento.html');
  assert.equal(await pagina.getByRole('link', { name: 'Editar' }).count(), 3);
  assert.equal(await pagina.getByRole('button', { name: 'Excluir' }).count(), 3);
}, { tipo: 'gestor' });

for (const tipo of ['produtor', 'freelancer']) {
  nosEventos(`${tipo} não cria, não edita nem exclui`, async ({ pagina }) => {
    assert.equal(await pagina.getByText(/Importar planilha|Novo evento|Editar|Excluir/).filter({ visible: true }).count(), 0);
  }, { tipo });
}

nosEventos('sem nenhum evento, a gestão vê que ainda não há cadastro', async ({ pagina }) => {
  await pagina.getByText('Nenhum evento cadastrado ainda.').waitFor();
}, { vazias: ['eventos'] });

nosEventos('sem nenhum evento, o produtor vê a quem pedir', async ({ pagina }) => {
  await pagina.getByText('Você ainda não está na equipe de nenhum evento.').waitFor();
}, { tipo: 'produtor', vazias: ['eventos'] });

nosEventos('se o banco falhar, avisa', async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar os eventos.').waitFor();
}, { quebrar: 'documentos' });
