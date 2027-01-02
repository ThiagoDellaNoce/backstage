// Uso do Artístico (UC31 a UC34): atrações, custos do artista, hospedagem, roomlist, transporte e a Lineup.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const dinheiro = (t) => t.replace(/\u00a0/g, ' ');
const TABELAS = ['atracoes', 'planilha_itens', 'hospedagens', 'roomlist', 'transportes', 'hoteis'];

/** Abre a tela, usa e confere que nada quebrou. `responder`: respostas às perguntas do navegador, em ordem. */
async function usar(opcoes, passos, { esperados = [], url = 'artistico.html?id=25', responder = [] } = {}) {
  const t = await app.abrir(url, opcoes);
  const { pagina } = t, perguntas = [];
  pagina.on('dialog', async (d) => { perguntas.push(d.message()); if (responder.shift()) await d.accept(); else await d.dismiss(); });
  const gravou = async () => (await t.gravacoes()).filter((g) => TABELAS.includes(g.tab)).map((g) => [g.tab, g.escrita, g.payload]);
  const atracoes = () => pagina.locator('.art-lista .at b').allTextContents();
  const bloco = (titulo) => pagina.locator('.art-det section.box').filter({ has: pagina.getByRole('heading', { name: titulo }) });
  const kpis = async () => Object.fromEntries(await pagina.locator('.kpi').evaluateAll((l) => l.filter((k) => k.getClientRects().length).map((k) => [k.querySelector('span').textContent, k.querySelector('b').textContent.replace(/\u00a0/g, ' ')])));
  try {
    await passos({ ...t, gravou, atracoes, bloco, kpis, perguntas, janela: pagina.getByRole('dialog'), aviso: (x) => pagina.getByText(x).waitFor(),
      botao: (n, onde = pagina) => onde.getByRole('button', { name: n, exact: typeof n === 'string' }), linha: (titulo, texto) => bloco(titulo).locator('tbody tr').filter({ hasText: texto }) });
    assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'algo vaza da tela');
    assert.deepEqual(t.erros.filter((e) => !esperados.some((x) => e.includes(x))), []);
  } finally { await t.fechar(); }
}

// ---------- atrações (UC31) ----------
test('atrações na ordem do show; escolher muda o detalhe e o endereço', () => usar({}, async ({ pagina, atracoes, kpis, botao, bloco }) => {
  assert.deepEqual(await atracoes(), ['DJ Lume', 'Trio Cerrado', 'Banda Aurora']);
  assert.deepEqual(await kpis(), { Atrações: '3', 'Custo do artístico': 'R$ 73.200,00', 'Hóspedes na roomlist': '4', 'Trechos de transporte': '2' });
  await pagina.getByText('cachês').waitFor();
  assert.match(pagina.url(), /at=3$/);
  await bloco('Custos do artista').getByText('Os itens de custo ainda não foram criados para esta atração.').waitFor();
  await botao(/^Banda Aurora/).click();
  assert.match(pagina.url(), /at=1$/);
  await pagina.getByText('13/12 11:00 · D0 · 60 min').waitFor();
  await pagina.getByText('13/12 22:00 · D0 · 90 min').waitFor();
  await pagina.getByText('Contato produção: Paula · (34) 90000-0001').waitFor();
}));

test('nova atração: nome obrigatório, duração maior que zero, horário gravado', () => usar({ tipo: 'produtor', tamanho: 'celular' }, async ({ pagina, botao, janela, gravou, aviso, atracoes }) => {
  await botao('+ Atração').click();
  await botao('Adicionar', janela).click();
  await janela.getByText('Preencha nome.').waitFor();
  await janela.getByLabel('Nome *').fill('Coral');
  await janela.getByLabel('Duração do show (min)').fill('0');
  await botao('Adicionar', janela).click();
  await aviso('A duração precisa ser maior que zero.');
  assert.deepEqual(await gravou(), []);
  await botao('+ Atração').click();
  await janela.getByLabel('Nome *').fill(' Coral ');
  await janela.getByLabel('Tipo').selectOption('esportivo');
  await janela.getByLabel('Show', { exact: true }).fill('2026-12-13T10:00');
  await janela.getByLabel('Duração do show (min)').fill('45.4');
  await botao('Adicionar', janela).click();
  await aviso('Coral adicionada. Os custos (hotel, van, ônibus, aérea, cachê e alimentação) já estão na planilha.');
  assert.deepEqual(await gravou(), [['atracoes', 'insert', { evento_id: 25, ordem: 3, nome: 'Coral', tipo: 'esportivo', passagem_som_em: null, passagem_som_min: null,
    show_em: '2026-12-13T13:00:00.000Z', duracao_min: 45, contato_producao: null, telefone_producao: null }]]);
  assert.deepEqual(await atracoes(), ['Coral', 'DJ Lume', 'Trio Cerrado', 'Banda Aurora']);
  assert.match(await pagina.locator('.art-lista .at.on').textContent(), /Coral\s+Esportivo/);
}));

