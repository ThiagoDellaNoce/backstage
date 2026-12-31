# Módulo de Tarefas (substitui o Asana)

Branch `tarefas` (só junta na main com aprovação do Della).
Wireframe: https://claude.ai/artifact/95Y6BWBMPPJgzkP5VN4ZKQ

## Ideia

- Painel ganha o card **Minhas tarefas**, agrupado por evento (estilo Asana). Menu lateral: "Minhas tarefas" com contador; o Asana sai.
- Evento ganha a aba **Tarefas** (colunas Negociar · Aprovar · Contratar · Pagamento · Geral).
- **Tarefas manuais**: gestor, planejamento e produtores criam (título, responsável, prazo, evento, item opcional). Sem efeito na planilha.
- **Tarefas automáticas**: nascem da Planilha de trabalho e andam junto com a situação do item.

## Ciclo automático do item

| Etapa | Nasce quando | Para quem | Concluir faz |
|---|---|---|---|
| 1 Negociar — "Negocie o item [X] no evento [Y]" | item criado ou ganha Resp., situação Sem valor/Estimado | Resp. do item; **sem Resp. → quem criou o item** | fornecedor + valor → item vira **Orçado** |
| 2 Aprovar — "Aprove o item [X] no evento [Y]" | item vira Orçado | **todos com papel gestor ou planejamento** (qualquer um aprova) | Aprovar → **Aprovado**; Devolver (com motivo) → Estimado e reabre Negociar; Cancelar o item |
| 3 Contratar — "Contrate o item [X] no evento [Y]" | item vira Aprovado | Resp. do item | item vira **Contratado** |
| 4 Pagamento — "Gere a solicitação de pagamento do item [X] no evento [Y]" | Contratar concluída | Resp. do item | item vira **Pagamento solicitado**. Fim do ciclo |

Regras:

- Mão dupla: responder a tarefa muda a planilha; mudar a situação na planilha conclui a tarefa e abre a próxima.
- Mudou o item (descritivo, qtd, valor, fornecedor): título e descrição da tarefa aberta se atualizam. Trocou o Resp.: a tarefa passa para a nova pessoa.
- Voltou a situação: fecha a tarefa atual e reabre a da etapa certa. Cancelado ou item removido: tarefas abertas canceladas.
- Nunca duas tarefas automáticas abertas para o mesmo item. Tudo vai para a atividade da tarefa.
- **Item que veio dos agentes** (Briefing, Rider, Dimensionamento) segue a mesma regra: ao aprovar, nasce a Negociar para **quem aprovou**, com prazo de
  3 dias. Recusar não cria nada. Teste: `supabase/tests/agentes-correcao.sql`.

## Tarefa do frete (11/12/2026, migrations 30 e 31)

Uma tarefa por evento, ligada ao **evento** (sem item da planilha), em duas fases, com o título montado na hora:

| Lista de frete | Título | Prazo |
|---|---|---|
| sem itens do estoque | Crie a lista de frete do evento *X* | D-15 |
| com itens, nem todos saíram | Faça o frete do evento *X* · *3* de *9* itens saíram | D-1 |
| todos saíram | — (conclui sozinha) | |

- **Nasce** quando a tela **Lista de frete** é ligada no checklist (mesma regra dos documentos padrão).
- **Responsável**: o **produtor geral** da equipe (primeiro em ordem alfabética); sem ele, fica com o **Planejamento**
  (sem responsável). Mudou a equipe, a tarefa acompanha.
- **Anda sozinha**: ninguém responde por ela (`fn_tarefa_responder` recusa). O painel lateral mostra o andamento e leva à
  aba Lista de frete. Prazo e comentários funcionam como nas outras automáticas.
- Desligou a tela ou o evento foi cancelado → cancelada. Encerrado → concluída se tudo saiu, senão cancelada.
  Desfez a saída → reabre. Nunca duas abertas no mesmo evento. O prazo nunca nasce atrasado (no mínimo, hoje).
- Itens avulsos (bebidas, copos) não entram na conta de "saíram": não mexem no estoque.
- Banco: `fn_frete_sync(evento)` chamada por gatilho em `evento_modulos`, `frete_itens`, `estoque_movimentos`,
  `evento_equipe` e `eventos`; coluna `tarefas.frete_fase`; `v_tarefas` ganhou `frete_itens`, `frete_saidos`, `frete_avulsos`.
  Teste: `supabase/tests/frete-tarefas.sql` (28 casos).
