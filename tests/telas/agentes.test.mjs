// Uso da aba Agentes (UC49): copiar o pedido, colar a resposta do Claude e ver o que vai para o banco. Roda no computador e no celular.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const item = (catalogo_item_id, quantidade, descritivo, trecho) => ({ catalogo_item_id, quantidade, descritivo, trecho });
const BRIEFING = { pedido: 'briefing:25:0', resumo: 'Festival para 5 mil pessoas.', modulos: [], sem_catalogo: ['Roda gigante'], duvidas: ['45 ou 50 seguranças?'],
  itens: [item(1, 200, 'Piso no backstage', 'piso no backstage, uns 200 m2'), { ...item(2, null, 'Tendas do bar', 'tendas 10x10: 6 no bar'), medidas: { peca: 'tenda', quantidade: 6, largura: 10, comprimento: 10, altura: null } }, item(19, 12, null, 'uma dúzia de brigadistas')] };

for (const tamanho of ['computador', 'celular']) {
  test(`ler briefing no ${tamanho}: pedido sem valores, resposta colada vira sugestões`, async () => {
    const { pagina, erros, gravacoes, fechar } = await app.abrir('agentes.html?id=25', { tamanho });
    try {
      await pagina.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await pagina.getByRole('button', { name: 'Ler briefing' }).click();
      await pagina.getByRole('button', { name: 'Copiar pedido' }).click();
      await pagina.getByText('✓ Copiado').waitFor();
      const pedido = await pagina.evaluate(() => navigator.clipboard.readText());
      assert.ok(pedido.includes('"const":"briefing:25:0"'));
      assert.doesNotMatch(pedido, /R\$|valor_|preco/);
      assert.match(pedido, /"nome":"Gradil e tendas","unidade":"M²","categoria":"[^"]+","pecas":\["tenda"/);

      const resposta = pagina.locator('#ag-resposta');
      await resposta.fill(JSON.stringify({ ...BRIEFING, pedido: 'briefing:24:0' }));
      await pagina.getByRole('button', { name: 'Ver sugestões' }).click();
      await pagina.getByText('Esta resposta é de outro pedido').waitFor();

      await resposta.fill(`Aqui está:\n\`\`\`json\n${JSON.stringify(BRIEFING, null, 2)}\n\`\`\``);
      await pagina.getByRole('button', { name: 'Ver sugestões' }).click();
      await pagina.getByText('3 sugestões novas.').waitFor();
      const [g] = (await gravacoes()).filter((x) => x.rpc === 'fn_agente_registrar');
      assert.equal(g.args.p_agente, 'briefing');
      assert.deepEqual(g.args.p_sugestoes.map((s) => [s.dados.catalogo_item_id, s.dados.quantidade ?? s.dados.medidas ?? null, s.dados.descritivo ?? null]),
        [[1, 200, 'Piso no backstage'], [2, { peca: 'tenda', quantidade: 6, largura: 10, comprimento: 10 }, 'Tendas do bar'], [19, 12, null]]);
      assert.deepEqual(g.args.p_saida.sem_catalogo, ['Roda gigante']);
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.deepEqual(erros, []);
    } finally { await fechar(); }
  });
}

const sug = (id, acao, dados, titulo) => ({ id, empresa_id: 1, evento_id: 25, agente: 'briefing', chave: `x:${id}`, acao, titulo, motivo: 'Trecho: “segurança: entre 45 e 50 pessoas”', dados,
  status: 'pendente', criado_em: '2026-12-01T08:00:00-03:00', decidido_por: null, decidido_em: null, resultado_id: null });
