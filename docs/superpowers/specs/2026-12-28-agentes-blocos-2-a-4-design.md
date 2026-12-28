# Agentes, blocos 2 a 4 · desenho (28/12/2026)

**Pedido (Della, 28/12/2026):** "vamos fazer estes agora", sobre os blocos 2 a 4 de `docs/agentes.md`. A regra "cada bloco é testado antes do próximo"
foi trocada por esse pedido: os três blocos saem juntos, um agente independente do outro, e cada um pode ser testado sozinho.

## Para que serve
Tirar digitação e esquecimento do planejamento: o agente lê ou calcula, mostra o que mudaria, e uma pessoa aprova item por item.
Valem as 6 regras de `docs/agentes.md` (sugere e alguém aprova; conta nunca é IA; tudo registrado; só vê o que a pessoa vê).

## Os 8 agentes

| Agente | IA? | Olha | Sugere |
|---|---|---|---|
| Mudança de data | não | a data do evento mudou | mover check-in/out, trechos de transporte, show e passagem de som pelo mesmo número de dias |
| Documentação | sim | arquivo de um documento | validade, emissão e protocolo; ponto de atenção se vence antes do fim do evento (essa conta é do banco) |
| Briefing | sim | texto ou arquivo do cliente | ligar telas do evento; itens do catálogo para a planilha |
| Dimensionamento | não | público × `parametros_dimensionamento` | quantidade de banheiros (memória) e seguranças (item); aviso quando o que está lançado é menos que o necessário |
| Cronograma reverso | não | estruturas sem linha no cronograma | setor e dias de montagem, operação e desmontagem, contados do dia 0 |
| Rider | sim | rider da atração | itens técnicos; hotel, van, ônibus, aéreo e alimentação nos custos do artista |
| Check | sim | foto do item | conferência conforme ou divergente, com o motivo |
| Fechamento | não | evento terminado | preço fechado de volta ao catálogo; aviso do que passou do estimado e do que ficou aberto |

## Abordagens
1. **Uma aba "Agentes" no evento + uma função para as leituras (escolhida).** Um lugar só, uma função para manter, sugestões iguais às do Vigia.
2. Um botão em cada tela. Fica perto do uso, mas são 8 telas mexidas e a aprovação espalhada. Pode vir depois, com link para a aba.
3. Uma Edge Function por agente. Mais publicação e mais repetição sem ganho.

## Decisões minhas (o Della pode mudar)
- Só gestor e planejamento, como as sugestões do Vigia (`docs/permissoes.md`).
- O Briefing roda dentro de um evento já criado, não na tela Novo evento.
- A IA nunca devolve valor em R$, e quantidade só quando está escrita no documento lido. Item sem quantidade escrita entra como na tela Adicionar itens (1, ou o que a memória somar).
- Preço: o Fechamento guarda o preço unitário fechado em `catalogo_precos` (com evento e fornecedor); aparece no Catálogo.
  "Realizado" = valor fechado da planilha, porque o banco não tem valor pago.
- Dias padrão do cronograma quando não há histórico da empresa: ver a tabela em `docs/agentes.md`. Com histórico, vale a mediana dos eventos anteriores.
- Hotel do rider entra no custo "Hotel" da atração (a hospedagem exige escolher um hotel cadastrado).
- Baias de entrada e metragem de bar não têm item no catálogo: aparecem só como informação.
- Leitura usa `claude-opus-5-6` (segredo `AGENTE_MODELO_LEITURA` troca), 30 leituras por pessoa por dia.

## Segurança
- Quem aplica é `fn_sugestao_decidir` (SECURITY DEFINER). Cada ação confere que o alvo é do mesmo evento e o catálogo da mesma empresa.
- "Mudança" guarda o valor de antes: se alguém mexeu depois, a aprovação é recusada com aviso, nunca sobrescreve.
- Texto dentro de arquivo é dado, não ordem: a saída segue um esquema fechado e passa pela validação de `leitor.js`.

## Fora
Preencher as outras memórias pelo público (não há regra), botão na conferência em campo (a tela não existe), valor realmente pago.