- Telas: coluna **Frete** no quadro da aba Tarefas (depois de Pagamento) e nos filtros do Controle de tarefas.

## Tarefa da atividade avulsa do cronograma (19/12/2026, migration 38)

- No cronograma, “+ Atividade” pede o **responsável** (só gente da equipe do evento) e cria uma **tarefa manual** com prazo **hoje + 2 dias**,
  título = nome da atividade, descrição “Atividade avulsa do cronograma · setor X”. Coluna `tarefas.cronograma_linha_id`.
- Atividades que já existem (e as que vierem da importação de planilha) ganham o botão **+ Criar tarefa** — nada nasce sozinho.
- Ligação: concluir a tarefa mostra ✓ na atividade; renomear a atividade muda o título da tarefa aberta; apagar a atividade cancela a tarefa
  aberta (“A atividade saiu do cronograma.”); o responsável pode ser trocado pelo cronograma (Editar atividade) por quem edita o cronograma.
- Nunca duas tarefas abertas para a mesma atividade; depois de concluída, dá para criar outra.
- Banco: `fn_atividade_tarefa(linha, responsável)`, `fn_atividade_responsavel(linha, responsável)` e gatilho `trg_atividade_sync`
  em `cronograma_linhas`. Teste: `supabase/tests/atividade-tarefa.sql`.

## Evento encerrado fecha as tarefas (20/12/2026, migration 40)

- Pedido do Della: **sempre que o evento vira Encerrado, todas as tarefas em aberto dele são concluídas**, sem exceção
  (manuais, automáticas da planilha e do artístico, atividade do cronograma e frete). Gatilho `trg_evento_encerrado`
  (`fn_evento_encerrado_tarefas`), vale para a Visão geral e para Editar evento. Na atividade fica "Tarefa concluída. O evento foi encerrado.";
  `concluida_por` = quem encerrou. Canceladas continuam canceladas.
- Voltar o evento para outro status não reabre nada (só a do frete, que segue a lista e reabre se ainda houver o que fazer).
- Ao aplicar, conclui o que ficou aberto nos eventos que já estavam encerrados.
- A Visão geral avisa quantas foram concluídas ("Status alterado para Encerrado. 12 tarefas em aberto foram concluídas.").
- Teste: `supabase/tests/evento-encerrado.sql` (8 casos).

## Decisões (02/12/2026)

1. Aprovação aberta a qualquer um com papel **gestor ou planejamento** (não só o criador do evento).
2. **Prazo padrão: 3 dias** após a criação; pode ser editado depois.
3. Nova situação **Contratado**: Sem valor → Estimado → Orçado → Aprovado → Contratado · Cancelado.
4. Acima de R$ 2.000: aviso em destaque de que o contrato é importante, mas **não trava** a conclusão de Contratar.
5. Pagamento **sem nº de solicitação**: a tarefa só é marcada como feita.
6. Item sem Resp.: a tarefa vai para **quem criou o item** (confirmado).
7. Nova situação **Pagamento solicitado** depois de Contratado: preenchida quando a tarefa Pagamento é concluída (ou mudando na planilha, o que conclui a tarefa). Mesma trava do Aprovado; conta como valor fechado.
8. Nova situação **Concluído** depois de Pagamento solicitado (02/12/2026): marcada na planilha, fecha o item de vez; não gera tarefa.
9. **Custos do artista na planilha** (02/12/2026, migrations 22 e 23): cada atração criada no Artístico gera 6 itens na categoria **Artístico**
   (Hotel, Van, Ônibus, Aérea, Cachê, Diária de alimentação), com descritivo = nome da atração. A aba Artístico é a "memória" deles:
   na planilha ficam travados (só leitura, link "♪ Artístico ↗"). Seguem o mesmo ciclo e geram as mesmas tarefas dos outros itens.
   - Responsável: o **produtor de logística** da equipe do evento (papel novo `produtor_logistica`; se houver mais de um, o primeiro em ordem alfabética).
     Sem ele, as tarefas ficam com o grupo **Planejamento** (sem responsável; todo mundo com papel planejamento vê em Minhas tarefas).
     Quando alguém de logística entra na equipe, as tarefas abertas passam para ele; se sair, voltam para o Planejamento.
   - "Aprovar" continua com gestão/planejamento.
   - Item que o artista não usa: **Não necessário** na aba Artístico = situação Cancelado (tarefa fecha, valor não soma). Voltar para Necessário reabre (Estimado se tem valor, senão Sem valor).
   - Na tarefa Negociar de um custo do artista também se informa **quantidade e diárias** (nascem em 0).
   - Os antigos `atracao_custos` (cachê e alimentação) foram migrados para os itens Cachê e Diária de alimentação; a tabela fica sem uso.