test('editar e apagar atração: a pergunta diz o que vai junto', () => usar({}, async ({ botao, janela, gravou, aviso, atracoes, perguntas }) => {
  await botao(/^Banda Aurora/).click();
  await botao('✎ Editar').click();
  assert.equal(await janela.getByLabel('Passagem de som', { exact: true }).inputValue(), '2026-12-13T11:00');
  await janela.getByLabel('Contato da produção').fill('Rita');
  await botao('Salvar', janela).click();
  await aviso('Banda Aurora salva.');
  await aviso('Contato produção: Rita');
  assert.equal((await gravou())[0][2].contato_producao, 'Rita');
  for (let i = 0; i < 2; i++) { await botao('✎ Editar').click(); await botao('Apagar', janela).click(); }
  await aviso('Banda Aurora apagada.');
  assert.equal(perguntas[1], 'Apagar Banda Aurora?\nVai junto: 6 itens de custo da planilha (e as tarefas deles), 1 hospedagem(ns) com a roomlist, 2 trecho(s).\nNão dá para desfazer.');
  assert.deepEqual(await atracoes(), ['DJ Lume', 'Trio Cerrado']);
}, { responder: [false, true] }));

// ---------- custos (UC32) ----------
const SEM_VALOR = { v_planilha: ['cache', 'hotel'].map((artistico, i) => ({ id: 700 + i, evento_id: 25, atracao_id: 3, catalogo_item_id: 26, artistico, item_nome: i ? 'Hotel' : 'Cachê', descritivo: 'DJ Lume',
  fornecedor_nome: null, responsavel_id: null, unidade: 'UND', quantidade: 1, quantidade_final: 1, frequencia: 1, valor_unitario: 0, valor_total: 0, situacao: i ? 'orcado' : 'sem_valor', ordem: i })) };
SEM_VALOR.planilha_itens = SEM_VALOR.v_planilha;

test('custos: total sem os não necessários, necessário/não necessário e valor que vira Estimado', () => usar({ mais: SEM_VALOR }, async ({ pagina, botao, bloco, linha, janela, gravou, aviso }) => {
  await botao('✓ Aprovar', linha('Custos do artista', 'Hotel')).click();
  await aviso('Hotel aprovado: R$');
  await bloco('Custos do artista').getByText('Tarefas destes itens: Planejamento (o evento não tem produtor de logística na equipe).').waitFor();
  await linha('Custos do artista', 'Cachê').getByText('Cachê').click();
  assert.equal(await janela.getByRole('heading').textContent(), 'Cachê · DJ Lume');
  await janela.getByLabel('Diárias').fill('0');
  await botao('Salvar', janela).click();
  await aviso('Diárias precisa ser maior que zero.');
  await linha('Custos do artista', 'Cachê').focus();
  await pagina.keyboard.press('Enter');
  await janela.getByLabel('Fornecedor').fill('Lume Prod');
  await janela.getByLabel('Valor unitário (R$)').fill('1500.5');
  await botao('Salvar', janela).click();
  await aviso('Cachê salvo.');
  await botao(/^Banda Aurora/).click();
  assert.match(dinheiro(await bloco('Custos do artista').locator('tfoot').textContent()), /R\$ 45\.100,00/);
  await bloco('Custos do artista').getByText('Tarefas destes itens: Marina Costa (produtor de logística).').waitFor();
  await botao('Não necessário', linha('Custos do artista', 'Ônibus')).click();
  await aviso('Ônibus: necessário de novo.');
  await botao('✓ Necessário', linha('Custos do artista', 'Van')).click();
  await aviso('Van: não necessário (Cancelado na planilha).');
  assert.match(dinheiro(await bloco('Custos do artista').locator('tfoot').textContent()), /R\$ 44\.200,00/);
  assert.deepEqual((await gravou()).map((g) => g[2]), [{ situacao: 'aprovado' }, { fornecedor_nome: 'Lume Prod', quantidade: 1, frequencia: 1, valor_unitario: 1500.5, situacao: 'estimado' }, { situacao: 'sem_valor' }, { situacao: 'cancelado' }]);
}));

