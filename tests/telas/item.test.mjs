// Uso do Detalhe do item (UC21, UC24): contratação, situação, quantidade e valor, fornecedor, contrato, anexos e tirar da planilha.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const noItem = (nome, item, passo, opcoes = {}) => test(nome, async () => {
  const tela = await app.abrir(`item.html?id=${opcoes.evento || 25}&item=${item}`, opcoes);
  const { pagina } = tela;
  const secao = (titulo) => pagina.locator('main section').filter({ has: pagina.getByRole('heading', { name: titulo, exact: true }) });
  const salvar = async () => { await pagina.getByRole('button', { name: 'Salvar', exact: true }).click(); };
  const gravou = async (tab = 'planilha_itens') => (await tela.gravacoes()).filter((g) => g.tab === tab).map((g) => g.payload);
  try {
    await passo({ ...tela, secao, salvar, gravou, campo: (r) => pagina.getByLabel(r, { exact: true }), janela: pagina.locator('dialog.janela') });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

noItem('mostra o item, a conta e quem alterou', 90, async ({ pagina, secao }) => {
  assert.equal(await pagina.title(), 'Backstage · Piso e fechamentos · Festival Horizonte');
  await pagina.getByText('Última alteração: hoje 09:00 por Rafael Lima').waitFor();
  assert.match(await secao('Quantidade e valor').innerText(), /Valor calculado pela memória Piso e fechamentos\s+R\$\s18\.500,00/);
  assert.match(await secao('Quantidade e valor').innerText(), /Estimado: R\$\s20\.350,00\s+· diferença −R\$\s1\.850,00/);
  assert.equal(await secao('Memória de cálculo').getByRole('link', { name: 'Abrir memória →' }).getAttribute('href'), 'memoria.html?id=25&tipo=piso_fechamento&item=90');
});

noItem('Salvar só liga quando algo muda, e grava só o que mudou', 93, async ({ pagina, campo, salvar, gravou }) => {
  const botao = pagina.getByRole('button', { name: 'Salvar', exact: true });
  assert.equal(await botao.isDisabled(), true);
  await campo('Descritivo da contratação').fill('  UTI móvel 24h ');
  await pagina.getByText('Alterações não salvas').waitFor();
  await campo('Descritivo da contratação').fill('UTI móvel ');   // igual ao gravado
  assert.equal(await botao.isDisabled(), true);
  await campo('Descritivo da contratação').fill('  UTI móvel 24h ');
  await campo('Quantidade').fill('3');
  await campo('Unidade').selectOption('Diária');
  await campo('Produção').selectOption({ index: 1 });
  await campo('Observação').fill('Portão 2');
  await salvar();
  await pagina.getByText('Alterações salvas.').waitFor();
  assert.equal(await botao.isDisabled(), true);
  assert.equal(await campo('Descritivo da contratação').inputValue(), 'UTI móvel 24h');
  const [g, ...resto] = await gravou();
  assert.deepEqual(resto, []);
  assert.deepEqual([g.descritivo, g.quantidade, g.unidade, g.observacao, Object.keys(g).length], ['UTI móvel 24h', 3, 'Diária', 'Portão 2', 5]);
});

noItem('número errado avisa e não grava', 93, async ({ pagina, campo, salvar, gravou }) => {
  await campo('Quantidade').fill('abc');
  await salvar();
  await pagina.getByText('Quantidade: use só números (ex.: 1.234,50).').waitFor();
  await campo('Quantidade').fill('-1');
  await salvar();
  await pagina.getByText('Valores não podem ser negativos.').waitFor();
  await campo('Quantidade').fill('2');
  await campo('Frequência (diárias)').fill('0');
  await salvar();
  await pagina.getByText('A frequência precisa ser maior que zero.').waitFor();
  assert.deepEqual(await gravou(), []);
});

noItem('ao sair de Estimado, a situação é gravada antes do valor novo', 93, async ({ pagina, campo, salvar, gravou }) => {
  await campo('Valor unitário (R$)').fill('700,00');
  await campo('Situação').selectOption('orcado');
  await salvar();
  await pagina.getByText('Alterações salvas.').waitFor();
  assert.deepEqual(await gravou(), [{ situacao: 'orcado' }, { valor_unitario: 700 }]);
  await pagina.getByText('Esperando aprovação', { exact: true }).waitFor();
});

noItem('aprovar grava os valores antes e a situação depois', 98, async ({ pagina, campo, gravou }) => {
  await campo('Valor unitário (R$)').fill('21.000,00');
  await pagina.getByRole('button', { name: '✓ Aprovar valor' }).click();
  await pagina.getByText('Aprovado: R$').waitFor();
  assert.deepEqual(await gravou(), [{ valor_unitario: 21000 }, { situacao: 'aprovado' }]);
  assert.equal(await pagina.getByRole('button', { name: '✓ Aprovar valor' }).count(), 0);
});

const NOVO = { id: 950, evento_id: 25, catalogo_item_id: 4, tipo_memoria: 'nenhuma', categoria_id: 1, categoria_nome: 'Estrutura geral', item_nome: 'Ambulância',
  quantidade: 2, quantidade_final: 2, frequencia: 1, valor_unitario: null, valor_total: null, unidade: 'UND', situacao: 'sem_valor', status_producao: 'pendente' };
const comItem = (campos) => ({ mais: Object.fromEntries(['planilha_itens', 'v_planilha'].map((t) => [t, [{ ...NOVO, ...campos }]])) });

noItem('item sem valor que ganha valor vira Estimado', 950, async ({ pagina, campo, salvar, gravou }) => {
  await campo('Observação').fill('x');
  await salvar();
  await pagina.getByText('Alterações salvas.').waitFor();
  assert.deepEqual(await gravou(), [{ observacao: 'x' }]);   // continua sem valor: a situação não muda
  await campo('Valor unitário (R$)').fill('500');
  await salvar();
  await pagina.getByText('Liberado para negociar').waitFor();
  assert.deepEqual((await gravou()).slice(1), [{ valor_unitario: 500 }, { situacao: 'estimado' }]);
}, comItem());

noItem('produtor não mexe no valor de item aprovado', 95, async ({ pagina, campo }) => {
  for (const c of ['Quantidade', 'Frequência (diárias)', 'Valor unitário (R$)']) assert.equal(await campo(c).getAttribute('readonly') !== null, true, c);
  assert.equal(await campo('Situação').isDisabled(), true);
  assert.equal(await campo('Unidade').isDisabled(), true);
  assert.equal(await pagina.getByText('item aprovado: só gestor e planejamento alteram').count(), 3);
  assert.equal(await pagina.getByRole('button', { name: 'Tirar da planilha' }).count(), 0);
}, { tipo: 'produtor' });

noItem('produtor não aprova', 98, async ({ pagina, campo }) => {
  assert.equal(await pagina.getByRole('button', { name: '✓ Aprovar valor' }).count(), 0);
  assert.equal(await campo('Situação').locator('option[value="aprovado"]').isDisabled(), true);
}, { tipo: 'produtor' });

noItem('freelancer só consulta e põe fotos', 98, async ({ pagina, campo, secao }) => {
  assert.equal(await campo('Descritivo da contratação').getAttribute('readonly') !== null, true);
  assert.equal(await campo('Responsável').isDisabled(), true);
  assert.equal(await pagina.getByRole('button', { name: 'Salvar', exact: true }).isVisible(), false);
  assert.equal(await campo('Valor unitário (R$)').isVisible(), false);
  assert.deepEqual(await secao('Anexos').getByLabel('Tipo do arquivo').locator('option').allInnerTexts(), ['Foto']);
  await secao('Anexos').getByText('Nenhum arquivo ainda. As fotos ficam aqui.').waitFor();
}, { tipo: 'freelancer' });

noItem('quantidade que vem da Mão de obra fica travada', 300, async ({ campo, secao, pagina }) => {
  assert.equal(await campo('Quantidade').getAttribute('readonly') !== null, true);
  assert.equal(await campo('Valor unitário (R$)').getAttribute('readonly'), null);
  assert.equal(await pagina.getByText('vem da aba Mão de obra (soma dos dias)').count(), 2);
  await secao('Memória de cálculo').getByRole('link', { name: 'Abrir a aba Mão de obra →' }).waitFor();
});

noItem('dias no cronograma por fase, com o caminho para a aba', 91, async ({ secao }) => {
  const bloco = secao('No cronograma');
  assert.match(await bloco.innerText(), /Montagem\s+D-2 a D-1/);
  assert.equal(await bloco.getByText('em breve').count(), 0);
  assert.equal(await bloco.getByRole('link', { name: 'Abrir cronograma →' }).getAttribute('href'), 'cronograma.html?id=25');
});

noItem('subir o contrato assinado tira o alerta', 98, async ({ pagina, secao, gravacoes }) => {
  const alerta = pagina.getByText('precisa de contrato formalizado');
  await alerta.waitFor();
  const [escolha] = await Promise.all([pagina.waitForEvent('filechooser'), pagina.getByRole('button', { name: 'Subir contrato assinado' }).click()]);
  await escolha.setFiles({ name: 'Contrato Som.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x'.repeat(2048)) });
  await secao('Anexos').getByText('Arquivo enviado.').waitFor();
  await pagina.getByText('📄 Contrato anexado ✓').waitFor();
  assert.equal(await alerta.count(), 0);
  const { payload } = (await gravacoes()).find((g) => g.tab === 'anexos');
  assert.match(payload.storage_path, /^25\/planilha_item\/98\/[0-9a-f]{8}-contrato-som\.pdf$/);
  assert.deepEqual([payload.tipo, payload.nome_arquivo, payload.tamanho_bytes, payload.entidade_id], ['contrato', 'Contrato Som.pdf', 2048, 98]);
});