## Banco (migrations 14, 15 e 16, aplicadas no Supabase em 02/12/2026)

- `20261202000000_situacao_contratado.sql`: `contratado` entra em `situacao_valor` depois de `aprovado` (arquivo separado: o Postgres só usa valor novo de enum depois do commit).
- `20261202010000_tarefas.sql`:
  - `planilha_itens.criado_por` (itens antigos: pelo histórico ou quem criou o evento).
  - Contratado tem a mesma trava do Aprovado; o produtor pode passar Aprovado ↔ Contratado; Último valor orçado inclui contratados.
  - Tabelas `tarefas` (tipo manual/negociar/aprovar/contratar/pagamento; status aberta/concluida/cancelada; prazo padrão hoje + 3, horário de Brasília) e `tarefas_atividade` (comentários + registros do sistema).
  - Gatilho na planilha (`fn_tarefas_sync`) abre/fecha as automáticas; registra na atividade quando o item muda. Uma automática aberta por item, no máximo.
  - `fn_tarefa_responder(tarefa, acao, motivo)`: `concluir` · `devolver` (Aprovar, motivo obrigatório) · `cancelar_item` (Aprovar). Respeita as travas da planilha.
  - Visão `v_tarefas`: título montado na hora ("Negocie o item X no evento Y"), atrasada, dados atuais do item (qtd, valor, estimado, fornecedor), nº de comentários.
  - RLS: vê quem está no evento (admin vê tudo); tarefa sem evento: quem criou, o responsável e admin. Automática: a pessoa só muda prazo e comenta. Manual: quem criou, o responsável ou admin alteram; apagar só quem criou ou admin.
  - Ao aplicar, abre as tarefas dos itens que já existem (eventos não encerrados/cancelados).
- `20261202020000_tarefas_permissoes.sql`: tira da API a função interna `fn_tarefas_sync` e deixa `fn_tarefa_responder` só para quem fez login.
- `20261202030000_situacao_pagamento_solicitado.sql` (17, sozinha) e `20261202040000_pagamento_solicitado.sql` (18): situação Pagamento solicitado; só item Contratado pode passar para ela; concluir Pagamento leva o item para lá; mudar na planilha conclui a tarefa. Aplicadas no Supabase em 02/12/2026.
- `20261202050000_situacao_concluido.sql` (19, sozinha) e `20261202060000_concluido.sql` (20): situação **Concluído**, a última, depois de Pagamento solicitado. Marcada na planilha (não nasce tarefa); só item com pagamento solicitado pode ser concluído (gestor/planejamento podem tudo); mesma trava do Aprovado; se a tarefa Pagamento ainda estiver aberta, é dada como feita. Aplicadas no Supabase em 02/12/2026.
- Teste: `supabase/tests/tarefas.sql` (24 casos, todos passando em Postgres local).

## Telas (branch tarefas)

- **Painel**: seção *Minhas tarefas* logo abaixo dos cartões, agrupada por evento; filtros Abertas · Atrasadas · Para hoje · Que eu criei · Concluídas (30 dias); "+ Nova tarefa". Gestor/planejamento veem também as aprovações abertas (Gestão).
- **Menu lateral**: "Minhas tarefas" (leva ao Painel) com o número de tarefas abertas. O item "Asana em breve" saiu.
- **Aba Tarefas do evento** (`tarefas.html?id=`, fixa, depois de Pontos de atenção): quadro Negociar · Aprovar · Contratar · Pagamento · Geral, filtro por responsável (e Gestão), "Ver lista" com concluídas.
- **Painel lateral da tarefa** (abre à direita, nas duas telas): responsável, prazo editável, evento, item, descrição montada da planilha, resposta da etapa
  (Negociar: fornecedor + valor unitário ou link para a memória; Aprovar: estimado × orçado, Aprovar / Devolver com motivo / Cancelar o item;
  Contratar: aviso de contrato acima de R$ 2.000 sem travar; Pagamento: link para o sistema de pagamentos da EXP e "Solicitação feita"), atividade e comentários.
  Tarefa geral: concluir, editar, apagar.