test('produtor não mexe em custo aprovado nem aprova', () => usar({ tipo: 'produtor', mais: SEM_VALOR }, async ({ botao, linha, janela, gravou, aviso }) => {
  await linha('Custos do artista', 'Hotel').getByText('Aguardando aprovação').waitFor();
  await botao(/^Banda Aurora/).click();
  await linha('Custos do artista', 'Cachê').getByText('Cachê').click();
  await aviso('Cachê já foi aprovado: só gestor e planejamento alteram o valor.');
  await botao('✓ Necessário', linha('Custos do artista', 'Cachê')).click();
  await aviso('Cachê já foi aprovado: só gestor e planejamento podem marcar como não necessário.');
  await linha('Custos do artista', 'Van').getByText('Van').click();
  assert.ok(!(await janela.getByLabel('Situação').locator('option').allTextContents()).includes('Aprovado'));
  await botao('Cancelar', janela).click();
  assert.deepEqual(await gravou(), []);
}));

test('freelancer: itens sem nenhum R$, sem editar valores nem apagar', () => usar({ tipo: 'freelancer' }, async ({ pagina, botao, bloco, linha, janela, kpis }) => {
  await botao(/^Banda Aurora/).click();
  await bloco('Itens do artista').waitFor();
  assert.doesNotMatch(await pagina.locator('main').innerText(), /R\$/);
  assert.equal('Custo do artístico' in await kpis(), false);
  await linha('Itens do artista', 'Van').getByText('Van').click();
  assert.equal(await janela.count(), 0);
  await botao('✎ Editar').click();
  assert.equal(await botao('Apagar', janela).count(), 0);
  await botao('Cancelar', janela).click();
  assert.equal(await botao(/^Tirar Lia Prado/).count(), 0);
}));

// ---------- hospedagem e roomlist (UC33) ----------
test('hospedagem: sugere as datas, confere o check-out, cadastra hotel novo e apaga', () => usar({}, async ({ botao, janela, linha, gravou, aviso, perguntas, pagina }) => {
  await botao(/^Banda Aurora/).click();
  await botao('+ Hotel').click();
  assert.deepEqual(await Promise.all(['Quem', 'Check-in', 'Check-out'].map((n) => janela.getByLabel(n).inputValue())), ['Equipe', '2026-12-13', '2026-12-14']);
  assert.equal(await janela.getByLabel('Nome do hotel *').isVisible(), false);
  await janela.getByLabel('Check-out').fill('2026-12-10');
  await botao('Adicionar', janela).click();
  await aviso('O check-out não pode ser antes do check-in.');
  await botao('+ Hotel').click();
  await janela.getByLabel('Hotel', { exact: true }).selectOption('__novo');
  assert.equal(await janela.getByLabel('Cidade').inputValue(), 'Uberaba');
  await botao('Adicionar', janela).click();
  await janela.getByText('Preencha nome do hotel.').waitFor();
  await janela.getByLabel('Nome do hotel *').fill('Hotel Novo');
  await botao('Adicionar', janela).click();
  await aviso('Hospedagem salva.');
  const g = await gravou();
  assert.deepEqual(g[0], ['hoteis', 'insert', { empresa_id: 1, nome: 'Hotel Novo', cidade: 'Uberaba' }]);
  assert.deepEqual([g[1][0], g[1][2].atracao_id, typeof g[1][2].hotel_id, g[1][2].quem], ['hospedagens', 1, 'number', 'Equipe']);
  await linha('Hospedagem', 'Hotel Novo').getByText('13/12 – 14/12 · 1 noite').waitFor();
  await pagina.getByRole('heading', { name: 'Roomlist · Hotel Novo (Equipe)' }).waitFor();
  await linha('Hospedagem', 'Hotel Modelo').click();
  await pagina.getByRole('heading', { name: 'Roomlist · Hotel Modelo (Banda e equipe)' }).waitFor();
  await linha('Hospedagem', 'Hotel Modelo').getByTitle('Editar hospedagem').click();
  await botao('Apagar', janela).click();
  await aviso('Hospedagem apagada.');
  assert.deepEqual(perguntas, ['Apagar esta hospedagem e os 4 hóspedes da roomlist?']);
}, { responder: [true] }));

