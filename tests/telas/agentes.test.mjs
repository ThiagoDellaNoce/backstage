// Uso da aba Agentes (UC49): copiar o pedido, colar a resposta do Claude e ver o que vai para o banco. Roda no computador e no celular.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const item = (catalogo_item_id, quantidade, descritivo, trecho) => ({ catalogo_item_id, quantidade, descritivo, trecho });
const BRIEFING = { pedido: 'briefing:25:0', resumo: 'Festival para 5 mil pessoas.', modulos: [], sem_catalogo: ['Roda gigante'], duvidas: ['45 ou 50 seguranças?'],
  itens: [item(1, 200, 'Piso no backstage', 'piso no backstage, uns 200 m2'), item(2, 6, 'Tendas 10x10 no bar', 'tendas 10x10: 6 no bar'), item(19, 12, null, 'uma dúzia de brigadistas')] };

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

      const resposta = pagina.locator('#ag-resposta');
      await resposta.fill(JSON.stringify({ ...BRIEFING, pedido: 'briefing:24:0' }));
      await pagina.getByRole('button', { name: 'Ver sugestões' }).click();
      await pagina.getByText('Esta resposta é de outro pedido').waitFor();

      await resposta.fill(`Aqui está:\n\`\`\`json\n${JSON.stringify(BRIEFING, null, 2)}\n\`\`\``);
      await pagina.getByRole('button', { name: 'Ver sugestões' }).click();
      await pagina.getByText('3 sugestões novas.').waitFor();
      const [g] = (await gravacoes()).filter((x) => x.rpc === 'fn_agente_registrar');
      assert.equal(g.args.p_agente, 'briefing');
      assert.deepEqual(g.args.p_sugestoes.map((s) => [s.dados.catalogo_item_id, s.dados.quantidade ?? null, s.dados.descritivo ?? null]),
        [[1, 200, 'Piso no backstage'], [2, null, 'Tendas 10x10 no bar · pedido: 6'], [19, 12, null]]);
      assert.deepEqual(g.args.p_saida.sem_catalogo, ['Roda gigante']);
      assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.deepEqual(erros, []);
    } finally { await fechar(); }
  });
}