const MAIS = {
  agente_sugestoes: [sug(50, 'item_criar', { catalogo_item_id: 19, unidade: 'UND', descritivo: '45 a 50 pessoas' }, 'Pôr na planilha: Seguranças · 45 a 50 pessoas'),
    sug(51, 'item_criar', { catalogo_item_id: 2, medidas: { peca: 'tenda', quantidade: 6, largura: 10, comprimento: 10 } }, 'Pôr na planilha: Gradil e tendas · 6 tendas de 10 × 10 m'),
    sug(52, 'ligar_modulo', { modulo: 'frete' }, 'Ligar a tela Lista de frete')],
  agente_execucoes: [{ id: 60, empresa_id: 1, evento_id: 25, agente: 'briefing', criado_em: '2026-12-01T08:00:00-03:00', ok: true, saida: { duvidas: ['45 ou 50 <seguranças>?', 'Tem camarim?'] } }],
};
for (const tamanho of ['computador', 'celular']) {
  test(`corrigir antes de aprovar no ${tamanho}`, async () => {
    const { pagina, erros, gravacoes, fechar } = await app.abrir('agentes.html?id=25', { tamanho, mais: MAIS });
    try {
      const cartao = (id) => pagina.locator(`.ag-sug[data-id="${id}"]`);
      await cartao(51).getByText('com 600 m² na memória Gradil e tendas, e cria a tarefa Negociar').waitFor();
      assert.equal(await cartao(52).getByRole('button', { name: 'Corrigir' }).count(), 0);
      await cartao(50).getByRole('button', { name: 'Corrigir' }).click();
      const janela = pagina.getByRole('dialog');
      const q = janela.getByLabel('Quantidade (UND)');
      await q.fill('zero');
      await janela.getByRole('button', { name: 'Salvar' }).click();
      await janela.getByText('Quantidade: use um número maior que zero.').waitFor();
      await q.fill('48');
      await janela.getByLabel('Descritivo').fill('Entrada');
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await janela.getByRole('button', { name: 'Salvar' }).click();
      await cartao(50).getByText('Corrigido: 48 · Entrada').waitFor();
      assert.deepEqual((await gravacoes()).map((g) => [g.rpc, g.args]), [['fn_sugestao_corrigir', { p_id: 50, p_mudancas: { quantidade: 48, descritivo: 'Entrada' } }]]);
      assert.equal(await cartao(50).getByRole('button', { name: 'Aprovar' }).isEnabled(), true);
      assert.deepEqual(erros, []);
    } finally { await fechar(); }
  });
}

test('corrigir medida manda só o que mudou; sem mudança não grava', async () => {
  const { pagina, gravacoes, fechar } = await app.abrir('agentes.html?id=25', { mais: MAIS });
  try {
    const abrir = () => pagina.locator('.ag-sug[data-id="51"]').getByRole('button', { name: 'Corrigir' }).click();
    const salvar = () => pagina.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
    await abrir(); await salvar();
    await pagina.getByRole('dialog').waitFor({ state: 'detached' });
    assert.deepEqual(await gravacoes(), []);
    await abrir();
    await pagina.getByLabel('Largura (m)').fill('7,5');
    await salvar();
    await pagina.getByRole('dialog').waitFor({ state: 'detached' });
    assert.deepEqual((await gravacoes())[0].args, { p_id: 51, p_mudancas: { largura: 7.5 } });
  } finally { await fechar(); }
});

test('erro ao corrigir fica na janela, sem perder o que foi digitado', async () => {
  const { pagina, fechar } = await app.abrir('agentes.html?id=25', { mais: MAIS, quebrar: 'fn_sugestao_corrigir' });
  try {
    await pagina.locator('.ag-sug[data-id="50"]').getByRole('button', { name: 'Corrigir' }).click();
    await pagina.getByLabel('Quantidade (UND)').fill('48');
    await pagina.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
    await pagina.getByRole('dialog').getByText('falha de teste').waitFor();
    assert.equal(await pagina.getByLabel('Quantidade (UND)').inputValue(), '48');
  } finally { await fechar(); }
});

for (const bloqueado of [false, true]) {
  test(`copiar perguntas${bloqueado ? ' quando o navegador não deixa' : ''}`, async () => {
    const { pagina, fechar } = await app.abrir('agentes.html?id=25', { mais: MAIS });
    const TEXTO = 'Oi! Para seguir com o planejamento do evento Festival Horizonte, preciso confirmar:\n\n1. 45 ou 50 <seguranças>?\n2. Tem camarim?';
    try {
      if (bloqueado) await pagina.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('bloqueado')); });
      else await pagina.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await pagina.getByRole('button', { name: 'Copiar perguntas' }).click();
      if (bloqueado) assert.equal(await pagina.getByLabel('Perguntas para copiar').inputValue(), TEXTO);
      else {
        await pagina.getByText('✓ Copiado').waitFor();
        assert.equal(await pagina.evaluate(() => navigator.clipboard.readText()), TEXTO);
      }
    } finally { await fechar(); }
  });
}