const HOTEIS = ['Hotel Central Park · Uberlândia', 'Hotel Modelo · Uberaba', 'Pousada do Lago · Uberaba'];
const PEDE_HOTEL = 'Hotel novo: peça a um produtor ou à gestão para cadastrar.';
test('produtor também cadastra hotel novo na hospedagem', () => usar({ tipo: 'produtor' }, async ({ botao, janela, gravou, aviso }) => {
  await botao('+ Hotel').click();
  assert.deepEqual(await janela.getByLabel('Hotel', { exact: true }).locator('option').allTextContents(), [...HOTEIS, '+ Cadastrar hotel…']);
  assert.equal(await janela.getByText('Hotel novo: peça').count(), 0);
  assert.equal(await janela.getByLabel('Quem').inputValue(), 'Artista');
  await janela.getByLabel('Hotel', { exact: true }).selectOption('__novo');
  await janela.getByLabel('Nome do hotel *').fill('Pousada Nova');
  await botao('Adicionar', janela).click();
  await aviso('Hospedagem salva.');
  assert.deepEqual((await gravou())[0], ['hoteis', 'insert', { empresa_id: 1, nome: 'Pousada Nova', cidade: 'Uberaba' }]);
}));

test('freelancer escolhe só entre os hotéis cadastrados, e sabe a quem pedir', async () => {
  await usar({ tipo: 'freelancer' }, async ({ botao, janela }) => {
    await botao('+ Hotel').click();
    assert.deepEqual(await janela.getByLabel('Hotel', { exact: true }).locator('option').allTextContents(), HOTEIS);
    await janela.getByText(PEDE_HOTEL).waitFor();
    await botao('Cancelar', janela).click();
  });
  await usar({ tipo: 'freelancer', vazias: ['hoteis'] }, async ({ botao, aviso }) => {
    await botao('+ Hotel').click();
    await aviso('Nenhum hotel cadastrado. Peça a um produtor ou à gestão para cadastrar.');
  });
});

const DJ_NO_HOTEL = { hospedagens: [{ id: 40, atracao_id: 3, hotel_id: 2, quem: 'DJ', checkin: '2026-12-13', checkout: '2026-12-15', observacao: null }],
  roomlist: [{ id: 80, hospedagem_id: 40, hospede: 'Ana; "Nina"', funcao: 'DJ', tipo_quarto: 'duplo', numero_quarto: '7' }, { id: 81, hospedagem_id: 40, hospede: 'Beto', funcao: null, tipo_quarto: 'single', numero_quarto: null }] };

test('roomlist como no Excel: editar, Enter, linha nova, nome obrigatório e tirar', () => usar({ mais: DJ_NO_HOTEL }, async ({ pagina, gravou, aviso, kpis, botao }) => {
  const cel = (l, nome) => pagina.locator('table.art-room tbody tr').nth(l).getByLabel(nome, { exact: true });
  await pagina.getByText('2 hóspedes · 1 single · 1 duplo').waitFor();
  await cel(0, 'Função').fill('DJ principal');
  await pagina.keyboard.press('Enter');
  assert.equal(await cel(1, 'Função').evaluate((e) => e === document.activeElement), true);
  await cel(1, 'Tipo de quarto').selectOption('triplo');
  await cel(0, 'Hóspede').fill('');
  await cel(0, 'Função').focus();
  await aviso('O hóspede precisa de nome.');
  await pagina.waitForFunction(() => document.querySelector('table.art-room tbody tr input').value === 'Ana; "Nina"');   // o nome volta logo depois do aviso
  await cel(2, 'Função').fill('Roadie');   // sem nome ainda não cria
  await cel(2, 'Hóspede').fill(' Caio ');
  await pagina.keyboard.press('Tab');
  await pagina.waitForFunction(() => document.querySelectorAll('table.art-room tbody tr').length === 4);
  assert.equal(await cel(2, 'Função').evaluate((e) => e.closest('tr').contains(document.activeElement)), true);   // segue na linha criada
  assert.deepEqual((await gravou()).map((g) => g[2]), [{ funcao: 'DJ principal' }, { tipo_quarto: 'triplo' }, { hospedagem_id: 40, hospede: 'Caio', funcao: 'Roadie', tipo_quarto: null, numero_quarto: null }]);
  assert.equal((await kpis())['Hóspedes na roomlist'], '7');
  await botao('Tirar Beto da roomlist').click();
  await aviso('Beto saiu da roomlist.');
}));