noItem('arquivo vazio não sobe; os outros sobem', 93, async ({ secao, gravou }) => {
  const arq = (name, t) => ({ name, mimeType: 'image/png', buffer: Buffer.from(t) });
  await secao('Anexos').getByLabel('Tipo do arquivo').selectOption('foto');
  await secao('Anexos').locator('input[type=file]').setInputFiles([arq('vazio.png', ''), arq('a.png', 'a'), arq('b.png', 'b')]);
  await secao('Anexos').getByText('vazio.png está vazio.').waitFor();
  assert.equal(await secao('Anexos').locator('li').count(), 2);
  assert.deepEqual((await gravou('anexos')).map((a) => [a.nome_arquivo, a.tipo]), [['a.png', 'foto'], ['b.png', 'foto']]);
});

noItem('arquivo solto em cima do bloco sobe', 93, async ({ pagina, secao }) => {
  const dados = await pagina.evaluateHandle(() => { const d = new DataTransfer(); d.items.add(new File(['x'], 'solto.txt')); return d; });
  const caixa = secao('Anexos').locator('.anexos');
  await caixa.dispatchEvent('dragover', { dataTransfer: dados });
  assert.match(await caixa.getAttribute('class'), /soltar/);
  await caixa.dispatchEvent('drop', { dataTransfer: dados });
  await secao('Anexos').getByRole('button', { name: 'solto.txt', exact: true }).waitFor();
  assert.doesNotMatch(await caixa.getAttribute('class'), /soltar/);
});

