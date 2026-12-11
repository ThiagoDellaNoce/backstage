# Tarefa automática do frete · design curto (11/12/2026)

Pedido do Della: "Sempre que criar um evento, precisamos de uma tarefa de *criar lista de frete*. Assim que forem criados
itens para frete no evento, a tarefa se torna *fazer o frete*, que se atualiza de acordo com a relação de itens que saíram."

## Intenção

Hoje a lista de frete só existe se alguém lembrar de montá-la. A tarefa põe isso na fila de alguém, com prazo, e some
sozinha quando o material sai — sem ninguém ter que marcar nada.

## Decisões (respondidas pelo Della em 11/12/2026)

1. **Responsável**: o **produtor geral** da equipe do evento (o primeiro em ordem alfabética). Sem ele, a tarefa fica com o
   grupo **Planejamento** (sem responsável), como já acontece com os custos do artista. Mudou a equipe, a tarefa acompanha.
2. **Fim**: a tarefa conclui **quando todos os itens do estoque da lista saíram**. O retorno não entra na tarefa.
3. **Prazos**: fase "criar a lista" = **D-15**; ao virar "fazer o frete" = **D-1**. Quem quiser muda o prazo na tarefa.
4. **Nasce** só quando a tela **Lista de frete** está ligada no checklist do evento (mesma regra dos documentos).

## Uma tarefa, duas fases (não duas tarefas)

Tipo novo `frete` em `tipo_tarefa`, ligado ao **evento** (sem item de planilha). O título é montado na hora pela `v_tarefas`,
conforme a lista:

| Estado da lista | Título | Prazo |
|---|---|---|
| sem nenhum item do estoque | Crie a lista de frete do evento *X* | D-15 |
| tem itens, nem todos saíram | Faça o frete do evento *X* · *3* de *9* itens saíram | D-1 |
| todos saíram | — (tarefa concluída) | |

Avulsos (bebidas, copos) contam na lista, mas não na conta de "saíram": eles não mexem no estoque. Lista só de avulsos
continua na fase "criar" até entrar algo do estoque — e isso aparece no título ("nenhum item do estoque ainda").

Virar de fase, concluir e reabrir ficam registrados na atividade da tarefa ("Lista de frete montada: agora é fazer o frete.",
"3 de 9 itens saíram.", "Tudo saiu: tarefa concluída.").

## Quando o sistema mexe na tarefa

`fn_frete_sync(evento)` é chamada por gatilho em: `evento_modulos` (ligar/desligar a tela), `frete_itens` (montar a lista),
`estoque_movimentos` (saída e o que desfaz a saída), `evento_equipe` (troca de responsável) e `eventos` (status).

- Desligou a tela, ou o evento virou **cancelado**: a tarefa aberta é **cancelada**.
- Evento **encerrado**: tarefa aberta é concluída se tudo saiu, senão cancelada.
- Desfizeram a saída (movimento apagado): a tarefa **reabre** na fase certa.
- Nunca mais de uma tarefa de frete aberta por evento.

## Fora do escopo

- Tarefa de retorno ("conferir o que voltou") — decisão 2 deixou de fora.
- Lembrete por e-mail/push: o Backstage ainda não manda nada.
- Tarefa para eventos que já estão encerrados (o preenchimento inicial pula esses).

## Calls do construtor

- **Responder**: a tarefa do frete não tem botão "Concluir" — ela anda com a lista. O painel lateral mostra o andamento e um
  botão **Abrir a lista de frete**. Prazo e comentários funcionam como nas outras automáticas.
- **Coluna no quadro** da aba Tarefas: uma coluna **Frete**, depois de Pagamento e antes de Geral.
- **Prazo** só é recalculado ao nascer e ao virar de fase; mudar a data do evento depois não mexe no prazo (quem precisar edita).
- Preenchimento inicial: eventos não encerrados/cancelados com a tela ligada já ganham a tarefa na migration.