test('importar, colar do Excel e exportar a roomlist', () => usar({ mais: DJ_NO_HOTEL, tamanho: 'celular' }, async ({ pagina, janela, botao, gravou, aviso }) => {
  await botao('Importar lista').click();
  await janela.getByLabel('Cole a lista').fill('Hóspede;Função;Tipo\nLia;Voz;DBL\nTeo;;suíte');
  await botao('Importar', janela).click();
  await aviso('2 hóspedes importados. 1 sem tipo de quarto reconhecido: confira.');
  await pagina.locator('table.art-room tbody tr').last().getByLabel('Hóspede', { exact: true }).evaluate((el) => {
    const dados = new DataTransfer(); dados.setData('text', 'Rui\tSom\tquádruplo\t12\n');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dados, bubbles: true, cancelable: true }));
  });
  await aviso('1 hóspede importado.');
  assert.deepEqual((await gravou()).map((g) => g[2]), [[{ hospedagem_id: 40, hospede: 'Lia', funcao: 'Voz', tipo_quarto: 'duplo', numero_quarto: null }, { hospedagem_id: 40, hospede: 'Teo', funcao: null, tipo_quarto: null, numero_quarto: null }],
    [{ hospedagem_id: 40, hospede: 'Rui', funcao: 'Som', tipo_quarto: 'quadruplo', numero_quarto: '12' }]]);
  const [arquivo] = await Promise.all([pagina.waitForEvent('download'), botao('Exportar p/ hotel').click()]);
  assert.equal(arquivo.suggestedFilename(), 'roomlist-pousada-do-lago-dj-lume.csv');
  const linhas = readFileSync(await arquivo.path(), 'utf8').split('\r\n');
  assert.deepEqual(linhas.slice(0, 4), ['\ufeffRoomlist · Pousada do Lago;Festival Horizonte · DJ Lume (DJ);Check-in 13/12/2026 · Check-out 15/12/2026', '', 'Hóspede;Função;Tipo de quarto;Nº quarto', '"Ana; ""Nina""";DJ;Duplo;7']);
}));

// ---------- transporte (UC34) ----------
test('transporte: sugere o próximo trecho, confere a chegada, edita e apaga', () => usar({}, async ({ botao, janela, linha, gravou, aviso, pagina }) => {
  await botao(/^Banda Aurora/).click();
  await linha('Transporte', 'Chegada na cidade').getByText('Voo EX 1234').waitFor();
  await linha('Transporte', 'Ida passagem de som').getByText('Rota Transportes · Seu João').waitFor();
  await botao('+ Trecho').click();
  const v = (n) => janela.getByLabel(n, { exact: true }).inputValue();
  assert.deepEqual([await v('Trecho'), await v('Veículo'), await v('Origem')], ['volta_passagem_som', 'van', 'Evento']);
  await janela.getByLabel('Trecho').selectOption('saida_cidade');
  assert.deepEqual([await v('Veículo'), await v('Origem')], ['aviao', '']);
  await janela.getByLabel('Trecho').selectOption('ida_show');
  assert.equal(await v('Destino'), 'Evento');
  await janela.getByLabel('Saída').fill('2026-12-13T21:00');
  await janela.getByLabel('Chegada').fill('2026-12-13T20:00');
  await botao('Adicionar', janela).click();
  await aviso('A chegada não pode ser antes da saída.');
  await linha('Transporte', 'Ida passagem de som').click();
  assert.equal(await janela.getByRole('heading').textContent(), 'Editar ida passagem de som');
  await janela.getByLabel('Passageiros (pax)').fill('9');
  await janela.getByLabel('Fornecedor').selectOption('');
  await botao('Salvar', janela).click();
  await aviso('Ida passagem de som salvo.');
  const [[tab, tipo, campos]] = await gravou();
  assert.deepEqual([tab, tipo, campos.passageiros, campos.fornecedor_id, campos.saida_em], ['transportes', 'update', 9, null, '2026-12-13T13:15:00.000Z']);
  await linha('Transporte', 'Chegada na cidade').focus();
  await pagina.keyboard.press('Enter');
  await botao('Apagar', janela).click();
  await aviso('Trecho apagado.');
}));