noItem('apagar o contrato traz o alerta de volta', 90, async ({ pagina, secao, gravacoes }) => {
  await pagina.getByText('📄 Contrato anexado ✓').waitFor();
  pagina.once('dialog', (d) => d.accept());
  await secao('Anexos').getByRole('button', { name: 'Apagar contrato-piso-assinado.pdf' }).click();
  await secao('Anexos').getByText('Arquivo apagado.').waitFor();
  await pagina.getByText('precisa de contrato formalizado').waitFor();
  assert.deepEqual((await gravacoes()).map((g) => [g.escrita, g.tab]), [['delete', 'anexos']]);
});

noItem('produtor não apaga contrato', 90, async ({ secao }) => {
  await secao('Anexos').getByText('contrato-piso-assinado.pdf').waitFor();
  assert.equal(await secao('Anexos').getByRole('button', { name: /^Apagar/ }).count(), 0);
}, { tipo: 'produtor' });

noItem('enviar um arquivo não perde o que foi digitado', 93, async ({ campo, secao, pagina }) => {
  await campo('Descritivo da contratação').fill('rascunho');
  await secao('Anexos').locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('a') });
  await secao('Anexos').getByText('Arquivo enviado.').waitFor();
  assert.equal(await campo('Descritivo da contratação').inputValue(), 'rascunho');
  assert.equal(await pagina.getByRole('button', { name: 'Salvar', exact: true }).isEnabled(), true);
});

