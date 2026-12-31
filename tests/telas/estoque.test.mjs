// Uso do Estoque (UC35, UC36 e UC37): as cinco abas, a janela Registrar movimento, depósitos e necessidades.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const noEstoque = (nome, passo, { aba, ...opcoes } = {}) => test(nome, async () => {
  const tela = await app.abrir(`estoque.html${aba ? `?aba=${aba}` : ''}`, opcoes);
  const { pagina } = tela;
  const secao = (titulo) => pagina.locator('main section').filter({ has: pagina.getByRole('heading', { name: titulo }) });
  const tabela = (cabecalho) => pagina.locator('main table').filter({ has: pagina.getByRole('columnheader', { name: cabecalho, exact: true }) });
  const nomes = () => tabela('Onde está').locator('tbody a').allInnerTexts();
  const kpi = async (titulo) => (await pagina.locator('.kpi').filter({ hasText: titulo }).innerText()).replace(/\u00a0/g, ' ').split('\n').filter(Boolean).slice(1);
  const janela = pagina.locator('dialog.janela');
  const falhar = (t) => pagina.evaluate((x) => localStorage.setItem('__quebrar', x), t);
  try {
    await passo({ ...tela, secao, tabela, nomes, kpi, janela, falhar });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

// ---------- itens ----------
noEstoque('itens: busca, tipo, situação e depósito', async ({ pagina, nomes, tabela }) => {
  assert.equal((await nomes()).length, 11);
  await pagina.getByLabel('Buscar').pressSequentially('cabos');
  assert.deepEqual(await nomes(), ['Extensão 20 m', 'Filtro de linha']);
  await pagina.getByLabel('Buscar').fill('');
  const situacao = pagina.getByLabel('Situação', { exact: true });
  for (const [opcao, esperado] of [['Fora em evento', ['Cone de sinalização', 'Rádio HT']], ['Em manutenção', ['Extensão 20 m']], ['Baixado', ['Tenda velha']]]) {
    await situacao.selectOption({ label: opcao });
    assert.deepEqual(await nomes(), esperado);
  }
  assert.match(await tabela('Onde está').locator('tbody tr').innerText(), /2 depósitos\s+Galpão Central · 4º andar[\s\S]*Baixado$/);
  await situacao.selectOption({ label: 'Todas as situações' });
  assert.equal((await nomes()).at(-1), 'Tenda velha');
  await pagina.getByRole('button', { name: '4º andar · 5' }).click();
  await pagina.waitForURL(/aba=itens&dep=2$/);
  assert.deepEqual(await nomes(), ['Filtro de linha', 'Fita gaffer', 'Fita zebrada', 'Rádio HT', 'Tenda velha']);
  await pagina.getByLabel('Tipo', { exact: true }).selectOption('Lonas');
  await pagina.getByText('Nenhum item com esses filtros.').waitFor();
}, { mais: {
  estoque_itens: [{ id: 50, nome: 'Tenda velha', situacao: 'baixado', custo_unitario: 1000 }],
  v_estoque_deposito: [1, 2].map((deposito_id) => ({ item_id: 50, deposito_id, guardado: true, qtd: 0, reservado: 0, disponivel: 0 })),
} });

noEstoque('itens: indicadores sem os baixados, e atalhos para as outras abas', async ({ pagina, kpi, secao }) => {
  assert.deepEqual(await kpi('Itens cadastrados'), ['10', '223 peças']);
  assert.deepEqual(await kpi('Custo do estoque'), ['R$ 34.731,00', 'custo und. × total']);
  assert.equal(await secao('Necessidades (lista de compras)').locator('tbody tr').count(), 2);
  await pagina.getByRole('link', { name: 'Ver saídas e retornos' }).click();
  await pagina.getByRole('heading', { name: 'Por evento' }).waitFor();
  await pagina.waitForURL(/aba=movimentos$/);
  await pagina.getByRole('link', { name: 'Itens', exact: true }).click();
  await pagina.getByRole('link', { name: 'Ver todas' }).click();
  await pagina.getByRole('button', { name: 'A comprar · 2' }).waitFor();
});

// ---------- registrar movimento ----------
noEstoque('registrar saída: confere o item, o disponível e grava', async ({ pagina, janela, gravacoes }) => {
  await pagina.getByRole('button', { name: 'Registrar movimento' }).click();
  const registrar = janela.getByRole('button', { name: 'Registrar saída' });
  await registrar.click();
  await janela.getByText('Escolha o item.').waitFor();
  await janela.getByLabel('Item').selectOption({ label: 'Caixa térmica 120 L' });
  await janela.getByText('Disponível agora: Galpão Central 4 (8 reservadas)').waitFor();
  await janela.getByLabel('Quantidade').fill('0');
  await registrar.click();
  await janela.getByText('Quantidade maior que zero.').waitFor();
  await janela.getByLabel('Quantidade').fill('5');
  await janela.getByLabel('Evento (opcional)').selectOption({ label: 'Réveillon da Praia' });
  await janela.getByLabel('Volta prevista').fill('2027-01-02');
  await janela.getByLabel('Responsável (quem levou)').fill(' João ');
  await registrar.click();
  await janela.getByText('Só 4 disponível em Galpão Central').waitFor();   // o resto está reservado: só avisa
  await janela.getByRole('button', { name: 'Registrar mesmo assim' }).click();
  await pagina.getByText('Movimento registrado.').waitFor();
  const [g] = await gravacoes();
  const { data, ...linha } = g.payload[0];
  assert.match(data, /^2026-12-01T13:00/);
  assert.deepEqual(linha, { tipo: 'saida', estoque_item_id: 1, quantidade: 5, responsavel: 'João', observacao: null, de_deposito_id: 1, origem: 'deposito', evento_id: 26, volta_prevista: '2027-01-02' });
});

noEstoque('registrar: cada tipo pede o que precisa', async ({ pagina, janela, gravacoes }) => {
  await pagina.getByRole('button', { name: 'Registrar movimento' }).click();
  await janela.getByLabel('Item').selectOption({ label: 'Rádio HT' });
  const casos = [
    ['Retorno', { 'Volta para o depósito': '4º andar' }, 'Registrar retorno', { origem: 'evento', evento_id: 24, para_deposito_id: 2 }],
    ['Manutenção', { 'Sai de': 'Corrida das Luzes · 6 fora' }, 'Mandar para manutenção', { origem: 'evento', evento_id: 24 }],
    ['Transferência', { 'Para o depósito': 'Galpão Central' }, 'Transferir', { origem: 'deposito', de_deposito_id: 2, para_deposito_id: 1 }],
    ['Ajuste de contagem', { Depósito: '4º andar' }, 'Ajustar contagem', { para_deposito_id: 2 }],
  ];
  for (const [i, [tipo, campos, botao, esperado]] of casos.entries()) {
    if (i) {
      await pagina.getByRole('button', { name: 'Registrar movimento' }).click();
      await janela.getByLabel('Item').selectOption({ label: 'Rádio HT' });
    }
    await janela.getByRole('button', { name: tipo, exact: true }).click();
    for (const [campo, label] of Object.entries(campos)) await janela.getByLabel(campo, { exact: true }).selectOption({ label });
    await janela.getByRole('button', { name: botao, exact: true }).click();
    await janela.waitFor({ state: 'detached' });
    const { payload: [{ tipo: t, estoque_item_id: item, quantidade, responsavel, observacao, data, ...resto }] } = (await gravacoes())[i];
    assert.deepEqual([item, quantidade, resto], [8, 1, esperado], t);
  }
});

noEstoque('registrar: erro do banco aparece na janela, em português', async ({ pagina, janela, falhar }) => {
  await pagina.getByRole('button', { name: 'Registrar movimento' }).click();
  await janela.getByLabel('Item').selectOption({ label: 'Fita gaffer' });
  await falhar('estoque_movimentos');
  await janela.getByRole('button', { name: 'Registrar saída' }).click();
  await janela.getByText('falha de teste').waitFor();
  assert.equal(await janela.getByRole('button', { name: 'Registrar saída' }).isEnabled(), true);
}, { quebrar: 'nenhuma' });

// ---------- saídas e retornos ----------
const MOV = { tipo: 'saida', estoque_item_id: 2, quantidade: 1, de_deposito_id: 1, usuario_id: null };
noEstoque('por evento: fora, atrasado e reservado; evento excluído registra o retorno ali', async ({ pagina, tabela, kpi, janela }) => {
  const linhas = (await tabela('Situação').locator('tbody tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  assert.match(linhas[0], /^Corrida das Luzes 21\/11 .*Fora Atrasado 3 dias 2 26 28\/11 Registrar retorno$/);
  assert.match(linhas[1], /^Festival Horizonte 13\/12 Reservado ainda não saiu 6 64 — Lista de frete$/);
  assert.match(linhas[2], /^Baile Antigo — Fora 1 3 — Registrar retorno$/);
  assert.deepEqual(await kpi('Atrasadas para voltar'), ['26', '1 evento']);
  assert.equal(await pagina.getByRole('link', { name: 'Registrar retorno' }).getAttribute('href'), 'frete.html?id=24#retorno');
  await pagina.getByRole('button', { name: 'Registrar retorno' }).click();
  await janela.getByRole('button', { name: 'Registrar retorno' }).waitFor();
}, { aba: 'movimentos', mais: {
  estoque_movimentos: [{ ...MOV, id: 90, data: '2026-11-21T10:00:00-03:00', evento_id: 24, evento_nome: 'Corrida das Luzes', volta_prevista: '2026-11-28' },
    { ...MOV, id: 91, data: '2026-01-10T10:00:00-03:00', evento_id: null, evento_nome: 'Baile Antigo' }],
  v_estoque_lugares: [{ item_id: 5, lugar: 'evento', deposito_id: null, evento_id: null, qtd: 3 }],
} });

noEstoque('movimentos: filtros por tipo, depósito, evento e período', async ({ pagina, tabela }) => {
  const linhas = tabela('Lançado por').locator('tbody tr');
  const escolher = (rotulo, label) => pagina.getByLabel(rotulo, { exact: true }).selectOption({ label });
  await escolher('Período', 'Tudo');
  await escolher('Tipo', 'Retorno');
  assert.equal(await linhas.count(), 3);
  await escolher('Depósito', '4º andar');
  assert.match(await linhas.innerText(), /Rádio HT/);
  await escolher('Evento', 'Corrida das Luzes');
  assert.equal(await linhas.count(), 1);
  await escolher('Tipo', 'Todos os tipos');
  await escolher('Evento', 'Baile Antigo');
  await pagina.getByText('Nenhum movimento com esses filtros.').waitFor();
  await escolher('Depósito', 'Todos os depósitos');
  assert.equal(await linhas.count(), 1);
  await escolher('Período', 'Este mês');
  await pagina.getByText('Nenhum movimento com esses filtros.').waitFor();
}, { aba: 'movimentos', mais: { estoque_movimentos: [{ ...MOV, id: 91, data: '2026-01-10T10:00:00-03:00', evento_id: null, evento_nome: 'Baile Antigo' }] } });

noEstoque('desfazer um movimento pede confirmação', async ({ pagina, tabela, janela, gravacoes, falhar }) => {
  const linhas = tabela('Lançado por').locator('tbody tr').filter({ hasText: 'Entrada (compra)' });
  const desfazer = linhas.getByRole('button', { name: 'Desfazer' });
  await desfazer.click();
  await janela.getByText(/Apagar Entrada \(compra\) de 18 × Fita gaffer/).waitFor();
  await janela.getByRole('button', { name: 'Cancelar' }).click();
  assert.deepEqual(await gravacoes(), []);
  await falhar('estoque_movimentos');
  await desfazer.click();
  await janela.getByRole('button', { name: 'Desfazer' }).click();
  await pagina.getByText('falha de teste').waitFor();
  await falhar('nenhuma');
  await desfazer.click();
  await janela.getByRole('button', { name: 'Desfazer' }).click();
  await pagina.getByText('Movimento desfeito.').waitFor();
  assert.equal(await linhas.count(), 0);
}, { aba: 'movimentos', quebrar: 'nenhuma' });

// ---------- listas de frete ----------
noEstoque('listas de frete: etapa e contas de cada evento', async ({ pagina, tabela }) => {
  const linhas = (await tabela('Etapa').locator('tbody tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  assert.equal(linhas.length, 2);
  assert.match(linhas[0], /^Corrida das Luzes 21\/11 Saiu 2 2 0 2 \/ 2 .*Abrir lista$/);
  assert.match(linhas[1], /^Festival Horizonte 13\/12 Separando no depósito 6 6 64 0 \/ 6 .*Abrir lista$/);
  await pagina.getByRole('link', { name: 'Abrir lista' }).last().click();
  await pagina.waitForURL(/frete\.html\?id=25$/);
}, { aba: 'fretes' });

noEstoque('sem listas de frete', async ({ pagina }) => {
  await pagina.getByText('Nenhum evento tem lista de frete ainda.').waitFor();
}, { aba: 'fretes', vazias: ['v_frete_itens'] });

// ---------- depósitos ----------
noEstoque('depósitos: ver itens, editar e criar', async ({ pagina, janela, gravacoes, nomes, falhar }) => {
  const cartao = (nome) => pagina.locator('.estq-dep').filter({ hasText: nome });
  assert.match((await cartao('Galpão Central').innerText()).replace(/\s+/g, ' '), /Ativo .*Responsável: Marina Costa · \(34\) 90000-0020 .*6 itens 119 peças/);
  await cartao('4º andar').getByRole('button', { name: 'Editar' }).click();
  await janela.getByLabel('Nome').fill(' ');
  await janela.getByRole('button', { name: 'Salvar' }).click();
  await janela.getByText('Dê um nome ao depósito.').waitFor();
  await janela.getByLabel('Nome').fill('5º andar');
  await janela.getByRole('button', { name: 'Salvar' }).click();
  await pagina.getByText('Depósito salvo.').waitFor();
  await cartao('5º andar').waitFor();
  await pagina.getByRole('button', { name: '+ Depósito' }).click();
  assert.equal(await janela.getByLabel('Ordem nas listas').inputValue(), '3');
  await janela.getByLabel('Nome').fill('Container');
  await janela.getByLabel('Ativo (aparece nas listas)').uncheck();
  await falhar('estoque_depositos');
  await janela.getByRole('button', { name: 'Salvar' }).click();
  await janela.getByText('falha de teste').waitFor();
  await falhar('nenhuma');
  await janela.getByRole('button', { name: 'Salvar' }).click();
  await cartao('Container').getByText('Inativo').waitFor();
  const g = await gravacoes();
  assert.deepEqual([g[0].escrita, g[0].payload.nome, g[0].payload.responsavel, g[0].payload.contato], ['update', '5º andar', 'Rafael Lima', null]);
  assert.deepEqual([g.at(-1).escrita, g.at(-1).payload.nome, g.at(-1).payload.ativo, g.at(-1).payload.empresa_id], ['insert', 'Container', false, 1]);
  await cartao('Galpão Central').getByRole('button', { name: 'Ver itens' }).click();
  await pagina.waitForURL(/aba=itens&dep=1$/);
  assert.equal((await nomes()).length, 6);
}, { aba: 'depositos', quebrar: 'nenhuma' });

// ---------- necessidades ----------
noEstoque('necessidades: incluir, mudar a situação e apagar', async ({ pagina, janela, tabela, gravacoes }) => {
  const linhas = tabela('O que falta').locator('tbody tr');
  await pagina.getByRole('button', { name: 'Comprado · 1' }).click();
  assert.match(await linhas.innerText(), /Abraçadeiras de nylon/);
  await pagina.getByRole('button', { name: '+ Necessidade' }).click();
  await janela.getByRole('button', { name: 'Adicionar' }).click();
  await janela.getByText('Diga o que falta.').waitFor();
  await janela.getByLabel('O que falta').fill('Caixa para copos');
  await janela.getByRole('button', { name: 'Adicionar' }).click();
  await pagina.getByText('Necessidade adicionada.').waitFor();
  await pagina.getByRole('button', { name: 'A comprar · 3' }).waitFor();
  await linhas.filter({ hasText: 'Pilhas AA' }).getByLabel('Situação').selectOption({ label: 'Comprado' });
  await pagina.getByRole('button', { name: 'Comprado · 2' }).waitFor();
  await linhas.filter({ hasText: 'Caixa para copos' }).getByRole('button', { name: 'Apagar' }).click();
  await pagina.getByText('Necessidade apagada.').waitFor();
  await pagina.getByRole('button', { name: 'Todas · 3' }).click();
  assert.equal(await linhas.count(), 3);
  assert.deepEqual((await gravacoes()).map((g) => [g.escrita, g.payload]), [
    ['insert', { nome: 'Caixa para copos', para_que: null, empresa_id: 1 }], ['update', { situacao: 'comprado' }], ['delete', null]]);
}, { aba: 'necessidades' });

// ---------- quem vê o quê ----------
noEstoque('produtor registra movimento, mas não cadastra, não edita nem apaga', async ({ pagina }) => {
  const visiveis = (nome) => pagina.getByText(nome).or(pagina.getByRole('button', { name: nome })).filter({ visible: true }).count();
  assert.equal(await visiveis('+ Item'), 0);
  await pagina.getByText('Custo do estoque').waitFor();
  await pagina.getByRole('link', { name: 'Saídas e retornos', exact: true }).click();
  assert.equal(await pagina.getByRole('button', { name: 'Desfazer' }).count(), 0);
  await pagina.getByRole('link', { name: 'Depósitos', exact: true }).click();
  await pagina.getByRole('button', { name: 'Ver itens' }).first().waitFor();
  assert.equal(await visiveis('Editar') + await visiveis('+ Depósito'), 0);
  await pagina.getByRole('link', { name: 'Necessidades', exact: true }).click();
  await pagina.getByRole('button', { name: '+ Necessidade' }).waitFor();
  assert.equal(await visiveis('Apagar'), 0);
  await pagina.getByRole('button', { name: 'Registrar movimento' }).waitFor();
}, { tipo: 'produtor' });

noEstoque('freelancer não vê o custo', async ({ pagina }) => {
  await pagina.getByText('Itens cadastrados').waitFor();
  assert.equal(await pagina.getByText('Custo do estoque').count(), 0);
}, { tipo: 'freelancer' });

noEstoque('se o banco falhar, avisa', async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar o estoque.').waitFor();
}, { quebrar: 'v_estoque_saldo' });