// ---------- Lineup ----------
const naLineup = (passos, opcoes = {}, resto) => usar(opcoes, async (t) => {
  await t.botao('Lineup (grade de horários)').click();
  const trilha = (col) => t.pagina.locator(`.lu-trilha[data-trilha="${col}"]`);
  const bloco = (nome, col = 'show') => trilha(col).locator('.lu-bloco').filter({ hasText: nome });
  /** Arrasta de um ponto até n faixas abaixo. */
  async function arrastar(alvo, faixas, onde = 0.5) {
    await alvo.scrollIntoViewIfNeeded();
    const c = await alvo.boundingBox(), x = c.x + 60, y = onde === 'borda' ? c.y + c.height - 2 : c.y + 8;
    await t.pagina.mouse.move(x, y); await t.pagina.mouse.down(); await t.pagina.mouse.move(x, y + (faixas * 22) / 2); await t.pagina.mouse.move(x, y + faixas * 22); await t.pagina.mouse.up();
  }
  await passos({ ...t, trilha, bloco, arrastar });
}, resto);

test('lineup: blocos, troca de palco, fim do evento e a escolha guardada', () => naLineup(async ({ pagina, bloco, trilha, botao }) => {
  assert.match(await bloco('DJ Lume').textContent(), /DJ Lume18:00–19:30 · 90 min/);
  assert.match(await bloco('Banda Aurora', 'passagem').textContent(), /11:00–12:00 · 60 min/);
  assert.deepEqual(await trilha('show').locator('.lu-troca').allTextContents(), ['Troca de palco · 30 min', 'Troca de palco · 60 min']);
  assert.equal(await trilha('show').locator('.lu-fim').textContent(), 'FIM · 02:00');
  await pagina.getByLabel('Tamanho da faixa').selectOption('30');
  await pagina.reload();
  assert.equal(await pagina.getByLabel('Tamanho da faixa').inputValue(), '30');
  assert.equal(await botao('Lineup (grade de horários)').getAttribute('aria-pressed'), 'true');
  await botao('Atrações').click();
  await botao(/^Banda Aurora/).waitFor();
  assert.equal(await pagina.getByLabel('Tamanho da faixa').isVisible(), false);
}));

test('lineup: arrastar muda o horário, puxar a borda muda a duração, clicar edita', () => naLineup(async ({ bloco, arrastar, gravou, aviso, janela, botao, pagina }) => {
  await arrastar(bloco('Trio Cerrado'), 3);
  await aviso('Trio Cerrado: horário salvo.');
  assert.match(await bloco('Trio Cerrado').textContent(), /20:30–21:30/);
  await arrastar(bloco('Trio Cerrado'), 6, 'borda');
  await pagina.waitForFunction(() => JSON.parse(sessionStorage.getItem('__gravacoes')).length === 2);
  assert.deepEqual((await gravou()).map((g) => g[2]), [{ show_em: '2026-12-13T23:30:00.000Z' }, { duracao_min: 120 }]);
  await pagina.locator('.lu-bloco.conflito').first().waitFor();
  assert.match(await bloco('Trio Cerrado').getAttribute('title'), /horário encavalado com outra atração/);
  await bloco('Banda Aurora').click();
  await janela.getByRole('heading', { name: 'Editar Banda Aurora' }).waitFor();
  await botao('Cancelar', janela).click();
  await bloco('DJ Lume', 'passagem').focus();
  await pagina.keyboard.press('Enter');
  await janela.getByRole('heading', { name: 'Editar DJ Lume' }).waitFor();
  await botao('Fechar', janela).click();
}));