noItem('cadastrar o fornecedor já gravado no item liga na hora', 950, async ({ pagina, janela, campo, gravacoes }) => {
  await pagina.getByText('Sem cadastro: pode seguir assim.').waitFor();
  await pagina.getByRole('button', { name: '+ Cadastrar fornecedor' }).click();
  assert.equal(await janela.getByLabel('Nome *').inputValue(), 'Resgate Já');
  await janela.getByRole('button', { name: 'Cadastrar' }).click();
  await pagina.getByText('"Resgate Já" cadastrado e ligado a este item.').waitFor();
  assert.equal(await campo('Fornecedor').inputValue(), 'Resgate Já');
  assert.ok((await gravacoes()).some((g) => g.tab === 'fornecedores' && g.escrita === 'insert'));
}, comItem({ situacao: 'estimado', valor_unitario: 900, valor_total: 1800, fornecedor_nome: 'Resgate Já', fornecedor_sem_cadastro: true }));

noItem('cadastrar um fornecedor novo preenche o campo e espera o Salvar', 93, async ({ pagina, janela, campo, salvar, gravou }) => {
  await campo('Fornecedor').fill('Vida Médica');
  await pagina.getByRole('button', { name: '+ Cadastrar fornecedor' }).click();
  await janela.getByLabel('Nome *').fill('Vida Médica Ltda');
  await janela.getByRole('button', { name: 'Cadastrar' }).click();
  await pagina.getByText('"Vida Médica Ltda" cadastrado. Salve o item para ligar.').waitFor();
  assert.equal(await campo('Fornecedor').inputValue(), 'Vida Médica Ltda');
  await salvar();
  await pagina.getByText('Alterações salvas.').waitFor();
  assert.deepEqual(await gravou(), [{ fornecedor_nome: 'Vida Médica Ltda' }]);
});

noItem('tirar da planilha arquiva o item e volta', 93, async ({ pagina, gravou }) => {
  pagina.once('dialog', (d) => d.dismiss());
  await pagina.getByRole('button', { name: 'Tirar da planilha' }).click();
  assert.deepEqual(await gravou(), []);
  pagina.once('dialog', (d) => d.accept());
  await pagina.getByRole('button', { name: 'Tirar da planilha' }).click();
  await pagina.waitForURL('**/planilha.html?id=25');
  assert.deepEqual((await gravou())[0], { arquivado: true });
});

noItem('sair com alterações não salvas pede confirmação', 93, async ({ pagina, campo }) => {
  await campo('Observação').fill('x');
  const aviso = pagina.waitForEvent('dialog');
  pagina.reload().catch(() => {});
  const d = await aviso;
  assert.equal(d.type(), 'beforeunload');
  await d.dismiss();
});

noItem('se o banco recusa, avisa e mantém o digitado', 93, async ({ pagina, campo, salvar }) => {
  await campo('Observação').fill('x');
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'planilha_itens'));
  await salvar();
  await pagina.getByText('Não foi possível salvar. falha de teste').waitFor();
  assert.equal(await campo('Observação').inputValue(), 'x');
  assert.equal(await pagina.getByRole('button', { name: 'Salvar', exact: true }).isEnabled(), true);
}, { quebrar: 'nenhuma' });

noItem('custo do artista abre no Artístico', 200, async ({ pagina }) => {
  await pagina.waitForURL('**/artistico.html?id=25&at=1');
});
noItem('item que não existe avisa', 9999, async ({ pagina }) => {
  await pagina.getByText('Item não encontrado').waitFor();
  assert.equal(await pagina.getByRole('link', { name: 'Voltar', exact: true }).getAttribute('href'), 'planilha.html?id=25');
});
noItem('erro ao carregar avisa', 93, async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar o item. Recarregue a página em instantes.').waitFor();
}, { quebrar: 'v_planilha' });