- **Contratado** nas telas que já existiam: planilha (selo, filtro, trava igual a Aprovado), Detalhe do item, memórias, Visão geral (conta como valor fechado), último valor orçado.
- **Ajustes de 02/12/2026**: contagem de concluídas no filtro do Painel e em cada coluna do quadro (✓ n); grupos de evento em *Minhas tarefas* recolhem/abrem como gaveta (▸/▾, lembrado no navegador, + "Recolher todos"); botão **☠ Levantar ponto de atenção** no painel lateral da tarefa (cria o ponto no evento/item e registra na atividade); botão **↻ Atualizar** no menu lateral de todas as telas internas.
- **Controle de tarefas** (`controle-tarefas.html`, só gestão e planejamento, item próprio no menu): todas as tarefas de todos os eventos em gavetas por evento
  (ou por produtor), filtros por produtor, etapa, evento, busca e eventos encerrados; chips Abertas · Atrasadas · Concluídas · Canceladas · Todas;
  números do topo (abertas, atrasadas, concluídas e % no prazo nos últimos 30 dias).
- **Desempenho** (`desempenho.html`, aba ao lado do Controle, só gestão e planejamento): período (pela criação da tarefa), evento e produtor;
  barras empilhadas (concluída no prazo · com atraso · aberta no prazo · aberta atrasada) por evento, por produtor no evento (clique no evento) e por produtor no geral;
  tempo médio para concluir. **No prazo** = concluídas até o prazo ÷ (concluídas + abertas atrasadas). Aprovação conta para quem aprovou; aberta fica em "Gestão (aprovações)".
  Sem migration nova: usa `v_tarefas` (o RLS já mostra tudo para gestão e planejamento).
- Arquivos: telas em React `telas/tarefas.jsx`, `telas/controle-tarefas.jsx` e `telas/desempenho.jsx`, com `telas/comum/tarefas.jsx`; contas em `app/js/tarefas-regras.js`; painel lateral, janela e banco em `app/js/tarefas-comum.js`; Painel em `app/js/painel-tarefas.js`.
- Testado com dados de exemplo (banco falso em memória); com o Supabase real, só depois de aplicar as migrations 14 e 15.

- **Botão flutuante +** (07/12/2026, `js/flutuante.js`): canto inferior direito de todas as telas internas, abre um menu de atalhos
  com **Criar tarefa** (mesma janela da tarefa manual; dentro de um evento ele já vem escolhido). Ao criar, abre o painel lateral da tarefa
  e as listas de Minhas tarefas e da aba Tarefas se atualizam (evento `backstage:tarefa-criada`).

## Tarefa diária da Mão de obra (28/12/2026, migrations 43 a 46)

- Todo dia às **16h** (Brasília, `pg_cron`, `fn_mao_obra_tarefas()`), cada evento com a aba Mão de obra ligada ganha **uma tarefa por responsável**:
  “Defina carregadores e limpeza de amanhã (D-3 · dd/mm) no evento X”. O responsável é escolhido em cada quadro da aba (`mao_obra_responsaveis`), entre as pessoas da equipe do evento.
- Os quadros **sem responsável** vão juntos numa tarefa do **Planejamento** (sem responsável; todos do papel veem e qualquer um conclui). Ninguém escolhido = “Defina a mão de obra de amanhã”. Prazo = o próprio dia.
- Quem é escolhido depois das 16h recebe a partir do dia seguinte.
- Nasce para os dias entre D-7 e 3 dias depois do evento (estica se houver dia marcado fora disso). Evento encerrado não gera.
- Não respondida: quando o dia dela passa, é cancelada sozinha, para não acumular.
- O painel da tarefa tem **Abrir a Mão de obra**. Tipo no banco: `manual` com `tarefas.mao_obra_data` preenchida.

## Próximos passos

- Della revisa o wireframe.
- Selo da tarefa aberta em cada item da Planilha e histórico das 4 etapas no Detalhe do item.
- Histórico: nomes das tabelas de tarefas.
- Juntar a branch na main e publicar (quando o Della aprovar).