test('lineup: arrastar no vazio pergunta quem toca; desistir não deixa rastro', () => naLineup(async ({ trilha, pagina, janela, botao, gravou, aviso, bloco }) => {
  async function marcar() {
    const grade = trilha('show');
    await grade.scrollIntoViewIfNeeded();
    await grade.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    const c = await grade.boundingBox();
    await pagina.mouse.move(c.x + 60, c.y + 6 * 22 + 5); await pagina.mouse.down(); await pagina.mouse.move(c.x + 60, c.y + 8 * 22 + 5);
    assert.equal(await pagina.locator('.lu-sel').textContent(), '17:00–17:30 · 30 min');
    await pagina.mouse.up();
  }
  await marcar();
  await janela.getByRole('heading', { name: 'Show · 13/12 17:00 às 17:30 (30 min)' }).waitFor();
  await botao('Cancelar', janela).click();
  await pagina.locator('.lu-sel').waitFor({ state: 'detached' });
  await marcar();
  assert.deepEqual(await janela.getByLabel('Atração', { exact: true }).locator('option').allTextContents(), ['DJ Lume (muda de 13/12 18:00)', 'Trio Cerrado (muda de 13/12 20:00)', 'Banda Aurora (muda de 13/12 22:00)', '+ Nova atração…']);
  await janela.getByLabel('Nome da nova atração *').fill('Coral');
  await botao('Colocar na grade', janela).click();
  await aviso('Coral adicionada na grade.');
  await bloco('Coral').waitFor();
  await marcar2();
  async function marcar2() {   // agora por cima da passagem: muda a que já existe
    const g = trilha('passagem'), c = await g.boundingBox();
    await pagina.mouse.move(c.x + 60, c.y + 3); await pagina.mouse.down(); await pagina.mouse.up();
    await janela.getByRole('heading', { name: /^Passagem de som · 13\/12 06:00 às 06:10/ }).waitFor();
    assert.equal(await janela.getByLabel('Atração', { exact: true }).locator('option:checked').textContent(), 'Coral');
    await botao('Colocar na grade', janela).click();
    await aviso('Coral: horário salvo.');
  }
  assert.deepEqual((await gravou()).map((g) => g[2]), [{ evento_id: 25, ordem: 3, nome: 'Coral', show_em: '2026-12-13T20:00:00.000Z', duracao_min: 30 }, { passagem_som_em: '2026-12-13T09:00:00.000Z', passagem_som_min: 10 }]);
}));

test('lineup: copiar para o Excel e imprimir; sem horário do evento avisa', async () => {
  await naLineup(async ({ pagina, botao, aviso }) => {
    await pagina.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await pagina.getByLabel('Tamanho da faixa').selectOption('30');
    await botao('Copiar p/ Excel').click();
    await aviso('Lineup copiada: é só colar no Excel.');
    const linhas = (await pagina.evaluate(() => navigator.clipboard.readText())).split('\n');
    assert.deepEqual(linhas.slice(0, 3), ['Festival Horizonte\t\t\tPassagens de som', 'Horário\tShow\t\tHorário\tPassagem', '16:00\t\t\t06:00\t']);
    assert.ok(linhas.includes('18:00\tDJ Lume\t\t08:00\t') && linhas.some((l) => l.startsWith('19:30\tTroca de palco')));
    await pagina.evaluate(() => { window.print = () => { window.__imprimiu = true; }; });
    await botao('Imprimir').click();
    assert.equal(await pagina.evaluate(() => window.__imprimiu), true);
  });
  await naLineup(async ({ aviso }) => { await aviso('Defina o horário de início e de término do evento em'); }, { mais: { eventos: [{ id: 60, empresa_id: 1, nome: 'Sem hora', data_evento: '2026-12-20', status: 'planejamento' }] } }, { url: 'artistico.html?id=60' });
});

// ---------- avisos ----------
test('sem atrações, tela desligada, evento que não existe e erro do banco', async () => {
  await usar({ vazias: ['atracoes', 'evento_modulos'] }, async ({ aviso }) => { await aviso('Nenhuma atração neste evento ainda.'); await aviso('A tela Artístico está desligada neste evento'); });
  await usar({}, async ({ aviso }) => { await aviso('Evento não encontrado, ou você não está na equipe dele.'); }, { url: 'artistico.html?id=999' });
  await usar({ quebrar: 'atracoes' }, async ({ aviso }) => { await aviso('Não foi possível carregar o artístico.'); }, { esperados: ['falha de teste', 'console:'] });
  await usar({}, async ({ pagina, botao, janela, aviso }) => {
    await pagina.evaluate(() => localStorage.setItem('__quebrar', 'transportes'));
    await botao('+ Trecho').click();
    await botao('Adicionar', janela).click();
    await aviso('Não foi possível salvar o trecho. falha de teste');
  }, { esperados: ['falha de teste', 'console:'] });
});
